import { describe, expect, it } from 'vitest';
import { CATALOG_V2, CATALOG_VERSION, RELATED, migratePlan, moveToFront } from './catalog';
import rawSeed from '../../docs/seed/plan.json';
import { seedPlanData } from '../data/seed';
import type { Plan } from '../types';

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

  it('v3 → v4: Beinpresse in Limbs A zuerst, Rest und Supersätze unverändert', () => {
    const v3 = { ...(structuredClone(rawSeed) as unknown as Plan), catalog: 3 };
    const before = v3.workouts.find((w) => w.id === 'limbs-a')!.items.map((x) => x.exerciseId);
    const { plan } = migratePlan(v3);
    const after = plan.workouts.find((w) => w.id === 'limbs-a')!.items;
    expect(after[0].exerciseId).toBe('beinpresse');
    expect(after.slice(1).map((x) => x.exerciseId)).toEqual(before.filter((id) => id !== 'beinpresse'));
    expect(after.filter((x) => x.supersetWithNext).map((x) => x.exerciseId)).toEqual(['bayesian-curl', 'preacher-curl', 'sitzender-beinbeuger']);
    expect(plan.workouts.find((w) => w.id === 'limbs-b')).toEqual(v3.workouts.find((w) => w.id === 'limbs-b'));
  });

  it('moveToFront löst Supersätze mit der verschobenen Übung', () => {
    const it = (exerciseId: string, supersetWithNext = false, restSec: number | null = 60) => ({ exerciseId, sets: 3, repMin: 8, repMax: 12, startKg: null, restSec, supersetWithNext, optional: false });
    const w = { id: 'w', name: 'W', kind: '', image: null, optionalInCycle: false, items: [it('a'), it('b', true, null), it('c', true, null), it('d', false, 90)] };
    const r = moveToFront(w, 'c');
    expect(r.items.map((x) => x.exerciseId)).toEqual(['c', 'a', 'b', 'd']);
    expect(r.items.find((x) => x.exerciseId === 'b')).toMatchObject({ supersetWithNext: false, restSec: null });
    expect(r.items[0]).toMatchObject({ supersetWithNext: false, restSec: 90 });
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
