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
import { CHECK_INTERVAL_MS, canUpdateNow, deferredUpdate, getUpdatePhase, setApplyUpdate, setUpdatePhase, shouldCheck } from './lib/update';
import { unlockAudio } from './lib/sound';
import { startRestPush } from './lib/push';

if ('serviceWorker' in navigator && import.meta.env.PROD) {
  // Neue Version: nie mitten im Training. Auf Home sofort, sonst per Banner «Jetzt laden» oder im Hintergrund.
  const apply = () => {
    setUpdatePhase('applying');
    void updateSW(true);
  };
  setApplyUpdate(apply);
  const update = deferredUpdate(
    () => canUpdateNow(getState(), window.location.hash, document.visibilityState === 'hidden'),
    apply,
  );
  let lastCheck = Date.now();
  const updateSW = registerSW({
    immediate: true,
    onNeedRefresh() {
      setUpdatePhase('ready');
      update.ready();
    },
    onRegisteredSW(_url, r) {
      if (!r) return;
      const check = () => {
        lastCheck = Date.now();
        void r.update().catch(() => undefined);
      };
      // Banner «Update wird geladen…», sobald eine neue Version heruntergeladen wird (nicht bei der Erstinstallation)
      r.addEventListener('updatefound', () => {
        const sw = r.installing;
        if (!sw || !navigator.serviceWorker.controller) return;
        setUpdatePhase('loading');
        sw.addEventListener('statechange', () => {
          if (sw.state === 'redundant' && getUpdatePhase() === 'loading') setUpdatePhase('none');
        });
      });
      // iOS hält die App lange im Speicher: bei jeder Rückkehr suchen (höchstens 1× pro Minute) und alle 30 Min
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible' && shouldCheck(lastCheck, Date.now())) check();
      });
      setInterval(() => {
        if (document.visibilityState === 'visible') check();
      }, CHECK_INTERVAL_MS);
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
