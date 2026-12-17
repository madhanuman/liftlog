export interface Focus {
  x: number; // %
  y: number; // %
}

export interface Exercise {
  id: string;
  name: string;
  short?: string;
  muscle: string;
  /** Datei unter images/app/ oder Pfad relativ zu images/ (z.B. custom/latzug.webp) */
  image: string | null;
  focus?: Focus | null;
  stepKg: number;
  bodyweight: boolean;
  /** Grundgewicht der Maschine (Schlitten, Hebel). Eingetragen werden nur die Scheiben, die Statistik zählt es dazu. */
  baseKg?: number;
  custom?: boolean;
}

export interface PlanItem {
  exerciseId: string;
  sets: number;
  repMin: number;
  repMax: number;
  startKg: number | null;
  restSec: number | null;
  supersetWithNext: boolean;
  optional: boolean;
}

export interface Workout {
  id: string;
  name: string;
  kind: string;
  image: string | null;
  focus?: Focus | null;
  optionalInCycle: boolean;
  items: PlanItem[];
}

export interface Plan {
  version: number;
  /** Stand des Übungskatalogs (siehe lib/catalog.ts) */
  catalog?: number;
  cycle: string[];
  finishImage: string | null;
  exercises: Exercise[];
  workouts: Workout[];
  updatedAt?: string;
}

export interface SetLog {
  /** Bleibt im Log und Volumen, zählt nicht für Empfehlungen und Rekorde. */
  excluded?: boolean;
  loggedAt?: number;
  kg: number | null;
  reps: number;
}

export interface Entry {
  exerciseId: string;
  sets: SetLog[];
  skipped?: boolean;
  /** Planwerte zum Zeitpunkt der Einheit */
  plannedSets?: number;
  repMin?: number;
  repMax?: number;
  /** Grundgewicht der Maschine beim Training (fehlt bei älteren Einträgen: dann gilt das aktuelle der Übung) */
  baseKg?: number;
}

export interface Session {
  short?: boolean;
  gymId?: string;
  gymName?: string;
  restMs?: number;
  id: string;
  date: string; // YYYY-MM-DD (lokal)
  workoutId: string;
  workoutName?: string;
  startedAt?: number | null;
  endedAt?: number | null;
  durationSec?: number | null;
  partial?: boolean;
  plannedCount?: number;
  entries: Entry[];
  updatedAt?: string;
  /** Einheit der leichten Woche (halbe Sätze, zählt nicht für die Progression) */
  deload?: boolean;
}

export interface Gym {
  id: string;
  name: string;
  machines: Record<string, { baseKg: number; stepKg: number; ratio: number }>;
}
export interface Settings {
  gyms?: Gym[];
  gymId?: string;
  wallpaper?: string | null;
  userName: string;
  autoRest: boolean;
  sound: boolean;
  keepAwake: boolean;
  /** Pausen-Ton auch bei Lautlos-Schalter (iOS Audio Session «playback», kann Musik unterbrechen) */
  soundInSilent: boolean;
  /** Mitteilung bei Pausenende über den Push-Server, auch wenn LiftLog im Hintergrund ist */
  restPush: boolean;
  defaultRestSec: number;
  defaultStepKg: number;
  repo: string;
  /** Session-ID, nach der die optionale Einheit übersprungen wurde */
  cycleSkipAfter?: string | null;
  /** Leichte Woche bis und mit diesem Tag (YYYY-MM-DD) */
  deloadUntil?: string | null;
  /** Leichte Woche erst ab diesem Tag wieder vorschlagen («Später») */
  deloadSnoozeUntil?: string | null;
}

export const DEFAULT_SETTINGS: Settings = {
  userName: 'Sakin',
  autoRest: true,
  sound: true,
  keepAwake: true,
  soundInSilent: false,
  restPush: false,
  defaultRestSec: 180,
  defaultStepKg: 2.5,
  repo: 'madhanuman/liftlog-data',
  cycleSkipAfter: null,
  deloadUntil: null,
  deloadSnoozeUntil: null,
};

export interface BackupFile {
  app: 'liftlog';
  schema: 1;
  updatedAt: string;
  plan: Plan;
  settings: Omit<Settings, never>;
  sessions: Session[];
  /** Gelöschte Einheiten (ID → Zeitpunkt), damit sie beim Zusammenführen nicht zurückkommen */
  deleted?: Record<string, string>;
}
