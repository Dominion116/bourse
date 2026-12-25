/** BSC testnet: the connection, the wallets and Zama's relayer. */
import { bscTestnet as fhevmBscTestnet, sepolia as fhevmSepolia } from '@fhevm/sdk/chains';
import { createFhevmClient, setFhevmRuntimeConfig } from '@fhevm/sdk/viem';
import { createPublicClient, createWalletClient, http, nonceManager, type Address, type Hex, type LocalAccount } from 'viem';
import { privateKeyToAccount } from 'viem/accounts';
import { bscTestnet, sepolia } from 'viem/chains';
import type { Chain, Fhe, Wallet } from './chain.ts';

const transport = () => http(process.env.BSC_TESTNET_RPC_URL ?? 'https://bsc-testnet-rpc.publicnode.com', { batch: { batchSize: 50 }, retryCount: 5 });
export const client = createPublicClient({ chain: bscTestnet, transport: transport() });
export const chain: Chain = { client: client as unknown as Chain['client'], confirmations: 2 };

export const walletFor = (key: Hex): Wallet => createWalletClient({ account: privateKeyToAccount(key, { nonceManager }), chain: bscTestnet, transport: transport() });
/** Reads a private key from the environment. The error never shows any part of the value. */
export function walletFromEnv(name: string): Wallet {
  const key = process.env[name]?.trim();
  if (!key) throw new Error(`Set ${name} first.`);
  if (!/^(0x)?[0-9a-fA-F]{64}$/.test(key)) throw new Error(`${name} is not a private key. It should have 64 hexadecimal digits.`);
  return walletFor((key.startsWith('0x') ? key : `0x${key}`) as Hex);
}

// Zama publishes its encryption key on Ethereum only, so on BNB the SDK also needs an Ethereum connection to verify it.
const ethereum = createPublicClient({ chain: sepolia, transport: http(process.env.SEPOLIA_RPC_URL ?? 'https://ethereum-sepolia-rpc.publicnode.com') });
setFhevmRuntimeConfig({});
export const fhevm = createFhevmClient({ chain: fhevmBscTestnet, publicClient: client, options: { keyVerification: { chain: fhevmSepolia, client: ethereum } } });

/** Signs the permit that lets `user` read their own values from `contract` for one day. */
export async function signPermit(user: LocalAccount, contract: Address) {
  const transportKeyPair = await fhevm.generateTransportKeyPair();
  const signedPermit = await fhevm.signDecryptionPermit({
    contractAddresses: [contract], startTimestamp: Math.floor(Date.now() / 1000) - 60, durationSeconds: 86_400, signerAddress: user.address, signer: user, transportKeyPair,
  });
  return { transportKeyPair, signedPermit };
}

/** Zama's network needs a moment to see a new block, so a fresh value can be refused at first. */
async function patiently<T>(work: () => Promise<T>, tries = 6): Promise<T> {
  for (let i = 1; ; i++) {
    try { return await work(); } catch (error) { if (i >= tries) throw error; }
    await new Promise((r) => setTimeout(r, 3_000 * i));
  }
}

export const fhe: Fhe = {
  async encrypt(values, contract, user) {
    const { encryptedValues, inputProof } = await patiently(() => fhevm.encryptValues({ values: values.map((value) => ({ type: 'uint64', value })), contractAddress: contract, userAddress: user }), 3);
    return { handles: encryptedValues as readonly string[] as Hex[], proof: inputProof };
  },
  async decrypt(handle, contract, user) {
    if (BigInt(handle) === 0n) return 0n;
    const permit = await signPermit(user.account as LocalAccount, contract);
    return BigInt((await patiently(() => fhevm.decryptValue({ encryptedValue: handle, contractAddress: contract, ...permit }))).value as bigint);
  },
  async decryptPublic(handle) {
    const { clearValues, checkSignaturesArgs } = await patiently(() => fhevm.decryptPublicValuesWithSignatures({ encryptedValues: [handle] }));
    return { value: BigInt(clearValues[0].value as bigint), proof: checkSignaturesArgs.decryptionProof };
  },
};
