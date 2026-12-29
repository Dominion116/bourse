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

export const heroLines = ['Only you can read your balance, unless you share it.', 'Your limit orders are encrypted.', 'Your dividends arrive encrypted.', 'Your test wallet is made for you.', 'You choose who else can look.'];
export const footerLines = ['Your portfolio is your business.', 'Prices are public and your amounts are not.', 'You can stop sharing whenever you like.'];

export const facts = [
  { figure: '0', label: 'of your order sizes are public.', body: 'Your order sizes are encrypted before they leave your browser. Encrypted means scrambled into a code that only you can unlock. The public record shows that you placed an order, but it does not show the size.' },
  { figure: '3', label: 'investors fill a group of orders.', body: 'Your order goes through together with other people’s orders. That happens once three investors have joined the group, or once its three minutes are over. The total of each group becomes public, so Bourse warns you if yours is the only order in it.' },
  { figure: '1', label: 'accountant can look in.', body: 'You can let one person read your balances, dividends and order sizes, which helps at tax time. You can remove them with one click, and only you can add anyone.' },
];

export const questions: Question[] = [
  { q: 'Who is Bourse for?', a: 'It is for people who want US stocks and government bonds but cannot open an account with a US broker, which is the case for many people in Africa and Asia. With Bourse, other people cannot look up how much they own.' },
  { q: 'Can people tell that I use Bourse?', a: 'Yes, they can. Your wallet address is public, and so is every group of orders you join and the stock that group buys or sells. The amount you put in stays encrypted.' },
  { q: 'What can I buy?', a: 'You can buy digital versions of NVIDIA, Tesla and Apple shares. You can also buy the T-bill fund, which follows short-term loans to the US government. All of them are test copies, and they have no real value.' },
  { q: 'Are limit orders encrypted?', a: 'Yes, your price and your amount are encrypted. Other people can still see that the order exists, which stock it is for, and whether you want to buy or sell. A limit order waits until the market reaches the price you chose. It goes through a few minutes after that, so the limit does not guarantee the final price.' },
  { q: 'Do I need a crypto wallet?', a: 'No, we make one for you. Choose a test account and you get your own wallet on BNB Chain’s test network, with made-up details filled in. You add free test dollars in the next step, and we send you a little test BNB for the network fees. The tokens are on a real test network, but they aren’t worth real money. You can also use an email or a wallet you already have.' },
  { q: 'What happens if mine is the only order in a group?', a: 'The total of every group of orders becomes public when it goes through, so a group of one would reveal your order. Bourse warns you before that happens and offers to wait until somebody else joins.' },
  { q: 'Can Bourse read my balance?', a: 'No, we cannot. We choose the stocks, update the test prices and approve identity checks, but we have no way to unlock how much you own. You can choose to share your balance with an accountant, and only you can give that access.' },
  { q: 'How do dividends reach me?', a: 'The dividend for each share is announced publicly. Your own payment is worked out on your encrypted balance, and you claim it as encrypted cash.' },
  { q: 'What happens when I stop sharing?', a: 'Your accountant cannot read anything new from that moment on. A balance they could already read stays readable to them until it next changes, and they may have saved older numbers.' },
];
