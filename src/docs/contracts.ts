import file from '../../onchain/deployments/bscTestnet.json';
import { isDeployed, markets, type Deployment } from '../../onchain/lib/deployment.ts';

const { entries } = file as unknown as Deployment;
/** Pages that describe the app use this, so that they never call it live too early or a preview too late. */
export const deployed = isDeployed(file as unknown as Deployment);
/** Addresses come from the file that the deploy script writes, so the docs are never out of step with the chain. */
const one = (key: string) => (entries[key] ? [{ label: '', address: entries[key].address }] : []);
const each = (...kinds: string[]) => markets.flatMap(({ symbol }) => kinds.flatMap((kind) => { const entry = entries[`${symbol}.${kind}`]; return entry ? [{ label: kinds.length > 1 ? `${symbol} ${kind}` : symbol, address: entry.address }] : []; }));

/** Every contract Bourse needs. */
export type Contract = { name: string; job: string; addresses: { label: string; address: `0x${string}` }[] };
export const contracts: Contract[] = [
  { name: 'MockUSD', job: 'This is the test dollar that anyone can request.', addresses: one('MockUSD') },
  { name: 'cUSD', job: 'This wraps the test dollar into encrypted cash.', addresses: one('ConfidentialUSD') },
  { name: 'MockStock', job: 'There are four of these, one for each asset, and they copy the real tokens.', addresses: each('stock') },
  { name: 'BourseAsset', job: 'There are four of these, and they hold your encrypted shares and dividends.', addresses: each('asset') },
  { name: 'IdentityRegistry', job: 'This records which addresses have passed the identity check.', addresses: one('IdentityRegistry') },
  { name: 'PriceBoard', job: 'This holds the public price of each asset.', addresses: one('PriceBoard') },
  { name: 'OracleVenue', job: 'This trades a whole batch at the board price plus a public spread.', addresses: one('OracleVenue') },
  { name: 'BuyBatcher and SellBatcher', job: 'Each asset has one of each, and they collect orders into batches.', addresses: each('buy', 'sell') },
  { name: 'PlanVault', job: 'This keeps the encrypted budgets that plans spend from.', addresses: one('PlanVault') },
  { name: 'LimitOrders', job: 'This compares hidden limit prices with the public price, and places the orders that are ready.', addresses: one('LimitOrders') },
  { name: 'AccountHistory', job: 'This keeps the encrypted history of each account, so a new device can show it too.', addresses: one('AccountHistory') },
  { name: 'TestIssuer', job: 'This lets anyone announce a test dividend, so you can see one arrive.', addresses: one('TestIssuer') },
  { name: 'GasDrip', job: 'This gives a new investor a little tBNB for network fees.', addresses: one('GasDrip') },
];
export const scan = (address: string) => `https://testnet.bscscan.com/address/${address}`;
