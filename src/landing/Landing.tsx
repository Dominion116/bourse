import { useState } from 'react';
import { Accordion } from '../components/Accordion';
import { Band } from '../components/Band';
import { Dialog } from '../components/Dialog';
import { Nav } from '../components/Nav';
import { ViewSlider } from '../components/ViewSlider';
import { Facts } from './Facts';
import { Footer } from './Footer';
import { Hero } from './Hero';
import { Showcase } from './Showcase';
import { Statement } from './Statement';
import { APP_URL, footerLines, heroLines, navItems, questions } from './content';

export function Landing() {
  const [waiting, setWaiting] = useState(false);
  const start = () => { if (APP_URL) location.href = APP_URL; else setWaiting(true); };
  return (
    <>
      <a className="skip" href="#main">Skip to the main content</a>
      <Nav items={navItems} onLogIn={start} onSignUp={start} />
      <main id="main" tabIndex={-1}>
        <Hero onStart={start} band={<Band lines={heroLines} />} />
        <Statement />
        <Facts />
        <section className="public container" id="public" aria-labelledby="public-title">
          <div className="split">
            <h2 id="public-title" className="display public__title">BscScan sees that you traded. Only you see how much.</h2>
            <p className="split__lede">This is one account seen from both sides. Drag the handle to compare what you can read with what everyone else can read.</p>
          </div>
          <ViewSlider />
        </section>
        <Showcase onStart={start} />
        <section className="questions container" id="questions" aria-labelledby="questions-title">
          <div className="questions__head">
            <h2 id="questions-title" className="headline">You may want to ask us these first.</h2>
            <a className="btn" href="#public">Compare both views</a>
          </div>
          <Accordion items={questions} />
        </section>
      </main>
      <Band lines={footerLines} />
      <Footer />
      <Dialog
        open={waiting}
        onClose={() => setWaiting(false)}
        title="Bourse is not open yet."
        actions={<><a className="btn btn--secondary btn--sm" href="#public" onClick={() => setWaiting(false)}>Compare both views</a><button type="button" className="btn btn--sm" onClick={() => setWaiting(false)}>Close this message</button></>}
      >
        <p>We are still building the testnet app. When it opens, you will sign in with your email and receive test dollars, so you can try everything without spending your own money.</p>
      </Dialog>
    </>
  );
}
