/** Example figures for the marketing page. None of these are live prices. */
export type Asset = { symbol: string; name: string; mark: string; tone: string; ink?: string; price: number; units: number; change: number; handle: string; /** The example dividend for one share. */ dividend?: number; about: string };

export const assets: Asset[] = [
  { symbol: 'NVDAon', name: 'NVIDIA', mark: 'nvidia', tone: '#000000', ink: '#76b900', price: 182.4, units: 12.5, change: 1.72, handle: '0x7f3a91…c41e', dividend: 0.04, about: 'This token follows the share price of NVIDIA, which designs graphics and AI chips. It pays a dividend when NVIDIA does.' },
  { symbol: 'AAPLon', name: 'Apple', mark: 'apple', tone: '#ffffff', ink: '#000000', price: 228.65, units: 10, change: 0.38, handle: '0x18be04…9d72', dividend: 0.26, about: 'This token follows the share price of Apple, which makes the iPhone and the Mac. It pays a dividend when Apple does.' },
  { symbol: 'TSLAon', name: 'Tesla', mark: 'tesla', tone: '#e31937', ink: '#ffffff', price: 341.2, units: 4, change: -1.14, handle: '0xe290c7…05af', about: 'This token follows the share price of Tesla, which makes electric cars and batteries. Tesla does not pay a dividend.' },
  { symbol: 'T-bill fund', name: 'US Treasury bills', mark: 'treasury', tone: '#4355d6', price: 1.03, units: 1000, change: 0.01, handle: '0x5cd816…b3e8', about: 'This fund holds short-term loans to the US government. It pays no dividend, because the interest makes its price rise a little every day.' },
];
export const cash: { symbol: string; name: string; mark: string; tone: string; ink?: string; value: number; handle: string } = { symbol: 'cUSD', name: 'Cash', mark: 'coin', tone: '#0b6b2a', value: 640.2, handle: '0xa4076d…e21b' };

export const usd = (n: number) => n.toLocaleString('en-US', { style: 'currency', currency: 'USD' });
export const total = assets.reduce((sum, a) => sum + a.price * a.units, cash.value);
export const percent = (n: number) => `${n < 0 ? '−' : '+'}${Math.abs(n).toFixed(2)}%`;

/** A repeatable price-like line, so the charts look the same on every visit. */
export function series(seed: number, length = 64, drift = 0.35) {
  let s = seed, v = 50;
  return Array.from({ length }, (_, i) => {
    s = (s * 16807) % 2147483647;
    v += (s / 2147483647 - 0.5) * 16 + (50 + (i / length - 0.5) * 60 * drift - v) * 0.22;
    return v;
  });
}
export function linePath(points: number[], w: number, h: number) {
  const min = Math.min(...points), max = Math.max(...points);
  return points.map((p, i) => `${i ? 'L' : 'M'}${((i / (points.length - 1)) * w).toFixed(1)} ${(h - ((p - min) / (max - min)) * h).toFixed(1)}`).join('');
}
