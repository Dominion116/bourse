import { PrivacyTable } from '../app/PrivacyTable';
import { APP_URL } from '../landing/content';
import { LongPage, type Section } from './LongPage';
import { contracts, deployed, scan } from './contracts';

const SECTIONS: Section[] = [
  {
    id: 'start', title: 'What Bourse is', body: <>
      <p>Bourse lets you buy digital versions of US stocks, and a fund that follows short-term loans to the US government, on BNB Chain. Your balances and order sizes stay encrypted, which means scrambled into a code that only you can unlock. You can also choose to let an accountant read them. The encryption comes from Zama’s FHEVM, which lets a contract do sums on numbers it cannot read.</p>
      <p>Many people in Africa and Asia want US stocks and government bonds, but they cannot open an account with a US broker. Digital versions of US stocks give them a way in, but every purchase from a crypto wallet is public. Bourse keeps that way in and hides the amounts.</p>
      <p>Everything here runs on BNB Chain’s test network, which is also called BSC testnet or chain 97. The stocks are test copies, the dollars are test money, and neither has any real value.</p>
      {!deployed && <p className="note">The app is a preview today. It uses example data in your browser, and it does not send anything to the chain yet.</p>}
    </>,
  },
  {
    id: 'try', title: 'Try it in a few minutes', body: <>
      <p>You do not need any money, an email or a wallet of your own. Bourse sends you a little test BNB, called tBNB, for the network fees.</p>
      <ol className="docs__steps">
        <li><strong>Open the app and select “Use a test account”.</strong> It comes with its own wallet on the test network. You can also sign in with an email or a wallet you already have.</li>
        <li><strong>Pass the identity check, and add test dollars.</strong> The check is filled in with made-up details for a test account.</li>
        <li><strong>Buy some NVDAon, which follows the price of NVIDIA.</strong> Your order joins a group of orders, which the app calls a batch. If yours is the only one, you can wait for somebody else or go ahead anyway. A batch of one can settle after three minutes.</li>
        <li><strong>Settle the batch and claim your shares.</strong> The order window takes you through both.</li>
        <li><strong>Place a limit order.</strong> Choose “At a price I set” when you buy or sell. Your price and your amount are encrypted.</li>
        <li><strong>Announce a test dividend.</strong> The button is on the Income page. You can claim your part right after it.</li>
        <li><strong>Open “What others see”.</strong> It puts your real amounts next to the codes that everybody else finds.</li>
      </ol>
      <p className="note">The wallet of a test account is kept only in the browser you made it in. If you clear that browser’s data, the wallet is gone, and nobody can bring it back. Never send real money to it.</p>
      <p>To find your wallet address, open the menu with your address at the top of the app. You can copy the address there, or open your wallet on the public record.</p>
      {deployed && <p>To look around with example data instead, <a className="link" href={`${APP_URL}?preview`}>open the preview</a>.</p>}
    </>,
  },
  {
    id: 'order', title: 'How an order works', body: <>
      <ol className="docs__steps">
        <li><strong>You type an amount.</strong> It is encrypted on your device before it is sent.</li>
        <li><strong>Your order joins a batch, which is a group of orders.</strong> Each asset has one open batch for buyers and one for sellers.</li>
        <li><strong>The batch closes.</strong> That can happen once three investors have joined, or once its three-minute window ends.</li>
        <li><strong>Only the total is decrypted.</strong> The whole batch trades at one price, so no single order is shown.</li>
        <li><strong>You claim your part.</strong> It arrives as an encrypted balance, which only you can read unless you share it.</li>
      </ol>
      <p>Anyone can settle a batch that is ready. Bourse does it for you if you leave, so an order never depends on you staying on the page.</p>
      <p>An order cannot be taken back once it has joined. If people could leave, the change in the total would give their amount away.</p>
    </>,
  },
  { id: 'who', title: 'Who can read what', body: <><p>This table covers every kind of information in the app.</p><PrivacyTable /></> },
  {
    id: 'server', title: 'What our server receives', body: <>
      <p>Your balances and orders never pass through our server. Your browser talks to BNB Chain and to Zama directly.</p>
      <ul className="docs__list">
        <li><strong>The identity check gets three things.</strong> They are your address, your country and your date of birth. The server signs an approval and keeps none of them. Your name never leaves your browser.</li>
        <li><strong>The network fee request gets your address.</strong> The contract that pays it out records the address publicly.</li>
        <li><strong>Privy handles email sign-in.</strong> It receives your email address and looks after the wallet it makes for you. If you connect your own wallet or use a test account, Privy is not involved.</li>
      </ul>
      <p>Our <a className="link docs__out" href="/privacy/">privacy policy</a> covers this in full.</p>
    </>,
  },
  {
    id: 'limits', title: 'Where the privacy ends', body: <>
      <p>Encryption hides amounts. It does not hide everything, and you should know what is left.</p>
      <ul className="docs__list">
        <li><strong>Your address is public.</strong> People can see which batches it joined and which assets those batches traded.</li>
        <li><strong>A small batch protects you less.</strong> If you are alone, the total is your order. If there are two of you, the other investor can subtract their own amount and find yours.</li>
        <li><strong>Three investors are not a promise.</strong> An order can be for zero, and nobody can tell, so a batch may be smaller than it looks.</li>
        <li><strong>Money is visible on its way in.</strong> The amount you add is public as it arrives, just before it is turned into encrypted cash.</li>
        <li><strong>Sharing cannot be undone for the past.</strong> When you remove an accountant, they cannot read any new balance. They keep access to the balances and orders they could already read.</li>
      </ul>
    </>,
  },
  {
    id: 'dividends', title: 'How dividends work', body: <>
      <p>The issuer announces a rate for each share, and that rate is public. The contract multiplies it by your encrypted balance, so what you are owed is encrypted as well.</p>
      <p>The sum stays correct when you buy or sell between two dividends. You claim it as encrypted cash, which the contracts call cUSD, whenever you like. The Treasury bill fund pays no dividend, because its price rises a little every day instead.</p>
    </>,
  },
  {
    id: 'plans', title: 'How plans work', body: <>
      <p>You set an amount, a budget and how often to buy. The amount and the budget are encrypted, and the contract always spends the smaller of the amount and what is left, so a plan can never go over its budget.</p>
      <p>Each purchase joins a normal batch. People can see that your plan ran, but not what it spent. You can pause it, add to it or take back the unspent money at any time.</p>
    </>,
  },
  {
    id: 'limit-orders', title: 'How limit orders work', body: <>
      <p>You choose the price at which you want to buy or sell, and both that price and your amount are encrypted. Your cash or shares stay in your account until the order is placed.</p>
      <p>Bourse checks your order after the public price changes, at most about once an hour. The contract compares the two prices while yours stays encrypted. If the price is right, your order joins the open batch. If it is not, an encrypted zero joins instead, so a check looks the same either way.</p>
      <ul className="docs__list">
        <li><strong>Your limit starts the order, but it does not fix the price.</strong> The batch trades a few minutes later, at the price of that moment plus or minus the spread.</li>
        <li><strong>Being alone matters here too.</strong> If nobody else is in the batch, its total shows whether your order was placed. Bourse waits up to six hours for company before it checks a lone order.</li>
        <li><strong>You still need the money.</strong> If you spend it on something else, the order keeps waiting until you have enough or it ends.</li>
        <li><strong>You can remove an order at any time.</strong> People can see that you removed it, but not whether it had traded.</li>
      </ul>
    </>,
  },
  {
    id: 'contracts', title: 'Contracts', body: <>
      <p>{contracts.some((c) => c.addresses.length) ? 'You can read each contract on BscScan, which is the public record of BNB Chain.' : 'The contracts are not deployed yet. Each address will be linked here as soon as it is live on testnet.'}</p>
      <table className="docs__contracts"><thead><tr><th scope="col">Contract</th><th scope="col">What it does</th><th scope="col">Address</th></tr></thead><tbody>
        {contracts.map((c) => <tr key={c.name}><th scope="row">{c.name}</th><td>{c.job}</td><td>{c.addresses.length ? c.addresses.map((a) => <div key={a.address}>{a.label && <span className="subtle">{a.label} </span>}<a className="link mono" href={scan(a.address)} target="_blank" rel="noreferrer">{a.address.slice(0, 6)}…{a.address.slice(-4)}<span className="sr-only"> (opens in a new tab)</span></a></div>) : <span className="subtle">Not deployed yet</span>}</td></tr>)}
      </tbody></table>
    </>,
  },
  {
    id: 'mainnet', title: 'What changes on mainnet', body: <>
      <p>The real tokens already trade on BNB Chain mainnet. Moving there means five changes:</p>
      <ul className="docs__list">
        <li>A licensed identity provider would replace our test check.</li>
        <li>The issuer’s own mint, or an exchange, would replace our test venue.</li>
        <li>Real tokens and stablecoins would replace the mocks.</li>
        <li>A network of price oracles would replace the single keeper that sets prices today.</li>
        <li>An independent audit would check the contracts, and a multisig would own them.</li>
      </ul>
      <p>Hiding which asset an address trades is not part of this version. It would need one batch that covers every asset at once.</p>
    </>,
  },
];

export const Docs = () => (
  <LongPage invite="Open the app" title="How Bourse keeps your amounts to yourself." lede="This explains what is encrypted, what is public, and where the limits are." sections={SECTIONS} />
);
