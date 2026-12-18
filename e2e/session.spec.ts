import { expect, test, type Page } from '@playwright/test';

async function startFresh(page: Page) {
  await page.goto('./');
  await page.getByRole('button', { name: /Ohne Backup starten/ }).click();
  await expect(page.locator('h1.hello')).toBeVisible();
}

test('holt einen neueren Plan beim Öffnen, korrigiert im Wechsel und in der Pause, trennt für eine Einheit', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (err) => errors.push(err.message));
  await startFresh(page);
  const ids = ['Alpha', 'Beta'];
  const plan = {
    version: 1,
    catalog: 12,
    updatedAt: '2099-01-01T00:00:00Z',
    cycle: ['test'],
    finishImage: null,
    exercises: ids.map((id) => ({ id, name: id, muscle: 'Test', stepKg: 1, bodyweight: false, image: null })),
    workouts: [
      {
        id: 'test',
        name: 'Demo',
        kind: 'custom',
        optionalInCycle: false,
        image: null,
        items: ids.map((exerciseId, i) => ({
          exerciseId,
          sets: 2,
          repMin: 1,
          repMax: 3,
          startKg: null,
          restSec: null,
          optional: false,
          supersetWithNext: i === 0,
        })),
      },
    ],
  };
  // Nur die simulierte API verwenden.
  await page.route('https://api.github.com/**', (route) => {
    if (route.request().method() === 'GET' && route.request().url().endsWith('.json')) {
      return route.fulfill({ json: { sha: 'test', content: Buffer.from(JSON.stringify({ plan, sessions: [] })).toString('base64') } });
    }
    return route.fulfill({ status: 404, body: '' });
  });
  await page.evaluate(() => localStorage.setItem('liftlog.token', 'mock'));
  await page.reload();
  await expect(page.locator('.plan-card h2')).toHaveText('Demo');
  await page.evaluate(() => localStorage.removeItem('liftlog.token'));
  const button = (name: string) => page.getByRole('button', { name, exact: true });
  await button('Training starten').click();
  const log = button('Satz 1 erledigt');
  const undo = button('Letzten Satz rückgängig machen');
  const selected = page.locator('.pair-member.selected strong');
  await expect(selected).toHaveText('Alpha');
  await button('Gewicht erhöhen').click();
  const kg = page.getByRole('button', { name: /Gewicht in kg/ });
  const edited = await kg.innerText();
  await log.click();
  await expect(selected).toHaveText('Beta');
  await undo.click();
  await expect(selected).toHaveText('Alpha');
  await expect(kg).toHaveText(edited);
  await log.click();
  await log.click();
  await expect(page.getByRole('timer')).toBeVisible();
  await undo.click();
  await expect(selected).toHaveText('Beta');
  await expect(page.getByRole('timer')).toHaveCount(0);
  await button('Trennen').click();
  await button('Nur heute trennen').click();
  await expect(page.getByRole('timer')).toBeVisible();
  await expect(page.locator('.pair')).toHaveCount(0);
  await expect(undo).toHaveCount(0);
  await page.reload();
  await button('Pause überspringen').click();
  await expect(page.getByRole('heading', { name: /Alpha/ })).toBeVisible();
  await button('Satz 2 erledigt').click();
  await button('Pause überspringen').click();
  await expect(page.getByRole('heading', { name: /Beta/ })).toBeVisible();
  await expect(log).toBeVisible();
  await log.click();
  await button('Pause überspringen').click();
  await button('Satz 2 erledigt').click();
  await expect(page.locator('.finish-full')).toBeVisible();
  await undo.click();
  await expect(button('Satz 2 erledigt')).toBeVisible();
  await page.reload();
  await button('Satz 2 erledigt').click();
  await expect(page.locator('.finish-check')).toBeVisible();
  expect(errors).toEqual([]);
});
test('wechselt am offenen Startbildschirm die Tageszeit und erhält die Trainingsauswahl', async ({ page }) => {
  await startFresh(page);
  await page.getByRole('button', { name: 'Verkürzt' }).click();
  for (const [hour, phase] of [
    [8, 'morning'],
    [14, 'day'],
    [19, 'evening'],
    [23, 'night'],
  ] as const) {
    const time = await page.evaluate((h) => new Date().setHours(h, 0, 0), hour);
    await page.clock.setFixedTime(new Date(time));
    await page.evaluate(() => {
      document.dispatchEvent(new Event('visibilitychange'));
    });
    await expect(page.locator('html')).toHaveAttribute('data-phase', phase);
    await expect(page.getByRole('button', { name: 'Verkürzt' })).toHaveAttribute('aria-pressed', 'true');
  }
});
