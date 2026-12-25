/** Runs the real deploy, keeper, server and round code against the mock, so that testnet only adds the network. */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import hre, { network } from 'hardhat';
import { encodeAbiParameters, parseEther, type Abi, type Hex } from 'viem';
import { generatePrivateKey, privateKeyToAccount } from 'viem/accounts';
import { abis } from '../abi.ts';
import { reasonOf, send, type Chain, type Fhe, type Wallet } from '../lib/chain.ts';
import { deployBourse, type DeployOptions } from '../lib/deploy.ts';
import { addressesOf, type Deployment } from '../lib/deployment.ts';
import { keep } from '../lib/keeper.ts';
import { combine, type Prices } from '../lib/prices.ts';
import { runRound } from '../lib/round.ts';
import { ageOn, attest, giveGas } from '../lib/server.ts';
import { DAY, USD, WINDOW } from './setup.js';

const PRICES: Prices = { NVDAon: 141_093_613n, AAPLon: 346_574_243n, TSLAon: 392_545_000n };
const quiet = () => {};

async function live() {
  const { viem, fhevm, networkHelpers } = await network.create();
  const [owner, keeper, gas, a, b, c, accountant] = await viem.getWalletClients() as unknown as Wallet[];
  const client = await viem.getPublicClient() as unknown as Chain['client'];
  const chain: Chain = { client, confirmations: 1 };
  const fhe: Fhe = {
    async encrypt(values, contractAddress, userAddress) {
      const { encryptedValues, inputProof } = await fhevm.client.encryptValues({ values: values.map((value) => ({ type: 'uint64', value })), contractAddress, userAddress });
      return { handles: encryptedValues as readonly string[] as Hex[], proof: inputProof };
    },
    decrypt: async (handle, contractAddress, user) => (BigInt(handle) === 0n ? 0n : fhevm.helpers.decryptUint64({ euint64: handle, contractAddress, userAddress: user.account.address })),
    async decryptPublic(handle) { const r = await fhevm.helpers.decryptPublicUint64WithSignatures({ euint64: handle }); return { value: r.clearValue, proof: r.checkSignaturesArgs.decryptionProof }; },
  };
  const attester = privateKeyToAccount(generatePrivateKey());
  const deployment: Deployment = { chainId: 31337, startBlock: 0, entries: {} };
  const options: DeployOptions = {
    chain, owner, prices: PRICES, deployment, save: quiet, log: quiet, roles: { keeper: keeper.account.address, attester: attester.address, gas: gas.account.address },
    artifact: async (name) => { const { abi, bytecode } = await hre.artifacts.readArtifact(name); return { abi: abi as Abi, bytecode: bytecode as Hex }; },
    funding: { drip: parseEther('0.01'), keeper: parseEther('0.005'), gas: parseEther('0.002') },
  };
  const now = async () => new Date(Number((await client.getBlock()).timestamp) * 1000);
  const statement = async (address: string, registry: Hex) => {
    const { status, body } = await attest({ address, country: 'NG', birthDate: '1990-01-01' }, { attester, registry, chainId: 31337, now: await now() });
    assert.equal(status, 200);
    return { expiry: BigInt(body.expiry as string), signature: body.signature as Hex };
  };
  return { viem, networkHelpers, client, chain, fhe, options, deployment, owner, keeper, gas, a, b, c, accountant, attester, statement, now };
}

void describe('Deploying and running Bourse', () => {
  void it('deploys everything, then changes nothing when it runs again', async () => {
    const t = await live();
    let saved = 0;
    const addresses = await deployBourse({ ...t.options, save: () => { saved++; } });
    assert.equal(saved, 7 + 4 * 4);
    assert.equal(addresses.markets.length, 4);
    assert.ok(t.deployment.startBlock > 0);
    const block = await t.client.getBlockNumber();
    await deployBourse(t.options);
    assert.equal(await t.client.getBlockNumber({ cacheTime: 0 }), block);
  });

  void it('finishes a deployment that stopped halfway, and follows a change of keys', async () => {
    const t = await live();
    let left = 10;
    await assert.rejects(deployBourse({ ...t.options, save: () => { if (!--left) throw new Error('The connection dropped.'); } }), /dropped/);
    const first = { ...t.deployment.entries };
    const roles = { keeper: t.a.account.address, attester: t.b.account.address, gas: t.c.account.address };
    const { board, registry, drip } = await deployBourse({ ...t.options, roles });
    for (const [key, entry] of Object.entries(first)) assert.deepEqual(t.deployment.entries[key], entry);
    const read = t.client.readContract;
    assert.deepEqual([
      await read({ address: board, abi: abis.PriceBoard, functionName: 'keeper' }), await read({ address: registry, abi: abis.IdentityRegistry, functionName: 'attester' }), await read({ address: drip, abi: abis.GasDrip, functionName: 'operator' }),
    ].map((x) => x.toLowerCase()), Object.values(roles).map((x) => x.toLowerCase()));
  });

  void it('refuses to deploy without a price, and to use an unfinished deployment', async () => {
    const t = await live();
    await assert.rejects(deployBourse({ ...t.options, prices: { NVDAon: 1n } }), /no price for AAPLon/);
    assert.throws(() => addressesOf(t.deployment), /MockUSD is not deployed/);
  });

  void it('walks three investors through every flow, and the keeper finishes the last order', async () => {
    const t = await live();
    const addresses = await deployBourse(t.options);
    const steps: string[] = [];
    await runRound({ ...t, addresses, investors: [t.a, t.b, t.c], symbol: 'AAPLon', attest: (address) => t.statement(address, addresses.registry), log: (text) => steps.push(text) });
    assert.equal(steps.length, 9);

    const run = () => keep({ ...t, addresses, prices: PRICES, log: quiet });
    assert.deepEqual(await run(), { prices: 0, plans: 0, closed: 0, settled: 0, problems: [] }); // The window is still open.
    await t.networkHelpers.time.increase(WINDOW);
    assert.deepEqual(await run(), { prices: 0, plans: 0, closed: 1, settled: 1, problems: [] });
    assert.deepEqual(await run(), { prices: 0, plans: 0, closed: 0, settled: 0, problems: [] });
  });

  void it('updates prices, runs plans that are due and settles what others left behind', async () => {
    const t = await live();
    const addresses = await deployBourse(t.options), { chain, a, b } = t, me = a.account.address;
    const [nvda] = addresses.markets;
    for (const w of [a, b]) {
      const { expiry, signature } = await t.statement(w.account.address, addresses.registry);
      await send(chain, w, { address: addresses.registry, abi: abis.IdentityRegistry, functionName: 'submit', args: [w.account.address, expiry, signature] });
      await send(chain, w, { address: addresses.usd, abi: abis.MockUSD, functionName: 'faucetAndCall', args: [addresses.cash, 500n * USD, '0x'] });
      await send(chain, w, { address: addresses.cash, abi: abis.ConfidentialUSD, functionName: 'setOperator', args: [addresses.vault, 2 ** 40] });
      const { handles, proof } = await t.fhe.encrypt([10n * USD, 30n * USD], addresses.vault, w.account.address);
      await send(chain, w, { address: addresses.vault, abi: abis.PlanVault, functionName: 'createPlan', args: [nvda.buy, 0, handles[0], handles[1], proof] });
    }
    const visit = (prices: Prices) => keep({ ...t, addresses, prices, log: quiet });
    const moved = { ...PRICES, NVDAon: 150_000_000n, AAPLon: PRICES.AAPLon! + 1n, TSLAon: 600_000_000n };
    const first = await visit(moved);
    // NVIDIA is updated, Apple barely moved, and Tesla's jump is left for the owner.
    assert.deepEqual([first.prices, first.plans, first.closed], [1, 2, 0]);
    assert.match(first.problems.join(), /^TSLAon moved 52\.\d+%, which only the owner can set\.$/);

    // One investor closes the batch and leaves. The keeper trades it.
    await t.networkHelpers.time.increase(WINDOW);
    await send(chain, b, { address: nvda.buy, abi: abis.BuyBatcher, functionName: 'dispatchBatch' });
    const second = await visit({});
    assert.deepEqual([second.closed, second.settled, second.problems], [0, 1, []]);
    await send(chain, a, { address: nvda.buy, abi: abis.BuyBatcher, functionName: 'claim', args: [1n, me] });

    // A week later the prices are too old, so the batch waits until a source answers again.
    await send(chain, t.owner, { address: addresses.registry, abi: abis.IdentityRegistry, functionName: 'setRevoked', args: [b.account.address, true] });
    await t.networkHelpers.time.increase(7 * DAY);
    const third = await visit({});
    assert.deepEqual([third.plans, third.problems], [1, []]);
    await t.networkHelpers.time.increase(WINDOW);
    const fourth = await visit({});
    assert.deepEqual([fourth.closed, fourth.settled], [1, 0]);
    assert.match(fourth.problems.join(), /NVDAon buy batch 2: StalePrice/);
    const fifth = await visit({ ...PRICES, NVDAon: 151_000_000n });
    assert.deepEqual([fifth.prices, fifth.settled, fifth.problems], [3, 1, []]);
  });
});

void describe('The website server', () => {
  void it('signs a statement that the registry accepts, for adults only', async () => {
    const t = await live();
    const { registry } = await deployBourse(t.options), address = t.a.account.address, good = { address, country: 'NG', birthDate: '1990-01-01' };
    const { expiry, signature } = await t.statement(address.toLowerCase(), registry);
    await send(t.chain, t.a, { address: registry, abi: abis.IdentityRegistry, functionName: 'submit', args: [address, expiry, signature] });
    const ask = async (input: unknown) => (await attest(input, { attester: t.attester, registry, chainId: 31337, now: new Date('2026-12-25T12:00:00Z') })).status;
    assert.equal(await ask({ ...good, birthDate: '2008-12-25' }), 200);
    assert.equal(await ask({ ...good, birthDate: '2008-12-26' }), 403);
    for (const bad of [null, 'text', {}, { ...good, address: '0x12' }, { ...good, address: 5 }, { ...good, country: 'Nigeria' }, { ...good, birthDate: '1990-02-30' }, { ...good, birthDate: '1800-01-01' }, { ...good, birthDate: '2027-01-01' }])
      assert.equal(await ask(bad), 400, JSON.stringify(bad));
    assert.ok(Number.isNaN(ageOn('1990-1-1', new Date())));
  });

  void it('sends tBNB once, and explains a refusal', async () => {
    const t = await live();
    const { drip } = await deployBourse(t.options);
    const to = privateKeyToAccount(generatePrivateKey()).address, ask = (address: unknown) => giveGas({ address }, { chain: t.chain, operator: t.gas, drip });
    assert.equal((await ask(to)).body.sent, true);
    assert.equal(await t.client.getBalance({ address: to }), parseEther('0.002'));
    assert.deepEqual(await ask(to), { status: 200, body: { sent: false } });
    await t.networkHelpers.setBalance(to, 0n);
    assert.equal((await ask(to)).status, 429);
    assert.equal((await ask('0x')).status, 400);
    await send(t.chain, t.owner, { address: drip, abi: abis.GasDrip, functionName: 'setLimits', args: [parseEther('0.002'), 0n] });
    assert.match(String((await ask(privateKeyToAccount(generatePrivateKey()).address)).body.error), /all been given out/);
  });
});

void describe('Shared helpers', () => {
  void it('uses a price only when the sources agree', () => {
    const warnings: string[] = [];
    assert.deepEqual(combine({ NVDAon: 141.0936, AAPLon: 340 }, { NVDAon: 140.58, AAPLon: 380, TSLAon: 391.59 }, (w) => warnings.push(w)), { NVDAon: 141_093_600n, TSLAon: 391_590_000n });
    assert.match(warnings.join(), /disagree about AAPLon/);
  });

  void it('names the error of the contract that refused, even behind another one', async () => {
    const t = await live();
    const { cash, markets: [m], usd } = await deployBourse(t.options);
    await send(t.chain, t.a, { address: usd, abi: abis.MockUSD, functionName: 'faucetAndCall', args: [cash, USD, '0x'] });
    const { handles, proof } = await t.fhe.encrypt([1n], cash, t.a.account.address);
    const data = encodeAbiParameters([{ type: 'uint256' }], [1n]);
    const error = await send(t.chain, t.a, { address: cash, abi: abis.ConfidentialUSD, functionName: 'confidentialTransferAndCall', args: [m.buy, handles[0], proof, data] }).then(() => null, (e) => e);
    assert.equal(reasonOf(error), 'NotVerified');
  });
});
