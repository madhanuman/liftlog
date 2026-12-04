import { describe, expect, it } from 'vitest';
import { CATALOG_V2, CATALOG_VERSION, RELATED, migratePlan } from './catalog';
import { estimateMinutes } from './planUtil';
import rawSeed from '../../docs/seed/plan.json';
import { seedPlanData } from '../data/seed';
import { DEFAULT_SETTINGS, type Plan, type Workout } from '../types';

const oldPlan = (): Plan => {
  const p = seedPlanData();
  return {
    ...p,
    catalog: undefined,
    exercises: p.exercises
      .filter((e) => !CATALOG_V2.some((n) => n.id === e.id))
      .map((e) => (e.id === 'brustgestuetztes-rudern' ? { ...e, name: 'Brustgestütztes Rudern (T-Bar/Maschine)', short: 'Rudern' } : e)),
  };
};

describe('Katalog', () => {
  it('Seed enthält alle neuen Übungen und den aktuellen Stand', () => {
    const p = seedPlanData();
    expect(p.catalog).toBe(CATALOG_VERSION);
    for (const e of CATALOG_V2) expect(p.exercises.some((x) => x.id === e.id)).toBe(true);
    expect(p.exercises.find((e) => e.id === 'brustgestuetztes-rudern')?.name).toBe('T-Bar-Rudern (brustgestützt)');
  });

  it('ergänzt alte Pläne, ohne Einheiten zu ändern', () => {
    const before = oldPlan();
    const { plan, changed } = migratePlan(before);
    expect(changed).toBe(true);
    expect(plan.exercises.length).toBe(before.exercises.length + CATALOG_V2.length);
    expect(plan.workouts).toEqual(before.workouts);
    const tbar = plan.exercises.find((e) => e.id === 'brustgestuetztes-rudern')!;
    expect(tbar.name).toBe('T-Bar-Rudern (brustgestützt)');
    expect(tbar.short).toBe('T-Bar-Rudern');
    expect(migratePlan(plan).changed).toBe(false);
  });

  it('v2 → v3: Platzhalter-Bilder werden Muskelbilder, eigene Bilder bleiben', () => {
    const p = seedPlanData();
    const v2: Plan = {
      ...p,
      catalog: 2,
      exercises: p.exercises.map((e) => (e.id === 'dips' ? { ...e, image: '45_dips.webp' } : e.id === 'hammer-curl' ? { ...e, image: 'custom/hammer.webp' } : e)),
    };
    const { plan, changed } = migratePlan(v2);
    expect(changed).toBe(true);
    expect(plan.exercises.find((e) => e.id === 'dips')?.image).toBe('m_trizeps.webp');
    expect(plan.exercises.find((e) => e.id === 'hammer-curl')?.image).toBe('custom/hammer.webp');
    expect(plan.exercises.length).toBe(p.exercises.length);
  });

  it('lässt selbst umbenannte und gelöschte Übungen in Ruhe', () => {
    const before = oldPlan();
    before.exercises = before.exercises.map((e) => (e.id === 'brustgestuetztes-rudern' ? { ...e, name: 'Mein Rudern' } : e));
    const { plan } = migratePlan(before);
    expect(plan.exercises.find((e) => e.id === 'brustgestuetztes-rudern')?.name).toBe('Mein Rudern');
    const deleted = { ...plan, exercises: plan.exercises.filter((e) => e.id !== 'dips') };
    expect(migratePlan(deleted).plan.exercises.some((e) => e.id === 'dips')).toBe(false);
  });

  it('Bilder eindeutig, Muskeln bekannt, kein ß', () => {
    const p = seedPlanData();
    const muscles = new Set(p.exercises.map((e) => e.muscle));
    for (const e of CATALOG_V2) {
      expect(muscles.has(e.muscle)).toBe(true);
      expect(`${e.name} ${e.short}`).not.toMatch(/ß/);
    }
    const images = p.exercises.filter((e) => !CATALOG_V2.includes(e)).map((e) => e.image);
    expect(images.every((i) => i && /\.webp$/.test(i))).toBe(true);
    for (const [m, rel] of Object.entries(RELATED)) {
      expect(muscles.has(m)).toBe(true);
      for (const r of rel) expect(muscles.has(r)).toBe(true);
    }
  });
});

describe('Ganzkörper-Plan (Katalog v5)', () => {
  const v4 = (): Plan => ({ ...(structuredClone(rawSeed) as unknown as Plan), catalog: 4 });
  const ids = ['ganzkoerper-a', 'ganzkoerper-b', 'ganzkoerper-c'];
  const mine: Workout = { id: 'meine', name: 'Meine', kind: 'custom', image: null, optionalInCycle: false, items: [] };

  it('ersetzt Torso/Limbs durch Ganzkörper A, B, C im Zyklus', () => {
    const { plan, changed } = migratePlan(v4());
    expect(changed).toBe(true);
    expect(plan.workouts.map((w) => w.id)).toEqual(ids);
    expect(plan.workouts.map((w) => w.name)).toEqual(['Ganzkörper A', 'Ganzkörper B', 'Ganzkörper C']);
    expect(plan.cycle).toEqual(ids);
    expect(plan.workouts.some((w) => w.optionalInCycle)).toBe(false);
    expect(plan.workouts.map((w) => w.image)).toEqual(['01_torso-a.webp', '02_limbs-a.webp', '03_torso-b.webp']);
    expect(migratePlan(plan).changed).toBe(false);
  });

  it('nur Übungen aus den bisherigen Einheiten', () => {
    const before = new Set(rawSeed.workouts.flatMap((w) => w.items.map((it) => it.exerciseId)));
    for (const w of migratePlan(v4()).plan.workouts) for (const it of w.items) expect(before.has(it.exerciseId)).toBe(true);
  });

  it('Fokus Oberkörper: Beine je eine Übung nach den zwei Hauptübungen, höchstens 60 Min', () => {
    const plan = seedPlanData();
    const muscle = (id: string) => plan.exercises.find((e) => e.id === id)!.muscle;
    const legs = ['Quadrizeps', 'Hamstrings', 'Waden', 'Schienbein'];
    const perWeek: Record<string, number> = {};
    for (const w of plan.workouts) {
      for (const it of w.items) if (!it.optional) perWeek[muscle(it.exerciseId)] = (perWeek[muscle(it.exerciseId)] ?? 0) + it.sets;
      expect(w.items.flatMap((it, i) => (legs.includes(muscle(it.exerciseId)) ? [i] : []))).toEqual([2]);
      expect(estimateMinutes(w, DEFAULT_SETTINGS.defaultRestSec)).toBeLessThanOrEqual(60);
    }
    for (const m of ['Brust', 'Rücken']) expect(perWeek[m]).toBeGreaterThanOrEqual(10);
    for (const m of ['Seitliche Schulter', 'Bizeps', 'Trizeps']) expect(perWeek[m]).toBeGreaterThanOrEqual(7);
    for (const m of legs) expect(perWeek[m] ?? 0).toBeLessThanOrEqual(5);
  });

  it('eigene Einheiten bleiben (auch im Zyklus), eigene Bilder und Startgewichte werden übernommen', () => {
    const p = v4();
    p.workouts = p.workouts.map((w) =>
      w.id === 'torso-a' ? { ...w, image: 'custom/torso.webp', focus: { x: 40, y: 20 }, items: w.items.map((it) => (it.exerciseId === 'latzug' ? { ...it, startKg: 32 } : it)) } : w,
    );
    p.workouts.push(mine);
    p.cycle = [...p.cycle, 'meine'];
    const { plan } = migratePlan(p);
    expect(plan.workouts.map((w) => w.id)).toEqual([...ids, 'meine']);
    expect(plan.cycle).toEqual([...ids, 'meine']);
    expect(plan.workouts[0]).toMatchObject({ image: 'custom/torso.webp', focus: { x: 40, y: 20 } });
    const latzug = plan.workouts.flatMap((w) => w.items).filter((it) => it.exerciseId === 'latzug');
    expect(latzug.length).toBeGreaterThan(0);
    expect(latzug.every((it) => it.startKg === 32)).toBe(true);
  });

  it('ein eigener Plan ohne Torso/Limbs bleibt, wie er ist', () => {
    const p = { ...v4(), workouts: [mine], cycle: ['meine'] };
    const { plan } = migratePlan(p);
    expect(plan.workouts).toEqual([mine]);
    expect(plan.cycle).toEqual(['meine']);
  });

  it('gelöschte Übungen fallen weg, ein Supersatz mit ihnen wird gelöst', () => {
    const p = v4();
    p.exercises = p.exercises.filter((e) => e.id !== 'reverse-pec-deck');
    const a = migratePlan(p).plan.workouts[0].items;
    expect(a.some((it) => it.exerciseId === 'reverse-pec-deck')).toBe(false);
    expect(a.find((it) => it.exerciseId === 'kabel-seitheben')).toMatchObject({ supersetWithNext: false, restSec: 75 });
  });
});
