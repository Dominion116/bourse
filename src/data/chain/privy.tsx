/** Email sign-in. Privy only comes as React components, so this runs one out of sight and turns it into plain functions. */
import { PrivyProvider, useCreateWallet, useLoginWithEmail, usePrivy, useWallets, type ConnectedWallet } from '@privy-io/react-auth';
import { useEffect } from 'react';
import { createRoot } from 'react-dom/client';
import type { EIP1193Provider } from 'viem';
import { DataError } from '../types';
import { network } from './network';

export type Email = {
  sendCode(email: string): Promise<void>;
  /** Signs in and returns the address of the person's wallet, which is made on their first visit. */
  confirmCode(code: string): Promise<string>;
  has(address: string): Promise<boolean>;
  provider(address: string): Promise<EIP1193Provider>;
  signOut(): Promise<void>;
};
type State = { ready: boolean; signedIn: boolean; walletsReady: boolean; wallets: ConnectedWallet[] } & Pick<ReturnType<typeof useLoginWithEmail>, 'sendCode' | 'loginWithCode'> & { create: ReturnType<typeof useCreateWallet>['createWallet']; logout(): Promise<void> };

let state: State | null = null;
const waiting = new Set<() => void>();

function Bridge() {
  const { ready, authenticated, logout } = usePrivy();
  const { wallets, ready: walletsReady } = useWallets();
  const { sendCode, loginWithCode } = useLoginWithEmail();
  const { createWallet } = useCreateWallet();
  useEffect(() => {
    state = { ready, signedIn: authenticated, wallets, walletsReady, sendCode, loginWithCode, create: createWallet, logout };
    waiting.forEach((check) => check());
  });
  return null;
}

/** Waits until Privy reaches a state, or gives up after a while. */
function when(ready: (s: State) => boolean, ms = 30_000): Promise<State> {
  return new Promise((resolve, reject) => {
    const check = () => { if (state && ready(state)) { done(); resolve(state); } };
    const timer = setTimeout(() => { done(); reject(new DataError('The sign-in service did not answer. Check your connection, then try again.')); }, ms);
    const done = () => { clearTimeout(timer); waiting.delete(check); };
    waiting.add(check);
    check();
  });
}
const own = (s: State) => s.wallets.find((w) => w.walletClientType === 'privy');

export async function startPrivy(appId: string): Promise<Email> {
  const root = document.body.appendChild(document.createElement('div'));
  createRoot(root).render(
    <PrivyProvider appId={appId} config={{ loginMethods: ['email'], defaultChain: network, supportedChains: [network], embeddedWallets: { ethereum: { createOnLogin: 'off' }, showWalletUIs: false } }}><Bridge /></PrivyProvider>,
  );
  await when((s) => s.ready);
  return {
    async sendCode(email) {
      const now = await when((s) => s.ready);
      if (now.signedIn) { await now.logout(); await when((s) => !s.signedIn); }
      await state!.sendCode({ email });
    },
    async confirmCode(code) {
      await state!.loginWithCode({ code });
      const now = await when((s) => s.signedIn && s.walletsReady);
      // It refuses if there is a wallet already, and then that wallet is the one to wait for.
      if (!own(now)) await now.create().catch(() => {});
      return own(await when((s) => !!own(s)))!.address;
    },
    async has(address) {
      const now = await when((s) => s.ready);
      if (!now.signedIn) return false;
      return own(await when((s) => !!own(s)))!.address.toLowerCase() === address.toLowerCase();
    },
    async provider(address) {
      const wallet = own(await when((s) => !!own(s)))!;
      if (wallet.address.toLowerCase() !== address.toLowerCase()) throw new DataError('You are signed in with a different email now, so please sign in again.');
      return (await wallet.getEthereumProvider()) as EIP1193Provider;
    },
    async signOut() { if (state?.signedIn) await state.logout(); },
  };
}
