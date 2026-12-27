import { createPublicClient, fallback, http } from 'viem';
import { bscTestnet } from 'viem/chains';

/** Public nodes that a browser may use. The second one answers when the first one can't, but not when the first refuses a transaction. */
const NODES = ['https://bsc-testnet.bnbchain.org', 'https://bsc-testnet-rpc.publicnode.com'];
export const SEPOLIA_NODE = 'https://ethereum-sepolia-rpc.publicnode.com';
export const SCAN = 'https://testnet.bscscan.com';

/** Set only while the app is tested against a chain on this machine. */
export const LOCAL: string | undefined = import.meta.env.VITE_LOCAL_CHAIN;
const nodes = LOCAL ? [LOCAL] : NODES;

export const network = LOCAL
  ? { ...bscTestnet, id: 31337 as number, name: 'Local', contracts: undefined, rpcUrls: { default: { http: nodes } } }
  : { ...bscTestnet, id: bscTestnet.id as number, rpcUrls: { default: { http: nodes } } };
export const transport = () => fallback(nodes.map((url) => http(url, { batch: { batchSize: 50, wait: 8 }, retryCount: 2, timeout: 15_000 })));
export const connect = () => createPublicClient({ chain: network, transport: transport(), pollingInterval: 1000, ...(!LOCAL && { batch: { multicall: { wait: 8 } } }) });
