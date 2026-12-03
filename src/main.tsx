import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import '@fontsource/plus-jakarta-sans/latin-500.css';
import '@fontsource/plus-jakarta-sans/latin-600.css';
import '@fontsource/plus-jakarta-sans/latin-700.css';
import '@fontsource/doto/latin-900.css';
import './styles.css';
import { App } from './App';
import { init, resumeAwake } from './state/store';
import { unlockAudio } from './lib/sound';

if ('serviceWorker' in navigator && import.meta.env.PROD) registerSW({ immediate: true });

// iOS: Ton und Wach-Video brauchen eine Nutzeraktion
window.addEventListener('pointerdown', () => {
  unlockAudio();
  resumeAwake();
});

const root = createRoot(document.getElementById('root')!);
void init().then(() =>
  root.render(
    <StrictMode>
      <App />
    </StrictMode>,
  ),
);
