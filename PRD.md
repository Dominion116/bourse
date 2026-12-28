# Bourse: product requirements

**Bourse** is an investing app for tokenized US stocks and a T-bill fund on BNB Chain. Nobody but the investor, and anyone they choose to share with, can see what they own or how much they trade. Positions, trade sizes, dividends and recurring plans stay encrypted with Zama's FHEVM. Prices and the rules are public.

- **Hackathon:** BNB Privacy Hackathon (HackQuest), Zama track: "Zama Developer Program Season 6: Build on BNB Chain".
- **Deadline:** **15 January 2027, 23:59 UTC**. Target finishing on 14 January.
- **What to submit:**
  - contracts deployed on BSC testnet (chain 97)
  - a live web demo
  - the code (contracts and frontend)
  - documentation
  - a video of 3 minutes or less
  - an X thread or article tagging @zama and @BNBCHAIN with #ZamaDeveloperProgram
  - HackQuest's four links: code, app, X post, video
- **Prizes:** 10,000 cUSDT, split 3,500 / 2,500 / 2,000 / 1,000 / 1,000. A separate 10,000 cUSDT pool goes to winners who entered an earlier Zama season. We entered Season 5, so Bourse is built and submitted from the same GitHub account.

---

## 1. Problem and pitch

Tokenized US stocks and T-bill funds already trade on BNB Chain (Ondo Global Markets, xStocks, and the bStocks BNB names). They are a way in for retail investors in Africa and Asia who want US stocks and Treasuries but cannot open a US brokerage account.

The problem is that every purchase from a wallet is public. Anyone can see the whole portfolio and every trade on BscScan. In emerging markets, visible wealth draws fraud, extortion and targeted scams. So the people who would gain most from tokenized stocks have the best reason not to hold them onchain.

Bourse keeps the convenience of buying from a wallet and removes the exposure:
- buy and sell stocks and a T-bill fund, with every individual trade size encrypted
- a portfolio that BscScan can't piece together
- dividends paid into encrypted balances
- recurring investment plans with encrypted amounts and budgets
- statements to share with an accountant, by the investor's choice and nobody else's

**Why it fits the judging:**
- **Use case:** "Confidential tokenized stocks and RWAs" is first on Zama's Season 6 list of suggested ideas. Zama already runs Ondo-stock vaults on Ethereum.
- **Privacy design:** without encryption, holding stocks onchain exposes you. The privacy is the product, not an add-on.
- **Ready for mainnet:** Zama on BNB mainnet is planned for Q1 2027, and the real assets are already on BNB mainnet.

## 2. Users

| User | Needs |
|---|---|
| Investor | Sign in with email, verify identity, add money, buy and sell, see their portfolio and income, set up plans, export statements |
| Accountant or tax adviser | See the holdings and income of the clients who chose to share with them, and nobody else's |
| Operator (Bourse) | List assets, set prices, approve identity checks, run settlement. Can never read anyone's positions |
| Judge | Try the whole loop on testnet in under 3 minutes, with no tBNB, no wallet extension and no setup |

## 3. Who can see what

This table goes in the README and in the app's "Who can see this" sheet. It answers the second judging criterion directly.

| Data | Who can decrypt it | Public |
|---|---|---|
| Your balance of each stock and of cash | You, and your accountant if you shared | Nothing |
| The amount of each buy or sell order | You, and your accountant while you share | That your address joined a buy (or sell) batch for that asset |
| Your dividends due and received | You, and your accountant if you shared | The dividend rate per share |
| Your plan's amount per period and remaining budget | You. An accountant you share with sees the money you put in or take out, and the shares you claim | That a plan exists and when it runs |
| Your limit order's price and amount | You. An accountant you share with sees the size once the order is placed | That it exists, for which asset, when it is checked and when it ends |
| The money you add | Everyone, as it arrives | The amount is public while it is wrapped into cUSD, and encrypted after that |
| Which accountant you chose | Everyone | The address you named, but not what it can read |
| The total of each settlement batch | Everyone, after settlement | It's needed to execute the swap. Hidden in a crowd: see the minimum batch size below |
| Total wrapped per asset | Everyone | The wrapper holds the underlying token publicly |
| Prices, rules, fees, identity status | Everyone | Yes |

What we disclose honestly in the docs: the public can see which addresses joined which batch, but not how much they put in. A batch with a single investor would reveal that investor's size once it settles, which is why the minimum batch size rule exists (section 5.4). In a batch of two, the other investor can subtract their own amount and find yours.

## 4. Scope

### Must have
1. **Sign-in and onboarding.**
   - Email login with a Privy embedded wallet, so no extension or seed phrase is needed. Linking an existing wallet is also offered.
   - Identity check: a testnet form whose result is signed by our attester and recorded onchain in `IdentityRegistry`. Only verified addresses can hold stock tokens.
   - "Add money": a faucet of test dollars (mockUSD, wrapped into confidential cUSD), plus a tBNB gas drip, so judges need nothing.
2. **Buy and sell.**
   - Assets: testnet mocks of tokenized stocks that trade on BNB mainnet, using the same symbols: `NVDAon`, `TSLAon` and `AAPLon` (Ondo Global Markets), plus a T-bill fund mock whose price rises daily. Every asset is labelled "testnet mock".
   - Orders are encrypted cUSD amounts (buy) or stock amounts (sell). They join that asset's current batch, which settles every few minutes at the oracle price.
   - Each investor claims their fill. The fill is encrypted and only they can read it.
3. **Portfolio.** Every encrypted balance is decrypted in the browser for the owner only, then valued at public prices. It shows totals, each holding, cash, and a simple history.
4. **Dividends.**
   - The issuer declares a dividend per share in public.
   - Each holder accrues an encrypted amount owed, computed on their encrypted balance and correct across transfers and trades. They claim it in cUSD.
5. **Recurring plans.** "Invest $X in Y every week": the amount and the total budget are encrypted, and spending is capped with `FHE.min` (the running-budget pattern).
6. **Share with an accountant.**
   - The investor names one observer address (`ERC7984ObserverAccess`). That address can then decrypt their balances, their income and the size of each transfer, which includes orders.
   - The accountant's view lists the clients who shared with them.
   - Revoking takes one click. It stops access to new balances only, because `FHE.allow` is permanent: the accountant keeps whatever they could already read.
7. **"What the public sees."** Side by side: your real portfolio, and what BscScan shows for your address (handles, no amounts). This is the demo's key moment.
8. **Statements.** Export a CSV of the investor's decrypted trades, dividends and holdings for a chosen period, built in the browser.

### Should have, if time allows
- Route the buy and sell batches through PancakeSwap v2 on testnet instead of the oracle venue. The router and factory are confirmed onchain.
- Watchlist and price alerts, stored in the browser.
- Daily prices from a public quote source, pushed by the keeper.
- PDF statements.
- `ERC7984Rwa`-style issuer agent powers (freeze an account under a court order), shown in the docs as the compliance path.

### Won't do in this hackathon
- Real KYC, real fiat on-ramps, real stock tokens (they're on mainnet only), a mobile app.
- Hiding which asset an address trades, which would need a multi-asset batch with an encrypted selector. This is listed as future work.

## 5. Contracts

Built from Zama's current template (`zama-ai/fhevm-hardhat-template`, Hardhat 3) on `@fhevm/solidity` 0.14.9. That is the first version with `ZamaBscConfig` and `ZamaMultiChainConfig` for chains 56 and 97. Every contract inherits `ZamaMultiChainConfig`. Amounts are `euint64` with 6 decimals.

### 5.1 Assets and money
- **`MockUSD`**: an ERC-20 with 6 decimals and a public faucet, capped at $1,000 per request and $10,000 per day. `faucetAndCall` adds encrypted money in one transaction.
- **`cUSD`**: an `ERC7984ERC20Wrapper` over MockUSD. Cash is not restricted. It has `ERC7984ObserverAccess` too, because the accountant's view shows cash.
- **`MockStock`** (×4, ERC-20 with 18 decimals): `NVDAon`, `TSLAon`, `AAPLon` and the T-bill fund, each named "… (testnet mock)". Mintable only by the venue, which mirrors how the issuer mints at the market price.
- **`BourseAsset`** (×4): an `ERC7984ERC20Wrapper` over each MockStock (rate 10¹²; symbols `cNVDAon` and so on), with:
  - a holding rule: `canTransact` requires `IdentityRegistry.isVerified`, built on `ERC7984Restricted`
  - `ERC7984ObserverAccess`, for the accountant
  - a dividend accumulator (5.5)

We deploy our own wrappers, so every token is one the batcher is known to support (wrapper v0.4.0 or later).

### 5.2 `IdentityRegistry`
- The attester signs an EIP-712 statement (address, expiry). Anyone can submit it, and the registry records the address as verified.
- An expired check stops a holder from moving shares, even to sell, until they renew it. The app should remind them before that.
- The attester key belongs to a Cloudflare Pages function on testnet. The browser sends it the address, country and birth date, but never the name, and nothing is stored. On mainnet, a KYC provider replaces it.

### 5.3 `PriceBoard` and `OracleVenue`
- `PriceBoard`: the keeper sets prices from the real Ondo tokens on BNB mainnet (DefiLlama and CoinGecko, which must agree within 5%), and the T-bill fund's price accrues daily.
- `OracleVenue`: swaps MockUSD for a MockStock and back at the board price plus a public spread. On mainnet it's swapped for the issuer's mint and redeem, or for PancakeSwap.

### 5.4 Batchers
`BuyBatcher` and `SellBatcher` subclass OpenZeppelin's `BatcherConfidential`: one of each per asset, 8 in all.
- `_executeRoute` swaps through the venue.
- `exchangeRateDecimals` is 12, not the default 6. With 6, a $341 share settles at 0.002930 per dollar, which rounds away up to 0.03% of each order.
- **Minimum batch size:** `dispatchBatch` may run only when the batch has at least 3 depositors, or its window (3 minutes on testnet) has ended. The window starts with the batch's first order. The rule makes it harder to single someone out, but it is no guarantee: an order can be for zero without anyone knowing.
  - The app shows how many investors are in a batch and warns an investor who is alone in one, offering to wait for the next.
- `quit` works only for a cancelled batch, so leaving a batch can't be used to reveal amounts.
- **Cancelling:** a closed batch that can't trade, for example because the price is too old, can be retried. After an hour it is cancelled instead, so deposits are never stuck. A batch worth less than the smallest unit is cancelled at once.
- An order can name the batch it was meant for in `data`. It fails, and moves nothing, if that batch has already closed.
- Joining for someone else: the plan vault can join on an investor's behalf. `onConfidentialTransferReceived` can't be overridden in 0.5.3, so `_join` reads the beneficiary from the transfer's `data` when the sender is `PlanVault`.
- Settlement takes three steps:
  1. dispatch (the batch total is unwrapped and publicly decrypted)
  2. `dispatchBatchCallback` with the relayer's proof
  3. claims

  Steps 1 and 2 are permissionless. The keeper runs them, and so does a "Settle now" button in the app.

### 5.5 Dividends
- A per-share accumulator with encrypted balances.
- On every balance change, `_update` settles the amount owed to both sides: `owed += FHE.mulDiv(balance, accNow - accUser, 1e12)`. The encrypted balance is multiplied by public numbers. If HCU or overflow is a problem, use a `euint128` cast.
- `declareDividend(dollarsPerShare)`: the issuer pays in test dollars equal to rate × total wrapped (a public number). Each `BourseAsset` holds its own dividend cash, so there is no separate pool contract.
- `claimDividends()` moves the encrypted amount owed to the holder's cash.
- Whoever holds a share when a dividend is declared earns it: a buyer from the moment their batch settles, even before they claim, and a seller until their order joins a batch. If a sell batch is cancelled, dividends declared while the shares were in it are not made up.
- The T-bill fund pays no dividends. Its price rises instead.

### 5.6 `PlanVault`
- An investor sets an encrypted cUSD budget and an encrypted amount per period for one asset. They first make the vault an operator of their cash. The inputs go to the vault directly, because an input sent through the token could be copied and read by someone else.
- `run(planId)` may be called once per period by anyone (the keeper):
  - `spend = FHE.min(amount, remaining)`
  - `spent = confidentialTransferAndCall(buyBatcher, spend, data=investor)`
  - `remaining -= spent`
- A period is 7, 14 or 30 days. Missed periods are skipped, not made up for.
- An empty plan keeps joining with zero until the investor ends it, because stopping would show that the budget has run out.
- Withdrawing the unspent budget is allowed at any time.

### 5.7 `LimitOrders`

Added after the first release. An order holds an encrypted limit and an encrypted amount for a buy or a sale. The money stays with the investor, who makes the contract an operator.

- `check(orderId)` compares the board price with the limit (`FHE.ge` for a buy, `FHE.le` for a sale), picks the amount or an encrypted zero with `FHE.select`, and sends it to the batcher from the investor.
- Only the keeper and the investor may call it. The keeper checks after a price change, at most once an hour, and waits up to six hours when an order would be alone in its batch.
- An order ends after 30 days at most. The limit is a trigger, not a guaranteed price.

### 5.8 Tests and budget
- Hardhat tests on the FHEVM mock for every contract. They cover the full buy, sell, dividend and plan loops with three investors and an accountant, and the guards: unverified holder, single-investor batch, `quit` refused, observer revoked.
- Measure HCU per transaction and keep each one under 80% of the limits (20M per transaction, 5M depth).
- Aim for coverage above 90% on the core contracts.
- **Result (25 Dec):** every step is under 80% of both limits on the mock. The deepest is claiming a dividend, at 49% of the depth limit. The largest in total is claiming shares after a dividend, at 34%. Line coverage is 100%.

## 6. App

**Tech stack** (versions known to exist; check each on Day 1):

| Part | Choice |
|---|---|
| Contracts | Hardhat `^3.20.0`, `@fhevm/hardhat-plugin-v3` `^0.14.1`, `@fhevm/solidity` `^0.14.9`, `@fhevm/sdk` `^0.14.9` (as in Zama's template); `@openzeppelin/confidential-contracts` 0.5.3, `@openzeppelin/contracts` `^5.6.1` |
| Frontend | React `^19.3.1`, Vite `^8.3.6`, TypeScript `^5.9.3`, plain CSS; `viem` `^2.57.16`; `@zama-fhe/sdk` 3.10.0 (has the `bscTestnet` preset); `@privy-io/react-auth` `^3.52.2` |
| Server | Cloudflare Pages functions in the same project: `/api/attest` (identity signature), `/api/gas` (tBNB drip), `/api/history` (past prices for the charts). The `GasDrip` contract holds the tBNB and enforces once a day per address and a daily total, so the server needs no database |
| Keeper | A GitHub Actions workflow every 5 minutes: dispatches batches, finalizes them through the relayer, runs plans that are due, checks limit orders, updates prices |
| Hosting | Cloudflare Pages for the app. Nothing heavy runs on this PC: Hardhat, tests and the dev server run in a GitHub Codespace (`.devcontainer`) |

**Version catch:** OpenZeppelin 0.5.3 expects `@fhevm/solidity` 0.11.1, which has no BSC config. Day 1 tries 0.5.3 against 0.14.9 using an npm `overrides` entry. If it doesn't compile, copy the files we need into `contracts/vendor/oz/`, keeping their MIT headers: ERC7984, the wrapper, `BatcherConfidential`, `ERC7984Restricted`, `ERC7984ObserverAccess`, `FHESafeMath`. Then fix the imports. **Result (25 Dec):** the `overrides` entry works, so nothing is copied.

**Other Day 1 results (25 Dec):**
- `FHE.mulDiv` works for dividends. A transfer that settles both sides uses 24% of the HCU limit and 42% of the depth limit. A batch claim is the deepest step, at 46%.
- BSC testnet: Zama's contracts are live and its relayer accepts our encrypted input. The contracts are deployed there, and the full round trip works (27 Dec).
- On BNB Chain, the SDK also needs an Ethereum connection (Sepolia for testnet) to verify Zama's encryption key.
- The app uses `@fhevm/sdk` 0.14.10 as well, instead of `@zama-fhe/sdk`, because it is proven on chain 97.
- Public testnet nodes keep about a day of events, so an `AccountHistory` contract stores each account's encrypted history. A `TestIssuer` contract lets a judge announce a test dividend.
- Encrypting an order takes about 20 seconds in Chrome on a two-core laptop, and about 40 in a browser without threads.
- The Hardhat plugin 0.14.2 encrypts on development networks only, so testnet scripts use `@fhevm/sdk` directly.
- `NVDAon`, `TSLAon` and `AAPLon` are live on BNB mainnet with 18 decimals.

**Screens:**
1. **Landing:** the pitch, "Start investing" and "See what the public sees".
2. **Onboarding:** sign in, verify identity (testnet: instant), get test money and gas.
3. **Home:** portfolio value (decrypted locally), holdings, cash, income, and the privacy badge.
4. **Asset:** price chart (public), your position, buy and sell.
5. **Order sheet:** amount, today's price or a limit price, the batch's countdown and investor count, a lone-investor warning, "Settle now", then claim.
6. **Activity:** decrypted trades, fills, dividends, plan runs.
7. **Plans:** create, pause, top up and withdraw a budget.
8. **Income:** dividends owed and claimed, claim button.
9. **Sharing:** set or revoke your accountant. The accountant's view lists their clients.
10. **Statements:** CSV export.
11. **What the public sees:** your address as BscScan shows it, beside your real portfolio.
12. **Docs:** how it works, the "who can see what" table, contract addresses with BscScan links.

## 7. Plan (one phase at a time; stop and report after each)

The interface comes first. Phases 1 and 2 build every screen against a mock data layer whose interface matches the chain layer, so Phase 6 swaps one for the other without touching the screens.

| Phase | Dates | Work | Done when |
|---|---|---|---|
| 1. Design system and app shell | 24–28 Dec (starts when the sample UI arrives) | Tokens, type and components from the sample UI; layout, navigation and phone layout; Landing, Onboarding (Privy login with the app ID, identity, add money), Home | Every screen in this phase renders on a mock data layer |
| 2. All other screens | 29–31 Dec | Asset, order sheet (batch countdown, investor count, lone-investor warning, settle, claim), Activity, Plans, Income, Sharing and the accountant's view, Statements (CSV), What the public sees, Docs; empty, loading and error states | Every screen in section 6 works on the mock data layer |
| 3. Day-1 checks and asset contracts | 1–3 Jan | Codespace from Zama's template; OpenZeppelin against 0.14.9; HCU of `mulDiv` and of the batcher on the mock; `FHECounter` on BSC testnet; an SDK round trip on chain 97; then MockUSD, cUSD, MockStock, BourseAsset, IdentityRegistry, PriceBoard, OracleVenue with tests | Checks pass (or have a written fallback); tests pass |
| 4. Trading and income contracts | 4–6 Jan | Buy and sell batchers, dividends, PlanVault, tests for the full loops and guards, HCU report | Tests pass, HCU under 80% |
| 5. Testnet | 7–8 Jan | Deploy and verify on BscScan, the address file, the keeper workflow, the attest and gas functions, a scripted round of every flow | Every flow runs on chain 97 |
| 6. Wire the app to the chain | 9–11 Jan | Swap the mock data layer for the chain layer (same interface): encryption and decryption with the SDK, transactions, settlement, claims | A new judge goes from sign-in to a claimed dividend on testnet |
| 7. Polish and docs | 12–13 Jan | README (live link and contracts table first, the privacy model, the "who can see what" table, run instructions, the mainnet path), coverage, final pass on every screen | Ready to judge |
| 8. Submission | 14 Jan | 3-minute video, X thread, HackQuest form | Submitted a day early |

## 8. Risks

| Risk | Fallback |
|---|---|
| OpenZeppelin 0.5.3 won't compile against `@fhevm/solidity` 0.14.9 | Copy the needed files into the repo (MIT) and fix imports |
| BSC testnet's relayer or coprocessor is slow or down | Batches can be retried, and the app shows each step while it settles. Record the video early |
| `mulDiv` in the dividend accumulator costs too much HCU per transfer | Cast to `euint128`, or settle dividends only on claim and record date (a snapshot per declaration) |
| A batch with one investor leaks their size | Minimum batch size, the lone-investor warning with the option to wait, and a plain note in the docs |
| GitHub Actions cron runs late (often 5–15 min) | The "Settle now" button in the app; anyone can settle |
| The keeper uses more Actions minutes than a private repository gets for free (about 8,600 a month against 2,000) | The workflow is off until `KEEPER_ENABLED` is "true". Turn it on when the repository is public |
| Judges have no tBNB | The `/api/gas` drip and the in-app faucet. Fund the drip wallet early |
| Mock tokens share mainnet symbols | "Testnet mock" in every token name and on every screen. Ondo's documented symbols are used; Day 1 confirms the three are live on BNB mainnet |

## 9. Open questions
1. **Team:** solo or with a team? The rules don't state a team size. The name stays "Bourse".
2. **Rules nobody wrote down:** whether code written before the hackathon is allowed, entering several tracks, eligibility or ID checks, and video rules. Worth one email to developer@zama.org.
