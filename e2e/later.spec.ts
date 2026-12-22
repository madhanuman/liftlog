import { expect, test } from '@playwright/test';

test('stellt die laufende Übung hinten an und holt eine übersprungene zurück', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (err) => errors.push(err.message));
  await page.goto('./');
  await page.getByRole('button', { name: /Ohne Backup starten/ }).click();
  const button = (name: string | RegExp) => page.getByRole('button', { name, exact: true });
  await button('Training starten').click();
  const title = page.locator('.exercise-head h1');
  const first = await title.innerText();

  // Training → Überspringen → Später machen
  await button('Übung überspringen').click();
  await button('Später machen').click();
  await expect(title).not.toHaveText(first);
  const second = await title.innerText();

  // Reihenfolge: die verschobene Übung ist wieder in der Liste, die laufende geht auch nach hinten
  await button('Reihenfolge ändern').click();
  await expect(button(`${first} verschieben`)).toBeVisible();
  await button(`${second} später machen`).click();
  await expect(button(`${second} verschieben`)).toBeVisible();
  await button('Übernehmen').click();
  await expect(title).not.toHaveText(second);

  // Auslassen und zurückholen
  const third = await title.innerText();
  await button('Übung überspringen').click();
  await button('Heute auslassen').click();
  await button('Reihenfolge ändern').click();
  await button(`${third} zurückholen`).click();
  await expect(button(`${third} verschieben`)).toBeVisible();
  await page.reload();
  await expect(button(`${third} verschieben`)).toBeVisible();
  expect(errors).toEqual([]);
});
