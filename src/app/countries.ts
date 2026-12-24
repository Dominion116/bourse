/** Every country name the browser knows, so the list stays current without a data file. */
export function countries(): { code: string; name: string }[] {
  const names = new Intl.DisplayNames('en', { type: 'region' });
  const skip = new Set(['EU', 'EZ', 'UN', 'XA', 'XB', 'QO', 'ZZ', 'AC', 'CP', 'CQ', 'DG', 'EA', 'IC', 'TA']);
  const letters = [...'ABCDEFGHIJKLMNOPQRSTUVWXYZ'];
  return letters.flatMap((a) => letters.map((b) => a + b))
    .filter((c) => !skip.has(c) && Intl.getCanonicalLocales(`und-${c}`)[0] === `und-${c}`)
    .map((code) => ({ code, name: names.of(code) ?? code }))
    .filter(({ code, name }) => name !== code && !name.startsWith('Unknown'))
    .sort((x, y) => x.name.localeCompare(y.name, 'en'));
}
