import { createWalletClient, custom, getAddress, numberToHex, type Address, type EIP1193Provider } from 'viem';
import type { Wallet } from '../../../onchain/lib/chain.ts';
import { DataError, type Session } from '../types';
import type { Signer, Wallets } from './data';
import { SCAN, network } from './network';
import type { Email } from './privy';

const PRIVY_APP_ID: string | undefined = import.meta.env.VITE_PRIVY_APP_ID;

const chainId = numberToHex(network.id);
/** Moves a wallet to BSC testnet, and adds the network if the wallet has never seen it. */
async function useOurNetwork(provider: EIP1193Provider) {
  if ((await provider.request({ method: 'eth_chainId' })).toLowerCase() === chainId) return;
  try { await provider.request({ method: 'wallet_switchEthereumChain', params: [{ chainId }] }); } catch (error) {
    if ((error as { code?: number }).code === 4001) throw error;
    await provider.request({ method: 'wallet_addEthereumChain', params: [{ chainId, chainName: network.name, nativeCurrency: network.nativeCurrency, rpcUrls: [...network.rpcUrls.default.http], blockExplorerUrls: [SCAN] }] });
  }
}
function signerFrom(session: Session, provider: () => Promise<EIP1193Provider>): Signer {
  return {
    session,
    async wallet() {
      const p = await provider();
      await useOurNetwork(p);
      return createWalletClient({ account: getAddress(session.address), chain: network, transport: custom(p) }) as Wallet;
    },
  };
}

type Injected = EIP1193Provider & { on?(event: 'accountsChanged', run: (accounts: Address[]) => void): void };
const injected = () => (window as { ethereum?: Injected }).ethereum;

/** An email address, which Privy turns into a wallet, or a wallet that the browser already has. */
export function browserWallets(): Wallets {
  let leave = () => {}, current = '';
  let privy: Promise<Email> | null = null;
  /** Privy is large, so it is only downloaded by people who sign in with an email. */
  const email = () => {
    privy ??= import('./privy').then((m) => m.startPrivy(PRIVY_APP_ID!));
    privy.catch(() => { privy = null; });
    return privy;
  };
  const byEmail = (address: string, who: string | undefined, link: Email) => signerFrom({ address, method: 'email', email: who }, () => link.provider(address));
  const byWallet = (address: Address, wallet: Injected) => {
    if (!current) wallet.on?.('accountsChanged', ([next]) => { if (current && next?.toLowerCase() !== current.toLowerCase()) { current = ''; leave(); } });
    current = address;
    return signerFrom({ address, method: 'wallet' }, async () => wallet);
  };

  return {
    email: !!PRIVY_APP_ID,
    async sendCode(address) { await (await email()).sendCode(address); },
    async confirmCode(address, code) { const link = await email(); return byEmail(await link.confirmCode(code), address, link); },
    async connect() {
      const wallet = injected();
      if (!wallet) throw new DataError('We did not find a wallet in this browser. Install one, or open this page in the browser of your wallet app.');
      const [address] = await wallet.request({ method: 'eth_requestAccounts' });
      if (!address) throw new DataError('Your wallet did not share an address. Unlock it, then try again.');
      await useOurNetwork(wallet);
      return byWallet(address, wallet);
    },
    async resume(session) {
      if (session.method === 'email') {
        if (!PRIVY_APP_ID) return null;
        const link = await email();
        return (await link.has(session.address)) ? byEmail(session.address, session.email, link) : null;
      }
      const wallet = injected();
      const accounts = wallet ? await wallet.request({ method: 'eth_accounts' }).then((a) => (a.length ? a : wallet.request({ method: 'eth_requestAccounts' }))) : [];
      return wallet && accounts.some((a) => a.toLowerCase() === session.address.toLowerCase()) ? byWallet(getAddress(session.address), wallet) : null;
    },
    async signOut() { current = ''; if (privy) await (await privy).signOut(); },
    onLeave(run) { leave = run; },
  };
}
