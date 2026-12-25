/// <reference types="vite/client" />
interface ImportMetaEnv {
  /** Turns email sign-in on. It is public. */
  readonly VITE_PRIVY_APP_ID?: string;
  /** A node on this machine, and the addresses on it. Only for tests. */
  readonly VITE_LOCAL_CHAIN?: string;
  readonly VITE_LOCAL_DEPLOYMENT?: string;
}
