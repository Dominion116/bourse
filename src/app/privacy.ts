/**
 * Who can read what, in the reader's words. The app's dialog and the docs both show it.
 * It follows section 3 of the PRD, with three facts added from how the contracts work: money is public while it is
 * being wrapped, an observer is given the size of each transfer as well as the balances, and an observer's address is public.
 */
export const privacyRows: [what: string, who: string, open: string][] = [
  ['Your balances', 'You can, and so can your accountant if you share.', 'Nobody else sees anything.'],
  ['The size of each order', 'You can, and so can your accountant while you share.', 'People can see that your address joined a batch for that asset.'],
  ['Your dividends', 'You can, and so can your accountant if you share.', 'The dividend for each share is public.'],
  ['Your plans', 'Only you can read its settings. If you share, your accountant can also see the money you put in or take out, and the shares you claim.', 'People can see that a plan exists and when it runs.'],
  ['Your limit orders', 'Only you can read the price. If you share, your accountant can read the size once the order is placed.', 'People can see that one exists, for which asset, when it ends and when it is checked.'],
  ['The money you add', 'Everyone can.', 'The amount is public as it arrives, and it is encrypted after that.'],
  ['The total of a batch', 'Everyone can, once it settles.', 'A batch of one would show your order, so Bourse warns you first.'],
  ['The total held in an asset', 'Everyone can.', 'It is the sum of what all investors hold, with no names or addresses.'],
  ['The accountant you choose', 'Everyone can.', 'People can see the address you named, but not what it can read.'],
  ['Prices, rules and fees', 'Everyone can.', 'These are always public.'],
];
