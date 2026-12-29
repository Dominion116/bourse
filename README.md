<div align="center">

<img src="./public/favicon.svg" alt="" height="80" />

# Bourse

**Buy US stocks without showing anyone how much you own.**

[![Live app](https://img.shields.io/badge/Live_app-usebourse.pages.dev-0b0b0b?style=flat-square)](https://usebourse.pages.dev)
[![Network: BSC testnet](https://img.shields.io/badge/Network-BSC_testnet-f0b90b?style=flat-square&logo=bnbchain&logoColor=white)](#contracts)
[![Encrypted with Zama FHEVM](https://img.shields.io/badge/Encrypted_with-Zama_FHEVM-ffd208?style=flat-square)](https://docs.zama.org/)
[![Solidity 0.8.27](https://img.shields.io/badge/Solidity-0.8.27-363636?style=flat-square&logo=solidity)](onchain)
[![TypeScript](https://img.shields.io/badge/TypeScript-blue?style=flat-square&logo=typescript&logoColor=white)](https://www.typescriptlang.org)

[Try it](#try-it) • [Features](#features) • [Limit orders](#limit-orders-are-encrypted) • [Who can see what](#who-can-see-what) • [Word list](#word-list) • [For developers](#for-developers)

![The Bourse landing page, with the headline "Own US stocks and keep the numbers to yourself"](.github/images/landing.png)

</div>

When you buy stocks through a crypto wallet, anyone can look up how much you own. Bourse lets you buy digital versions of US stocks while your amounts stay encrypted, which means scrambled into a code that only you can unlock.

It is for people who want US stocks and government bonds but cannot open an account with a US broker, which is the case for many people in Africa and Asia. Digital stocks give them a way in, but they also put everything a person owns on public display. That is a real danger in places where visible wealth attracts fraud and extortion.

- **You choose a stock.** You can buy digital versions of NVIDIA, Apple and Tesla shares, or a fund that follows short-term loans to the US government.
- **Your amounts are encrypted before they leave your browser.** You can let one accountant read them, and nobody else can.
- **Other people see only a code.** They can see that you placed an order, but not how large it was.

**Bourse runs on a test network with test money.** Nothing in it has real value, and you do not need to spend anything to try it.

## Try it

You do not need an email, a wallet or any money. It takes about ten minutes, and some of that is waiting for a group of orders to close.

1. **Open your account.** Go to the [app](https://usebourse.pages.dev/app/) and select **Use a test account**. Your browser makes you a real wallet, with its own address on BNB Chain's test network.
2. **Pass the identity check.** Made-up details are filled in for you, so select **Verify my identity**. Bourse sends your wallet a little test BNB at this point, which pays the network fees.
3. **Add test dollars.** Keep the amount or change it, and select **Add $500**. Then select **Open my portfolio**.
4. **Buy a stock.** Open **Invest**, choose **NVDAon**, which follows the price of NVIDIA, and select **Buy NVDAon**. Choose **$50**. If yours is the only order in the group, select **Join on my own anyway**. If somebody else is there, select **Buy $50 of NVDAon**. Your own device encrypts the amount, which can take up to a minute.
5. **Settle it and claim it.** The group stays open for three minutes. Select **Settle now** when the button appears, then **Claim your shares**, and then **Close this order**.
6. **Place a limit order.** Select **Buy NVDAon** again, and then **At a price I set**. Enter an amount, choose **5% lower**, and select **Create this limit order**. The order now waits on the same page.
7. **See what is public.** Open **What others see**. It puts your real amounts next to the codes that everybody else finds.

If you have more time, open **Income** and select **Announce a test dividend**, and then claim your part of it.

**To find your wallet,** select your address at the top of the app. You can copy the address, or select **See your wallet on the public record**.

> [!IMPORTANT]
> The wallet of a test account is kept only in the browser you made it in. If you clear that browser's data, the wallet is gone for good. Never send real money to it.

You can also sign in with an email, or with a wallet you already have. To look around without an account, open the [app with example data](https://usebourse.pages.dev/app/?preview).

## Features

This is one test account, as its owner sees it and as everyone else does:

![The "This is what other people see" screen. On the left are the owner's real amounts, and on the right is the code that everybody else finds in place of each one](.github/images/what-others-see.png)

- **A private portfolio:** your amounts are unlocked on your own device, and nobody else can read them unless you share them.
- **Private orders:** your browser encrypts the amount, and your order goes through in a group with other people's orders.
- **Limit orders:** you can buy or sell at a price you choose, and both the price and the amount are encrypted.
- **Private dividends:** the dividend for each share is public, but the amount you receive is encrypted.
- **Plans:** you can buy a little every week or month, with an encrypted amount and a budget that the plan never goes over.
- **Sharing:** you can let one accountant read your balances, dividends and order sizes, and you can stop at any time.
- **Statements:** you can save a file of your activity, which is built on your own device.

| Your portfolio | An order in its batch |
|---|---|
| ![The portfolio screen, with a total, three holdings, cash and a dividend to claim](.github/images/portfolio.png) | ![An order for NVIDIA waiting in its batch, with the time left and a warning that no other investor has joined](.github/images/order.png) |
| **A stock and its public price** | **Dividends** |
| ![The NVIDIA screen, with a price chart, the owner's position and the open batches](.github/images/asset.png) | ![The dividends screen, with an amount ready to claim and the public dividend for each share](.github/images/dividends.png) |
| **A weekly plan** | **Sharing with an accountant** |
| ![A plan that buys Apple shares every week, with the budget that is left](.github/images/plan.png) | ![The sharing screen, with one accountant's address and what an accountant can do](.github/images/sharing.png) |

Every screen works on a phone too.

<p align="center">
  <img src=".github/images/phone-portfolio.png" width="31%" alt="The portfolio on a phone" />
  <img src=".github/images/phone-asset.png" width="31%" alt="The NVIDIA screen on a phone" />
  <img src=".github/images/phone-plan.png" width="31%" alt="A weekly plan on a phone" />
</p>

The app screenshots show a real account on BSC testnet, and the shares and dollars in it are test copies.

## Limit orders are encrypted

A limit order waits until the market reaches a price you choose. On a public network, a waiting order can show everyone your price and your amount. On Bourse, both are encrypted.

![Two limit orders for Apple. One waits to sell at a higher price, and the other has been placed because the price was right](.github/images/limit-orders.png)

**What is hidden:** the price you chose and the amount. If you share your account, your accountant can read the amount once the order is placed, but never the price.

**What is still public:** that the order exists, which stock it is for, whether you are buying or selling, when it was checked and when it ends.

Bourse checks waiting orders after the public price changes, at most about once an hour. A limit order starts when the price is right, but it does not guarantee the final price, because the trade goes through a few minutes later. If your order is the only one in its group, the public total can show whether it was placed and how large it was.

## Who can see what

A batch is a group of orders that go through together at one price.

| Information | Who can read it | What is public |
|---|---|---|
| Your balances | You, and your accountant if you share | Nothing |
| The size of each order | You, and your accountant while you share | That your address joined a batch for that asset |
| Your dividends | You, and your accountant if you share | The dividend for each share |
| Your plans | Only you. If you share, your accountant can see the money you put in or take out, and the shares you claim | That a plan exists and when it runs |
| Your limit orders | Only you. If you share, your accountant can read the size once the order is placed, but never the price | That one exists, for which asset, when it is checked and when it ends |
| The money you add | Everyone | The amount, as it arrives. It is encrypted after that |
| The total of a batch | Everyone, once it settles | The total, which is needed to trade |
| The total held in an asset | Everyone | The sum of what all investors hold |
| The accountant you choose | Everyone | The address you named, but not what it can read |
| Prices, rules, fees and identity status | Everyone | Everything |

Bourse itself cannot read a balance or an order.

> [!IMPORTANT]
> The privacy has limits, and the app explains them too.
>
> - **Your address is public,** and so are the batches it joins and the assets they trade.
> - **A small batch protects you less.** If you are alone, the total is your order. If there are two of you, the other investor can work yours out. The app warns you when you are alone and offers to wait.
> - **Three investors are not a promise.** An order can be for zero, and nobody can tell.
> - **Sharing cannot be undone for the past.** An accountant keeps access to whatever they could already read.

## Word list

| Word | What it means |
|---|---|
| Wallet | An account on a public network. It has an address that everyone can see, and a secret key that proves it is yours. |
| Testnet | A test network. It works like the real one, but nothing on it is worth real money. |
| Encrypted | Scrambled into a code that only you, and anyone you choose to share with, can unlock. |
| Batch | A group of orders that go through together at one price, so that only their total is shown. |
| Limit order | An order that waits until the market reaches a price you choose. |
| Dividend | Money that a company pays to the people who own its shares. |

## For developers

Balances, order sizes, limit prices, dividends and plans are encrypted onchain with [Zama's FHEVM](https://docs.zama.org/), which lets a contract do sums on numbers it cannot read. Prices and rules are public.

[An order](#how-an-order-works) • [A limit order](#how-a-limit-order-is-checked) • [Contracts](#contracts) • [How it is built](#how-it-is-built) • [Run it yourself](#run-it-yourself) • [The path to mainnet](#the-path-to-mainnet)

### How an order works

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

Anyone can settle a batch that is ready. A keeper can do it for people who leave, so an order never depends on somebody staying on the page. If a closed batch cannot trade within an hour, it is canceled and everyone can take their money back.

### How a limit order is checked

A limit order stores an encrypted price and an encrypted amount, and the money stays in your account. After the public price changes, the keeper asks the `LimitOrders` contract to check it:

1. The contract compares the public price with your encrypted limit, and the answer is encrypted as well.
2. `FHE.select` picks your whole amount if the price is right, and an encrypted zero if it is not.
3. Whichever it picked joins the open batch, so both outcomes look the same onchain.

The limit starts the order, but it does not guarantee a price, because the batch trades a few minutes later. A check that is alone in its batch gives its outcome away through the public total, so the keeper checks orders together and holds a lone one back for up to six hours. Only the keeper and the owner of an order can check it. Otherwise, anyone could test one order over and over until they knew its limit.

### Contracts

All 26 contracts run on BNB Chain testnet (chain 97), and their source code is verified on BscScan and Sourcify. The [contracts guide](onchain/README.md) explains what each one does.

<!-- contracts:start -->
| Contract | What it does | Address |
|---|---|---|
| MockUSD | The test dollar | [`0x5273…b3b1`](https://testnet.bscscan.com/address/0x5273cfba35a191b20d0d90e621f8670a695fb3b1) |
| ConfidentialUSD | Encrypted cash (cUSD) | [`0xf0ba…8440`](https://testnet.bscscan.com/address/0xf0bafb4664298e5e9e2d03ef453bdbeecaab8440) |
| IdentityRegistry | Who has passed the identity check | [`0x897b…ce9e`](https://testnet.bscscan.com/address/0x897b2a14e902f42af4cdc6cbd31c32d845f0ce9e) |
| PriceBoard | Public prices | [`0x157c…3de8`](https://testnet.bscscan.com/address/0x157cbdd9074930a39e07e3fa8f4a042ceaa13de8) |
| OracleVenue | Trades a whole batch | [`0xbcaf…b078`](https://testnet.bscscan.com/address/0xbcafbd23a8bbf284bbdafbc78537fc696cecb078) |
| PlanVault | Encrypted budgets of plans | [`0x2266…1f03`](https://testnet.bscscan.com/address/0x2266461af2ceed3b87709f34ec136de841791f03) |
| LimitOrders | Orders that wait for a hidden price | [`0x7050…307a`](https://testnet.bscscan.com/address/0x70503f00c1126fb1d7034c102b61e344ce88307a) |
| AccountHistory | The encrypted history of each account | [`0xe60d…c7c3`](https://testnet.bscscan.com/address/0xe60d97cbbbf99ce3bc17a436ed9eb57c3b3ac7c3) |
| TestIssuer | Announces test dividends | [`0x3fc9…ae20`](https://testnet.bscscan.com/address/0x3fc9bef44b87d5245ef051876cb3bd0c0ac0ae20) |
| GasDrip | tBNB for network fees | [`0x27f2…f3ce`](https://testnet.bscscan.com/address/0x27f29e854b8374d9cb7404ea0701160771e5f3ce) |

| Asset | Encrypted shares | Buy batches | Sell batches | Test stock |
|---|---|---|---|---|
| NVDAon | [`0x9c67…d299`](https://testnet.bscscan.com/address/0x9c675d82c24a6da7afe8d6caca8376b78647d299) | [`0x9deb…9ef3`](https://testnet.bscscan.com/address/0x9deb208515bb3a9f2c5bb94136aedd42e3709ef3) | [`0xd022…c1d0`](https://testnet.bscscan.com/address/0xd022e7f757b26f05137f19d608fb196b5de0c1d0) | [`0xa094…c81b`](https://testnet.bscscan.com/address/0xa0949e65a78171e5ae637f589ba58d9b3d0fc81b) |
| AAPLon | [`0xb130…075b`](https://testnet.bscscan.com/address/0xb1307f5173864e352aaf445f07d1ad868e55075b) | [`0x7653…a984`](https://testnet.bscscan.com/address/0x765345fe5637ff296669eee86829f4a65aa2a984) | [`0xf7d4…a279`](https://testnet.bscscan.com/address/0xf7d40845471cea9e2b672a83d0e47e737540a279) | [`0x7e5c…c3d6`](https://testnet.bscscan.com/address/0x7e5c3f0fe2d21da27d26977d4aec574afd36c3d6) |
| TSLAon | [`0xb803…2092`](https://testnet.bscscan.com/address/0xb8035a3894f828113bc17686524f0c46198d2092) | [`0xcce4…e435`](https://testnet.bscscan.com/address/0xcce4f8c46c41d1ef3af6c1227b22904c69a2e435) | [`0x7a51…b11d`](https://testnet.bscscan.com/address/0x7a51764d1962b54082177f73dba99ea4bdc3b11d) | [`0x6eb0…5788`](https://testnet.bscscan.com/address/0x6eb02b6dee27429202ae117fa10d931ececc5788) |
| TBILL | [`0x2730…a541`](https://testnet.bscscan.com/address/0x27301327c319222f896de78518e26ef50c88a541) | [`0x13aa…c6cb`](https://testnet.bscscan.com/address/0x13aa92e6d3e472385c78c11fcd22dc8b522ac6cb) | [`0xc687…8154`](https://testnet.bscscan.com/address/0xc6872b64f9d8d115513ee4004d05f97bb84a8154) | [`0xdb03…435b`](https://testnet.bscscan.com/address/0xdb03649d7167cef786c28e91fbe6df3a284a435b) |
<!-- contracts:end -->

### How it is built

| Part | Where | What it uses |
|---|---|---|
| Contracts | [`onchain/`](onchain/README.md) | Solidity on FHEVM, OpenZeppelin's confidential contracts (ERC-7984) and Hardhat 3 |
| App | [`src/`](src) | React, Vite, TypeScript, viem and `@fhevm/sdk`, which runs in a web worker |
| Sign-in | [`src/data/chain/`](src/data/chain) | Privy for email, a wallet you already have, or a test account whose wallet the browser makes |
| Server | [`functions/`](functions) | Three Cloudflare Pages functions: the identity check, tBNB for fees, and past prices |
| Keeper | [`.github/workflows/`](.github/workflows) | A GitHub Actions job that updates prices, runs plans, checks limit orders and settles batches. It has no special access to anyone's amounts |

**Tests:** 102 tests cover every line of the contracts, and some of them run the app's own data layer against those contracts. Each encrypted step stays under half of Zama's limits for one transaction, measured on the local mock.

### Run it yourself

You need Node 22.23.4 or newer. The contracts have their own packages, and the repository opens in a GitHub Codespace with them installed.

**The site:**

```sh
npm ci
npm run dev        # http://localhost:5173
npm run build
```

The site uses the testnet contracts above. Add `?preview` to the app's address to see example data instead. To turn on email sign-in, copy `.env.example` to `.env` and add a Privy app ID.

> [!NOTE]
> `npm run dev` does not run the server functions, so new accounts can't pass the identity check locally. Use the example data, or an account that has already passed it.

**The contracts:**

```sh
cd onchain
npm ci
npm run compile
npm test
```

The [contracts guide](onchain/README.md) covers deployment, the keeper and what each encrypted step costs.

### The path to mainnet

The real tokens already trade on BNB Chain mainnet, and the contracts already support both of Zama's BNB configurations. These parts would change:

1. **Identity:** a licensed provider replaces our test check, which approves every adult. The registry stays the same, because it only accepts a signed statement.
2. **Trading:** the issuer's own mint and redeem, or an exchange, replaces our test venue.
3. **Assets:** real tokens and a real stablecoin replace the mocks. Dividends would come from the issuer.
4. **Prices:** an oracle network replaces the single keeper that updates prices today.
5. **Safety:** the contracts need an independent audit, and a multisig should own them.

Hiding which asset an address trades is future work. It needs one batch that covers every asset.

> [!WARNING]
> Everything here runs on a test network, and nothing has real value. The code has not been audited. Company names and logos belong to their owners, who are not connected with Bourse.
