import type { NavItem } from '../components/Nav';
import type { Question } from '../components/Accordion';

export const APP_URL = '/app/';

export const navItems: NavItem[] = [
  { href: '#how', label: 'How it works' },
  { href: '#public', label: 'What others see' },
  { href: '#app', label: 'The app' },
  { href: '#questions', label: 'Questions' },
  { href: '/docs/', label: 'Docs' },
];

export const heroLines = ['Only you can read your balance.', 'Your dividends arrive encrypted.', 'Your limit price stays hidden.', 'You choose who else can look.'];
export const footerLines = ['Your portfolio is your business.', 'Prices are public and your amounts are not.', 'You can stop sharing whenever you like.'];

export const facts = [
  { figure: '0', label: 'of your order sizes are public.', body: 'Your order sizes are encrypted in your browser before they reach BNB Chain. BscScan shows that you placed an order, but it does not show the size.' },
  { figure: '3', label: 'investors fill a batch.', body: 'Your order settles together with other people’s orders. A batch goes through once three investors have joined it, or once its three-minute window ends. Bourse warns you if you are the only one in it.' },
  { figure: '1', label: 'accountant can look in.', body: 'You can let one person read your balances, dividends and order sizes, which helps at tax time. You can remove them with one click, and only you can add anyone.' },
];

export const questions: Question[] = [
  { q: 'Who is Bourse for?', a: 'It is for retail investors who want US stocks and Treasuries but cannot open a US brokerage account, which is the case for many people in Africa and Asia. All they need is an email address, and nobody can see how much they own.' },
  { q: 'Can people tell that I use Bourse?', a: 'Yes, they can. Your address and the batches you join are public, and so is the stock each batch buys. The amount you put in stays encrypted.' },
  { q: 'What can I buy?', a: 'The testnet has NVDAon, TSLAon, AAPLon and a T-bill fund. They are test versions of tokens that follow US assets, and they have no real value.' },
  { q: 'Can I set the price I want?', a: 'Yes, you can. A limit order waits until the price reaches the one you chose, and it works for buying and for selling. Your price and your amount are encrypted, so nobody else knows what you are waiting for.' },
  { q: 'Do I need a crypto wallet?', a: 'No, you do not. You sign in with your email and we create a wallet for you, so there is no extension to install and no seed phrase to write down. You can also link a wallet you already have.' },
  { q: 'What happens if I am alone in a batch?', a: 'The total of every batch becomes public when it settles, so a batch of one would reveal your order. Bourse warns you before that happens and offers to wait until somebody else joins.' },
  { q: 'Can Bourse read my balance?', a: 'No, we cannot. We list the assets, set the testnet prices and approve identity checks, but we do not hold a key to your positions.' },
  { q: 'How do dividends reach me?', a: 'The dividend for each share is announced publicly. Your own payment is worked out on your encrypted balance, and you claim it as encrypted cash.' },
  { q: 'What happens when I stop sharing?', a: 'Your accountant cannot read anything new from that moment on. A balance they could already read stays readable to them until it next changes, and they may have saved older numbers.' },
];
