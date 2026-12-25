/**
 * Deploys Bourse to BSC testnet, or finishes a deployment that stopped halfway. Run it with `npm run deploy`.
 * It needs DEPLOYER_PRIVATE_KEY, and deployments/roles.json from `npm run keys` in the main folder.
 * To start again from nothing, empty `entries` in deployments/bscTestnet.json.
 */
import { readFile, writeFile } from 'node:fs/promises';
import hre from 'hardhat';
import { formatEther, parseEther, type Abi, type Hex } from 'viem';
import { deployBourse, type Roles } from '../lib/deploy.ts';
import type { Deployment } from '../lib/deployment.ts';
import { fetchPrices } from '../lib/prices.ts';
import { chain, client, walletFromEnv } from '../lib/testnet.ts';

const FILE = 'deployments/bscTestnet.json';
const owner = walletFromEnv('DEPLOYER_PRIVATE_KEY');
const roles = JSON.parse(await readFile('deployments/roles.json', 'utf8').catch(() => { throw new Error('There is no deployments/roles.json. Run `npm run keys` in the main folder first.'); })) as Roles;
const deployment = JSON.parse(await readFile(FILE, 'utf8')) as Deployment;
const balance = await client.getBalance({ address: owner.account.address });
console.log(`Deployer ${owner.account.address} has ${formatEther(balance)} tBNB.`);
if (balance < parseEther('0.03') && !Object.keys(deployment.entries).length) throw new Error('A new deployment needs at least 0.03 tBNB.');

await deployBourse({
  chain, owner, roles, deployment, prices: await fetchPrices(console.warn),
  artifact: async (name) => { const { abi, bytecode } = await hre.artifacts.readArtifact(name); return { abi: abi as Abi, bytecode: bytecode as Hex }; },
  save: (d) => writeFile(FILE, `${JSON.stringify(d, null, 2)}\n`),
  log: console.log,
  funding: { drip: parseEther('0.01'), keeper: parseEther('0.005'), gas: parseEther('0.002') },
});
console.log(`Everything is deployed and connected. ${formatEther(await client.getBalance({ address: owner.account.address }))} tBNB is left.`);
process.exit(0);
