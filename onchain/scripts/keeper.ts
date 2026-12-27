/**
 * One visit of the keeper. GitHub Actions runs it on a schedule with `npm run keeper`. It needs KEEPER_PRIVATE_KEY.
 * It exits with an error if anything went wrong, after trying everything else.
 */
import { readFile } from 'node:fs/promises';
import { formatEther, parseEther } from 'viem';
import { addressesOf, type Deployment } from '../lib/deployment.ts';
import { keep } from '../lib/keeper.ts';
import { fetchPrices } from '../lib/prices.ts';
import { chain, client, fhe, walletFromEnv } from '../lib/testnet.ts';

const keeper = walletFromEnv('KEEPER_PRIVATE_KEY');
const addresses = addressesOf(JSON.parse(await readFile(new URL('../deployments/bscTestnet.json', import.meta.url), 'utf8')) as Deployment);
const [prices, balance] = await Promise.all([fetchPrices(console.warn), client.getBalance({ address: keeper.account.address })]);
const report = await keep({ chain, keeper, fhe, addresses, prices, log: console.log });
if (balance < parseEther('0.001')) report.problems.push(`The keeper has only ${formatEther(balance)} tBNB left. Send some to ${keeper.account.address}.`);
console.log(`Prices updated: ${report.prices}. Plans run: ${report.plans}. Limit orders checked: ${report.limits}. Batches closed: ${report.closed}, settled: ${report.settled}.`);
for (const problem of report.problems) console.error(`Problem. ${problem}`);
process.exit(report.problems.length ? 1 : 0);
