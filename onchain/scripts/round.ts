/**
 * Runs every flow once on BSC testnet with three new investors. Run it with `npm run round`.
 * It needs DEPLOYER_PRIVATE_KEY, which pays for gas and declares the dividend. Identity statements come from the website,
 * so this also tests the server. Set SITE_URL to use another address.
 */
import { readFile } from 'node:fs/promises';
import { parseEther, type Address, type Hex } from 'viem';
import { generatePrivateKey } from 'viem/accounts';
import { sendValue } from '../lib/chain.ts';
import { addressesOf, type Deployment } from '../lib/deployment.ts';
import { runRound } from '../lib/round.ts';
import { chain, fhe, walletFor, walletFromEnv } from '../lib/testnet.ts';

const site = process.env.SITE_URL ?? 'https://usebourse.pages.dev';
const post = async (path: string, body: object) => {
  const response = await fetch(`${site}${path}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
  const answer = await response.json() as Record<string, string>;
  if (!response.ok) throw new Error(`${path}: ${answer.error}`);
  return answer;
};
const owner = walletFromEnv('DEPLOYER_PRIVATE_KEY');
const addresses = addressesOf(JSON.parse(await readFile('deployments/bscTestnet.json', 'utf8')) as Deployment);
const [a, b, c, accountant] = Array.from({ length: 4 }, () => walletFor(generatePrivateKey()));

console.log('The first investor asks the website for tBNB, and the deployer pays for the others.');
await post('/api/gas', { address: a.account.address });
for (const w of [a, b, c]) await sendValue(chain, owner, w.account.address, parseEther('0.002'));
await runRound({
  chain, fhe, addresses, owner, accountant, investors: [a, b, c], symbol: 'AAPLon', log: console.log,
  attest: async (address: Address) => { const { expiry, signature } = await post('/api/attest', { address, country: 'NG', birthDate: '1990-01-01' }); return { expiry: BigInt(expiry), signature: signature as Hex }; },
});
process.exit(0);
