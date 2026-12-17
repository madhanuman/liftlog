import { legsLast } from './program';
import type { Exercise, Plan, PlanItem, Workout } from '../types';

/**
 * Stand des Übungskatalogs/Plans. Höher = neue Übungen, Umbenennungen oder Planänderungen werden einmalig angewendet.
 * v2: Alternativen für «Ersetzen», v3: Muskelbilder, v4: Beinpresse zuerst in Limbs A (durch v5 abgelöst),
 * v5: Ganzkörper 3× pro Woche statt Torso/Limbs, v6: 2 Sätze pro Übung, Standardpause, Iso-Lateral → Flachbankdrücken,
 * v7: Einheit «Ganzkörper Hanteln» (freie Gewichte, Smith Machine, Klimmzugstange),
 * v8: passendere Bilder für KH-Reverse-Fly und KH-Overhead, v9: eigene Bilder für weitere Übungen,
 * v10: Klimmzüge statt einarmigem Latzug in B, doppeltes «Rudern an der Maschine» entfernt,
 * v11: Beinübungen ans Ende, auch bei eigenen Einheiten.
 * v12: eigene Motive für neun Übungsvarianten.
 */
export const CATALOG_VERSION = 12;

export const MUSCLE_IMAGES = new Map([
  ['Brust', 'm_brust.webp'],
  ['Rücken', 'm_ruecken.webp'],
  ['Vordere Schulter', 'm_schulter-vorne.webp'],
  ['Seitliche Schulter', '25_seitheben.webp'],
  ['Hintere Schulter', 'm_schulter-hinten.webp'],
  ['Bizeps', 'm_bizeps.webp'],
  ['Trizeps', 'm_trizeps.webp'],
  ['Quadrizeps', 'm_quadrizeps.webp'],
  ['Hamstrings', 'm_hamstrings.webp'],
]);

const IMAGES_V12: Readonly<Record<string, { from: string; to: string }>> = {
  'latzug-breit': { from: 'm_ruecken.webp', to: '40_latzug-breit.webp' },
  'kh-schulterdruecken': { from: 'm_schulter-vorne.webp', to: '41_kh-schulterdruecken.webp' },
  'kabel-reverse-fly': { from: 'm_schulter-hinten.webp', to: '42_kabel-reverse-fly.webp' },
  'hammer-curl': { from: 'm_bizeps.webp', to: '43_hammer-curl.webp' },
  'pushdown-stange': { from: 'm_trizeps.webp', to: '44_pushdown-stange.webp' },
  'skull-crusher': { from: 'm_trizeps.webp', to: '45_skull-crusher.webp' },
  'kabel-kickback': { from: 'm_trizeps.webp', to: '46_kabel-kickback.webp' },
  'liegender-beinbeuger': { from: 'm_hamstrings.webp', to: '47_liegender-beinbeuger.webp' },
  'goblet-kniebeuge': { from: 'm_quadrizeps.webp', to: '48_goblet-kniebeuge.webp' },
};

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
  ex('smith-schraegbank', 'Schrägbankdrücken (Smith Machine)', 'Smith Schräg', 'Brust', '33_smith-schraegbank.webp', 2.5),
  ex('klimmzuege', 'Klimmzüge (Körpergewicht + Zusatzgewicht)', 'Klimmzüge', 'Rücken', 'm_ruecken.webp', 2.5, true),
  ex('latzug-breit', 'Latzug (breiter Griff)', 'Latzug breit', 'Rücken', 'm_ruecken.webp', 1.5),
  ex('kh-rudern-einarmig', 'Einarmiges Kurzhantel-Rudern', 'KH-Rudern', 'Rücken', '36_kh-rudern-einarmig.webp', 2),
  ex('kh-schulterdruecken', 'Kurzhantel-Schulterdrücken (sitzend)', 'KH-Schulterdrücken', 'Vordere Schulter', 'm_schulter-vorne.webp', 2),
  ex('kabel-reverse-fly', 'Reverse Fly (Kabel)', 'Kabel-Reverse-Fly', 'Hintere Schulter', 'm_schulter-hinten.webp', 1.25),
  ex('face-pulls', 'Face Pulls (Seil)', 'Face Pulls', 'Hintere Schulter', '37_face-pulls.webp', 1.25),
  ex('schraegbank-curl', 'Schrägbank-Curl (Kurzhantel)', 'Schrägbank-Curl', 'Bizeps', '35_schraegbank-curl.webp', 1),
  ex('hammer-curl', 'Hammer Curl (Kurzhantel)', 'Hammer Curl', 'Bizeps', 'm_bizeps.webp', 2),
  ex('pushdown-stange', 'Trizeps-Pushdown (Stange)', 'Pushdown Stange', 'Trizeps', 'm_trizeps.webp', 1.25),
  ex('skull-crusher', 'Skull Crusher (SZ-Stange)', 'Skull Crusher', 'Trizeps', 'm_trizeps.webp', 2.5),
  ex('kabel-kickback', 'Kabel-Kickback', 'Kickback', 'Trizeps', 'm_trizeps.webp', 1.25),
  ex('dips', 'Dips (Körpergewicht + Zusatzgewicht)', 'Dips', 'Trizeps', '38_dips.webp', 2.5, true),
  ex('bulgarian-split-squat', 'Bulgarian Split Squat (Kurzhantel)', 'Split Squat', 'Quadrizeps', '39_bulgarian-split-squat.webp', 2),
  ex('liegender-beinbeuger', 'Liegender Beinbeuger', 'Beinbeuger liegend', 'Hamstrings', 'm_hamstrings.webp', 2.5),
  ex('rumaenisches-kreuzheben', 'Rumänisches Kreuzheben (Kurzhantel)', 'Rum. Kreuzheben', 'Hamstrings', 'm_hamstrings.webp', 2),
];

/**
 * Katalog-Erweiterung v7: Übungen für «Ganzkörper Hanteln». Kurzhanteln wiegen überall gleich, darum ohne Kabel
 * (andere Übersetzung als im Hauptgym). Leichte Kurzhanteln in 1-kg-Schritten, Bilder der ähnlichen Übung.
 */
export const CATALOG_V7: Exercise[] = [
  ex('goblet-kniebeuge', 'Goblet-Kniebeuge (Kettlebell)', 'Goblet-Kniebeuge', 'Quadrizeps', 'm_quadrizeps.webp', 2),
  ex('schraegbank-rudern', 'Schrägbank-Rudern (Kurzhantel, brustgestützt)', 'Schrägbank-Rudern', 'Rücken', '34_schraegbank-rudern.webp', 2),
  ex('kh-seitheben', 'Seitheben (Kurzhantel)', 'KH-Seitheben', 'Seitliche Schulter', '25_seitheben.webp', 1),
  ex('kh-reverse-fly', 'Reverse Fly (Kurzhantel)', 'KH-Reverse-Fly', 'Hintere Schulter', 'm_schulter-hinten.webp', 1),
  ex('kh-overhead-trizeps', 'Overhead Trizeps-Extension (Kurzhantel)', 'KH-Overhead', 'Trizeps', 'm_trizeps.webp', 2),
];
/** v7: frühere Katalogwerte, die nur geändert werden, wenn sie noch so sind */
const STEP_V7: Readonly<Record<string, { from: number; to: number }>> = { 'schraegbank-curl': { from: 2, to: 1 } };

/** v8: Bilder, die nur geändert werden, wenn sie noch so sind */
const IMAGES_V8: Readonly<Record<string, { from: string; to: string }>> = {
  'kh-reverse-fly': { from: '10_reverse-pec-deck.webp', to: 'm_schulter-hinten.webp' },
  'kh-overhead-trizeps': { from: '12_overhead-trizeps.webp', to: 'm_trizeps.webp' },
};

/** v9: eigene Bilder statt Muskel- oder Nachbarbild, nur wenn noch das alte Standardbild gesetzt ist */
const IMAGES_V9: Readonly<Record<string, { from: string; to: string }>> = {
  seitheben: { from: '25_seitheben.webp', to: '32_seitheben-maschine.webp' },
  'smith-schraegbank': { from: 'm_brust.webp', to: '33_smith-schraegbank.webp' },
  'schraegbank-rudern': { from: '08_brustgestuetztes-rudern.webp', to: '34_schraegbank-rudern.webp' },
  'schraegbank-curl': { from: 'm_bizeps.webp', to: '35_schraegbank-curl.webp' },
  'kh-rudern-einarmig': { from: 'm_ruecken.webp', to: '36_kh-rudern-einarmig.webp' },
  'face-pulls': { from: 'm_schulter-hinten.webp', to: '37_face-pulls.webp' },
  dips: { from: 'm_trizeps.webp', to: '38_dips.webp' },
  'bulgarian-split-squat': { from: 'm_quadrizeps.webp', to: '39_bulgarian-split-squat.webp' },
};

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

/** Umbenennungen – nur wenn der Name noch dem alten Seed-Namen entspricht. */
const RENAMES: { version: number; id: string; from: string; name: string; fromShort: string; short: string }[] = [
  { version: 2, id: 'brustgestuetztes-rudern', from: 'Brustgestütztes Rudern (T-Bar/Maschine)', name: 'T-Bar-Rudern (brustgestützt)', fromShort: 'Rudern', short: 'T-Bar-Rudern' },
  { version: 6, id: 'iso-lateral-druecken', from: 'Iso-Lateral horizontales Drücken (Hammer Strength)', name: 'Flachbankdrücken (Maschine)', fromShort: 'Iso-Lateral', short: 'Bankdrücken' },
  { version: 7, id: 'smith-schraegbank', from: 'Schrägbankdrücken an der Multipresse', name: 'Schrägbankdrücken (Smith Machine)', fromShort: 'Smith Schräg', short: 'Smith Schräg' },
  { version: 7, id: 'seitheben', from: 'Seitheben (Maschine oder Kurzhantel)', name: 'Seitheben (Maschine)', fromShort: 'Seitheben', short: 'Seitheben' },
];

/** Bis v4: Split Torso/Limbs. Alte Einheiten im Verlauf behalten ihr Bild. */
export const LEGACY_WORKOUT_IMAGES: Readonly<Record<string, string>> = {
  'torso-a': '01_torso-a.webp',
  'limbs-a': '02_limbs-a.webp',
  'torso-b': '03_torso-b.webp',
  'limbs-b': '04_limbs-b.webp',
};
const OLD_SPLIT = Object.keys(LEGACY_WORKOUT_IMAGES);

const item = (exerciseId: string, sets: number, repMin: number, repMax: number, startKg: number | null, restSec: number | null, supersetWithNext = false, optional = false): PlanItem => ({
  exerciseId,
  sets,
  repMin,
  repMax,
  startKg,
  restSec,
  supersetWithNext,
  optional,
});

/** `from`: frühere Einheit, deren Bild (und Ausschnitt) die neue übernimmt. */
const fullBody = (id: string, name: string, from: string, items: PlanItem[]) => ({
  from,
  workout: { id, name, kind: 'ganzkoerper', image: LEGACY_WORKOUT_IMAGES[from], optionalInCycle: false, items } satisfies Workout,
});

/**
 * Ganzkörper 3× pro Woche, Fokus Oberkörper (v5, seit v6 mit 2 Sätzen). Jede Einheit: zwei Grundübungen
 * Brust/Rücken, Schultern und Arme, kleine Muskeln als Supersätze, zuletzt eine Beinübung.
 * Pause überall die Standardpause aus den Einstellungen (3 Min). Sätze pro Woche: Rücken 10, Brust 8,
 * seitliche Schulter 6, Bizeps 6, Trizeps 6, hintere Schulter 4, Quadrizeps 4, Hamstrings 2. Je ca. 53 Min.
 */
const FULL_BODY = [
  fullBody('ganzkoerper-a', 'Ganzkörper A', 'torso-a', [
    item('iso-lateral-druecken', 2, 6, 8, 60, null),
    item('latzug', 2, 8, 10, 28.5, null),
    item('kabelrudern-breit', 2, 10, 12, 20, null),
    item('kabel-seitheben', 2, 10, 15, 5, null, true),
    item('reverse-pec-deck', 2, 12, 15, 25, null),
    item('bayesian-curl', 2, 10, 12, 8, null, true),
    item('trizeps-pushdown', 2, 10, 15, 20, null),
    item('beinpresse', 2, 8, 12, 100, null),
  ]),
  fullBody('ganzkoerper-b', 'Ganzkörper B', 'limbs-a', [
    item('brustgestuetztes-rudern', 2, 8, 10, 90, null),
    item('schraege-brustpresse', 2, 8, 10, 55, null),
    item('klimmzuege', 2, 6, 10, null, null),
    item('pec-deck', 2, 12, 15, 35, null, true),
    item('seitheben', 2, 12, 20, 30, null),
    item('preacher-curl', 2, 8, 12, 35, null, true),
    item('overhead-trizeps', 2, 10, 12, 17, null),
    item('sitzender-beinbeuger', 2, 10, 12, 35, null),
  ]),
  fullBody('ganzkoerper-c', 'Ganzkörper C', 'torso-b', [
    item('flachbank-kurzhantel', 2, 8, 12, 22, null),
    item('latzug', 2, 8, 10, 28.5, null),
    item('schulterdruecken-maschine', 2, 8, 12, 30, null),
    item('kabel-seitheben', 2, 10, 15, 5, null, true),
    item('reverse-pec-deck', 2, 12, 15, 25, null),
    item('kabel-curl', 2, 10, 15, 15, null, true),
    item('overhead-trizeps', 2, 10, 12, 17, null),
    item('hackenschmidt', 2, 6, 10, 50, null),
  ]),
];
const FULL_BODY_IDS = FULL_BODY.map((f) => f.workout.id);

/**
 * v7: Ganzkörper mit freien Gewichten (Smith Machine, Klimmzugstange, Kurzhanteln, Kettlebell), Aufbau wie A.
 * Nicht im Zyklus: über «Frei» wählen, danach geht der Zyklus mit der Einheit weiter, die dran ist.
 */
const HANTELN: Workout = {
  id: 'ganzkoerper-hanteln',
  name: 'Ganzkörper Hanteln',
  kind: 'ganzkoerper',
  image: LEGACY_WORKOUT_IMAGES['limbs-b'],
  optionalInCycle: false,
  items: [
    item('smith-schraegbank', 2, 6, 10, 30, null),
    item('klimmzuege', 2, 6, 10, null, null),
    item('schraegbank-rudern', 2, 8, 12, 16, null),
    item('kh-seitheben', 2, 12, 20, 6, null, true),
    item('kh-reverse-fly', 2, 12, 20, 5, null),
    item('schraegbank-curl', 2, 10, 15, 8, null, true),
    item('kh-overhead-trizeps', 2, 10, 15, 14, null),
    item('goblet-kniebeuge', 2, 10, 15, 16, null),
  ],
};

/** Grundgewicht der Maschinen im Gym (v6): Flachbankdrücken-Maschine «Start 8 kg», Beinpresse = Linear Hack Press. */
const MACHINE_BASE: Readonly<Record<string, number>> = { 'iso-lateral-druecken': 8, beinpresse: 27.5 };

/**
 * Bringt einen Plan auf den aktuellen Katalogstand. Ergänzt fehlende Übungen (gelöschte bleiben gelöscht,
 * weil der Stand danach gespeichert ist). v5 ersetzt den Split Torso/Limbs durch Ganzkörper A/B/C;
 * ein Plan ganz ohne die alten Einheiten bleibt, wie er ist. v6: 2 Sätze, Standardpause, Grundgewicht
 * der Maschinen. v7: «Ganzkörper Hanteln» nach C (nur wenn A/B/C da sind). Der Verlauf ändert sich nie.
 */
export function migratePlan(plan: Plan): { plan: Plan; changed: boolean } {
  const from = plan.catalog ?? 1;
  if (from >= CATALOG_VERSION) return { plan, changed: false };
  let exercises = plan.exercises.map((e) => {
    const r = RENAMES.find((x) => x.id === e.id && from < x.version);
    if (!r || e.name !== r.from) return e;
    return { ...e, name: r.name, short: !e.short || e.short === r.fromShort ? r.short : e.short };
  });
  if (from < 2) {
    const ids = new Set(exercises.map((e) => e.id));
    for (const e of CATALOG_V2) if (!ids.has(e.id)) exercises.push({ ...e });
  }
  if (from < 3) {
    exercises = exercises.map((e) => {
      const target = CATALOG_V2.find((x) => x.id === e.id);
      return target && e.image === V2_IMAGES[e.id] ? { ...e, image: target.image } : e;
    });
  }
  if (from < 6) {
    exercises = exercises.map((e) => (e.id in MACHINE_BASE && e.baseKg == null && !e.bodyweight ? { ...e, baseKg: MACHINE_BASE[e.id] } : e));
  }
  if (from < 7) {
    exercises = exercises.map((e) => (STEP_V7[e.id]?.from === e.stepKg ? { ...e, stepKg: STEP_V7[e.id].to } : e));
    const ids = new Set(exercises.map((e) => e.id));
    for (const e of CATALOG_V7) if (!ids.has(e.id)) exercises.push({ ...e });
  }
  if (from < 8) {
    exercises = exercises.map((e) => (IMAGES_V8[e.id]?.from === e.image ? { ...e, image: IMAGES_V8[e.id].to } : e));
  }
  if (from < 9) {
    exercises = exercises.map((e) => (IMAGES_V9[e.id]?.from === e.image ? { ...e, image: IMAGES_V9[e.id].to } : e));
  }
  let { workouts, cycle } = plan;
  if (from < 5 && workouts.some((w) => OLD_SPLIT.includes(w.id))) ({ workouts, cycle } = toFullBody(workouts, cycle, exercises));
  if (from < 6) workouts = workouts.map(twoSets);
  if (from < 7 && workouts.some((w) => FULL_BODY_IDS.includes(w.id)) && !workouts.some((w) => w.id === HANTELN.id)) {
    // die Einheit braucht diese Übungen, auch wenn eine davon aus dem Katalog gelöscht wurde
    for (const it of HANTELN.items) {
      const e = [...CATALOG_V2, ...CATALOG_V7].find((x) => x.id === it.exerciseId);
      if (e && !exercises.some((x) => x.id === e.id)) exercises.push({ ...e });
    }
    const after = workouts.reduce((last, w, i) => (FULL_BODY_IDS.includes(w.id) ? i : last), -1);
    workouts = [...workouts.slice(0, after + 1), structuredClone(HANTELN), ...workouts.slice(after + 1)];
  }
  if (from < 10) ({ exercises, workouts } = v10(exercises, workouts));
  if (from < 12) {
    exercises = exercises.map((e) => {
      const change = IMAGES_V12[e.id];
      return !e.custom && change && e.image === change.from ? { ...e, image: change.to, focus: undefined } : e;
    });
  }
  workouts = workouts.map((w) => legsLast(w, exercises));
  return { plan: { ...plan, exercises, workouts, cycle, catalog: CATALOG_VERSION }, changed: true };
}

/**
 * v10: In B Klimmzüge statt einarmigem Kabel-Latzug (vertikaler Zug mit mehr Last, Latzug ist schon in A und C).
 * «Rudern an der Maschine (brustgestützt)» ist dieselbe Übung wie T-Bar-Rudern (brustgestützt): fällt weg,
 * wenn keine Einheit sie nutzt. Der Verlauf bleibt unverändert.
 */
function v10(exercises: Exercise[], workouts: Workout[]): { exercises: Exercise[]; workouts: Workout[] } {
  const b = workouts.find((w) => w.id === 'ganzkoerper-b');
  if (b?.items.some((it) => it.exerciseId === 'einarmiger-latzug') && !b.items.some((it) => it.exerciseId === 'klimmzuege')) {
    if (!exercises.some((e) => e.id === 'klimmzuege')) exercises = [...exercises, { ...CATALOG_V2.find((e) => e.id === 'klimmzuege')! }];
    workouts = workouts.map((w) =>
      w !== b ? w : { ...w, items: w.items.map((it) => (it.exerciseId === 'einarmiger-latzug' ? { ...it, exerciseId: 'klimmzuege', repMin: 6, repMax: 10, startKg: null } : it)) },
    );
  }
  const used = workouts.some((w) => w.items.some((it) => it.exerciseId === 'maschinen-rudern'));
  if (!used) exercises = exercises.filter((e) => e.id !== 'maschinen-rudern');
  return { exercises, workouts };
}

/** Eigene Einheiten bleiben (auch im Zyklus); Bilder und eigene Startgewichte der alten Einheiten werden übernommen. */
function toFullBody(workouts: Workout[], cycle: string[], exercises: Exercise[]): { workouts: Workout[]; cycle: string[] } {
  const known = new Set(exercises.map((e) => e.id));
  const oldItems = workouts.filter((w) => OLD_SPLIT.includes(w.id)).flatMap((w) => w.items);
  const fresh = FULL_BODY.map(({ from, workout: t }) => {
    const old = workouts.find((w) => w.id === from);
    const items = withoutMissing(t.items, known).map((it) => {
      const own = oldItems.find((o) => o.exerciseId === it.exerciseId && o.startKg != null);
      return own ? { ...it, startKg: own.startKg } : it;
    });
    const w: Workout = { ...t, items, image: old?.image ?? t.image };
    if (old?.focus) w.focus = old.focus;
    return w;
  });
  const custom = workouts.filter((w) => !OLD_SPLIT.includes(w.id) && !fresh.some((f) => f.id === w.id));
  return {
    workouts: [...fresh, ...custom],
    cycle: [...fresh.map((w) => w.id), ...cycle.filter((id) => custom.some((w) => w.id === id))],
  };
}

/** v6: Ganzkörper A/B/C mit 2 Sätzen pro Übung und der Standardpause; B mit Supersatz Pec Deck + Seitheben, C ohne Crunch. */
function twoSets(w: Workout): Workout {
  if (!FULL_BODY_IDS.includes(w.id)) return w;
  const items = w.items.filter((it) => !(w.id === 'ganzkoerper-c' && it.exerciseId === 'kabel-crunch')).map((it) => ({ ...it, sets: Math.min(it.sets, 2), restSec: null }));
  return {
    ...w,
    items: items.map((it, i) => (w.id === 'ganzkoerper-b' && it.exerciseId === 'pec-deck' && items[i + 1]?.exerciseId === 'seitheben' ? { ...it, supersetWithNext: true } : it)),
  };
}

/** Übungen, die es im Katalog nicht mehr gibt, weglassen; ein Supersatz mit ihnen wird gelöst. */
function withoutMissing(items: PlanItem[], known: Set<string>): PlanItem[] {
  const out: PlanItem[] = [];
  for (const it of items) {
    if (known.has(it.exerciseId)) {
      out.push({ ...it });
      continue;
    }
    const prev = out[out.length - 1];
    if (prev?.supersetWithNext) out[out.length - 1] = { ...prev, supersetWithNext: false, restSec: prev.restSec ?? it.restSec };
  }
  return out;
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
