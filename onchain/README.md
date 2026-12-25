# Bourse contracts

These are the contracts behind Bourse: test money, encrypted cash, encrypted shares, the identity registry, and the venue that batches trade at. They run on BNB Chain with Zama's FHEVM. The batchers, dividends and plans come next.

| Contract | What it does |
|---|---|
| `assets/MockUSD` | The test dollar. The faucet gives up to $1,000 per request and $10,000 per day. `faucetAndCall` adds encrypted money in one transaction. |
| `assets/ConfidentialUSD` | Encrypted cash (cUSD). Anyone can hold it, and a holder can name an accountant who may read it. |
| `assets/MockStock` | A stand-in for a tokenized stock or fund. Only the venue can create or destroy it. |
| `assets/BourseAsset` | Encrypted shares. Only verified addresses can send or receive them, and a holder can name an accountant. |
| `identity/IdentityRegistry` | Records who has passed the identity check, from a statement the attester signs. |
| `venue/PriceBoard` | Public prices. The keeper updates stocks, and the fund's price rises by itself each day. |
| `venue/OracleVenue` | Trades test dollars for stock at the board price plus a public spread. |
| `checks/` | Test-only contracts that measure costs. They are never deployed for users, except `FHECounter`, which proves that a chain works. |

## Run it

The repository opens in a GitHub Codespace with everything installed.

```sh
cd onchain
npm ci
npm run compile       # also generates the types that the type-check needs
npm test              # prints the HCU of each step
npm run coverage
npm run typecheck
npm run check:relayer # BSC testnet without a funded key: encryption, a permit and deployment costs
npm run check:testnet # BSC testnet with DEPLOYER_PRIVATE_KEY: deploy, encrypt, add and decrypt
```

Never put a key in a file. In a Codespace, add `DEPLOYER_PRIVATE_KEY` as a Codespaces secret. `BSC_TESTNET_RPC_URL` and `SEPOLIA_RPC_URL` are optional.

## What the encrypted steps cost

Zama limits one transaction to 20M HCU in total and 5M in sequence (depth). Tests fail if a step passes 80% of either. These figures come from the local mock.

| Step | Total | Depth |
|---|---|---|
| Transfer | 0.59M (2.9%) | 0.37M (7.4%) |
| Transfer that settles dividends for both sides | 4.75M (23.8%) | 2.08M (41.7%) |
| Join a batch | 2.13M (10.6%) | 1.15M (23.0%) |
| Dispatch a batch | 0.59M (2.9%) | 0.37M (7.4%) |
| Settle a batch | 0.22M (1.1%) | 0.22M (4.3%) |
| Claim from a batch | 2.68M (13.4%) | 2.30M (46.0%) |

## Good to know

- **OpenZeppelin:** its confidential contracts 0.5.3 ask for `@fhevm/solidity` 0.11.1, which does not support BNB Chain. An `overrides` entry in `package.json` moves them to 0.14.9.
- **Ethereum connection:** Zama publishes its encryption key on Ethereum only. On BNB Chain, the SDK needs an Ethereum connection too (Sepolia for testnet) to verify that key.
- **Hardhat plugin:** version 0.14.2 encrypts and decrypts on development networks only, so the testnet scripts use Zama's SDK directly.
- **Expired identity checks:** a holder whose check has expired can't move shares, not even to sell them, until they renew it.
