# Bourse contracts

These are the contracts behind Bourse. They run on BNB Chain with Zama's FHEVM.

| Contract | What it does |
|---|---|
| `assets/MockUSD` | The test dollar. The faucet gives up to $1,000 per request and $10,000 per day. `faucetAndCall` adds encrypted money in one transaction. |
| `assets/ConfidentialUSD` | Encrypted cash (cUSD). Anyone can hold it, and a holder can name an accountant who may read it. |
| `assets/MockStock` | A stand-in for a tokenized stock or fund. Only the venue can create or destroy it. |
| `assets/BourseAsset` | Encrypted shares, and the dividends they earn. Only verified addresses can send or receive shares, and a holder can name an accountant. |
| `identity/IdentityRegistry` | Records who has passed the identity check, from a statement the attester signs. |
| `venue/PriceBoard` | Public prices. The keeper updates stocks, and the fund's price rises by itself each day. |
| `venue/OracleVenue` | Trades test dollars for stock at the board price plus a public spread. |
| `trading/BuyBatcher`, `trading/SellBatcher` | Collect encrypted orders for one asset and trade them together, so that only the total is public. |
| `trading/PlanVault` | Holds the encrypted budgets of plans, and places their orders on schedule. |
| `trading/LimitOrders` | Keeps orders that wait for an encrypted price. Each check joins a batch with the order or with an encrypted zero. |
| `access/AccountHistory` | The encrypted history of each account: money added, orders, claims, plans and dividends. The app reads it instead of events. |
| `access/TestIssuer` | Owns the four assets on testnet. Anyone can announce a set dividend, once every five minutes per asset. |
| `access/GasDrip` | Gives a new investor a little tBNB, once a day at most. |
| `checks/FHECounter` | A small counter that proves encryption works on a chain. |

## Run it

The repository opens in a GitHub Codespace with everything installed.

```sh
cd onchain
npm ci
npm run compile       # also generates the types that the type-check needs
npm test              # prints the HCU of each step, and runs the app's data layer against the contracts
npm run coverage
npm run typecheck
npm run check:relayer # BSC testnet without a funded key: encryption, a permit and deployment costs
npm run check:testnet # BSC testnet with DEPLOYER_PRIVATE_KEY: deploy, encrypt, add and decrypt
```

## Deploy it

1. **Keys:** in the main folder, run `npm run keys`. It makes the keeper, attester and gas keys, and sends them straight to GitHub and Cloudflare. Only their public addresses are saved, in `deployments/roles.json`.
2. **Deployer:** fund a new wallet with about 0.05 tBNB, and set its key as `DEPLOYER_PRIVATE_KEY`.
3. **Contracts:** run `npm run deploy` here. If it stops halfway, run it again and it carries on. It writes every address to `deployments/bscTestnet.json`, which the website, the docs and the keeper read.
4. **Source code:** run `npm run verify`. Sourcify needs no key, and `ETHERSCAN_API_KEY` adds BscScan.
5. **Website:** in the main folder, run `npm run readme` to put the addresses in the main README. Commit it with the two files in `deployments/`, then deploy the site again so that its server functions have the addresses.
6. **Check:** run `npm run round`. Three new investors go through every flow.
7. **Keeper:** set the GitHub Actions variable `KEEPER_ENABLED` to `true`. Each visit updates prices, runs plans that are due, checks limit orders and settles batches. A run visits every five minutes for five and a half hours, and then starts the next run. `npm run keeper` does one visit by hand.

After changing a contract, run `npm run abis` to update `abi.ts`.

Never put a key in a file. In a Codespace, add `DEPLOYER_PRIVATE_KEY` as a Codespaces secret. `BSC_TESTNET_RPC_URL` and `SEPOLIA_RPC_URL` are optional.

## What the encrypted steps cost

Zama limits one transaction to 20M HCU in total and 5M in sequence (depth). Tests fail if a step passes 80% of either. These figures come from the local mock.

| Step | Total | Depth |
|---|---|---|
| Transfer | 0.59M (2.9%) | 0.37M (7.4%) |
| Transfer after a dividend | 4.75M (23.8%) | 2.08M (41.7%) |
| Join a buy batch | 2.13M (10.6%) | 1.15M (23.0%) |
| Join a sell batch after a dividend | 4.21M (21.1%) | 2.08M (41.7%) |
| Close a batch | 0.59M (2.9%) | 0.37M (7.4%) |
| Trade or cancel a batch | 0.59M (2.9%) | 0.53M (10.6%) |
| Claim shares or cash | 2.68M (13.4%) | 2.30M (46.0%) |
| Claim shares after a dividend | 6.85M (34.2%) | 2.30M (46.0%) |
| Claim a dividend | 2.83M (14.2%) | 2.45M (49.0%) |
| Take back a deposit | 0.91M (4.6%) | 0.37M (7.4%) |
| Create, top up or end a plan | 0.75M (3.7%) | 0.37M (7.4%) |
| Run a plan | 2.51M (12.5%) | 1.53M (30.7%) |
| Create a limit order | 0 | 0 |
| Check a limit order to buy | 2.46M (12.3%) | 1.49M (29.7%) |
| Check a limit order to sell after a dividend | 4.55M (22.7%) | 2.08M (41.7%) |

## How an order works

1. **Join:** the investor sends encrypted cash (or shares) to a batcher with `confidentialTransferAndCall`. The first order opens a 3-minute window.
2. **Close:** once three investors have joined or the window has ended, anyone can call `dispatchBatch`. The batch's total can then be decrypted by anyone.
3. **Trade:** anyone can pass that total and Zama's proof to `dispatchBatchCallback`. The batch trades at the venue in one go.
4. **Claim:** `claim` sends each investor their encrypted part. Anyone can call it, and it always pays the investor.

If a closed batch can't trade within an hour, it is canceled and `quit` returns each deposit.

## Good to know

- **OpenZeppelin:** its confidential contracts 0.5.3 ask for `@fhevm/solidity` 0.11.1, which does not support BNB Chain. An `overrides` entry in `package.json` moves them to 0.14.9.
- **Ethereum connection:** Zama publishes its encryption key on Ethereum only. On BNB Chain, the SDK needs an Ethereum connection too (Sepolia for testnet) to verify that key.
- **Hardhat plugin:** version 0.14.2 encrypts and decrypts on development networks only, so the testnet scripts use Zama's SDK directly.
- **History:** public BSC testnet nodes only serve about a day of events, so the contracts write each account's history to `AccountHistory`. Amounts stay encrypted there. An accountant can read the claims, dividends and plan money that are written while the account is shared with them. The size of an order reaches them through the transfer itself, not through this contract.
- **Small batches:** a lone investor's order is public once it settles, because it is the whole total. The three-investor rule only shortens the wait. An order can be for zero, so three investors don't prove that an amount is hidden.
- **Limit orders:** the money stays with the investor, who makes `LimitOrders` an operator. A check calls `confidentialTransferFromAndCall`, so the batcher sees the investor as the sender and needs no special rule. Only the keeper and the investor can check an order, because repeated checks of a lone order would reveal its limit. The keeper also sets the prices on testnet, so it has to be trusted not to probe orders that way.
- **Dividends and orders:** a buyer earns dividends from the moment their batch settles, even before they claim. A seller stops earning when their order joins a batch.
- **Expired identity checks:** a holder whose check has expired can't move shares, not even to sell them, until they renew it.
