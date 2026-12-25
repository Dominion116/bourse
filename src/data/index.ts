import file from '../../onchain/deployments/bscTestnet.json';
import { isDeployed, type Deployment } from '../../onchain/lib/deployment.ts';
import type { BourseData } from './types';

/**
 * The app uses BNB Chain once the contracts are deployed, and example data until then.
 * Adding ?preview to the address always shows the example data.
 */
const live = import.meta.env.VITE_LOCAL_CHAIN ? true : isDeployed(file as unknown as Deployment);
const wantsPreview = new URLSearchParams(location.search).has('preview');

/** Each version is its own file, so nobody downloads the one they are not using. */
export const data: BourseData = live && !wantsPreview ? (await import('./chain')).createChain() : (await import('./preview')).createPreview();
