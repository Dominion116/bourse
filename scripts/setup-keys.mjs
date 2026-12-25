/**
 * Makes the three keys that run Bourse on testnet, and sends each one straight to where it is used:
 * the keeper's to GitHub Actions, and the attester's and the gas drip's to Cloudflare Pages.
 * The keys are never shown or saved here. Only their public addresses are written to onchain/deployments/roles.json.
 * Run it with `npm run keys`. Add `-- --replace` to change the keys later, then run the deploy script again.
 * Set WRANGLER to the path of wrangler.js to use a copy that is already installed.
 */
import { spawnSync } from 'node:child_process';
import { existsSync, writeFileSync } from 'node:fs';
import { generatePrivateKey, privateKeyToAddress } from 'viem/accounts';

const FILE = 'onchain/deployments/roles.json', PROJECT = 'usebourse';
if (existsSync(FILE) && !process.argv.includes('--replace')) {
  console.error(`${FILE} already exists. Run \`npm run keys -- --replace\` to make new keys.`);
  process.exit(1);
}
const wrangler = process.env.WRANGLER ? [process.execPath, process.env.WRANGLER] : [process.platform === 'win32' ? 'npx.cmd' : 'npx', 'wrangler'];
const run = ([command, ...args], input) => {
  const { status, error, stderr } = spawnSync(command, args, { input, encoding: 'utf8', shell: command.endsWith('.cmd') });
  if (status !== 0) { console.error(`${command} ${args.join(' ')} failed. ${error?.message ?? stderr.trim().split('\n').at(-1)}`); process.exit(1); }
};

// Check both sign-ins first, so that a failure does not leave half of the keys in place.
run(['gh', 'secret', 'list']);
run([...wrangler, 'pages', 'secret', 'list', '--project-name', PROJECT]);

const keys = { keeper: generatePrivateKey(), attester: generatePrivateKey(), gas: generatePrivateKey() };
run(['gh', 'secret', 'set', 'KEEPER_PRIVATE_KEY'], keys.keeper);
run([...wrangler, 'pages', 'secret', 'put', 'ATTESTER_PRIVATE_KEY', '--project-name', PROJECT], keys.attester);
run([...wrangler, 'pages', 'secret', 'put', 'GAS_PRIVATE_KEY', '--project-name', PROJECT], keys.gas);
const roles = Object.fromEntries(Object.entries(keys).map(([role, key]) => [role, privateKeyToAddress(key)]));
writeFileSync(FILE, `${JSON.stringify(roles, null, 2)}\n`);
console.log('The keys are in place. These are their public addresses:', roles);
