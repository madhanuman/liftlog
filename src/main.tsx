import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import '@fontsource/plus-jakarta-sans/latin-500.css';
import '@fontsource/plus-jakarta-sans/latin-600.css';
import '@fontsource/plus-jakarta-sans/latin-700.css';
import '@fontsource/doto/latin-900.css';
import './styles.css';
import { App } from './App';
import { Crash, ErrorBoundary } from './components/Crash';
import { getState, init, resumeAwake, subscribe } from './state/store';
import { subscribeRoute } from './state/router';
import { canUpdateNow, deferredUpdate } from './lib/update';
import { unlockAudio } from './lib/sound';
import { startRestPush } from './lib/push';

if ('serviceWorker' in navigator && import.meta.env.PROD) {
  // Neue Version: nie mitten im Training, sondern sobald nichts läuft (Home oder App im Hintergrund)
  const update = deferredUpdate(
    () => canUpdateNow(getState(), window.location.hash, document.visibilityState === 'hidden'),
    () => void updateSW(true),
  );
  let lastCheck = Date.now();
  const updateSW = registerSW({
    immediate: true,
    onNeedRefresh: update.ready,
    onRegisteredSW(_url, r) {
      // iOS hält die App lange im Speicher: beim Zurückkehren nach einer neuen Version schauen (höchstens alle 10 Min)
      document.addEventListener('visibilitychange', () => {
        if (!r || document.visibilityState !== 'visible' || Date.now() - lastCheck < 10 * 60_000) return;
        lastCheck = Date.now();
        void r.update().catch(() => undefined);
      });
    },
  });
  subscribe(update.check);
  subscribeRoute(update.check);
  document.addEventListener('visibilitychange', update.check);
}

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
