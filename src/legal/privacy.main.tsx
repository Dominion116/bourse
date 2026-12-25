import { createRoot } from 'react-dom/client';
import '@fontsource/anton/latin-400.css';
import '@fontsource-variable/inter/wght.css';
import '../styles/tokens.css';
import '../styles/base.css';
import '../styles/components.css';
import '../docs/docs.css';
import { Privacy } from './Privacy';

createRoot(document.getElementById('root')!).render(<Privacy />);
