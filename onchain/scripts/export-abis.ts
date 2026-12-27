/**
 * Writes abi.ts, so that the app, the keeper and the server functions don't need Hardhat. Run it with `npm run abis`
 * after a contract changes. Each ABI also lists the errors of every other contract, because a call to one contract can
 * be refused by another, such as cash being sent to a batcher.
 */
import { readFile, writeFile } from 'node:fs/promises';
import hre from 'hardhat';
import { toFunctionSignature, type AbiFunction } from 'viem';

const names = ['MockUSD', 'ConfidentialUSD', 'MockStock', 'BourseAsset', 'IdentityRegistry', 'PriceBoard', 'OracleVenue', 'BuyBatcher', 'SellBatcher', 'PlanVault', 'LimitOrders', 'GasDrip', 'AccountHistory', 'TestIssuer'];
type Item = { type: string; name?: string; inputs?: unknown[]; internalType?: string };
/** Drops the compiler's internal type names, which nothing uses. */
const plain = (value: unknown): unknown => Array.isArray(value) ? value.map(plain) : value && typeof value === 'object' ? Object.fromEntries(Object.entries(value).filter(([k]) => k !== 'internalType').map(([k, v]) => [k, plain(v)])) : value;

const abis = await Promise.all(names.map(async (name) => plain((await hre.artifacts.readArtifact(name)).abi) as Item[]));
const signature = (e: Item) => toFunctionSignature({ ...e, type: 'function', outputs: [], stateMutability: 'view' } as unknown as AbiFunction);
const errors = new Map(abis.flat().filter((i) => i.type === 'error').map((e) => [signature(e), e]));
const text = `/* Written by \`npm run abis\`. Do not edit it by hand. */
const errors = [
${[...errors.values()].map((x) => `  ${JSON.stringify(x)},`).join('\n')}
] as const;

export const abis = {
${names.map((name, i) => `  ${name}: [\n${abis[i].filter((x) => x.type !== 'error').map((x) => `    ${JSON.stringify(x)},`).join('\n')}\n    ...errors,\n  ],`).join('\n')}
} as const;
`;
if (process.env.CHECK) {
  if ((await readFile('abi.ts', 'utf8')).replace(/\r\n/g, '\n') !== text) throw new Error('abi.ts is out of date. Run `npm run abis`.');
  console.log('abi.ts is up to date.');
} else { await writeFile('abi.ts', text); console.log(`Wrote abi.ts with ${names.length} contracts.`); }
