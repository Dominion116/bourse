/** Every contract Bourse needs. Fill in the address when it is deployed, and the docs link to it on BscScan. */
export type Contract = { name: string; job: string; address?: `0x${string}` };
export const contracts: Contract[] = [
  { name: 'MockUSD', job: 'This is the test dollar that anyone can request.' },
  { name: 'cUSD', job: 'This wraps the test dollar into encrypted cash.' },
  { name: 'MockStock', job: 'There are four of these, one for each asset, and they copy the real tokens.' },
  { name: 'BourseAsset', job: 'There are four of these, and they hold your encrypted shares and dividends.' },
  { name: 'IdentityRegistry', job: 'This records which addresses have passed the identity check.' },
  { name: 'PriceBoard', job: 'This holds the public price of each asset.' },
  { name: 'OracleVenue', job: 'This trades a whole batch at the board price plus a public spread.' },
  { name: 'BuyBatcher and SellBatcher', job: 'Each asset has one of each, and they collect orders into batches.' },
  { name: 'PlanVault', job: 'This keeps the encrypted budgets that plans spend from.' },
];
export const scan = (address: string) => `https://testnet.bscscan.com/address/${address}`;
