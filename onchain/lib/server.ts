/** The two things the website's server does. They live here so that the tests can run them against the mock. */
import { getAddress, isAddress, type Address, type Hex, type LocalAccount } from 'viem';
import { abis } from '../abi.ts';
import { reasonOf, send, type Chain, type Wallet } from './chain.ts';

export type Reply = { status: number; body: Record<string, unknown> };
const reply = (status: number, body: Record<string, unknown>): Reply => ({ status, body });
const refuse = (status: number, error: string) => reply(status, { error });

const YEAR = 365 * 86_400;
const addressIn = (input: unknown): Address | null => { const a = (input as { address?: unknown } | null)?.address; return typeof a === 'string' && isAddress(a, { strict: false }) ? getAddress(a) : null; };

/** The age on `now`, or NaN if the text is not a real date. */
export function ageOn(birthDate: unknown, now: Date): number {
  if (typeof birthDate !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(birthDate)) return NaN;
  const born = new Date(`${birthDate}T00:00:00Z`);
  if (Number.isNaN(born.getTime()) || born.toISOString().slice(0, 10) !== birthDate) return NaN;
  const years = now.getUTCFullYear() - born.getUTCFullYear();
  return now.toISOString().slice(5, 10) < birthDate.slice(5) ? years - 1 : years;
}

/**
 * Signs the statement that an address passed the identity check. This is a testnet rehearsal: it checks the form and
 * approves everyone who is old enough. The details are used for that and then dropped. They are never logged or stored,
 * and the browser does not send the person's name at all.
 */
export async function attest(input: unknown, { attester, registry, chainId, now = new Date() }: { attester: LocalAccount; registry: Address; chainId: number; now?: Date }): Promise<Reply> {
  const account = addressIn(input), { country, birthDate } = (input ?? {}) as Record<string, unknown>;
  if (!account) return refuse(400, 'The address is missing or incomplete.');
  if (typeof country !== 'string' || !/^[A-Z]{2}$/.test(country)) return refuse(400, 'Choose a country from the list.');
  const age = ageOn(birthDate, now);
  if (!(age >= 0 && age < 120)) return refuse(400, 'Enter a complete date of birth.');
  if (age < 18) return refuse(403, 'You need to be at least 18 to open an account.');
  const expiry = BigInt(Math.floor(now.getTime() / 1000) + YEAR);
  const signature = await attester.signTypedData({
    domain: { name: 'Bourse IdentityRegistry', version: '1', chainId, verifyingContract: registry },
    types: { Attestation: [{ name: 'account', type: 'address' }, { name: 'expiry', type: 'uint64' }] },
    primaryType: 'Attestation', message: { account, expiry },
  });
  return reply(200, { account, expiry: expiry.toString(), signature });
}

/** Sends an address a little tBNB for network fees. The contract keeps the limits. */
export async function giveGas(input: unknown, { chain, operator, drip }: { chain: Chain; operator: Wallet; drip: Address }): Promise<Reply> {
  const account = addressIn(input);
  if (!account) return refuse(400, 'The address is missing or incomplete.');
  try {
    const { transactionHash } = await send(chain, operator, { address: drip, abi: abis.GasDrip, functionName: 'drip', args: [account] });
    return reply(200, { sent: true, hash: transactionHash satisfies Hex });
  } catch (error) {
    const reason = reasonOf(error);
    if (reason === 'HasEnough') return reply(200, { sent: false });
    if (reason === 'TooSoon') return refuse(429, 'This address already received tBNB today. Try again tomorrow.');
    if (reason === 'DailyLimitReached') return refuse(429, "Today's tBNB has all been given out. Try again tomorrow.");
    return refuse(502, 'The tBNB could not be sent. Try again in a minute.');
  }
}
