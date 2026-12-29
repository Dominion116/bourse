import { Accordion } from '../components/Accordion';
import { Band } from '../components/Band';
import { Nav } from '../components/Nav';
import { StickyCta } from '../components/StickyCta';
import { ViewSlider } from '../components/ViewSlider';
import { Facts } from './Facts';
import { Footer } from './Footer';
import { Hero } from './Hero';
import { Showcase } from './Showcase';
import { Statement } from './Statement';
import { APP_URL, footerLines, heroLines, navItems, questions } from './content';

export function Landing() {
  return (
    <>
      <a className="skip" href="#main">Skip to the main content</a>
      <Nav items={navItems} accountHref={APP_URL} />
      <main id="main" tabIndex={-1}>
        <Hero band={<Band lines={heroLines} />} />
        <Statement />
        <Facts />
        <section className="public container" id="public" aria-labelledby="public-title">
          <div className="split">
            <h2 id="public-title" className="display public__title">The public record shows that you traded. Only you see how much.</h2>
            <p className="split__lede">This is one account seen from both sides. Drag the handle to compare what you can read with what everyone else can read. If you want to, you can also let an accountant read yours.</p>
          </div>
          <ViewSlider />
        </section>
        <Showcase />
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
      <StickyCta href={APP_URL}>Try it with test money</StickyCta>
    </>
  );
}
