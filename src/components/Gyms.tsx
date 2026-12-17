import { useState, type FormEvent } from 'react';
import { Sheet, SheetHead } from './ui';
import { Icon } from './Icon';
import { updateSettings } from '../state/store';
import { useGym } from '../state/useGym';
import { go } from '../state/router';
import type { Gym } from '../types';

export function Gyms() {
  const { plan, settings, active, gym } = useGym();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState('');
  const [exercise, setExercise] = useState(plan.exercises[0]?.id);
  const ex = plan.exercises.find((e) => e.id === exercise);
  const gyms = settings.gyms ?? [];
  const unique = !!name.trim() && !['Stammgym', ...gyms.map((g) => g.name)].some((n) => n.toLowerCase() === name.trim().toLowerCase());

  function add(e: FormEvent) {
    e.preventDefault();
    if (!unique || active) return;
    const profile: Gym = { id: crypto.randomUUID(), name: name.trim(), machines: {} };
    void updateSettings({ gyms: [...gyms, profile], gymId: profile.id });
    setName('');
  }

  async function save(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!gym || !ex || active) return;
    const fields = new FormData(e.currentTarget);
    const machine = { baseKg: Number(fields.get('base')), stepKg: Number(fields.get('step')), ratio: Number(fields.get('ratio') ?? 1) };
    const machines = { ...gym.machines, [ex.id]: machine };
    await updateSettings({ gyms: gyms.map((g) => (g.id === gym.id ? { ...g, machines } : g)) });
    setOpen(false);
  }

  return (
    <>
      <p className="lbl" style={{ marginTop: 18 }}>
        Trainingsort
      </p>
      <button className="a g set gym-link" disabled={!!active} onClick={() => setOpen(true)}>
        <span>
          {gym?.name ?? 'Stammgym'}
          <small>{active ? 'Nach dem Training wechseln' : 'Gym wechseln und Geräte einstellen'}</small>
        </span>
        <Icon name="chevron" />
      </button>
      {open && !active && (
        <Sheet label="Gym auswählen" onClose={() => setOpen(false)}>
          <SheetHead kicker="Trainingsort" title="Meine Gyms" onClose={() => setOpen(false)} />
          <div className="gyms">
            <p>Gewichte, Empfehlungen und Rekorde gelten pro Gym. Der Zyklus läuft überall weiter.</p>
            <label>
              Aktives Gym
              <select value={gym?.id ?? ''} onChange={(e) => void updateSettings({ gymId: e.target.value || undefined })}>
                <option value="">Stammgym</option>
                {gyms.map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.name}
                  </option>
                ))}
              </select>
            </label>
            <form onSubmit={add} className="between">
              <input type="text" aria-label="Neues Gym" placeholder="Neues Gym" value={name} maxLength={24} onChange={(e) => setName(e.target.value)} />
              <button type="submit" className="btn2" disabled={!unique}>
                Anlegen
              </button>
            </form>
            {gym && ex ? (
              <form key={gym.id + ex.id} onSubmit={save} className="gym-machine">
                <label>
                  Gerät in {gym.name}
                  <select value={ex.id} onChange={(e) => setExercise(e.target.value)}>
                    {plan.exercises.map((x) => (
                      <option value={x.id} key={x.id}>
                        {x.name}
                      </option>
                    ))}
                  </select>
                </label>
                <div className="between">
                  {!ex.bodyweight && (
                    <label>
                      Grundgewicht · kg
                      <input required name="base" type="number" inputMode="decimal" min="0" max="999" step="0.01" defaultValue={ex.baseKg ?? 0} />
                    </label>
                  )}
                  <label>
                    Schritt · kg
                    <input required name="step" type="number" inputMode="decimal" min="0.01" max="100" step="0.01" defaultValue={ex.stepKg} />
                  </label>
                </div>
                {!ex.bodyweight && (
                  <label>
                    Seilzug · nur als Hinweis am Griff
                    <select name="ratio" defaultValue={gym.machines[ex.id]?.ratio ?? 1}>
                      <option value="1">Direkt</option>
                      <option value="2">2 : 1</option>
                      <option value="4">4 : 1</option>
                    </select>
                  </label>
                )}
                <button type="submit" className="btn2">
                  Gerät speichern
                </button>
              </form>
            ) : (
              <button className="btn2" onClick={() => go('plan')}>
                Stammgym im Plan bearbeiten
              </button>
            )}
            <label>
              Kurztraining · Link für NFC oder Favoriten
              <input readOnly value={location.origin + location.pathname + '#/kurz'} onFocus={(e) => e.currentTarget.select()} />
            </label>
          </div>
        </Sheet>
      )}
    </>
  );
}
