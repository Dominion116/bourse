import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { Accordion } from '../components/Accordion';
import { Band } from '../components/Band';
import { Coin, type CoinHandle } from '../components/Coin';
import { Dialog } from '../components/Dialog';
import { Nav } from '../components/Nav';
import { AssetScreen, OrderScreen, Phone, ShareScreen, Token } from '../components/Phone';
import { ViewSlider } from '../components/ViewSlider';
import { Alert, ArrowUpRight, Backspace, Check, ChevronDown, Handles, Home, Lock, Mark, Person, Search } from '../components/icons';
import { BatchScale, OrderCoin, Vault } from '../components/illustrations';
import { useEased, useScrollFrame } from '../lib/motion';
import { assets, percent, usd } from '../lib/sample';
import { heroLines, questions } from '../landing/content';
import { colors, deviations, radii, spacing, type, voice } from './data';

const SECTIONS = [
  ['brand', 'Brand'], ['color', 'Color'], ['type', 'Type'], ['space', 'Space and shape'], ['controls', 'Controls'], ['data', 'Data and states'],
  ['patterns', 'Patterns'], ['phones', 'Phones'], ['illustrations', 'Illustrations'], ['motion', 'Motion'], ['voice', 'Voice'], ['changes', 'Changes to the guide'],
] as const;
const items = SECTIONS.map(([id, label]) => ({ href: `#${id}`, label }));

function Section({ id, title, lede, children }: { id: string; title: string; lede: string; children: ReactNode }) {
  return (
    <section id={id} className="ds" aria-labelledby={`${id}-title`}>
      <header className="ds__head"><h2 id={`${id}-title`} className="display">{title}</h2><p>{lede}</p></header>
      {children}
    </section>
  );
}
const Block = ({ title, children }: { title: string; children: ReactNode }) => <div className="ds__block"><h3>{title}</h3>{children}</div>;

const luminance = (rgb: number[]) => {
  const [r, g, b] = rgb.map((v) => { const c = v / 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const toRgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const contrast = (a: string, b: string) => { const [x, y] = [luminance(toRgb(a)), luminance(toRgb(b))].sort((m, n) => n - m); return (x + 0.05) / (y + 0.05); };
const fullHex = (v: string) => { const h = v.trim(); return h.length === 4 ? `#${[...h.slice(1)].map((c) => c + c).join('')}` : h; };

/** Swatches read their values from the live CSS, so this page cannot drift from the tokens. */
function Palette({ theme }: { theme: 'light' | 'dark' }) {
  const root = useRef<HTMLDivElement>(null);
  const [values, setValues] = useState<Record<string, string>>({});
  const [copied, setCopied] = useState('');
  useEffect(() => {
    const css = getComputedStyle(root.current!);
    const names = new Set(colors.flatMap((c) => (c.on ? [c.token, c.on] : [c.token])));
    setValues(Object.fromEntries([...names].map((n) => [n, fullHex(css.getPropertyValue(`--color-${n}`))])));
  }, []);
  const copy = async (hex: string) => { try { await navigator.clipboard.writeText(hex); setCopied(hex); } catch { setCopied(''); } };
  return (
    <div ref={root} data-theme={theme} className="palette">
      <p className="palette__title">{theme === 'light' ? 'Light sections use these values.' : 'Dark sections use these values.'}</p>
      <ul className="palette__grid">
        {colors.map((c) => {
          const hex = values[c.token] ?? '';
          const ratio = c.on && hex ? contrast(hex, values[c.on]) : 0;
          return (
            <li key={c.token}>
              <button type="button" className="swatch" onClick={() => copy(hex)}>
                <span className="sr-only">Copy this color: </span>
                <span className="swatch__chip" style={c.text && c.on !== 'canvas' ? { background: `var(--color-${c.on})`, color: `var(--color-${c.token})` } : { background: `var(--color-${c.token})` }}>{c.text && c.on !== 'canvas' && 'Aa'}</span>
                <span className="swatch__name">{c.token}</span>
                <span className="swatch__hex num">{copied === hex && hex ? 'It is copied.' : hex.toUpperCase()}</span>
                <span className="swatch__role">{c.role}</span>
                {ratio > 0 && <span className="swatch__ratio num">It reaches {ratio.toFixed(1)}:1 on {c.on}.</span>}
              </button>
            </li>
          );
        })}
      </ul>
      <p className="sr-only" role="status">{copied && `${copied} is copied.`}</p>
    </div>
  );
}

function EmailForm() {
  const [error, setError] = useState('');
  const [done, setDone] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const ok = /^\S+@\S+\.\S+$/.test(input.current!.value);
    setError(ok ? '' : 'Enter an email address that includes an @ sign and a domain.');
    setDone(ok);
    if (!ok) input.current!.focus();
  };
  return (
    <form className="ds__form" noValidate onSubmit={submit}>
      <div className="field">
        <label htmlFor="ds-email">Your email address</label>
        <input ref={input} id="ds-email" type="email" inputMode="email" autoComplete="email" placeholder="you@example.com" aria-invalid={!!error} aria-describedby="ds-email-help" />
        <p id="ds-email-help" className={`field__help ${error ? 'field__help--error' : ''}`} role={error ? 'alert' : undefined}>{error || (done ? 'That address works.' : 'We only use it to sign you in.')}</p>
      </div>
      <button className="btn btn--sm" type="submit">Check this address</button>
    </form>
  );
}

function CoinBench() {
  const coin = useRef<CoinHandle>(null);
  const [value, setValue] = useState(35);
  const eased = useEased(1, ([a]) => coin.current?.turn(a), 0.12);
  useEffect(() => { eased.target[0] = (value / 180) * Math.PI; eased.kick(); }, [value, eased]);
  return (
    <div className="bench">
      <Coin ref={coin} size={180} rotate={-20} />
      <label className="bench__label"><span>Turn the coin</span><input type="range" min="0" max="360" value={value} onChange={(e) => setValue(Number(e.target.value))} aria-valuetext={`The coin is turned by ${value} degrees.`} /></label>
    </div>
  );
}

const EASES = [['ease-out', 'Menus, dialogs and presses use this.', '200ms'], ['ease-out-expo', 'The hero and the vault use this.', '700ms'], ['ease-standard', 'Color changes use this.', '150ms']] as const;
function Motion() {
  const [on, setOn] = useState(false);
  return (
    <>
      <div className="ds__list">
        {EASES.map(([name, use, dur]) => (
          <div key={name} className="ease">
            <div><p className="swatch__name">{name}</p><p className="subtle">{use} It lasts {dur.replace('ms', ' ms')}.</p></div>
            <div className="ease__track"><span data-on={on} style={{ transitionTimingFunction: `var(--${name})`, transitionDuration: dur }}><i /></span></div>
          </div>
        ))}
      </div>
      <button type="button" className="btn btn--sm" onClick={() => setOn(!on)}>Play the three curves</button>
    </>
  );
}

export function DesignSystem() {
  const [active, setActive] = useState('brand');
  const [dialog, setDialog] = useState(false);
  const [shared, setShared] = useState(true);
  const [range, setRange] = useState('1W');
  const [busy, setBusy] = useState(false);
  useScrollFrame(() => {
    const line = innerHeight * 0.35;
    const now = SECTIONS.findLast(([id]) => (document.getElementById(id)?.getBoundingClientRect().top ?? Infinity) <= line);
    setActive(now?.[0] ?? 'brand');
  });
  useEffect(() => {
    if (!busy) return;
    const t = setTimeout(() => setBusy(false), 1800);
    return () => clearTimeout(t);
  }, [busy]);

  return (
    <>
      <a className="skip" href="#main">Skip to the main content</a>
      <Nav items={items} showLinks={false} />
      <div className="container ds__layout">
        <nav className="ds__side" aria-label="Sections"><ul>{SECTIONS.map(([id, label]) => <li key={id}><a href={`#${id}`} aria-current={active === id ? 'true' : undefined}>{label}</a></li>)}</ul></nav>
        <main id="main" tabIndex={-1}>
          <div className="ds__intro">
            <h1 className="display">Every Bourse screen starts here.</h1>
            <p>This page holds the colors, type, components, drawings and movement that Bourse is built from. Everything on it is the real component, so what you try here behaves the same way in the product.</p>
          </div>

          <Section id="brand" title="The mark is a B made of three pieces." lede="The bar, the half-round and the coin each stay solid. Use one color, and leave a gap as wide as the bar around it.">
            <div className="ds__marks">
              <div className="ds__mark" data-theme="light" style={{ background: 'var(--color-surface)' }}><Mark size={96} /></div>
              <div className="ds__mark" data-theme="dark"><Mark size={96} /></div>
              <div className="ds__mark ds__mark--band"><Mark size={96} /></div>
            </div>
          </Section>

          <Section id="color" title="Two grays and one indigo do the work." lede="Pages are pale gray with near-black ink. Indigo marks focus, switches and data. Select a swatch to copy its value.">
            <Palette theme="light" /><Palette theme="dark" />
          </Section>

          <Section id="type" title="Anton speaks and Inter explains." lede="Anton is reserved for a few large statements on each page. Inter carries everything a person has to read or use.">
            <ul className="ds__type">{type.map((t) => (
              <li key={t.name}>
                <div><p className="swatch__name">{t.name}</p><p className="subtle">{t.spec}. {t.use}</p></div>
                <p className={`ds__sample ${t.className}`} style={{ fontSize: t.size }}>{t.sample}</p>
              </li>))}
            </ul>
          </Section>

          <Section id="space" title="Everything sits on a 4px grid." lede="Leave at least twice as much space between groups as you leave inside them. Sections are 80 to 128px apart.">
            <Block title="These are the spacing steps."><ul className="ds__space">{spacing.map((s) => <li key={s}><span className="num">{s}px</span><i style={{ width: s }} /></li>)}</ul></Block>
            <Block title="Each corner radius has one job."><ul className="ds__radii">{radii.map((r) => <li key={r.token}><i style={{ borderRadius: `var(--radius-${r.token})` }} /><p>{r.use}</p></li>)}</ul></Block>
          </Section>

          <Section id="controls" title="Controls say what they do." lede="Every button begins with a verb. Press one, or move through them with the Tab key, to see each state.">
            <Block title="There are four button styles, and each view fills only one.">
              <div className="ds__row">
                <button type="button" className="btn">Try it with test money</button>
                <button type="button" className="btn btn--accent">Settle this batch</button>
                <button type="button" className="btn btn--secondary">Compare both views</button>
                <button type="button" className="btn btn--ghost">Cancel this order</button>
              </div>
            </Block>
            <Block title="Buttons explain why they wait.">
              <div className="ds__row">
                <button type="button" className="btn" aria-busy={busy} onClick={() => setBusy(true)}>{busy && <span className="spinner" />}Encrypt this amount</button>
                <button type="button" className="btn" aria-disabled="true" aria-describedby="why">Place the order</button>
                <p id="why" className="subtle">You need to type an amount first.</p>
              </div>
            </Block>
            <Block title="Fields keep their label and explain errors."><EmailForm /></Block>
            <Block title="Switches and ranges change right away.">
              <div className="ds__row">
                <label className="switch"><input type="checkbox" role="switch" checked={shared} onChange={(e) => setShared(e.target.checked)} /><span className="switch__track" /><span>Share with your accountant</span></label>
                <div className="segmented" role="group" aria-label="Chart range">{['1D', '1W', '1M', '1Y'].map((r) => <button key={r} type="button" aria-pressed={range === r} onClick={() => setRange(r)}>{r}</button>)}</div>
              </div>
            </Block>
            <Block title="Icons share a 2px line."><div className="ds__row ds__icons">{[Home, Search, Person, Lock, Check, Alert, ArrowUpRight, ChevronDown, Handles, Backspace].map((I, i) => <I key={i} width="24" height="24" />)}</div></Block>
          </Section>

          <Section id="data" title="Numbers line up and states use words." lede="Figures are tabular and aligned to the right. A color never carries meaning without a sign, an icon or a label.">
            <Block title="Asset rows show a sign as well as a color.">
              <div className="card ds__assets">{assets.map((a) => <div key={a.symbol} className="ds__asset"><Token mark={a.mark} tone={a.tone} ink={a.ink} /><div><p className="swatch__name">{a.symbol}</p><p className="subtle">{a.name}</p></div><p className="num swatch__name">{usd(a.price)}</p><p className="num" style={{ color: `var(--color-on-${a.change < 0 ? 'danger' : 'success'})` }}>{percent(a.change)}</p></div>)}</div>
            </Block>
            <Block title="Badges name the state."><div className="ds__row"><span className="badge badge--success"><Check width="12" height="12" />Settled</span><span className="badge badge--warning"><Alert width="12" height="12" />Alone in batch</span><span className="badge badge--danger"><Alert width="12" height="12" />Failed</span><span className="badge"><Lock width="12" height="12" />Private</span></div></Block>
            <Block title="Empty, loading and failed views stay helpful.">
              <div className="ds__states">
                <div className="card"><Coin size={72} angle={0.5} rotate={-20} /><p className="swatch__name">You have not bought anything yet.</p><p className="subtle">Your shares will appear here after your first order settles.</p></div>
                <div className="card" aria-busy="true"><div className="skeleton" style={{ height: 72, width: 72, borderRadius: '50%' }} /><p className="swatch__name">Your balance is being decrypted.</p><div className="skeleton" /><div className="skeleton" style={{ width: '70%' }} /></div>
                <div className="card"><span style={{ color: 'var(--color-on-danger)' }}><Alert width="40" height="40" /></span><p className="swatch__name">The batch did not settle.</p><p className="subtle">Your cash has not moved. You can try again now.</p></div>
              </div>
            </Block>
          </Section>

          <Section id="patterns" title="Larger pieces are reused whole." lede="These are the same components that the landing page uses, with the same content rules.">
            <Block title="The band carries full sentences and can be paused."><Band lines={heroLines} /></Block>
            <Block title="The slider compares two sides of one account."><ViewSlider /></Block>
            <Block title="Questions open one at a time."><Accordion items={questions.slice(0, 3)} initial={0} /></Block>
            <Block title="Dialogs repeat the consequence on the button."><button type="button" className="btn btn--secondary btn--sm" onClick={() => setDialog(true)}>Open an example dialog</button></Block>
          </Section>

          <Section id="phones" title="Phones show the product at work." lede="Each phone is drawn in HTML and scales from one width value. The keypad, the chart ranges and the switch all respond.">
            <div className="ds__phones">
              <Phone label="An example stock page"><AssetScreen interactive /></Phone>
              <Phone label="An example order page"><OrderScreen /></Phone>
              <Phone label="An example sharing page"><ShareScreen shared={shared} onChange={setShared} /></Phone>
            </div>
          </Section>

          <Section id="illustrations" title="Drawings answer your hand." lede="They use black line, white paper, one indigo fade and a dotted shadow. Move across them, or select them, to see how they react.">
            <div className="ds__illus">
              <figure><div className="ds__canvas"><OrderCoin /></div><figcaption>An order goes round. Select it to turn the ribbon.</figcaption></figure>
              <figure><div className="ds__canvas"><BatchScale /></div><figcaption>A batch finds its balance. Move across it to tip the beam.</figcaption></figure>
              <figure><div className="ds__canvas"><Vault /></div><figcaption>Your holdings are locked. Select it to lift the shield.</figcaption></figure>
              <figure><div className="ds__canvas"><CoinBench /></div><figcaption>The coin has real thickness. Drag the slider to rotate it.</figcaption></figure>
            </div>
          </Section>

          <Section id="motion" title="Movement explains what changed." lede="Only position, scale, opacity and clipping move. People who ask their device for less motion get the finished state straight away."><Motion /></Section>

          <Section id="voice" title="We write the way we would speak." lede="Copy is made of complete sentences with a subject and a fact. If a claim cannot be checked, we leave it out.">
            <div className="ds__voice"><div className="ds__voicehead"><p>We write this.</p><p>We do not write this.</p></div>{voice.map(([yes, no]) => <div key={yes}><p className="swatch__name">{yes}</p><p className="subtle">{no}</p></div>)}</div>
          </Section>

          <Section id="changes" title="We changed six rules in the guide." lede="design.md is the base for everything else. These are the places where the sample or the brief came first.">
            <dl className="ds__changes">{deviations.map(([what, why]) => <div key={what}><dt>{what}</dt><dd>{why}</dd></div>)}</dl>
          </Section>
        </main>
      </div>
      <Dialog open={dialog} onClose={() => setDialog(false)} title="Do you want to stop sharing?" actions={<><button type="button" className="btn btn--secondary btn--sm" onClick={() => setDialog(false)}>Keep sharing</button><button type="button" className="btn btn--sm" onClick={() => { setShared(false); setDialog(false); }}>Stop sharing</button></>}><p>Your accountant will lose access to your balances and dividends from this moment on.</p></Dialog>
    </>
  );
}
