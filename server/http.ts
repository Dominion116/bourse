/** What the server functions share: the connection to BSC testnet, and safe handling of requests. */
import { createPublicClient, createWalletClient, http, type Hex } from 'viem';
import { privateKeyToAccount } from 'viem/accounts';
import { bscTestnet } from 'viem/chains';
import file from '../onchain/deployments/bscTestnet.json';
import type { Chain, Wallet } from '../onchain/lib/chain.ts';
import type { Deployment } from '../onchain/lib/deployment.ts';
import type { Reply } from '../onchain/lib/server.ts';

export type Env = { ATTESTER_PRIVATE_KEY?: string; GAS_PRIVATE_KEY?: string; BSC_TESTNET_RPC_URL?: string };
export type Context = { request: Request; env: Env };
export const deployment = file as unknown as Deployment;

const answer = ({ status, body }: Reply) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } });
const failure = (status: number, error: string) => answer({ status, body: { error } });

/** Runs a handler with the request's JSON. Only our own pages can call it from a browser. */
export async function handle({ request }: Context, ready: unknown, work: (input: unknown) => Promise<Reply>): Promise<Response> {
  const origin = request.headers.get('origin');
  if (origin && origin !== new URL(request.url).origin) return failure(403, 'This only works from the Bourse website.');
  if (!ready) return failure(503, 'This is not switched on yet.');
  const text = await request.text();
  if (text.length > 1_000) return failure(413, 'That request is too long.');
  let input: unknown;
  try { input = JSON.parse(text); } catch { return failure(400, 'The request was not understood.'); }
  // The error is not logged, because it could contain what someone typed.
  try { return answer(await work(input)); } catch { return failure(500, 'Something went wrong on our side. Try again in a minute.'); }
}

/** An account from a secret, or null if the secret is missing or malformed. */
export function accountFrom(secret: string | undefined) {
  const key = secret?.trim().replace(/^0x/, '');
  return key && /^[0-9a-fA-F]{64}$/.test(key) ? privateKeyToAccount(`0x${key}` as Hex) : null;
}

export function connect(env: Env) {
  const transport = http(env.BSC_TESTNET_RPC_URL ?? 'https://bsc-testnet-rpc.publicnode.com');
  const chain: Chain = { client: createPublicClient({ chain: bscTestnet, transport }) as unknown as Chain['client'], confirmations: 1 };
  return { chain, walletFor: (account: NonNullable<ReturnType<typeof accountFrom>>): Wallet => createWalletClient({ account, chain: bscTestnet, transport }) };
}
