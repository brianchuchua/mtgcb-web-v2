import { test } from '@playwright/test';
import path from 'path';

// A look at "Mark as bought" on a card wanted in both finishes, on a seeded shared gift list in
// this dev database (set MARK_FINISH_TOKEN to its share token). Only meaningful on Brian's local data.
const SHOTS_DIR = path.join(process.cwd(), 'test-results', 'manual-screenshots');
const TOKEN = process.env.MARK_FINISH_TOKEN || '';
const URL = TOKEN ? `/lists/shared/${TOKEN}` : '';

test('marking one finish, then asking again', async ({ page }) => {
  test.skip(!URL, 'MARK_FINISH_TOKEN not set');
  // reCAPTCHA comes from Google. A stand-in hands back a token; the local API does not check it.
  await page.context().route(/google\.com\/recaptcha\/|gstatic\.com\/recaptcha\//, (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/javascript',
      body: "window.grecaptcha = { ready: (cb) => cb(), execute: () => Promise.resolve('e2e-recaptcha-token'), render: () => 0 }; window.___grecaptcha_cfg = { clients: {} };",
    }),
  );
  await page.goto(URL);
  const row = () => page.getByTestId('list-entry-row').filter({ hasText: 'Serra Angel' });
  await row().first().waitFor({ timeout: 20000 });
  console.log(JSON.stringify({ label: 'row-before', text: (await row().first().innerText()).replace(/\s+/g, ' ') }));
  await row().getByTestId('list-entry-mark-bought').click();
  const dialog = page.getByTestId('mark-bought-dialog');
  await dialog.waitFor();
  console.log(JSON.stringify({ label: 'dialog-1', text: (await dialog.innerText()).replace(/\s+/g, ' ') }));
  await page.screenshot({ path: path.join(SHOTS_DIR, 'mark-finish-1.png') });
  await page.getByTestId('mark-bought-save').click();
  // As fast as a person might: the second click right after the first save.
  await row().getByTestId('list-entry-mark-bought').click({ timeout: 15000 });
  await page.waitForTimeout(400);
  const again = await dialog.isVisible();
  console.log(JSON.stringify({ label: 'dialog-2', open: again, text: again ? (await dialog.innerText()).replace(/\s+/g, ' ') : null }));
  await page.screenshot({ path: path.join(SHOTS_DIR, 'mark-finish-2.png') });
  if (again) await page.keyboard.press('Escape');
  await page.waitForTimeout(1500);
  console.log(JSON.stringify({ label: 'row-after', text: (await row().first().innerText()).replace(/\s+/g, ' ') }));
  // Leave the list as it was found.
  const undo = row().getByTestId('list-entry-unbought');
  if (await undo.count()) await undo.first().click();
  await page.waitForTimeout(1500);
  console.log(JSON.stringify({ label: 'row-restored', text: (await row().first().innerText()).replace(/\s+/g, ' ') }));
});
