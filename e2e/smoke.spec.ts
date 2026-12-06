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
  await expect(page.getByRole('heading', { name: /Hey Sakin/ })).toBeVisible();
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
  await expect(page.getByRole('heading', { name: /Hey Sakin/ })).toBeVisible();
  await context.setOffline(true);
  await page.reload();
  await expect(page.getByRole('heading', { name: /Hey Sakin/ })).toBeVisible();
  expect(errors).toEqual([]);
});
