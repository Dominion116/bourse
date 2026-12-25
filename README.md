# Bourse

**Own US stocks and keep the numbers to yourself.** Bourse is an investing app for tokenized US stocks and a Treasury bill fund on BNB Chain. Your balances, order sizes, dividends and plans stay encrypted with [Zama's FHEVM](https://docs.zama.org/). Prices and rules are public.

- **Live app:** https://usebourse.pages.dev
- **Docs:** https://usebourse.pages.dev/docs/
- **Legal:** [privacy policy](https://usebourse.pages.dev/privacy/) and [terms of service](https://usebourse.pages.dev/terms/)
- **Network:** BNB Chain testnet (chain 97), with test money and test copies of the stocks

![The Bourse screen "This is what other people see", with a person's real amounts on the left and the codes that everybody else finds on the right](.github/images/what-others-see.png)

## Contracts

<!-- contracts:start -->
The contracts are not deployed yet. This table fills in when they are.
<!-- contracts:end -->

## The problem

Tokenized US stocks already trade on BNB Chain, and they let people buy US shares without a US brokerage account. But every purchase from a wallet is public. Anyone can look up an address and see the whole portfolio and every trade. Where visible wealth attracts fraud and extortion, the people with the most to gain have the best reason to stay away.

Bourse keeps the convenience and removes the exposure.

## What you can do

- **Buy and sell** three stocks and a T-bill fund. Each order is encrypted in your browser and settles in a batch with other people's orders.
- **Earn dividends.** The rate for each share is public, and what it adds up to for you is encrypted.
- **Invest on a schedule** with an encrypted amount and an encrypted budget that a plan can never exceed.
- **Share with one accountant,** who can then read your balances, dividends and order sizes. You can stop at any time.
- **Export a statement** as a CSV file that is built on your device.
- **See what others see,** with your real amounts next to what the chain shows.

## Try it in a few minutes

You do not need any tBNB, because Bourse sends you some for the network fees.

1. Open the [app](https://usebourse.pages.dev/app/) and sign in. Pass the identity check with made-up details, and add test dollars.
2. Buy some NVDAon. If you are alone in the batch, it can settle after three minutes.
3. Select **Settle now**, and then claim your shares.
4. Open **Income**, announce a test dividend and claim it.
5. Open **What others see**.

Encrypting an order can take up to a minute, because your own device does the work.

## Who can see what

| Information | Who can read it | What is public |
|---|---|---|
| Your balances | You, and your accountant if you share | Nothing |
| The size of each order | You, and your accountant while you share | That your address joined a batch for that asset |
| Your dividends | You, and your accountant if you share | The dividend for each share |
| Your plans | Only you | That a plan exists and when it runs |
| The money you add | Everyone | The amount, as it arrives. It is encrypted after that |
| The total of a batch | Everyone, once it settles | The total, which is needed to trade |
| The total held in an asset | Everyone | The sum of what all investors hold |
| The accountant you choose | Everyone | The address you named, but not what it can read |
| Prices, rules, fees and identity status | Everyone | Everything |

Bourse itself cannot read a balance or an order.

### Where the privacy ends

- **Your address is public,** and so are the batches it joins and the assets they trade.
- **A small batch protects you less.** If you are alone, the total is your order. If there are two of you, the other investor can work yours out. The app warns you when you are alone and offers to wait.
- **Three investors are not a promise.** An order can be for zero, and nobody can tell.
- **Sharing cannot be undone for the past.** An accountant keeps access to whatever they could already read.

## How an order works

```mermaid
sequenceDiagram
    participant You as Your browser
    participant B as Batcher contract
    participant Z as Zama
    participant V as Venue
    You->>Z: Prove an encrypted amount
    You->>B: Join the batch with encrypted cash
    Note over B: Three investors joined, or three minutes passed
    B->>Z: Ask for the batch total only
    Z-->>B: The total, with a proof
    B->>V: Trade the whole batch at one price
    You->>B: Claim your part, still encrypted
```

Anyone can settle a batch that is ready. A keeper does it for people who leave, so an order never depends on somebody staying on the page. If a closed batch cannot trade within an hour, it is canceled and everyone can take their money back.

## How it is built

| Part | Where | What it uses |
|---|---|---|
| Contracts | [`onchain/`](onchain/README.md) | Solidity on FHEVM, OpenZeppelin's confidential contracts (ERC-7984), Hardhat 3 |
| App | [`src/`](src) | React, Vite, TypeScript, viem and `@fhevm/sdk`, which runs in a web worker |
| Sign-in | [`src/data/chain/`](src/data/chain) | Privy for email, or a wallet you already have |
| Server | [`functions/`](functions) | Three Cloudflare Pages functions: the identity check, tBNB for fees, and past prices |
| Keeper | [`.github/workflows/`](.github/workflows) | A scheduled job that updates prices, runs plans and settles batches. It has no special access to anyone's amounts |

**Tests:** 91 tests cover every line of the contracts, and some of them run the app's own data layer against those contracts. Each encrypted step stays under half of Zama's limits for one transaction, measured on the local mock. [`onchain/README.md`](onchain/README.md) has the figures.

## Run it yourself

The site needs Node 22 or newer.

```sh
npm ci
npm run dev        # http://localhost:5173
npm run build
```

Until contracts are deployed, the app shows example data. After that, add `?preview` to the app's address to see the example data again. To turn on email sign-in, copy `.env.example` to `.env` and add a Privy app ID.

The contracts have their own packages, and the repository opens in a GitHub Codespace with them installed. See [`onchain/README.md`](onchain/README.md) for tests and deployment.

```sh
cd onchain
npm ci
npm run compile
npm test
```

## The path to mainnet

The real tokens already trade on BNB Chain mainnet, and the contracts already support both of Zama's BNB configurations. These parts would change:

1. **Identity:** a licensed provider replaces our test check, which approves every adult. The registry stays the same, because it only accepts a signed statement.
2. **Trading:** the issuer's own mint and redeem, or an exchange, replaces our test venue.
3. **Assets:** real tokens and a real stablecoin replace the mocks. Dividends would come from the issuer.
4. **Prices:** an oracle network replaces the single keeper that updates prices today.
5. **Safety:** the contracts need an independent audit, and a multisig should own them.

Hiding which asset an address trades is future work. It needs one batch that covers every asset.

## Good to know

Everything here runs on a test network, and nothing has real value. Company names and logos belong to their owners, who are not connected with Bourse. The code has not been audited.
