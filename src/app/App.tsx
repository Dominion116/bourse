import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { data } from '../data';
import { ActivityPage } from './Activity';
import { AppHeader } from './AppHeader';
import { AssetPage } from './AssetPage';
import { Home } from './Home';
import { IncomePage } from './Income';
import { InvestPage } from './Invest';
import { Identity, Onboarding } from './Onboarding';
import { OrderSheet } from './OrderSheet';
import { PlansPage } from './Plans';
import { PrivacyDialog } from './PrivacyDialog';
import { PublicPage } from './PublicView';
import { ClientPage, SharingPage } from './Sharing';
import { Shell } from './Shell';
import { StatementsPage } from './Statements';
import { Page } from './parts';
import { go, href, parts, useRoute } from './router';
import { StoreProvider, findAsset, useAccount, useStore } from './store';

function screen(route: string): ReactNode {
  const [first, second, third] = parts(route);
  switch (first) {
    case undefined: return <Home />;
    case 'invest': { const asset = findAsset(second); if (!second) return <InvestPage />; if (asset) return <AssetPage asset={asset} />; break; }
    case 'plans': return <PlansPage symbol={second === 'new' ? third ?? '' : undefined} />;
    case 'income': return <IncomePage />;
    case 'activity': return <ActivityPage />;
    case 'public': return <PublicPage />;
    case 'sharing': return second === 'clients' && third ? <ClientPage address={third} /> : <SharingPage clients={second === 'clients'} />;
    case 'statements': return <StatementsPage />;
    case 'identity': return <RenewPage />;
  }
  return <Page tab="Not found" title="This screen does not exist." lede="The address may have a typo, or the screen may have moved."><a className="btn" href={href()}>Go to your portfolio</a></Page>;
}

function RenewPage() {
  const { say } = useStore();
  useEffect(() => { document.title = 'Your identity check | Bourse'; }, []);
  return <main id="main" tabIndex={-1} className="page"><section className="card renew"><Identity renewing="early" onDone={() => { go(); say('Your identity check is renewed for a year.'); }} /></section></main>;
}

/** The account decides the screen, so a refresh always returns people to where they were. */
export function App() {
  const account = useAccount();
  const route = useRoute();
  const [privacy, setPrivacy] = useState(false);
  const showPrivacy = useCallback(() => setPrivacy(true), []);
  // The contracts refuse trades once an identity check has run out, so it is renewed before anything else.
  const inside = !!account.session && account.verified && account.onboarded;
  return (
    <>
      <a className="skip" href="#main">Skip to the main content</a>
      <AppHeader session={account.session} full={inside} onPrivacy={showPrivacy} />
      {data.preview && <aside className="preview" aria-label="About this preview">This is a preview. It uses example data, and nothing you do here reaches BNB Chain.</aside>}
      {inside ? (
        <StoreProvider key={account.session!.address} showPrivacy={showPrivacy}>
          <Shell><div className="shell__page" key={route}>{screen(route)}</div></Shell>
          <OrderSheet />
        </StoreProvider>
      ) : <Onboarding account={account} />}
      <PrivacyDialog open={privacy} onClose={() => setPrivacy(false)} />
    </>
  );
}
