/**
 * iOS: Nach dem Schliessen der Zahlentastatur (oder Rückkehr in die App) bleibt die Seite manchmal um ein paar
 * Pixel verschoben. Alle Screens sind `position: fixed`, darum stimmen dann Optik und Tippflächen nicht mehr
 * überein (Plus trifft z.B. den Satz-Chip darunter). Die Seite selbst scrollt nie, also zurück auf 0.
 */
const typing = () => {
  const el = document.activeElement;
  return el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement;
};

export function resetViewport(): void {
  if (typing()) return;
  if (window.scrollX || window.scrollY) window.scrollTo(0, 0);
}

export function startViewportFix(): void {
  const later = () => setTimeout(resetViewport, 60);
  document.addEventListener('focusout', later);
  window.addEventListener('scroll', later, { passive: true });
  window.visualViewport?.addEventListener('resize', later);
  document.addEventListener('visibilitychange', later);
  window.addEventListener('pageshow', later);
}
