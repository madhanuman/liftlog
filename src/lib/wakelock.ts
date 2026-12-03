let wanted = false;
let sentinel: WakeLockSentinel | null = null;
let video: HTMLVideoElement | null = null;

async function requestLock(): Promise<boolean> {
  try {
    if (!('wakeLock' in navigator)) return false;
    sentinel = await navigator.wakeLock.request('screen');
    sentinel.addEventListener('release', () => {
      sentinel = null;
    });
    return true;
  } catch {
    return false;
  }
}

/** Fallback: stummes Video in Schleife hält iOS wach. */
function startVideo(): void {
  if (!video) {
    video = document.createElement('video');
    video.setAttribute('playsinline', '');
    video.setAttribute('muted', '');
    video.muted = true;
    video.loop = true;
    video.src = `${import.meta.env.BASE_URL}wake.mp4`;
    Object.assign(video.style, { position: 'fixed', width: '1px', height: '1px', opacity: '0.01', pointerEvents: 'none', left: '0', top: '0' });
    document.body.appendChild(video);
  }
  void video.play().catch(() => undefined);
}

function stopVideo(): void {
  video?.pause();
}

/** Bildschirm anlassen; am besten aus einer Nutzeraktion aufrufen. */
export async function keepAwake(on: boolean): Promise<void> {
  wanted = on;
  if (!on) {
    await sentinel?.release().catch(() => undefined);
    sentinel = null;
    stopVideo();
    return;
  }
  if (sentinel) return;
  const ok = await requestLock();
  // iOS-Home-Screen-Apps halten den Wake Lock nicht überall zuverlässig: Video zusätzlich.
  const ios = /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  if (!ok || ios) startVideo();
}

if (typeof document !== 'undefined') {
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && wanted && !sentinel) void keepAwake(true);
  });
}
