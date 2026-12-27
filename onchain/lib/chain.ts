/** What every script needs to talk to a chain, whether it is BSC testnet or the local mock. */
import type { Abi, Address, ContractFunctionName, ContractFunctionParameters, Hex, PublicClient, TransactionReceipt, WalletClient } from 'viem';

export type Wallet = WalletClient & { account: NonNullable<WalletClient['account']> };
export type Chain = {
  client: PublicClient;
  /** Public nodes can lag behind each other, so testnet waits for a second block before it reads again. */
  confirmations: number;
};

/** Encryption and decryption. The testnet version uses Zama's relayer, and the tests use the mock. */
export type Fhe = {
  /** Encrypts 64-bit amounts under one proof. Only `contract` can use them, and only when `user` sends them. */
  encrypt(values: bigint[], contract: Address, user: Address): Promise<{ handles: Hex[]; proof: Hex }>;
  decrypt(handle: Hex, contract: Address, user: Wallet): Promise<bigint>;
  /** Decrypts a value that a contract made public, with the proof that the contract checks. */
  decryptPublic(handle: Hex): Promise<{ value: bigint; proof: Hex }>;
};

type Mutability = 'nonpayable' | 'payable';

/**
 * Checks a transaction by simulating it, sends it, and waits until it is in a block. A refusal throws the contract's own
 * error. `onSent` runs once the wallet has sent it.
 */
export async function send<const abi extends Abi, name extends ContractFunctionName<abi, Mutability>>(
  { client, confirmations }: Chain, wallet: Wallet, call: ContractFunctionParameters<abi, Mutability, name> & { value?: bigint }, onSent?: () => void,
): Promise<TransactionReceipt> {
  const checked = { ...call, account: wallet.account } as never;
  const [{ request }, gas] = await Promise.all([client.simulateContract(checked), client.estimateContractGas(checked)]);
  // An encrypted step costs a little more when others share its block, so an exact limit can run out.
  const hash = await wallet.writeContract({ ...(request as object), gas: (gas * 13n) / 10n } as never);
  onSent?.();
  return settled({ client, confirmations }, hash);
}

export async function sendValue(chain: Chain, wallet: Wallet, to: Address, value: bigint) {
  return settled(chain, await wallet.sendTransaction({ account: wallet.account, chain: wallet.chain ?? null, to, value }));
}

export async function settled({ client, confirmations }: Chain, hash: Hex) {
  const receipt = await client.waitForTransactionReceipt({ hash, confirmations });
  if (receipt.status !== 'success') throw new Error(`Transaction ${hash} failed.`);
  return receipt;
}

/** The shortest useful description of an error, such as "NotVerified" or "StalePrice". */
export function reasonOf(error: unknown): string {
  for (let e = error as { data?: { errorName?: string }; cause?: unknown } | undefined; e; e = e.cause as typeof e) if (e.data?.errorName) return e.data.errorName;
  return (error as { shortMessage?: string }).shortMessage ?? (error instanceof Error ? error.message : String(error));
}
