import { expect, test, type Page } from '@playwright/test';

/** Fehler im Browser sammeln: jeder Absturz lässt den Test scheitern. */
function watchErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  return errors;
}

async function startFresh(page: Page) {
  await page.goto('./');
  await page.getByRole('button', { name: /Ohne Backup starten/ }).click();
  await expect(page.locator('h1.hello')).toBeVisible();
}

test('Einrichtung, Training mit Pause, Abschluss, Verlauf', async ({ page }) => {
  const errors = watchErrors(page);
  await startFresh(page);

  await page.getByRole('button', { name: 'Training starten' }).click();
  await expect(page.getByRole('button', { name: 'Satz 1 erledigt' })).toBeVisible();

  // Satz 1 → Pause → überspringen → Satz 2
  await page.getByRole('button', { name: 'Satz 1 erledigt' }).click();
  await expect(page.getByRole('timer')).toBeVisible();
  await page.getByRole('button', { name: 'Pause überspringen' }).click();
  await page.getByRole('button', { name: 'Satz 2 erledigt' }).click();
  await page.getByRole('button', { name: 'Pause überspringen' }).click();

  // vorzeitig beenden → Abschluss
  await page.getByRole('button', { name: 'Training beenden' }).click();
  await page.getByRole('button', { name: 'Speichern', exact: true }).click();
  await expect(page).toHaveURL(/#\/abschluss/);
  await expect(page.locator('.finish-early')).toBeVisible();
  await expect(page.getByText(/Sätze geschafft/)).toBeVisible();
  await page.getByRole('button', { name: /Fertig/ }).click();

  // Home zeigt die Einheit unter «Zuletzt», Verlauf und Einstellungen öffnen
  await expect(page.getByText('Heute', { exact: false }).first()).toBeVisible();
  await page.getByRole('button', { name: 'Verlauf' }).click();
  await expect(page).toHaveURL(/#\/verlauf/);
  await page.getByRole('button', { name: 'Einstellungen' }).click();
  await expect(page).toHaveURL(/#\/einstellungen/);

  await expect(page.getByText('Da ist etwas schiefgelaufen')).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('läuft offline (Service Worker)', async ({ page, context }) => {
  const errors = watchErrors(page);
  await startFresh(page);
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.reload(); // jetzt vom Service Worker kontrolliert
  await expect(page.locator('h1.hello')).toBeVisible();
  await context.setOffline(true);
  await page.reload();
  await expect(page.locator('h1.hello')).toBeVisible();
  expect(errors).toEqual([]);
});

test('Verkürzt übernimmt die gewählte Einheit und sichert nach 45 Minuten genau einmal', async ({ page }) => {
  const errors = watchErrors(page);
  await startFresh(page);
  const other = page.locator('button.a[aria-pressed="false"]:has(.im)').first();
  const title = await other.innerText();
  await other.click();
  await page.getByRole('button', { name: 'Verkürzt' }).click();
  await expect(page.getByText(/5 Übungen · ca. 30 Min/)).toBeVisible();
  await page.getByRole('button', { name: 'Nächste Einheit starten' }).click();
  await page.getByRole('button', { name: 'Satz 1 erledigt' }).click();
  await expect(page.getByRole('timer')).toBeVisible();

  // Die im Hintergrund verstrichene Zeit ohne Wartezeit simulieren.
  await page.clock.setFixedTime(new Date(Date.now() + 46 * 60_000));
  await page.reload();
  await expect(page).toHaveURL(/#\/abschluss/);
  await expect(page.getByRole('heading', { name: title + ' beendet' })).toBeVisible();
  await expect(page.getByText(/45 Minuten erreicht/)).toBeVisible();
  await page.getByRole('button', { name: 'Fertig' }).click();
  await expect(page.getByText(/8 Übungen · ca./)).toBeVisible();
  await page.reload();
  await expect(page.getByRole('button', { name: 'Training starten' })).toBeVisible();
  const saved = await page.evaluate(
    () =>
      new Promise<{ durationSec: number; plannedCount: number; entries: unknown[] }[]>((resolve) => {
        const req = indexedDB.open('liftlog');
        req.onsuccess = () => {
          const read = req.result.transaction('sessions').objectStore('sessions').getAll();
          read.onsuccess = () => {
            req.result.close();
            resolve(read.result.filter((s) => s.short));
          };
        };
      }),
  );
  expect(saved).toHaveLength(1);
  expect(saved[0]).toMatchObject({ durationSec: 2700, plannedCount: 5 });
  expect(saved[0].entries).toHaveLength(1);
  expect(errors).toEqual([]);
});

test('Kurzlink, Vorschau und leeres Training nach Zeitlimit', async ({ page }) => {
  await startFresh(page);
  await page.goto('./#/kurz');
  await page.getByRole('button', { name: /Vorschau/ }).click();
  await expect(page.getByText(/bestätigten Sätze/)).toBeVisible();
  await page.getByRole('button', { name: 'Jetzt starten' }).click();
  await expect(page.getByText(/Übung 1 von 5/)).toBeVisible();
  await page.clock.setFixedTime(new Date(Date.now() + 46 * 60_000));
  await expect(page.getByRole('button', { name: 'Training starten' })).toBeVisible();
  await expect(page.getByText(/8 Übungen · ca./)).toBeVisible();
});

test('Gym anlegen, Gerät einstellen und nach Neustart zurückwechseln', async ({ page }) => {
  await startFresh(page);
  await page.getByRole('button', { name: 'Einstellungen' }).click();
  await page.getByRole('button', { name: /Gym wechseln/ }).click();
  await page.getByLabel('Neues Gym').fill('Gym West');
  await page.getByRole('button', { name: 'Anlegen' }).click();
  await page.getByLabel('Schritt · kg').fill('1.5');
  await page.getByRole('button', { name: 'Gerät speichern' }).click();
  await expect(page.getByText('Meine Gyms')).toHaveCount(0);
  await page.reload();
  await page.getByRole('button', { name: /Gym West/ }).click();
  await expect(page.getByLabel('Schritt · kg')).toHaveValue('1.5');
  await page.getByLabel('Aktives Gym').selectOption({ label: 'Stammgym' });
  await expect(page.getByRole('button', { name: /Stammgym im Plan/ })).toBeVisible();
});

test('kurzes Training gemäss Vorschau, Abschluss und Verlauf', async ({ page }) => {
  await startFresh(page);
  const title = await page.locator('.plan-card h2').innerText();
  const group = page.getByRole('group', { name: 'Supersatz' });
  await page.locator('.plan-preview').click();
  await expect(group).toHaveCount(2);
  const pairs = await group.evaluateAll((blocks) => blocks.map((block) => Array.from(block.querySelectorAll('.preview-member b'), (e) => e.textContent)));
  await page.getByRole('button', { name: 'Schliessen' }).click();
  await page.getByRole('button', { name: 'Verkürzt' }).click();
  await page.locator('.plan-preview').click();
  await expect(group).toHaveCount(1);
  const names = await group.locator('.preview-member b').allTextContents();
  expect(names).toHaveLength(2);
  expect(pairs).toContainEqual(names);
  const blocks = await page.locator('.preview-list > div').evaluateAll((els) =>
    els.map((el) => Array.from(el.querySelectorAll('.preview-member small'), (label) => parseInt(label.textContent ?? '', 10))),
  );
  await page.getByRole('button', { name: 'Schliessen' }).click();
  await page.getByRole('button', { name: 'Training starten' }).click();
  for (const [i, counts] of blocks.entries()) {
    const rounds = Math.max(...counts);
    for (let round = 1; round <= rounds; round++) {
      for (const [partner, count] of counts.entries()) {
        if (round > count) continue;
        const log = page.getByRole('button', { name: 'Satz ' + round + ' erledigt' });
        if (counts.length === 2) {
          if (round === 1 && partner === 1) {
            await expect(log).toBeEnabled();
            await page.reload();
          }
          await expect(page.locator('.pair-caption')).toContainText('Runde ' + round + ' von ' + rounds);
          await expect(page.locator('.pair-member strong')).toHaveText(names);
          await expect(page.locator('.pair-member[aria-current="step"] strong')).toHaveText(names[partner]);
        } else {
          await expect(page.locator('.exercise-head h1')).toBeVisible();
        }
        await log.click();
      }
      if (round === rounds && i === blocks.length - 1) break;
      if (round === rounds) {
        await expect(page.locator('.moment-label')).toContainText(counts.length === 2 ? 'Supersatz geschafft' : 'geschafft');
      } else if (counts.length === 2) {
        await expect(page.locator('.pair-caption')).toContainText('Runde ' + (round + 1));
        await expect(page.locator('.pair-member strong')).toHaveText(names);
        await expect(page.locator('.moment-label')).toHaveCount(0);
      }
      await page.getByRole('button', { name: 'Pause überspringen' }).click();
    }
  }
  await expect(page.getByRole('heading', { name: title + ' erledigt' })).toBeVisible();
  await expect(page.locator('.finish-full')).toBeVisible();
  await page.getByRole('button', { name: 'Abschlussbild vergrössern' }).click();
  await expect(page.getByText('Geschafft!', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Schliessen' }).click();
  await expect(page.getByText('Im Plan speichern')).toHaveCount(0);
  await page.getByRole('button', { name: 'Fertig' }).click();
  await page.getByRole('button', { name: 'Verlauf' }).click();
  await page.getByRole('button', { name: 'Zyklus', exact: true }).click();
  await expect(page.getByText('Direkte Sätze')).toBeVisible();
  await page.getByRole('button', { name: 'Galerie' }).click();
  await expect(page.getByText('Titelbilder', { exact: true })).toBeVisible();
});
