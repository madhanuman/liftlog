import type { Exercise, Plan } from '../types';

/** Stand des Übungskatalogs. Höher = neue Übungen/Umbenennungen werden einmalig ergänzt. */
export const CATALOG_VERSION = 2;

const ex = (id: string, name: string, short: string, muscle: string, image: string, stepKg: number, bodyweight = false): Exercise => ({
  id,
  name,
  short,
  muscle,
  image,
  stepKg,
  bodyweight,
});

/** Katalog-Erweiterung v2: Alternativen für «Ersetzen». */
export const CATALOG_V2: Exercise[] = [
  ex('smith-schraegbank', 'Schrägbankdrücken an der Multipresse', 'Smith Schräg', 'Brust', '32_smith-schraegbank.webp', 2.5),
  ex('klimmzuege', 'Klimmzüge (Körpergewicht + Zusatzgewicht)', 'Klimmzüge', 'Rücken', '33_klimmzuege.webp', 2.5, true),
  ex('latzug-breit', 'Latzug (breiter Griff)', 'Latzug breit', 'Rücken', '34_latzug-breit.webp', 1.5),
  ex('kh-rudern-einarmig', 'Einarmiges Kurzhantel-Rudern', 'KH-Rudern', 'Rücken', '35_kh-rudern-einarmig.webp', 2),
  ex('maschinen-rudern', 'Rudern an der Maschine (brustgestützt)', 'Maschinen-Rudern', 'Rücken', '36_maschinen-rudern.webp', 2.5),
  ex('kh-schulterdruecken', 'Kurzhantel-Schulterdrücken (sitzend)', 'KH-Schulterdrücken', 'Vordere Schulter', '37_kh-schulterdruecken.webp', 2),
  ex('kabel-reverse-fly', 'Reverse Fly (Kabel)', 'Kabel-Reverse-Fly', 'Hintere Schulter', '38_kabel-reverse-fly.webp', 1.25),
  ex('face-pulls', 'Face Pulls (Seil)', 'Face Pulls', 'Hintere Schulter', '39_face-pulls.webp', 1.25),
  ex('schraegbank-curl', 'Schrägbank-Curl (Kurzhantel)', 'Schrägbank-Curl', 'Bizeps', '40_schraegbank-curl.webp', 2),
  ex('hammer-curl', 'Hammer Curl (Kurzhantel)', 'Hammer Curl', 'Bizeps', '41_hammer-curl.webp', 2),
  ex('pushdown-stange', 'Trizeps-Pushdown (Stange)', 'Pushdown Stange', 'Trizeps', '42_pushdown-stange.webp', 1.25),
  ex('skull-crusher', 'Skull Crusher (SZ-Stange)', 'Skull Crusher', 'Trizeps', '43_skull-crusher.webp', 2.5),
  ex('kabel-kickback', 'Kabel-Kickback', 'Kickback', 'Trizeps', '44_kabel-kickback.webp', 1.25),
  ex('dips', 'Dips (Körpergewicht + Zusatzgewicht)', 'Dips', 'Trizeps', '45_dips.webp', 2.5, true),
  ex('bulgarian-split-squat', 'Bulgarian Split Squat (Kurzhantel)', 'Split Squat', 'Quadrizeps', '46_bulgarian-split-squat.webp', 2),
  ex('liegender-beinbeuger', 'Liegender Beinbeuger', 'Beinbeuger liegend', 'Hamstrings', '47_liegender-beinbeuger.webp', 2.5),
  ex('rumaenisches-kreuzheben', 'Rumänisches Kreuzheben (Kurzhantel)', 'Rum. Kreuzheben', 'Hamstrings', '48_rumaenisches-kreuzheben.webp', 2),
];

/** Umbenennungen v2 – nur wenn der Name noch dem alten Seed-Namen entspricht. */
const RENAME_V2: { id: string; from: string; name: string; fromShort: string; short: string }[] = [
  { id: 'brustgestuetztes-rudern', from: 'Brustgestütztes Rudern (T-Bar/Maschine)', name: 'T-Bar-Rudern (brustgestützt)', fromShort: 'Rudern', short: 'T-Bar-Rudern' },
];

/**
 * Bringt einen Plan auf den aktuellen Katalogstand. Ergänzt fehlende Übungen
 * (gelöschte bleiben gelöscht, weil der Stand danach gespeichert ist), ändert
 * keine Einheiten und keinen Verlauf.
 */
export function migratePlan(plan: Plan): { plan: Plan; changed: boolean } {
  if ((plan.catalog ?? 1) >= CATALOG_VERSION) return { plan, changed: false };
  const ids = new Set(plan.exercises.map((e) => e.id));
  const exercises = plan.exercises.map((e) => {
    const r = RENAME_V2.find((x) => x.id === e.id);
    if (!r || e.name !== r.from) return e;
    return { ...e, name: r.name, short: !e.short || e.short === r.fromShort ? r.short : e.short };
  });
  for (const e of CATALOG_V2) if (!ids.has(e.id)) exercises.push({ ...e });
  return { plan: { ...plan, exercises, catalog: CATALOG_VERSION }, changed: true };
}

/** Verwandte Muskeln für «Ähnlich» beim Ersetzen. */
export const RELATED: Record<string, string[]> = {
  Brust: ['Trizeps', 'Vordere Schulter'],
  Rücken: ['Bizeps', 'Hintere Schulter'],
  'Vordere Schulter': ['Seitliche Schulter', 'Hintere Schulter'],
  'Seitliche Schulter': ['Vordere Schulter', 'Hintere Schulter'],
  'Hintere Schulter': ['Seitliche Schulter', 'Vordere Schulter'],
  Bizeps: ['Rücken'],
  Trizeps: ['Brust'],
  Quadrizeps: ['Hamstrings'],
  Hamstrings: ['Quadrizeps'],
};
