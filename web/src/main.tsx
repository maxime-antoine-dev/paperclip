import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './styles/tokens.css';
import './styles/base.css';
import './styles/ui.css';
import './styles/app.css';
import './styles/board.css';
import './styles/library.css';
import './styles/ai.css';
import './styles/charts.css';
import './styles/write.css';
import './styles/doc-fonts.css';
import { App } from './app.tsx';
import { applyTheme } from './lib/theme.ts';
import { startServiceWorker } from './lib/sw.ts';
import { lang } from './lib/i18n.ts';

document.documentElement.lang = lang;
applyTheme();
matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => applyTheme());
startServiceWorker();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
