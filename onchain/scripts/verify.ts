/**
 * Publishes the source code of every deployed contract. Run it with `npm run verify`.
 * Sourcify needs no key. BscScan is used too when ETHERSCAN_API_KEY is set.
 */
import { readFile } from 'node:fs/promises';
import { verifyContract } from '@nomicfoundation/hardhat-verify/verify';
import hre from 'hardhat';
import type { Deployment } from '../lib/deployment.ts';

const { entries } = JSON.parse(await readFile('deployments/bscTestnet.json', 'utf8')) as Deployment;
const providers = ['sourcify', ...(process.env.ETHERSCAN_API_KEY ? ['etherscan'] : [])] as ('sourcify' | 'etherscan')[];
let failed = 0;
for (const [key, { contract, address, args }] of Object.entries(entries)) for (const provider of providers) {
  try { await verifyContract({ address, constructorArgs: args, provider }, hre); console.log(`${key}: verified on ${provider}`); }
  catch (error) { failed++; console.error(`${key} (${contract}): ${provider} refused it. ${(error as Error).message.split('\n')[0]}`); }
}
process.exit(failed ? 1 : 0);
