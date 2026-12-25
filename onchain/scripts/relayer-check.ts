/**
 * Checks BSC testnet without a funded key: encrypts a value through Zama's live relayer, signs a decryption permit, and
 * estimates what it costs to deploy each contract. Run it with `npm run check:relayer`.
 */
import hre from 'hardhat';
import { encodeDeployData, formatEther, type Abi, type Hex } from 'viem';
import { generatePrivateKey, privateKeyToAccount, privateKeyToAddress } from 'viem/accounts';
import { client, fhevm, signPermit } from '../lib/testnet.ts';

const timed = async <T>(label: string, work: Promise<T>) => { const started = Date.now(), result = await work; console.log(`${label}: ${((Date.now() - started) / 1000).toFixed(1)}s`); return result; };

// Throwaway addresses. Nothing is sent from them.
const account = privateKeyToAccount(generatePrivateKey()), user = account.address;
const contract = privateKeyToAddress(generatePrivateKey());

const { encryptedValue, inputProof } = await timed('Encrypt an amount', fhevm.encryptValue({ value: { type: 'uint64', value: 250_000_000n }, contractAddress: contract, userAddress: user }));
console.log(`  handle ${encryptedValue}, proof of ${(inputProof.length - 2) / 2} bytes`);
await timed('Sign a decryption permit', signPermit(account, contract));

const gasPrice = await client.getGasPrice();
const estimate = async (name: string, args: unknown[]) => {
  const { abi, bytecode } = await hre.artifacts.readArtifact(name);
  return client.estimateGas({ account: user, data: encodeDeployData({ abi: abi as Abi, bytecode: bytecode as Hex, args }) });
};
// The batchers are missing here, because deploying one needs the wrappers to be on the chain already.
// The wrappers read their token's decimals when they are deployed, so they are pointed at a live token (WBNB).
const wbnb = '0xae13d989daC2f0dEbFf460aC112a837C89BAa7cd';
const plan: [string, number, unknown[]][] = [
  ['FHECounter', 1, []],
  ['MockUSD', 1, [user]],
  ['ConfidentialUSD', 1, [wbnb, '']],
  ['IdentityRegistry', 1, [user, user]],
  ['PriceBoard', 1, [user, user]],
  ['OracleVenue', 1, [user, wbnb, user, 10]],
  ['MockStock', 4, ['Tesla (testnet mock)', 'TSLAon', user]],
  ['PlanVault', 1, [user, wbnb]],
  ['GasDrip', 1, [user, user]],
  ['BourseAsset', 4, [user, wbnb, user, user, 'Confidential Tesla (testnet mock)', 'cTSLAon', '']],
];
const gas = await Promise.all(plan.map(([name, , args]) => estimate(name, args)));
const total = plan.reduce((sum, [, count], i) => sum + gas[i] * BigInt(count), 0n);
console.table(plan.map(([contract, count], i) => ({ contract, count, gasEach: Number(gas[i]) })));
console.log(`All of them: ${total} gas, about ${formatEther(total * gasPrice)} tBNB at the current ${Number(gasPrice) / 1e9} gwei.`);

// The SDK keeps its encryption worker running, which would hold the process open.
process.exit(0);
