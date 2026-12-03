import type { Exercise, Plan, Workout } from '../types';

/** Stand des Übungskatalogs/Plans. Höher = neue Übungen, Umbenennungen oder Planänderungen werden einmalig angewendet. */
export const CATALOG_VERSION = 4;

const ex = (id: string, name: string, short: string, muscle: string, image: string, stepKg: number, bodyweight = false): Exercise => ({
  id,
  name,
  short,
  muscle,
  image,
  stepKg,
  bodyweight,
});

/** Katalog-Erweiterung v2: Alternativen für «Ersetzen» (Bilder pro Muskel, v3). */
export const CATALOG_V2: Exercise[] = [
  ex('smith-schraegbank', 'Schrägbankdrücken an der Multipresse', 'Smith Schräg', 'Brust', 'm_brust.webp', 2.5),
  ex('klimmzuege', 'Klimmzüge (Körpergewicht + Zusatzgewicht)', 'Klimmzüge', 'Rücken', 'm_ruecken.webp', 2.5, true),
  ex('latzug-breit', 'Latzug (breiter Griff)', 'Latzug breit', 'Rücken', 'm_ruecken.webp', 1.5),
  ex('kh-rudern-einarmig', 'Einarmiges Kurzhantel-Rudern', 'KH-Rudern', 'Rücken', 'm_ruecken.webp', 2),
  ex('maschinen-rudern', 'Rudern an der Maschine (brustgestützt)', 'Maschinen-Rudern', 'Rücken', 'm_ruecken.webp', 2.5),
  ex('kh-schulterdruecken', 'Kurzhantel-Schulterdrücken (sitzend)', 'KH-Schulterdrücken', 'Vordere Schulter', 'm_schulter-vorne.webp', 2),
  ex('kabel-reverse-fly', 'Reverse Fly (Kabel)', 'Kabel-Reverse-Fly', 'Hintere Schulter', 'm_schulter-hinten.webp', 1.25),
  ex('face-pulls', 'Face Pulls (Seil)', 'Face Pulls', 'Hintere Schulter', 'm_schulter-hinten.webp', 1.25),
  ex('schraegbank-curl', 'Schrägbank-Curl (Kurzhantel)', 'Schrägbank-Curl', 'Bizeps', 'm_bizeps.webp', 2),
  ex('hammer-curl', 'Hammer Curl (Kurzhantel)', 'Hammer Curl', 'Bizeps', 'm_bizeps.webp', 2),
  ex('pushdown-stange', 'Trizeps-Pushdown (Stange)', 'Pushdown Stange', 'Trizeps', 'm_trizeps.webp', 1.25),
  ex('skull-crusher', 'Skull Crusher (SZ-Stange)', 'Skull Crusher', 'Trizeps', 'm_trizeps.webp', 2.5),
  ex('kabel-kickback', 'Kabel-Kickback', 'Kickback', 'Trizeps', 'm_trizeps.webp', 1.25),
  ex('dips', 'Dips (Körpergewicht + Zusatzgewicht)', 'Dips', 'Trizeps', 'm_trizeps.webp', 2.5, true),
  ex('bulgarian-split-squat', 'Bulgarian Split Squat (Kurzhantel)', 'Split Squat', 'Quadrizeps', 'm_quadrizeps.webp', 2),
  ex('liegender-beinbeuger', 'Liegender Beinbeuger', 'Beinbeuger liegend', 'Hamstrings', 'm_hamstrings.webp', 2.5),
  ex('rumaenisches-kreuzheben', 'Rumänisches Kreuzheben (Kurzhantel)', 'Rum. Kreuzheben', 'Hamstrings', 'm_hamstrings.webp', 2),
];

/** v2 hatte Platzhalter-Dateinamen pro Übung; v3 nutzt die Muskelbilder. */
const V2_IMAGES: Record<string, string> = {
  'smith-schraegbank': '32_smith-schraegbank.webp',
  'klimmzuege': '33_klimmzuege.webp',
  'latzug-breit': '34_latzug-breit.webp',
  'kh-rudern-einarmig': '35_kh-rudern-einarmig.webp',
  'maschinen-rudern': '36_maschinen-rudern.webp',
  'kh-schulterdruecken': '37_kh-schulterdruecken.webp',
  'kabel-reverse-fly': '38_kabel-reverse-fly.webp',
  'face-pulls': '39_face-pulls.webp',
  'schraegbank-curl': '40_schraegbank-curl.webp',
  'hammer-curl': '41_hammer-curl.webp',
  'pushdown-stange': '42_pushdown-stange.webp',
  'skull-crusher': '43_skull-crusher.webp',
  'kabel-kickback': '44_kabel-kickback.webp',
  'dips': '45_dips.webp',
  'bulgarian-split-squat': '46_bulgarian-split-squat.webp',
  'liegender-beinbeuger': '47_liegender-beinbeuger.webp',
  'rumaenisches-kreuzheben': '48_rumaenisches-kreuzheben.webp',
};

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
  const from = plan.catalog ?? 1;
  if (from >= CATALOG_VERSION) return { plan, changed: false };
  let exercises = plan.exercises;
  if (from < 2) {
    const ids = new Set(exercises.map((e) => e.id));
    exercises = exercises.map((e) => {
      const r = RENAME_V2.find((x) => x.id === e.id);
      if (!r || e.name !== r.from) return e;
      return { ...e, name: r.name, short: !e.short || e.short === r.fromShort ? r.short : e.short };
    });
    for (const e of CATALOG_V2) if (!ids.has(e.id)) exercises.push({ ...e });
  }
  if (from < 3) {
    exercises = exercises.map((e) => {
      const target = CATALOG_V2.find((x) => x.id === e.id);
      return target && e.image === V2_IMAGES[e.id] ? { ...e, image: target.image } : e;
    });
  }
  let workouts = plan.workouts;
  if (from < 4) {
    // v4: Beine in Limbs A zuerst trainieren (frisch statt nach den Arm-Supersätzen)
    workouts = workouts.map((w) => (w.id === 'limbs-a' ? moveToFront(w, 'beinpresse') : w));
  }
  return { plan: { ...plan, exercises, workouts, catalog: CATALOG_VERSION }, changed: true };
}

/** Übung an den Anfang einer Einheit schieben; Supersatz-Verbindungen mit ihr werden gelöst. */
export function moveToFront(w: Workout, exerciseId: string): Workout {
  const i = w.items.findIndex((x) => x.exerciseId === exerciseId);
  if (i <= 0) return w;
  const items = w.items.map((x) => ({ ...x }));
  const [moved] = items.splice(i, 1);
  const prev = items[i - 1];
  if (prev?.supersetWithNext) {
    prev.supersetWithNext = false;
    if (prev.restSec == null) prev.restSec = moved.restSec;
  }
  if (moved.supersetWithNext) {
    moved.supersetWithNext = false;
    if (moved.restSec == null) moved.restSec = w.items[i + 1]?.restSec ?? null;
  }
  return { ...w, items: [moved, ...items] };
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
