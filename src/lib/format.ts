import type { Exercise, PlanItem } from '../types';
import type { Recommendation } from './progression';

/** kg mit Punkt, ohne unnötige Nullen: 28.5, 30, 16.25 */
export function fmtKg(kg: number | null | undefined): string {
  if (kg == null) return '0';
  return String(Math.round(kg * 100) / 100);
}

export function parseKg(text: string): number | null {
  const t = text.replace(',', '.').trim();
  if (!t) return null;
  const n = Number(t);
  return Number.isFinite(n) && n >= 0 ? Math.round(n * 100) / 100 : null;
}

const WD = ['So', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa'];
const MONTHS = ['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'];
const MON = ['Jan', 'Feb', 'Mär', 'Apr', 'Mai', 'Jun', 'Jul', 'Aug', 'Sep', 'Okt', 'Nov', 'Dez'];

export function localDate(d: Date = new Date()): string {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

export function parseDate(iso: string): Date {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d);
}

/** Tage von `from` bis `to` (beide YYYY-MM-DD), auch über die Zeitumstellung. */
export function daysBetween(from: string, to: string): number {
  return Math.round((parseDate(to).getTime() - parseDate(from).getTime()) / 86400000);
}

export function addDays(iso: string, n: number): string {
  const d = parseDate(iso);
  return localDate(new Date(d.getFullYear(), d.getMonth(), d.getDate() + n));
}

function dayDiff(iso: string, today: Date): number {
  const a = parseDate(iso);
  const b = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  return Math.round((b.getTime() - a.getTime()) / 86400000);
}

/** «Do, 3. Dezember» */
export function fmtDateLong(iso: string): string {
  const d = parseDate(iso);
  return `${WD[d.getDay()]}, ${d.getDate()}. ${MONTHS[d.getMonth()]}`;
}

/** «Sa, 29. Nov» */
export function fmtDateShort(iso: string): string {
  const d = parseDate(iso);
  return `${WD[d.getDay()]}, ${d.getDate()}. ${MON[d.getMonth()]}`;
}

/** «Heute», «Gestern» oder «Sa, 29. Nov» */
export function fmtDateRel(iso: string, today: Date = new Date()): string {
  const diff = dayDiff(iso, today);
  if (diff === 0) return 'Heute';
  if (diff === 1) return 'Gestern';
  return fmtDateShort(iso);
}

export function monthShort(iso: string): string {
  return MON[parseDate(iso).getMonth()];
}

/** Stoppuhr: 18:42 bzw. 1:04:12 */
export function fmtClock(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const r = String(s % 60).padStart(2, '0');
  return h ? `${h}:${String(m).padStart(2, '0')}:${r}` : `${String(m).padStart(2, '0')}:${r}`;
}

/** Uhrzeit, auf die nächste Minute aufgerundet (Pause ist dann sicher vorbei): 16:43 */
export function fmtTime(ts: number): string {
  const d = new Date(Math.ceil(ts / 60_000) * 60_000);
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

/** Zeitpunkt aus ISO-Zeit: «8.12.2026, 14:05» (Ortszeit) */
export function fmtStamp(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return `${d.getDate()}.${d.getMonth() + 1}.${d.getFullYear()}, ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

/** Timer: 01:47 */
export function fmtTimer(sec: number): string {
  const s = Math.max(0, Math.ceil(sec));
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
}

/** Dauer kurz: 2:30 */
export function fmtRest(sec: number): string {
  const s = Math.max(0, Math.round(sec));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

/** Dauer Abschluss: 54:12 (Minuten können über 60 gehen) */
export function fmtDuration(sec: number): string {
  const s = Math.max(0, Math.round(sec));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

export function fmtRelTime(ts: number, now = Date.now()): string {
  const d = Math.max(0, Math.round((now - ts) / 1000));
  if (d < 60) return 'gerade eben';
  const m = Math.round(d / 60);
  if (m < 60) return `vor ${m} Min`;
  const h = Math.round(m / 60);
  if (h < 24) return `vor ${h} Std`;
  const days = Math.round(h / 24);
  return days === 1 ? 'vor 1 Tag' : `vor ${days} Tagen`;
}

/** «Latzug (neutraler Griff)» → { base: 'Latzug', detail: 'neutraler Griff' } */
export function splitName(name: string): { base: string; detail: string } {
  const m = name.match(/^(.*?)\s*\((.*)\)\s*$/);
  if (!m) return { base: name.trim(), detail: '' };
  return { base: m[1].trim(), detail: m[2].trim() };
}

export function shortName(ex: Pick<Exercise, 'name' | 'short'> | undefined): string {
  if (!ex) return '?';
  return ex.short?.trim() || splitName(ex.name).base;
}

export function baseName(ex: Pick<Exercise, 'name'> | undefined): string {
  return ex ? splitName(ex.name).base : '?';
}

/** Name für Listen: Grundname, mit Zusatz («Latzug · breiter Griff»), wenn eine andere Übung gleich heisst. */
export function listName(ex: Pick<Exercise, 'id' | 'name'>, all: Pick<Exercise, 'id' | 'name'>[]): string {
  const { base, detail } = splitName(ex.name);
  const twin = all.some((o) => o.id !== ex.id && splitName(o.name).base.toLowerCase() === base.toLowerCase());
  return twin && detail ? `${base} · ${detail}` : base;
}

export function repRange(item: Pick<PlanItem, 'repMin' | 'repMax'>): string {
  return item.repMin === item.repMax ? `${item.repMin}` : `${item.repMin}–${item.repMax}`;
}

export function setsRange(item: Pick<PlanItem, 'sets' | 'repMin' | 'repMax'>): string {
  return `${item.sets} × ${repRange(item)}`;
}

export function joinReps(reps: number[]): string {
  return reps.join(' · ');
}

export interface ChipView {
  label: string;
  tone: 'up' | 'hold' | 'down';
}

/** Chip + Erklärung für den Trainingsscreen. */
export function recommendationText(rec: Recommendation, item: PlanItem, ex: Pick<Exercise, 'stepKg' | 'bodyweight'>): { chip: ChipView; text: string } {
  const unit = (kg: number | null) => (kg ? `${fmtKg(kg)} kg` : 'Körpergewicht');
  if (rec.trend === 'new' || !rec.last) {
    return {
      chip: { label: 'Neu', tone: 'hold' },
      text: `Noch keine Werte. ${rec.kg ? `Start mit ${fmtKg(rec.kg)} kg` : ex.bodyweight ? 'Start mit Körpergewicht' : 'Startgewicht wählen'}, Ziel ${item.sets} × ${item.repMin}.`,
    };
  }
  if (rec.reason === 'deload') {
    const n = rec.targets.length;
    return {
      chip: { label: 'Leichte Woche', tone: 'hold' },
      text: `Heute ${n} ${n === 1 ? 'Satz' : 'Sätze'} mit ${unit(rec.kg)}, je ${rec.targets[0] ?? item.repMin} Wdh., nicht bis ans Limit.`,
    };
  }
  if (rec.reason === 'comeback') {
    const lighter = rec.trend === 'down' ? `${unit(rec.kg)} (rund 10 % leichter)` : `nochmals ${unit(rec.kg)}`;
    return {
      chip: { label: 'Wiedereinstieg', tone: 'hold' },
      text: `Letztes Training vor ${rec.gapDays} Tagen. Zum Wiedereinstieg ${lighter}, Ziel ${item.sets} × ${item.repMin}.`,
    };
  }
  const last = `Letztes Mal ${joinReps(rec.last.sets.map((s) => s.reps))}`;
  if (rec.trend === 'up') {
    return {
      chip: { label: `↑ ${unit(rec.kg)}`, tone: 'up' },
      text: `${last}. Ziel erreicht, jetzt ${unit(rec.kg)} mit ${item.repMin} Wdh.`,
    };
  }
  if (rec.trend === 'down') {
    const why = rec.reason === 'twice' ? `Zweimal in Folge unter ${item.repMin} Wdh.` : `Satz 1 unter ${item.repMin} Wdh.`;
    return {
      chip: { label: `↓ ${unit(rec.kg)}`, tone: 'down' },
      text: `${last}. ${why}, darum ${unit(rec.kg)} und wieder ${item.repMin}+ Wdh.`,
    };
  }
  if (rec.stalled) {
    return {
      chip: { label: '→ Stillstand', tone: 'hold' },
      text: `${last}. Seit ${rec.stalled} Einheiten ${unit(rec.lastKg)} ohne Plus. Tipp: 10 % leichter neu aufbauen oder Übung ersetzen.`,
    };
  }
  const nextKg = (rec.lastKg ?? 0) + ex.stepKg;
  const delta = rec.targets.reduce((n, t, i) => n + Math.max(0, t - (rec.last!.sets[i]?.reps ?? 0)), 0);
  const chip: ChipView =
    // wie im Design: mehr Wdh. bei gleichem Gewicht = Lime «↑ +1 Wdh.»
    delta > 0 ? { label: `↑ +${Math.max(...rec.targets.map((t, i) => t - (rec.last!.sets[i]?.reps ?? t)), 1)} Wdh.`, tone: 'up' } : { label: '→ halten', tone: 'hold' };
  if (rec.reason === 'fatigue') {
    return { chip, text: `${last}. Ein schwacher Satz ist okay, nochmals ${unit(rec.lastKg)}.` };
  }
  if (rec.reason === 'new-weight') {
    return { chip, text: `${last}. Erstes Mal mit diesem Gewicht, knapp unter ${item.repMin} Wdh. ist okay. Nochmals ${unit(rec.lastKg)}.` };
  }
  if (rec.reason === 'progress') {
    return { chip, text: `${last}. Mehr Wdh. als davor, darum nochmals ${unit(rec.lastKg)}.` };
  }
  const slack = item.sets >= 2 ? ' (1 Wdh. darf fehlen)' : '';
  return {
    chip,
    text: `${last}. Schaffst du ${item.sets} × ${item.repMax}${slack}, gehst du nächstes Mal auf ${fmtKg(Math.round(nextKg * 100) / 100)} kg.`,
  };
}
