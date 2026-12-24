import { createRoot } from 'react-dom/client';
import '@fontsource/anton/latin-400.css';
import '@fontsource-variable/inter/wght.css';
import '../styles/tokens.css';
import '../styles/base.css';
import '../styles/components.css';
import '../landing/landing.css';
import './design.css';
import { DesignSystem } from './DesignSystem';

createRoot(document.getElementById('root')!).render(<DesignSystem />);
