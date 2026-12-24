import { useState, useSyncExternalStore } from 'react';
import { data } from '../data/preview';
import { AppHeader } from './AppHeader';
import { Home } from './Home';
import { Onboarding } from './Onboarding';
import { PrivacyDialog } from './PrivacyDialog';

export const useAccount = () => useSyncExternalStore(data.subscribe, data.getAccount);

/** The account decides the screen, so a refresh always returns people to where they were. */
export function App() {
  const account = useAccount();
  const [privacy, setPrivacy] = useState(false);
  const showPrivacy = () => setPrivacy(true);
  return (
    <>
      <a className="skip" href="#main">Skip to the main content</a>
      <AppHeader session={account.session} onPrivacy={showPrivacy} />
      {data.preview && <p className="preview">This is a preview. It uses example data, and nothing you do here reaches BNB Chain.</p>}
      {account.session && account.onboarded ? <Home onPrivacy={showPrivacy} /> : <Onboarding account={account} />}
      <PrivacyDialog open={privacy} onClose={() => setPrivacy(false)} />
    </>
  );
}
