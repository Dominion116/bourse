/** A whole deployment on the mock, made with the real deploy script's code. */
import assert from 'node:assert/strict';
import hre, { network } from 'hardhat';
import { parseEther, type Abi, type Hex } from 'viem';
import { generatePrivateKey, privateKeyToAccount } from 'viem/accounts';
import type { Chain, Fhe, Wallet } from '../lib/chain.ts';
import type { DeployOptions } from '../lib/deploy.ts';
import type { Deployment } from '../lib/deployment.ts';
import type { Prices } from '../lib/prices.ts';
import { attest } from '../lib/server.ts';

export const PRICES: Prices = { NVDAon: 141_093_613n, AAPLon: 346_574_243n, TSLAon: 392_545_000n };
export const quiet = () => {};

export async function live() {
  // Fees like those of BSC testnet, which are a tenth of what Hardhat would ask.
  const { viem, fhevm, networkHelpers } = await network.create({ override: { initialBaseFeePerGas: 0, gasPrice: 100_000_000 } });
  const [owner, keeper, gas, a, b, c, accountant, ...unused] = await viem.getWalletClients() as unknown as Wallet[];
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
  /** A wallet that holds nothing. The mock only decrypts for accounts that the node knows, so it cannot be a random one. */
  const newWallet = async () => { const wallet = unused.shift()!; await networkHelpers.setBalance(wallet.account.address, 0n); return wallet; };
  return { newWallet, fhevm, viem, networkHelpers, client, chain, fhe, options, deployment, owner, keeper, gas, a, b, c, accountant, attester, statement, now };
}
