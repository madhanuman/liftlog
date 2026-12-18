export function dayPhase(hour: number) {
  if (hour < 5 || hour >= 21) return 'night';
  if (hour < 11) return 'morning';
  if (hour < 17) return 'day';
  return 'evening';
}

const motifs = { morning: /goku|rock-lee/, day: /yuji|mash|saitama/, evening: /todo|baki|zoro/, night: /toji|zoro/ };
export const greetings = { morning: 'Guten Morgen', day: 'Hey', evening: 'Guten Abend', night: 'Hey' };

/** Zufällig, aber nie zweimal hintereinander das gleiche. */
export function pickGreeting(files: string[], last: string | null, rnd = Math.random, hour?: number): string | null {
  if (!files.length) return null;
  const pool = files.length > 1 ? files.filter((f) => f !== last) : files;
  // Die Tageszeit begünstigt einzelne Aufwärmmotive. Alle Bilder bleiben in der Rotation.
  const prefer = hour == null ? null : motifs[dayPhase(hour)];
  const weighted = prefer ? [...pool, ...pool.filter((f) => prefer.test(f))] : pool;
  return weighted[Math.floor(rnd() * weighted.length)] ?? pool[0];
}
