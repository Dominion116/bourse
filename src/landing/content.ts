import type { NavItem } from '../components/Nav';
import type { Question } from '../components/Accordion';

/** Set this to the app's address once onboarding is live. Until then the buttons explain that it is not open. */
export const APP_URL: string | null = null;

export const navItems: NavItem[] = [
  { href: '#how', label: 'How it works' },
  { href: '#public', label: 'What others see' },
  { href: '#app', label: 'The app' },
  { href: '#questions', label: 'Questions' },
];

export const heroLines = ['Only you can read your balance.', 'Your dividends arrive encrypted.', 'You choose who else can look.'];
export const footerLines = ['Your portfolio is your business.', 'Prices are public and your amounts are not.', 'You can stop sharing whenever you like.'];

export const facts = [
  { figure: '0', label: 'of your amounts are public.', body: 'Your balances and order sizes are encrypted in your browser before they reach BNB Chain. BscScan shows that you placed an order, but it does not show the size.' },
  { figure: '3', label: 'investors fill a batch.', body: 'Your order settles together with other people’s orders. A batch goes through once three investors have joined it, or once its three-minute window ends. Bourse warns you if you are the only one in it.' },
  { figure: '1', label: 'accountant can look in.', body: 'You can let one person read your balances and dividends, which helps at tax time. You can remove them with one click, and only you can add anyone.' },
];

export const questions: Question[] = [
  { q: 'Can people tell that I use Bourse?', a: 'Yes, they can. Your address and the batches you join are public, and so is the stock each batch buys. The amount you put in stays encrypted.' },
  { q: 'What can I buy?', a: 'The testnet has NVDAon, TSLAon, AAPLon and a T-bill fund. They are test versions of tokens that follow US assets, and they have no real value.' },
  { q: 'Do I need a crypto wallet?', a: 'No, you do not. You sign in with your email and we create a wallet for you, so there is no extension to install and no seed phrase to write down. You can also link a wallet you already have.' },
  { q: 'What happens if I am alone in a batch?', a: 'The total of every batch becomes public when it settles, so a batch of one would reveal your order. Bourse warns you before that happens and offers to move you to the next batch.' },
  { q: 'Can Bourse read my balance?', a: 'No, we cannot. We list the assets, set the testnet prices and approve identity checks, but we do not hold a key to your positions.' },
  { q: 'How do dividends reach me?', a: 'The dividend for each share is announced publicly. Your own payment is worked out on your encrypted balance, and you claim it as encrypted cash.' },
  { q: 'What happens when I stop sharing?', a: 'Your accountant loses access to every balance from that moment on. They will still remember, or may have saved, what they read before then.' },
];
