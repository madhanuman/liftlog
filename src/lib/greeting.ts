/** Zufällig, aber nie zweimal hintereinander das gleiche. */
export function pickGreeting(files: string[], last: string | null, rnd = Math.random, hour?: number): string | null {
  if (!files.length) return null;
  const pool = files.length > 1 ? files.filter((f) => f !== last) : files;
  // Die Tageszeit begünstigt einzelne Aufwärmmotive. Alle Bilder bleiben in der Rotation.
  const prefer = hour == null ? null : hour < 12 ? /goku|rock-lee/ : hour < 18 ? /yuji|mash|saitama/ : /zoro|toji|todo|baki/;
  const weighted = prefer ? [...pool, ...pool.filter((f) => prefer.test(f))] : pool;
  return weighted[Math.floor(rnd() * weighted.length)] ?? pool[0];
}
