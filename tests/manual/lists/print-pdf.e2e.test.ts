import { test } from '@playwright/test';
import fs from 'fs';
import path from 'path';
import { authenticateAsLocalTestUser, getLocalTestJwt } from '../../utils/auth';
import { TEST_CARDS, addTestCard, createTestList, deleteTestLists, setTestCard } from '../../utils/lists';

// Writes the PDFs a browser's "Save as PDF" would, to look at: a short wishlist and a long
// one that runs over several pages (repeating header, page numbers, no row cut in two).
// page.pdf() only works in headless Chromium. The long list's cards are whatever ids
// 1100-1219 are in this database.
const OUT_DIR = path.join(process.cwd(), 'test-results', 'manual-screenshots');
const MARKER = 'printpdf ';
const API = 'http://local.mtgcb.com:5000';

test.describe('User story: printing a list as a PDF', () => {
  test.describe.configure({ mode: 'serial' });
  test.beforeEach(async ({ context, page }) => {
    test.skip(!getLocalTestJwt(), 'E2E_TEST_JWT_1337 not set');
    await authenticateAsLocalTestUser(context);
    await page.addInitScript(() => {
      window.print = () => undefined;
    });
  });
  test.afterAll(async ({ request }) => {
    if (getLocalTestJwt()) await deleteTestLists(request, MARKER);
  });

  const printTo = async (page: import('@playwright/test').Page, listId: number, name: string, format: 'Letter' | 'A4') => {
    await page.goto(`/lists/${listId}`);
    await page.getByTestId('list-entry-row').first().waitFor({ timeout: 30000 });
    await page.getByTestId('list-print-button').click();
    // The QR code is off until asked for. Turn it on for the sheet that shows it.
    if (name === 'print-qr') await page.getByTestId('print-qr-option').getByRole('checkbox').check();
    await page.screenshot({ path: path.join(OUT_DIR, `${name}-dialog.png`) });
    await page.getByTestId('print-list-confirm').click();
    await page.getByTestId('print-root').waitFor({ state: 'attached' });
    fs.mkdirSync(OUT_DIR, { recursive: true });
    const file = path.join(OUT_DIR, `${name}.pdf`);
    // preferCSSPageSize off: the sheet sets no size, as the print window would choose it.
    // Backgrounds on: that is when the dark theme showed up in the page margins.
    await page.pdf({ path: file, format, printBackground: true });
    console.log(JSON.stringify({ label: 'print-pdf', name, file, bytes: fs.statSync(file).size }));
  };

  test('a short wishlist with notes, a foil and something already acquired', async ({ page, request }) => {
    const list = await createTestList(request, `${MARKER}Birthday wishlist`, { note: 'Near mint or lightly played, please.' });
    await addTestCard(request, list.id, TEST_CARDS.serraAngel, { quantityReg: 4 });
    await addTestCard(request, list.id, TEST_CARDS.counterspell, { quantityReg: 2, note: 'For the blue deck' });
    await addTestCard(request, list.id, TEST_CARDS.solRing, { quantityReg: 1 });
    await addTestCard(request, list.id, TEST_CARDS.lightningBolt, { quantityReg: 1 });
    await addTestCard(request, list.id, 6362, { quantityReg: 1, quantityFoil: 1 });
    await setTestCard(request, list.id, TEST_CARDS.serraAngel, { doneReg: 2 });
    await setTestCard(request, list.id, TEST_CARDS.lightningBolt, { doneReg: 1 });
    await printTo(page, list.id, 'print-short', 'Letter');
  });

  // The QR code opens the list's share link on the local site. Scan it with a phone on the
  // same network to check it, or read the link under `data-url` in the page.
  test('a shared wishlist with a QR code', async ({ page, request }) => {
    const list = await createTestList(request, `${MARKER}Shared wishlist`, { visibility: 'link', note: 'Scan to see what is left.' });
    await addTestCard(request, list.id, TEST_CARDS.serraAngel, { quantityReg: 2 });
    await addTestCard(request, list.id, TEST_CARDS.counterspell, { quantityReg: 1 });
    await addTestCard(request, list.id, TEST_CARDS.solRing, { quantityReg: 1 });
    await printTo(page, list.id, 'print-qr', 'Letter');
    await page.emulateMedia({ media: 'print' });
    await page.setViewportSize({ width: 816, height: 500 });
    await page.screenshot({ path: path.join(OUT_DIR, 'print-qr-top.png') });
  });

  test('a long list over several pages', async ({ page, request }) => {
    const list = await createTestList(request, `${MARKER}Everything from Revised I am missing`, { type: 'plain' });
    const response = await request.post(`${API}/lists/${list.id}/cards/mass`, {
      headers: { Cookie: `MTGCB_AuthToken=${getLocalTestJwt()}` },
      data: { cardIds: Array.from({ length: 120 }, (_, index) => 1100 + index), quantityReg: 1, quantityFoil: 0 },
    });
    console.log(JSON.stringify({ label: 'print-pdf-mass', status: response.status(), body: (await response.json()).data }));
    await printTo(page, list.id, 'print-long', 'A4');
  });
});
