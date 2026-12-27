// Writes the contracts table in README.md from the file that the deploy script saves. Run it with `npm run readme`.
import { readFileSync, writeFileSync } from 'node:fs';
import { isDeployed, markets } from '../onchain/lib/deployment.ts';

const at = (path) => new URL(`../${path}`, import.meta.url);
const deployment = JSON.parse(readFileSync(at('onchain/deployments/bscTestnet.json'), 'utf8')), { entries } = deployment;
const link = (key) => { const { address } = entries[key]; return `[\`${address.slice(0, 6)}…${address.slice(-4)}\`](https://testnet.bscscan.com/address/${address})`; };

const single = [
  ['MockUSD', 'The test dollar'], ['ConfidentialUSD', 'Encrypted cash (cUSD)'], ['IdentityRegistry', 'Who has passed the identity check'], ['PriceBoard', 'Public prices'], ['OracleVenue', 'Trades a whole batch'],
  ['PlanVault', 'Encrypted budgets of plans'], ['LimitOrders', 'Orders that wait for a hidden price'], ['AccountHistory', 'The encrypted history of each account'], ['TestIssuer', 'Announces test dividends'], ['GasDrip', 'tBNB for network fees'],
];
const table = !isDeployed(deployment) ? 'The contracts are not deployed yet. This table fills in when they are.' : [
  '| Contract | What it does | Address |', '|---|---|---|', ...single.map(([key, job]) => `| ${key} | ${job} | ${link(key)} |`), '',
  '| Asset | Encrypted shares | Buy batches | Sell batches | Test stock |', '|---|---|---|---|---|', ...markets.map(({ symbol }) => `| ${symbol} | ${['asset', 'buy', 'sell', 'stock'].map((k) => link(`${symbol}.${k}`)).join(' | ')} |`),
].join('\n');

const text = readFileSync(at('README.md'), 'utf8'), next = text.replace(/(<!-- contracts:start -->)[\s\S]*?(<!-- contracts:end -->)/, (_, a, b) => `${a}\n${table}\n${b}`);
writeFileSync(at('README.md'), next);
console.log(next === text ? 'README.md already has these addresses.' : 'README.md has the current addresses.');
