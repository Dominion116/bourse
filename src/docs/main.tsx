import { createRoot } from 'react-dom/client';
import '@fontsource/anton/latin-400.css';
import '@fontsource-variable/inter/wght.css';
import '../styles/tokens.css';
import '../styles/base.css';
import '../styles/components.css';
import './docs.css';
import { Docs } from './Docs';

createRoot(document.getElementById('root')!).render(<Docs />);
