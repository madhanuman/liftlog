import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource/plus-jakarta-sans/latin-500.css';
import '@fontsource/plus-jakarta-sans/latin-600.css';
import '@fontsource/plus-jakarta-sans/latin-700.css';
import '@fontsource/doto/latin-900.css';
import './styles.css';
import { App } from './App';
import { Crash, ErrorBoundary } from './components/Crash';
import { getState, init, resumeAwake, subscribe } from './state/store';
import { subscribeRoute } from './state/router';
import { startAppUpdate } from './lib/appUpdate';
import { unlockAudio } from './lib/sound';
import { startRestPush } from './lib/push';
import { startViewportFix } from './lib/viewportFix';

// Neue Version: sichtbar laden und einspielen, sobald kein Training läuft (lib/appUpdate.ts)
startAppUpdate(getState, subscribe, subscribeRoute);

// iOS: verschobene Tippflächen nach der Tastatur (lib/viewportFix.ts)
startViewportFix();

// iOS: Ton und Wach-Video brauchen eine Nutzeraktion
window.addEventListener('pointerdown', () => {
  unlockAudio();
  resumeAwake();
});

const root = createRoot(document.getElementById('root')!);
init()
  .then(() => {
    startRestPush(getState, subscribe);
    root.render(
      <StrictMode>
        <ErrorBoundary>
          <App />
        </ErrorBoundary>
      </StrictMode>,
    );
  })
  .catch((e: unknown) => root.render(<Crash error={e} />));
