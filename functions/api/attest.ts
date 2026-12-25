import { attest } from '../../onchain/lib/server.ts';
import { accountFrom, deployment, handle, type Context } from '../../server/http.ts';

/** POST /api/attest signs the statement that an address passed the identity check. */
export const onRequestPost = (context: Context) => {
  const attester = accountFrom(context.env.ATTESTER_PRIVATE_KEY), registry = deployment.entries.IdentityRegistry?.address;
  return handle(context, attester && registry, (input) => attest(input, { attester: attester!, registry, chainId: deployment.chainId }));
};
