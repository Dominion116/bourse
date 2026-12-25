/**
 * Encryption and decryption, away from the page so that it never freezes.
 * The page signs permits, because only it can reach the wallet.
 */
import { canDecryptValuesFromPairs } from '@fhevm/sdk/actions/decrypt';
import { bscTestnet as fhevmBscTestnet, sepolia as fhevmSepolia } from '@fhevm/sdk/chains';
import { createFhevmClient, setFhevmRuntimeConfig } from '@fhevm/sdk/viem';
import { createPublicClient, http, type Address, type Hex } from 'viem';
import { sepolia } from 'viem/chains';
import type { Pair } from './data';
import { SEPOLIA_NODE, connect } from './network';

type Stored = { keys: { publicKey: string; privateKey: string; tkmsVersion?: string }; permit: unknown };
/** What the page can ask for. */
export type Jobs = {
  prepare(): Promise<void>;
  encrypt(values: bigint[], contract: Address, user: Address): Promise<{ handles: Hex[]; proof: Hex }>;
  decryptPublic(handle: Hex): Promise<{ value: bigint; proof: Hex }>;
  /** Asks the page for a signature, then returns a permit that lets `user` read from these contracts for one day. */
  permit(contracts: Address[], user: Address): Promise<Stored>;
  decrypt(pairs: Pair[], stored: Stored): Promise<bigint[]>;
  readable(pairs: Pair[], user: Address): Promise<boolean[]>;
};
export type ToWorker = { id: number; job: keyof Jobs; args: unknown[] } | { signed: number; signature?: Hex; error?: string };
export type FromWorker = { id: number; result?: unknown; error?: { name: string; message: string } } | { sign: number; typedData: unknown };

const post = (message: FromWorker) => (self as unknown as { postMessage(m: FromWorker): void }).postMessage(message);

/* Encryption is much faster with threads. A browser allows them when it supports the header in public/_headers. Others use one thread. */
setFhevmRuntimeConfig({ singleThread: !crossOriginIsolated });
const fhevm = createFhevmClient({
  chain: fhevmBscTestnet, publicClient: connect(),
  // Zama publishes its encryption key on Ethereum only, so it is verified there.
  options: { keyVerification: { chain: fhevmSepolia, client: createPublicClient({ chain: sepolia, transport: http(SEPOLIA_NODE) }) } },
});

/** Zama's network needs a moment to see a new block, so a fresh value can be refused at first. */
async function patiently<T>(work: () => Promise<T>, tries: number): Promise<T> {
  for (let i = 1; ; i++) {
    try { return await work(); } catch (error) { if (i >= tries) throw error; }
    await new Promise((r) => setTimeout(r, 2_000 * i));
  }
}

const signatures = new Map<number, { resolve(signature: Hex): void; reject(error: Error): void }>();
let asked = 0;
/** Looks like a wallet to the SDK, and passes the request on to the page. */
const signer = { signTypedData: (typedData: unknown) => new Promise<Hex>((resolve, reject) => { signatures.set(++asked, { resolve, reject }); post({ sign: asked, typedData }); }) };

/** The SDK's keys can't be sent between threads, so the last permit is kept ready here. */
let open: { stored: string; keys: Awaited<ReturnType<typeof fhevm.parseTransportKeyPair>>; permit: Awaited<ReturnType<typeof fhevm.signDecryptionPermit>> } | null = null;

const jobs: Jobs = {
  /** Zama's key is several megabytes. The SDK keeps it, so only the first call downloads it. */
  async prepare() { await Promise.all([fhevm.init(), fhevm.fetchFheEncryptionKeyBytes()]); },
  async encrypt(values, contract, user) {
    const { encryptedValues, inputProof } = await patiently(() => fhevm.encryptValues({ values: values.map((value) => ({ type: 'uint64', value })), contractAddress: contract, userAddress: user }), 2);
    return { handles: encryptedValues as readonly string[] as Hex[], proof: inputProof };
  },
  async decryptPublic(handle) {
    const { clearValues, checkSignaturesArgs } = await patiently(() => fhevm.decryptPublicValuesWithSignatures({ encryptedValues: [handle] }), 6);
    return { value: BigInt(clearValues[0].value as bigint), proof: checkSignaturesArgs.decryptionProof };
  },
  async permit(contracts, user) {
    const keys = await fhevm.generateTransportKeyPair();
    const permit = await fhevm.signDecryptionPermit({ contractAddresses: contracts, startTimestamp: Math.floor(Date.now() / 1000) - 60, durationSeconds: 86_400, signerAddress: user, signer, transportKeyPair: keys });
    const stored = { keys: await fhevm.serializeTransportKeyPair({ transportKeyPair: keys }), permit: await fhevm.serializeSignedDecryptionPermit({ signedPermit: permit }) };
    open = { stored: stored.keys.publicKey, keys, permit };
    return stored;
  },
  async decrypt(pairs, stored) {
    let now = open;
    if (now?.stored !== stored.keys.publicKey) {
      const keys = await fhevm.parseTransportKeyPair(stored.keys);
      open = now = { stored: stored.keys.publicKey, keys, permit: await fhevm.parseSignedDecryptionPermit({ serializedPermit: stored.permit as never, transportKeyPair: keys }) };
    }
    const { keys, permit } = now;
    const values = await patiently(() => fhevm.decryptValuesFromPairs({ pairs: pairs.map((p) => ({ encryptedValue: p.handle, contractAddress: p.contract })), transportKeyPair: keys, signedPermit: permit }), 4);
    return values.map((v) => BigInt(v.value as bigint));
  },
  async readable(pairs, user) {
    const { details } = await canDecryptValuesFromPairs(fhevm, { pairs: pairs.map((p) => ({ encryptedValue: p.handle, contractAddress: p.contract })), userAddress: user });
    return details.map((d) => d.userAllowed && d.contractAllowed);
  },
};

addEventListener('message', async ({ data }: MessageEvent<ToWorker>) => {
  if ('signed' in data) {
    const wait = signatures.get(data.signed)!;
    signatures.delete(data.signed);
    if (data.signature) wait.resolve(data.signature); else wait.reject(new Error(data.error));
    return;
  }
  try { post({ id: data.id, result: await (jobs[data.job] as (...args: unknown[]) => Promise<unknown>)(...data.args) }); }
  catch (error) { const { name, message } = error as Error; post({ id: data.id, error: { name, message } }); }
});
