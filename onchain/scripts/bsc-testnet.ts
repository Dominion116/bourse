/** The BSC testnet connection that both check scripts share. */
import { bscTestnet as fhevmBscTestnet, sepolia as fhevmSepolia } from '@fhevm/sdk/chains';
import { createFhevmClient, setFhevmRuntimeConfig } from '@fhevm/sdk/viem';
import { createPublicClient, http, type Address, type LocalAccount } from 'viem';
import { bscTestnet, sepolia } from 'viem/chains';

export const client = createPublicClient({ chain: bscTestnet, transport: http(process.env.BSC_TESTNET_RPC_URL ?? 'https://bsc-testnet-rpc.publicnode.com') });

// Zama publishes its encryption key on Ethereum only, so on BNB the SDK also needs an Ethereum connection to verify it.
const ethereum = createPublicClient({ chain: sepolia, transport: http(process.env.SEPOLIA_RPC_URL ?? 'https://ethereum-sepolia-rpc.publicnode.com') });
setFhevmRuntimeConfig({});
export const fhevm = createFhevmClient({ chain: fhevmBscTestnet, publicClient: client, options: { keyVerification: { chain: fhevmSepolia, client: ethereum } } });

/** Signs the permit that lets `user` read their own values from `contract` for one day. */
export async function signPermit(user: LocalAccount, contract: Address) {
  const transportKeyPair = await fhevm.generateTransportKeyPair();
  const signedPermit = await fhevm.signDecryptionPermit({
    contractAddresses: [contract],
    startTimestamp: Math.floor(Date.now() / 1000) - 60,
    durationSeconds: 86_400,
    signerAddress: user.address,
    signer: user,
    transportKeyPair,
  });
  return { transportKeyPair, signedPermit };
}

export async function timed<T>(label: string, work: Promise<T>) {
  const started = Date.now();
  const result = await work;
  console.log(`${label}: ${((Date.now() - started) / 1000).toFixed(1)}s`);
  return result;
}
