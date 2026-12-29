export const colors: { token: string; role: string; on?: string; text?: boolean }[] = [
  { token: 'canvas', role: 'This is the page background.' },
  { token: 'surface', role: 'Cards and fields sit on this.' },
  { token: 'surface-2', role: 'Hovered and selected items use this.' },
  { token: 'hairline', role: 'Dividers use this.' },
  { token: 'control-border', role: 'Fields and outlined buttons use this.', on: 'canvas' },
  { token: 'ink-strong', role: 'Headings and figures use this.', on: 'canvas', text: true },
  { token: 'ink', role: 'Body text uses this.', on: 'canvas', text: true },
  { token: 'ink-subtle', role: 'Supporting text uses this.', on: 'canvas', text: true },
  { token: 'primary', role: 'Focus rings, switches and key data use this.', on: 'canvas', text: true },
  { token: 'on-primary', role: 'Labels on the accent use this.', on: 'primary', text: true },
  { token: 'on-success', role: 'Gains and shared states use this.', on: 'success-fill', text: true },
  { token: 'on-warning', role: 'Warnings use this.', on: 'warning-fill', text: true },
  { token: 'on-danger', role: 'Errors and losses use this.', on: 'danger-fill', text: true },
  { token: 'on-band', role: 'Text on the moving band uses this.', on: 'band', text: true },
];

export const type = [
  { name: 'Wordmark', spec: 'Anton 400, 80 to 384px', use: 'The hero uses it once.', sample: 'Bourse', className: 'display', size: 'clamp(5rem, 20vw, 13rem)' },
  { name: 'Display XL', spec: 'Anton 400, 44 to 104px', use: 'Dark statements use it.', sample: 'Your amounts stay private.', className: 'display', size: 'var(--text-display-xl)' },
  { name: 'Display L', spec: 'Anton 400, 40 to 80px', use: 'Section openers use it.', sample: 'Only you see how much.', className: 'display', size: 'var(--text-display-lg)' },
  { name: 'Headline', spec: 'Inter 600, 28 to 44px', use: 'Feature titles use it.', sample: 'You type an amount, and we never learn it.', className: 'headline', size: 'var(--text-headline)' },
  { name: 'Title', spec: 'Inter 600, 20px', use: 'Cards and dialogs use it.', sample: 'Your order has settled.', className: 'title', size: 'var(--text-title)' },
  { name: 'Body L', spec: 'Inter 400, 18px', use: 'Opening paragraphs use it.', sample: 'This is one account seen from both sides.', className: '', size: 'var(--text-body-lg)' },
  { name: 'Body', spec: 'Inter 400, 16px', use: 'Most reading happens at this size.', sample: 'A batch settles once three investors have joined it.', className: '', size: 'var(--text-body)' },
  { name: 'Small', spec: 'Inter 500, 14px', use: 'Navigation and notes use it.', sample: 'Prices on this page are examples.', className: 'small', size: 'var(--text-sm)' },
  { name: 'Address', spec: 'System mono, 14px', use: 'Only addresses and encrypted values use it.', sample: '0x71C7…976F', className: 'mono', size: 'var(--text-sm)' },
];

export const spacing = [4, 8, 12, 16, 20, 24, 32, 40, 48, 64, 96, 128];
export const radii = [
  { token: 'sm', px: 6, use: 'Badges use 6px.' },
  { token: 'md', px: 8, use: 'Fields use 8px.' },
  { token: 'control', px: 10, use: 'Buttons use 10px.' },
  { token: 'lg', px: 16, use: 'Cards and dialogs use 16px.' },
  { token: 'full', px: 9999, use: 'Pills and coins are fully round.' },
];

export const voice = [
  ['Buy US stocks without showing anyone how much you own.', 'Unlock seamless, next-gen investing.'],
  ['A batch settles once three investors have joined it.', 'Lightning-fast settlement.'],
  ['You need more cash to place this order.', 'Oops! Something went wrong.'],
  ['Bourse cannot read your balance.', 'Bank-grade security you can trust.'],
];

export const deviations = [
  ['Illustrations are allowed.', 'design.md prefers real interface over drawings. You asked to lift that rule, so the coins, the scale and the vault are part of the brand.'],
  ['Anton replaces the quiet display face.', 'design.md warns against heavy condensed type. The sample is built on it, so it is this page’s one loud idea, and it stays at its only weight of 400.'],
  ['Display type is not tightened.', 'design.md tightens tracking as type grows. Anton is already condensed, so it is set at zero, and the wordmark is opened by 3%.'],
  ['Two bands move instead of one.', 'design.md allows one looping element. The sample has a band at each end, so each one stops when it leaves the screen, and both can be paused.'],
  ['The phone menu drops down.', 'design.md suggests a full-height sheet. You asked for a drop-down menu, so it opens beneath the bar.'],
  ['Figures are large.', 'design.md bans big invented numbers. The figures 0, 3 and 1 are rules of the product, and each one completes a sentence.'],
];
