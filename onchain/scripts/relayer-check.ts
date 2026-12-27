/**
 * Checks BSC testnet without a funded key: encrypts a value through Zama's live relayer, signs a decryption permit, and
 * works out what a whole deployment costs. Run it with `npm run check:relayer`.
 */
import hre, { network } from 'hardhat';
import { formatEther, type Abi, type Hex } from 'viem';
import { generatePrivateKey, privateKeyToAccount, privateKeyToAddress } from 'viem/accounts';
import type { Chain, Wallet } from '../lib/chain.ts';
import { deployBourse } from '../lib/deploy.ts';
import type { Deployment } from '../lib/deployment.ts';
import { fetchPrices } from '../lib/prices.ts';
import { client, fhevm, signPermit } from '../lib/testnet.ts';

const timed = async <T>(label: string, work: Promise<T>) => { const started = Date.now(), result = await work; console.log(`${label}: ${((Date.now() - started) / 1000).toFixed(1)}s`); return result; };

// Throwaway addresses. Nothing is sent from them.
const account = privateKeyToAccount(generatePrivateKey()), user = account.address;
const contract = privateKeyToAddress(generatePrivateKey());

const { encryptedValue, inputProof } = await timed('Encrypt an amount', fhevm.encryptValue({ value: { type: 'uint64', value: 250_000_000n }, contractAddress: contract, userAddress: user }));
console.log(`  handle ${encryptedValue}, proof of ${(inputProof.length - 2) / 2} bytes`);
await timed('Sign a decryption permit', signPermit(account, contract));

/* The real deployment code runs on the local mock, so this counts every contract and every setting that follows. */
const { viem } = await network.create();
const [owner, keeper, attester, gas] = await viem.getWalletClients() as unknown as Wallet[];
const mock = await viem.getPublicClient() as unknown as Chain['client'];
const before = await mock.getBlockNumber(), gasPrice = await client.getGasPrice();
const deployment: Deployment = { chainId: 31337, startBlock: 0, entries: {} }, quiet = () => {};
await deployBourse({
  chain: { client: mock, confirmations: 1 }, owner, deployment, save: quiet, log: quiet, prices: await fetchPrices(console.warn),
  roles: { keeper: keeper.account.address, attester: attester.account.address, gas: gas.account.address },
  artifact: async (name) => { const { abi, bytecode } = await hre.artifacts.readArtifact(name); return { abi: abi as Abi, bytecode: bytecode as Hex }; },
  funding: { drip: 1n, keeper: 1n, gas: 1n },
});
let used = 0n;
for (let n = before + 1n, last = await mock.getBlockNumber(); n <= last; n++) used += (await mock.getBlock({ blockNumber: n })).gasUsed;
console.log(`Deploy and connect ${Object.keys(deployment.entries).length} contracts: ${used} gas, about ${formatEther(used * gasPrice)} tBNB at the current ${Number(gasPrice) / 1e9} gwei.`);
console.log('The gas drip, the keeper and the gas key get 0.017 tBNB on top of that.');

// The SDK keeps its encryption worker running, which would hold the process open.
process.exit(0);
