import { deployed } from '../docs/contracts';
import { LongPage, type Section } from '../docs/LongPage';
import { Contact, Out, UPDATED } from './common';

/* Every statement here describes what the code does. If the code changes, this page has to change with it. */
const SECTIONS: Section[] = [
  {
    id: 'short', title: 'The short version', body: <>
      <ul className="docs__list">
        <li><strong>We keep very little.</strong> Our server handles a request and then forgets it. The only list of users is the one that Privy holds for email sign-in.</li>
        <li><strong>We cannot read your amounts.</strong> Your balances and order sizes are encrypted before they reach BNB Chain.</li>
        <li><strong>The blockchain is public and permanent.</strong> Your address and what it does stay there, and nobody can delete them.</li>
        <li><strong>We do not track you.</strong> There are no ads and no analytics on this site, and we do not sell or rent information about anyone.</li>
      </ul>
      {!deployed && <p className="note">The app is a preview today. It keeps everything you type in your own browser, and it sends none of it to us. The parts of this policy about sign-in, the identity check and the blockchain apply once Bourse opens on testnet.</p>}
    </>,
  },
  {
    id: 'who', title: 'Who this policy covers', body: <>
      <p>Bourse is a hackathon project that runs on BNB Chain’s test network. “We” means the people who build it. This policy covers the website, the app and the small server behind them.</p>
      <p>Bourse is for adults. If you are under 18, please do not use it.</p>
    </>,
  },
  {
    id: 'collect', title: 'What we receive', body: <>
      <h3>When you sign in with an email</h3>
      <p>Privy receives your email address, sends you a code and looks after the wallet it makes for you. We can see the email address and the wallet address of our users in our Privy account.</p>
      <h3>When you connect a wallet</h3>
      <p>The app reads your public address. It never sees your private key or your recovery phrase.</p>
      <h3>When you use a test account</h3>
      <p>Your browser makes a new wallet and keeps its private key. We never receive that key, and we cannot replace it. If you clear your browser’s data, the wallet is gone. Only use a test account to try the app, and never send real money to it.</p>
      <h3>When you take the identity check</h3>
      <p>Our server receives your wallet address, your country and your date of birth. It checks that you are an adult, signs an approval for your address, and drops the rest. It does not store or log these details. Your name stays in your browser.</p>
      <p>The check is a rehearsal for a test network, so please use made-up details.</p>
      <h3>When you need network fees</h3>
      <p>Our server receives your wallet address and sends it a little tBNB.</p>
    </>,
  },
  {
    id: 'public', title: 'What the blockchain makes public', body: <>
      <p>Bourse records these things on BNB Chain, where anyone can read them:</p>
      <ul className="docs__list">
        <li>your wallet address, and the date your identity check runs out</li>
        <li>the amount of test money you add, as it arrives</li>
        <li>which batches (groups of orders) your address joins, for which asset, and when</li>
        <li>that you have a plan, and when it runs</li>
        <li>that you have a limit order, for which asset, when it is checked and when it ends</li>
        <li>the address of the accountant you share with</li>
      </ul>
      <p>Your balances, order sizes, dividends, plan amounts and limit prices are there too, but only in encrypted form. You can read most of them, and so can your accountant if you share. The prices of your limit orders and the settings of your plans are for you alone. If you share, your accountant can see the money you move into or out of a plan, and the size of a limit order once it is placed. The <a className="link docs__out" href="/docs/#who">table in our docs</a> shows who can read what.</p>
      <p>Nobody can change or remove these records, and that includes us. If somebody links your address to your name, they can connect you with this activity. You can use a separate wallet for Bourse to make that harder.</p>
    </>,
  },
  {
    id: 'browser', title: 'What stays in your browser', body: <>
      <ul className="docs__list">
        <li><strong>Your session.</strong> It holds your address, how you signed in, your email address if you used one, and when your identity check runs out. Signing out clears it.</li>
        <li><strong>Your reading permit.</strong> This lets the app decrypt your own amounts. It lasts for a day at most, and closing the tab or signing out removes it.</li>
        <li><strong>Your test account.</strong> If you use one, its private key stays only here. It remains after you sign out, so that you can come back to the same account.</li>
        <li><strong>Your display choice.</strong> The app remembers whether you hid your amounts.</li>
        <li><strong>Example data.</strong> The preview keeps its example account here.</li>
      </ul>
      <p>We do not set cookies. Privy may use its own browser storage or cookies to keep you signed in. You can erase all of it in your browser’s settings.</p>
      <p>Statements are built on your device, and we never receive a copy.</p>
    </>,
  },
  {
    id: 'others', title: 'Services that help us', body: <>
      <p>The app talks to the services below. Like every website, they can see your IP address and basic details about your browser. They handle that under their own policies.</p>
      <ul className="docs__list">
        <li><strong>Cloudflare</strong> hosts this site and runs our server. You can read <Out to="https://www.cloudflare.com/privacypolicy/">Cloudflare’s policy</Out>.</li>
        <li><strong>Privy</strong> handles email sign-in and the wallets that come with it. It is only loaded if you choose email. You can read <Out to="https://www.privy.io/privacy-policy">Privy’s policy</Out>.</li>
        <li><strong>Zama</strong> runs the network that checks your encrypted amounts and lets you decrypt your own. It sees your address and which encrypted values you ask for. The key to those values is split between several operators, and we rely on them to keep their parts secret. You can read <Out to="https://www.zama.org/legal/privacy-policy">Zama’s policy</Out>.</li>
        <li><strong>BNB Chain and PublicNode</strong> run the nodes that read and send transactions. A node can see your IP address together with the wallet address you look up. You can read <Out to="https://www.publicnode.com/privacy">PublicNode’s policy</Out> and <Out to="https://www.bnbchain.org/en/privacy-policy">BNB Chain’s policy</Out>.</li>
      </ul>
      <p>If you use your own wallet, its maker may collect information as well. These services can work in countries other than yours.</p>
    </>,
  },
  {
    id: 'use', title: 'Why we use it', body: <>
      <p>We use this information to run the app you asked for: to sign you in, to check that you are an adult, to pay your network fees and to prevent abuse of the free test money. We do not use it for anything else.</p>
      <p>We would only share it further if the law required us to. Since we keep so little, there is little we could share.</p>
    </>,
  },
  {
    id: 'choices', title: 'What you can ask for', body: <>
      <p>Depending on where you live, the law may give you the right to see, correct, delete or move your information, or to object to how it is used. You can use these rights with us wherever you live.</p>
      <ul className="docs__list">
        <li><strong>We can delete your Privy account.</strong> That removes your email address and your access to the wallet made for you, so move anything you want to keep first.</li>
        <li><strong>You can delete what is in your browser.</strong> Sign out, or clear the data for this site. Clearing the data also removes the wallet of a test account for good.</li>
        <li><strong>We cannot delete anything from the blockchain.</strong> You can stop sharing with an accountant, but they may keep what they could already read.</li>
      </ul>
      <p>You can also complain to the data protection authority where you live.</p>
    </>,
  },
  { id: 'changes', title: 'Changes to this policy', body: <p>If this policy changes, we will publish the new version on this page with a new date. If the change matters to you as a user, we will say so in the app.</p> },
  { id: 'contact', title: 'How to reach us', body: <Contact /> },
];

export const Privacy = () => <LongPage title="Your privacy, in plain words." lede={`This is our privacy policy. It explains what we receive, what the blockchain makes public, and what you can do about it. It was last updated on ${UPDATED}.`} sections={SECTIONS} />;
