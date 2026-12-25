import { giveGas } from '../../onchain/lib/server.ts';
import { accountFrom, connect, deployment, handle, type Context } from '../../server/http.ts';

/** POST /api/gas sends an address a little tBNB for network fees. */
export const onRequestPost = (context: Context) => {
  const account = accountFrom(context.env.GAS_PRIVATE_KEY), drip = deployment.entries.GasDrip?.address;
  return handle(context, account && drip, (input) => {
    const { chain, walletFor } = connect(context.env);
    return giveGas(input, { chain, operator: walletFor(account!), drip });
  });
};
