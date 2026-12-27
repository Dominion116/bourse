import file from '../../../onchain/deployments/bscTestnet.json';
import type { Chain } from '../../../onchain/lib/chain.ts';
import { addressesOf, type Deployment } from '../../../onchain/lib/deployment.ts';
import { ChainData } from './data';
import { LOCAL, SCAN, connect } from './network';
import { browserSecrets } from './secrets';
import { website } from './server';
import { browserWallets } from './wallets';

const KEY = 'bourse-account';

export function createChain(): ChainData {
  const addresses = addressesOf((LOCAL ? JSON.parse(import.meta.env.VITE_LOCAL_DEPLOYMENT!) : file) as Deployment);
  const { cash, vault, limits, history, markets } = addresses;
  return new ChainData({
    // Public nodes can lag behind each other, so a second block has to follow before the app reads again.
    chain: { client: connect() as unknown as Chain['client'], confirmations: LOCAL ? 1 : 2 },
    addresses, server: website, wallets: browserWallets(), scan: SCAN,
    // Every amount an investor or an accountant can read belongs to one of these.
    secrets: browserSecrets([cash, vault, limits, history, ...markets.map((m) => m.asset)]),
    storage: { read: () => { try { return localStorage.getItem(KEY); } catch { return null; } }, write: (text) => { try { localStorage.setItem(KEY, text); } catch { /* The account then lasts until the tab closes. */ } } },
  });
}
