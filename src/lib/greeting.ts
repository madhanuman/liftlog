/** Zufällig, aber nie zweimal hintereinander das gleiche. */
export function pickGreeting(files: string[], last: string | null, rnd = Math.random): string | null {
  if (!files.length) return null;
  const pool = files.length > 1 ? files.filter((f) => f !== last) : files;
  return pool[Math.floor(rnd() * pool.length)] ?? pool[0];
}
