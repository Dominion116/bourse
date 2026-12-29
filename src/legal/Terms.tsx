import { deployed } from '../docs/contracts';
import { LongPage, type Section } from '../docs/LongPage';
import { Contact, UPDATED } from './common';

const SECTIONS: Section[] = [
  {
    id: 'agree', title: 'Agreeing to these terms', body: <>
      <p>These terms are an agreement between you and the people who build Bourse. By using the website or the app, you accept them. If you do not agree, please do not use Bourse.</p>
      {!deployed && <p className="note">The app is a preview today, and it uses example data in your browser. The parts about wallets and the blockchain apply once Bourse opens on testnet.</p>}
    </>,
  },
  {
    id: 'test', title: 'Bourse is a test', body: <>
      <p>Bourse is a hackathon project on BNB Chain’s test network. Please keep these facts in mind:</p>
      <ul className="docs__list">
        <li><strong>Nothing here has real value.</strong> The dollars, the stocks, the fund and the dividends are test tokens. You cannot exchange them for money, and you should never pay anybody for them.</li>
        <li><strong>You do not own any shares.</strong> The tokens copy the names and prices of real assets. They give you no share, no vote, no dividend and no claim on any company or fund.</li>
        <li><strong>Do not send real money.</strong> Tokens from another network that are sent to these contracts can be lost for good.</li>
        <li><strong>The test can end.</strong> The network, the contracts or your test balance can be reset or stop working at any time.</li>
      </ul>
    </>,
  },
  {
    id: 'advice', title: 'We do not give advice', body: <>
      <p>Nothing on Bourse is financial, legal or tax advice. Nothing here is an offer to sell you a security, or an invitation to buy one. We are not a broker, a bank, an exchange or an investment adviser.</p>
      <p>Prices can be late, wrong or missing. Please do not base a real investment on anything you see here. Statements describe test activity, so do not use them for a tax return.</p>
    </>,
  },
  {
    id: 'who', title: 'Who can use Bourse', body: <>
      <p>You need to be at least 18 years old. You also need to be allowed to use a service like this under the laws that apply to you, including the rules on sanctions.</p>
      <p>The identity check is a rehearsal. It asks for a country and a date of birth, and it does not prove who anybody is. Please use made-up details, and never enter somebody else’s.</p>
    </>,
  },
  {
    id: 'account', title: 'Your account and your wallet', body: <>
      <p>You are responsible for your wallet, your email account and your device. Anyone who controls them can use your account. We cannot recover a lost private key, and we never ask for one.</p>
      <p>If you sign in with an email, Privy provides your wallet, and its own terms apply to that service.</p>
      <p>If you use a test account, its wallet is kept only in your browser. Clearing the browser’s data removes it for good, so never send real money to it.</p>
    </>,
  },
  {
    id: 'orders', title: 'Orders and the blockchain', body: <>
      <ul className="docs__list">
        <li><strong>Transactions are final.</strong> We cannot cancel or reverse one. An order cannot be taken back once it has joined a batch, unless that batch is canceled.</li>
        <li><strong>Orders settle in batches, which are groups of orders.</strong> Everyone in a batch gets the same price. That price is set when the batch trades, so it can differ from the one you saw when you ordered. It includes a small spread that the app shows you.</li>
        <li><strong>A limit is not a guaranteed price.</strong> A limit order is placed once the price reaches your limit, and it then trades at the price when its batch settles. It may also not be checked at every price.</li>
        <li><strong>A batch can be delayed or canceled.</strong> If it is canceled, you can take back what you put in.</li>
        <li><strong>Privacy has limits.</strong> Your address and your activity are public, and a small batch can reveal the size of an order. The <a className="link docs__out" href="/docs/#limits">docs explain where the privacy ends</a>.</li>
        <li><strong>Sharing cannot be undone for the past.</strong> An accountant keeps access to what they could already read. Only share with somebody you trust.</li>
      </ul>
    </>,
  },
  {
    id: 'rules', title: 'What you agree not to do', body: <>
      <ul className="docs__list">
        <li>You will not break the law with Bourse, or help somebody else to do so.</li>
        <li>You will not sell test tokens, or present them as real shares or real money.</li>
        <li>You will not drain the free test money with automated requests or many accounts.</li>
        <li>You will not disrupt the service or try to get into other people’s accounts.</li>
      </ul>
      <p>You are welcome to study the contracts and look for weaknesses with your own test accounts. If you find one, please tell us before you tell anybody else.</p>
    </>,
  },
  {
    id: 'control', title: 'What we can change', body: <>
      <p>We can change, pause or close Bourse at any time. We can also refuse network fees to an address, or withdraw its identity check if it breaks these terms. An address without a valid check cannot trade or move its test shares.</p>
      <p>We cannot read your encrypted amounts, and we cannot take tokens out of your wallet.</p>
    </>,
  },
  {
    id: 'ownership', title: 'Names and code', body: <>
      <p>The Bourse name and logo belong to the people who build it. Our source code is available under the MIT license, which sets out how you can use it.</p>
      <p>NVIDIA, Apple, Tesla and the other names and logos on this site belong to their owners. Those companies have not approved Bourse and are not connected with it. The same is true of the issuers of the real tokens.</p>
    </>,
  },
  {
    id: 'liability', title: 'No warranty and limited liability', body: <>
      <p>Bourse is free, experimental and unaudited. We provide it as it is and as it is available. As far as the law allows, we make no promise that it will work without errors, stay online, keep every amount private or suit a particular purpose.</p>
      <p>As far as the law allows, we are not liable for any loss that comes from using Bourse or from being unable to use it. That includes lost tokens, lost data, lost profit and the failure of a wallet, a network or another service.</p>
      <p>Some rights cannot be limited by an agreement. Nothing here takes away those rights, or limits liability for fraud or for anything else that the law does not let us exclude.</p>
    </>,
  },
  {
    id: 'changes', title: 'Changes to these terms', body: <>
      <p>If these terms change, we will publish the new version on this page with a new date. If you keep using Bourse after that, the new version applies to you.</p>
      <p>If a court finds that one part of these terms is not valid, the rest still applies. Our <a className="link docs__out" href="/privacy/">privacy policy</a> explains how we treat your information.</p>
    </>,
  },
  { id: 'contact', title: 'How to reach us', body: <Contact /> },
];

export const Terms = () => <LongPage title="The terms, in plain words." lede={`These are our terms of service. They explain what Bourse is, what you can expect from us, and what we expect from you. They were last updated on ${UPDATED}.`} sections={SECTIONS} />;
