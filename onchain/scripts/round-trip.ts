/**
 * Deploys FHECounter to BSC testnet, adds an encrypted number to it, and decrypts the result as the sender.
 * It needs a funded DEPLOYER_PRIVATE_KEY in the environment. Run it with `npm run check:testnet`.
 * It uses Zama's SDK directly, because the Hardhat plugin (0.14.2) works on development networks only.
 */
import assert from 'node:assert/strict';
import hre from 'hardhat';
import { formatEther, type Hex, type LocalAccount } from 'viem';
import { client, fhevm, signPermit, walletFromEnv } from '../lib/testnet.ts';

const timed = async <T>(label: string, work: Promise<T>) => { const started = Date.now(), result = await work; console.log(`${label}: ${((Date.now() - started) / 1000).toFixed(1)}s`); return result; };

const wallet = walletFromEnv('DEPLOYER_PRIVATE_KEY'), account = wallet.account as LocalAccount;
const to = { account, chain: wallet.chain! };
const balance = await client.getBalance({ address: account.address });
console.log(`Deployer ${account.address} has ${formatEther(balance)} tBNB.`);
if (balance === 0n) throw new Error('This address has no tBNB. Fund it from a BSC testnet faucet first.');

const { abi, bytecode } = await hre.artifacts.readArtifact('FHECounter');
const deployed = await timed('Deploy FHECounter', wallet.deployContract({ ...to, abi, bytecode }).then((hash) => client.waitForTransactionReceipt({ hash })));
const address = deployed.contractAddress!;
console.log(`  https://testnet.bscscan.com/address/${address}`);

const { encryptedValue, inputProof } = await timed('Encrypt 7', fhevm.encryptValue({ value: { type: 'uint32', value: 7 }, contractAddress: address, userAddress: account.address }));
const receipt = await timed('Add it onchain', wallet.writeContract({ ...to, address, abi, functionName: 'increment', args: [encryptedValue as Hex, inputProof] }).then((hash) => client.waitForTransactionReceipt({ hash })));
assert.equal(receipt.status, 'success');

const count = await client.readContract({ address, abi, functionName: 'getCount' });
const permit = await signPermit(account, address);
const clear = await timed('Decrypt as the sender', fhevm.decryptValue({ encryptedValue: count, contractAddress: address, ...permit }));
assert.equal(Number(clear.value), 7);
console.log('The round trip works.');
process.exit(0);
