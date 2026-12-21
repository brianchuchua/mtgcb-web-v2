import { Page, test } from '@playwright/test';
import fs from 'fs';
import path from 'path';
import { LOCAL_TEST_USER_ID, authenticateAsLocalTestUser, getLocalTestJwt } from '../../utils/auth';

// Writes the PDFs "Save as PDF" would for the Print button in the paging bar, to look at:
// a set as a detailed table and as a compact checklist, a search across sets, a collection's
// set and a page of sets. page.pdf() only works in headless Chromium. What user 1337 owns
// decides the checked boxes, so those differ from one database to the next.
const OUT_DIR = path.join(process.cwd(), 'test-results', 'manual-screenshots');

const printTo = async (
  page: Page,
  url: string,
  name: string,
  choose: (dialog: ReturnType<Page['getByTestId']>) => Promise<void> = async () => undefined,
) => {
  await page.goto(url);
  const button = page.getByTestId('print-view-button').first();
  await button.waitFor({ timeout: 30000 });
  await page.waitForFunction(() => !document.querySelector('[data-testid="print-view-button"]')?.hasAttribute('disabled'));
  await button.click();
  const dialog = page.getByTestId('print-view-dialog');
  const all = dialog.getByTestId('print-which-all');
  if ((await all.count()) && (await all.getByRole('radio').isEnabled())) await all.click();
  await choose(dialog);
  await dialog.getByTestId('print-view-confirm').waitFor();
  await page.waitForFunction(
    () => !document.querySelector('[data-testid="print-view-confirm"]')?.hasAttribute('disabled'),
    undefined,
    { timeout: 60000 },
  );
  fs.mkdirSync(OUT_DIR, { recursive: true });
  await page.screenshot({ path: path.join(OUT_DIR, `${name}-dialog.png`) });
  const countLine = await dialog.getByTestId('print-view-confirm').getAttribute('data-rows');
  await dialog.getByTestId('print-view-confirm').click();
  await page.getByTestId('print-root').waitFor({ state: 'attached' });
  const rows = await page.getByTestId('print-row').count();
  // The top of the sheet as paper, to look at without a PDF reader. Before the PDF:
  // making one ends the print job.
  await page.emulateMedia({ media: 'print' });
  await page.setViewportSize({ width: 816, height: 1056 });
  await page.screenshot({ path: path.join(OUT_DIR, `${name}-paper.png`) });
  const file = path.join(OUT_DIR, `${name}.pdf`);
  await page.pdf({ path: file, format: 'Letter', printBackground: true });
  const pdfPages = (fs.readFileSync(file, 'latin1').match(/\/Type\s*\/Page[^s]/g) ?? []).length;
  console.log(JSON.stringify({ label: 'view-print', name, rows, countLine, pdfPages, file }));
  await page.emulateMedia({ media: 'screen' });
  await page.setViewportSize({ width: 1280, height: 900 });
};

test.describe('User story: printing what a page shows', () => {
  test.describe.configure({ mode: 'serial' });
  test.use({ viewport: { width: 1280, height: 900 } });
  test.beforeEach(async ({ page }) => {
    await page.addInitScript(() => {
      window.print = () => undefined;
    });
  });

  test('a set on Browse, detailed', async ({ page }) => {
    await printTo(page, '/browse/sets/revised-edition', 'view-print-set-detailed');
  });

  test('a set on Browse, compact', async ({ page }) => {
    await printTo(page, '/browse/sets/revised-edition', 'view-print-set-compact', async (dialog) => {
      await dialog.getByTestId('print-layout-compact').click();
    });
  });

  test('a search across sets, with a QR code', async ({ page }) => {
    await printTo(page, '/browse?contentType=cards&name=angel', 'view-print-search', async (dialog) => {
      await dialog.getByTestId('print-qr-option').click();
    });
  });

  test('a page of sets on Browse', async ({ page }) => {
    await printTo(page, '/browse?contentType=sets', 'view-print-sets');
  });

  test('a set in my collection, both layouts, and my sets', async ({ page, context }) => {
    test.skip(!getLocalTestJwt(), 'E2E_TEST_JWT_1337 not set');
    await authenticateAsLocalTestUser(context);
    const set = `/collections/${LOCAL_TEST_USER_ID}/revised-edition`;
    await printTo(page, set, 'view-print-mine-detailed');
    await printTo(page, set, 'view-print-mine-missing-compact', async (dialog) => {
      await dialog.getByTestId('print-owned-missing').click();
      await dialog.getByTestId('print-layout-compact').click();
    });
    await printTo(page, `/collections/${LOCAL_TEST_USER_ID}?contentType=sets`, 'view-print-mine-sets');
  });

  // Goal 9174 is "_Commander Cards" on local user 1337. Another database needs another id.
  test('what a goal still needs, sorted by set', async ({ page, context }) => {
    test.skip(!getLocalTestJwt(), 'E2E_TEST_JWT_1337 not set');
    await authenticateAsLocalTestUser(context);
    await printTo(page, `/collections/${LOCAL_TEST_USER_ID}?contentType=cards&goalId=9174&name=angel`, 'view-print-goal');
    await printTo(page, `/collections/${LOCAL_TEST_USER_ID}?contentType=cards&goalId=9174&name=dragon`, 'view-print-goal-compact', async (dialog) => {
      await dialog.getByTestId('print-owned-both').click();
      await dialog.getByTestId('print-layout-compact').click();
    });
  });

  test('the bar and the dialog on a phone', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/browse/sets/revised-edition');
    const button = page.getByTestId('pagination-top').getByTestId('print-view-button');
    await button.waitFor({ timeout: 30000 });
    await page.waitForTimeout(1500);
    await page.screenshot({ path: path.join(OUT_DIR, 'view-print-phone-bar.png') });
    await button.click();
    await page.getByTestId('print-view-confirm').waitFor();
    await page.waitForTimeout(1500);
    await page.screenshot({ path: path.join(OUT_DIR, 'view-print-phone-dialog.png') });
  });
});
