import type { Address, Hex } from 'viem';
import type { Wallet } from '../../../onchain/lib/chain.ts';
import type { Pair, Secrets } from './data';
import type { FromWorker, Jobs, ToWorker } from './secrets.worker';

/** Zama decrypts at most 2,048 bits at a time, which is 32 of our 64-bit amounts. */
const AT_ONCE = 32;
/** The number changes whenever the list of contracts does, because an older permit does not cover a new one. */
const KEY = 'bourse-permit-2';
type Permit = Awaited<ReturnType<Jobs['permit']>>;
type Kept = { user: Address; until: number; permit: Permit };

/** Runs the worker's jobs. The worker is several megabytes, so it starts when it is first needed. */
function startWorker() {
  const worker = new Worker(new URL('./secrets.worker.ts', import.meta.url), { type: 'module' });
  const jobs = new Map<number, { resolve(value: unknown): void; reject(error: unknown): void }>();
  let last = 0, sign: ((typedData: unknown) => Promise<Hex>) | null = null, refusal: unknown = null;
  const send = (message: ToWorker) => worker.postMessage(message);
  const failAll = (error: Error) => { jobs.forEach((j) => j.reject(error)); jobs.clear(); };
  worker.onerror = () => failAll(new Error('The encryption worker stopped.'));
  worker.onmessage = async ({ data }: MessageEvent<FromWorker>) => {
    if ('sign' in data) {
      try { send({ signed: data.sign, signature: await sign!(data.typedData) }); } catch (error) { refusal = error; send({ signed: data.sign, error: 'The permit was not signed.' }); }
      return;
    }
    const job = jobs.get(data.id)!;
    jobs.delete(data.id);
    if (!data.error) job.resolve(data.result);
    // The wallet's own error says more than the worker's, such as that somebody declined.
    else { job.reject(refusal ?? Object.assign(new Error(data.error.message), { name: data.error.name })); refusal = null; }
  };
  return {
    run: <job extends keyof Jobs>(job: job, ...args: Parameters<Jobs[job]>) => new Promise((resolve, reject) => { jobs.set(++last, { resolve, reject }); send({ id: last, job, args }); }) as ReturnType<Jobs[job]>,
    signWith(next: typeof sign) { sign = next; },
  };
}

/** The permit and its key stay in this tab. They can read balances, so closing the tab or signing out drops them. */
function keep(kept: Kept | null) { try { if (kept) sessionStorage.setItem(KEY, JSON.stringify(kept)); else sessionStorage.removeItem(KEY); } catch { /* A private window can refuse. The next visit then asks for a new signature. */ } }
function kept(user: Address): Permit | null {
  try { const k = JSON.parse(sessionStorage.getItem(KEY) ?? 'null') as Kept | null; return k && k.user === user && k.until > Date.now() ? k.permit : null; } catch { return null; }
}

export function browserSecrets(contracts: Address[]): Secrets {
  let worker: ReturnType<typeof startWorker> | null = null;
  const start = () => (worker ??= startWorker());
  /** An encrypted amount never changes, so each one is decrypted once. */
  let known = new Map<Hex, bigint>();
  let permit: { user: Address; value: Promise<Permit> } | null = null;

  const signNew = async (user: Address, wallet: () => Promise<Wallet>) => {
    const w = await wallet(), { run, signWith } = start();
    // The request names an address. The account itself has to replace it, or a key that lives in the browser is never used.
    signWith((typedData) => w.signTypedData({ ...(typedData as object), account: w.account } as never));
    const value = await run('permit', contracts, user);
    keep({ user, until: Date.now() + 23 * 3_600_000, permit: value });
    return value;
  };
  /** One signature serves every request, even when several arrive together. */
  const permitFor = (user: Address, wallet: () => Promise<Wallet>) => {
    if (permit?.user !== user) {
      const old = kept(user), mine = (permit = { user, value: old ? Promise.resolve(old) : signNew(user, wallet) });
      mine.value.catch(() => { if (permit === mine) permit = null; });
    }
    return permit!.value;
  };

  return {
    prepare() { start().run('prepare').catch(() => { /* The order itself tries again, and says so if that fails too. */ }); },
    encrypt: (values, contract, user) => start().run('encrypt', values, contract, user),
    decryptPublic: (handle) => start().run('decryptPublic', handle),
    async readable(pairs, user) { return start().run('readable', pairs, user); },
    async decrypt(pairs, user, wallet) {
      const memory = known;
      const missing = [...new Map(pairs.filter((p) => BigInt(p.handle) !== 0n && !memory.has(p.handle)).map((p) => [p.handle, p])).values()];
      if (missing.length) {
        const groups = Array.from({ length: Math.ceil(missing.length / AT_ONCE) }, (_, i) => missing.slice(i * AT_ONCE, (i + 1) * AT_ONCE));
        const read = async (group: Pair[]) => { (await start().run('decrypt', group, await permitFor(user, wallet))).forEach((value, i) => memory.set(group[i].handle, value)); };
        const reused = !!kept(user);
        try { await Promise.all(groups.map(read)); } catch (error) {
          // Zama changes its keys now and then, and then an older permit stops working.
          if (!reused || !/permit|expired|signature/i.test(`${(error as Error).name} ${(error as Error).message}`)) throw error;
          keep(null);
          permit = null;
          await Promise.all(groups.map(read));
        }
      }
      return pairs.map((p) => memory.get(p.handle) ?? 0n);
    },
    forget() { known = new Map(); permit = null; keep(null); },
  };
}
