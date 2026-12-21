import { Page, expect, test } from '@playwright/test';
import { authenticateAsLocalTestUser, getLocalTestJwt } from '../utils/auth';
import { TEST_CARDS, addTestCard, createTestList, deleteTestLists, setTestCard } from '../utils/lists';

// Printing a list. The browser's print window cannot be driven, so window.print is replaced
// with a counter and the page drawn for paper is read with print media switched on.
const MARKER = 'print ';
const WEB = 'http://local.mtgcb.com:3000';

const stubPrint = (page: Page) =>
  page.addInitScript(() => {
    (window as any).__prints = 0;
    window.print = () => {
      (window as any).__prints += 1;
    };
  });
const prints = (page: Page) => page.evaluate(() => (window as any).__prints as number);
const closePrintWindow = (page: Page) => page.evaluate(() => window.dispatchEvent(new Event('afterprint')));
const fact = (page: Page, label: string) => page.getByTestId('print-fact').filter({ hasText: label });
const printRow = (page: Page, name: string) => page.getByTestId('print-row').filter({ hasText: name });

test.describe('Printing a list', () => {
  test.describe.configure({ mode: 'serial' });
  test.use({ viewport: { width: 1280, height: 900 } });

  test.beforeEach(async ({ context, page }) => {
    test.skip(!getLocalTestJwt(), 'E2E_TEST_JWT_1337 not set');
    await authenticateAsLocalTestUser(context);
    await stubPrint(page);
  });
  test.afterAll(async ({ request }) => {
    if (getLocalTestJwt()) await deleteTestLists(request, MARKER);
  });

  test('a wishlist prints what is still wanted, or everything, and cleans up after', async ({ page, request }) => {
    const list = await createTestList(request, `${MARKER}Wish "quoted"`, { note: 'For the cube' });
    await addTestCard(request, list.id, TEST_CARDS.serraAngel, { quantityReg: 3 });
    await addTestCard(request, list.id, TEST_CARDS.counterspell, { quantityReg: 1, note: 'Near mint only' });
    await addTestCard(request, list.id, TEST_CARDS.solRing, { quantityReg: 1 });
    await setTestCard(request, list.id, TEST_CARDS.serraAngel, { doneReg: 1 });
    await setTestCard(request, list.id, TEST_CARDS.solRing, { doneReg: 1 });
    await page.goto(`/lists/${list.id}`);
    await expect(page.getByTestId('list-entry-row').first()).toBeVisible({ timeout: 20000 });
    const title = await page.title();

    // Nothing for paper is on the page until Print is pressed.
    await expect(page.getByTestId('print-root')).toHaveCount(0);
    await page.getByTestId('list-print-button').click();
    const dialog = page.getByTestId('print-list-dialog');
    await expect(dialog.getByTestId('print-order-note')).toHaveText('Cards print in the order on the page. Change it with Sort.');
    await expect(dialog.getByTestId('print-scope-left')).toContainText('Cards still wanted (3 cards)');
    await expect(dialog.getByTestId('print-scope-all')).toContainText('All cards (5 cards)');
    await expect(dialog.getByTestId('print-scope-left').getByRole('radio')).toBeChecked();
    await page.getByTestId('print-list-confirm').click();

    await expect.poll(() => prints(page)).toBe(1);
    await expect(dialog).toHaveCount(0);
    // The tab title is the file name "Save as PDF" offers.
    expect(await page.title()).toBe(`E2E ${MARKER}Wish "quoted"`);
    // On screen the page for paper takes no room.
    await expect(page.getByTestId('print-root')).toBeHidden();

    await page.emulateMedia({ media: 'print' });
    await expect(page.getByTestId('print-root')).toBeVisible();
    await expect(page.getByTestId('owner-list')).toBeHidden();
    await expect(page.getByTestId('print-title')).toHaveText(`E2E ${MARKER}Wish "quoted"`);
    await expect(page.getByTestId('print-subtitle')).toHaveText(/^Wishlist by \S+/);
    await expect(page.getByTestId('print-root')).toContainText('mtgcollectionbuilder.com');
    await expect(fact(page, 'Cards')).toContainText('3 still wanted');
    await expect(fact(page, 'Total')).toContainText('$');
    await expect(fact(page, 'Price type')).toContainText(/Market|Low|Average|High/);
    await expect(fact(page, 'Printed')).toHaveCount(1);
    await expect(page.getByTestId('print-footnote')).toContainText('Prices are estimates from TCGPlayer');
    await expect(page.getByTestId('print-root')).toContainText('For the cube');
    await expect(page.getByTestId('print-row')).toHaveCount(2);
    await expect(printRow(page, 'Serra Angel')).toContainText('2 regular');
    await expect(printRow(page, 'Serra Angel')).toContainText('Revised Edition #40');
    await expect(printRow(page, 'Serra Angel')).toContainText('Uncommon');
    await expect(printRow(page, 'Counterspell')).toContainText('Near mint only');
    await expect(printRow(page, 'Sol Ring')).toHaveCount(0);
    await expect(page.getByTestId('print-total')).toContainText('3 cards');
    await expect(page.getByTestId('print-total')).toContainText('$');
    // White paper, black text, whatever the app's theme.
    const colours = await page.getByTestId('print-root').evaluate((root) => {
      const style = getComputedStyle(root);
      return [style.color, style.backgroundColor, getComputedStyle(document.body).backgroundColor];
    });
    expect(colours).toEqual(['rgb(17, 17, 17)', 'rgb(255, 255, 255)', 'rgb(255, 255, 255)']);
    expect(await page.evaluate(() => getComputedStyle(document.documentElement).colorScheme)).toBe('light only');
    await page.emulateMedia({ media: 'screen' });

    // A list page is drawn from scratch when the window crosses the phone width, which paper
    // width can do. The page for paper is not the list page's, so it stays.
    await page.setViewportSize({ width: 500, height: 900 });
    await expect(page.getByTestId('print-row')).toHaveCount(2);
    await page.setViewportSize({ width: 1280, height: 900 });
    await expect(page.getByTestId('print-row')).toHaveCount(2);

    // Closing the print window takes the page for paper away and puts the title back.
    await closePrintWindow(page);
    await expect(page.getByTestId('print-root')).toHaveCount(0);
    expect(await page.title()).toBe(title);

    // Again, this time everything, without prices or notes.
    await page.getByTestId('list-print-button').click();
    await page.getByTestId('print-scope-all').click();
    await page.getByTestId('print-prices').click();
    await page.getByTestId('print-notes').click();
    await page.getByTestId('print-list-confirm').click();
    await expect.poll(() => prints(page)).toBe(2);
    await expect(page.getByTestId('print-row')).toHaveCount(3);
    await expect(fact(page, 'Cards')).toHaveText('Cards5');
    await expect(fact(page, 'Total')).toHaveCount(0);
    await expect(fact(page, 'Price type')).toHaveCount(0);
    await expect(page.getByTestId('print-root')).not.toContainText('Near mint only');
    await expect(page.getByTestId('print-root')).not.toContainText('For the cube');
    await expect(page.getByTestId('print-total')).toHaveCount(0);
    await expect(page.getByTestId('print-footnote')).toHaveCount(0);
    await expect(page.getByTestId('print-table').locator('th')).toHaveText(['', 'Want', 'Card', 'Printing', 'Rarity']);
  });

  test('a plain list has no choice of cards, and an empty list cannot be printed', async ({ page, request }) => {
    const empty = await createTestList(request, `${MARKER}Empty`, { type: 'plain' });
    await page.goto(`/lists/${empty.id}`);
    await expect(page.getByTestId('list-print-button')).toBeDisabled();

    const list = await createTestList(request, `${MARKER}Plain`, { type: 'plain' });
    await addTestCard(request, list.id, 6362, { quantityReg: 2, quantityFoil: 1 });
    await page.goto(`/lists/${list.id}`);
    await page.getByTestId('list-print-button').click();
    await expect(page.getByTestId('print-list-dialog')).toBeVisible();
    await expect(page.getByTestId('print-scope-left')).toHaveCount(0);
    await expect(page.getByTestId('print-notes')).toHaveCount(0);
    await page.getByTestId('print-list-confirm').click();
    await expect.poll(() => prints(page)).toBe(1);
    await expect(page.getByTestId('print-subtitle')).toHaveText(/^List by \S+/);
    await expect(fact(page, 'Cards')).toHaveText('Cards3');
    await expect(page.getByTestId('print-row')).toContainText('2 regular + 1 foil');
  });

  test('a visitor prints only what they are sent', async ({ request, browser }) => {
    const list = await createTestList(request, `${MARKER}Gift`, { isGift: true, sharePrices: false });
    await addTestCard(request, list.id, TEST_CARDS.serraAngel, { quantityReg: 2 });
    await addTestCard(request, list.id, TEST_CARDS.counterspell, { quantityReg: 1 });
    await setTestCard(request, list.id, TEST_CARDS.counterspell, { doneReg: 1 });
    const context = await browser.newContext();
    const page = await context.newPage();
    await stubPrint(page);
    await page.goto(`${WEB}/lists/shared/${list.shareToken}`);
    await expect(page.getByTestId('list-entry-row').first()).toBeVisible({ timeout: 20000 });

    await page.getByTestId('list-print-button').click();
    // No prices were shared, so there is no price box to tick.
    await expect(page.getByTestId('print-prices')).toHaveCount(0);
    await page.getByTestId('print-list-confirm').click();
    await expect.poll(() => prints(page)).toBe(1);
    await expect(page.getByTestId('print-row')).toHaveCount(1);
    await expect(printRow(page, 'Serra Angel')).toContainText('2 regular');
    await expect(page.getByTestId('print-root')).not.toContainText('$');
    await expect(fact(page, 'Price type')).toHaveCount(0);
    await expect(page.getByTestId('print-subtitle')).toHaveText(/^Wishlist by \S+/);
    await context.close();
  });

  test('a shared list can print a QR code that opens it, and a private list cannot', async ({ page, request }) => {
    const shared = await createTestList(request, `${MARKER}Shared QR`, { visibility: 'link' });
    await addTestCard(request, shared.id, TEST_CARDS.serraAngel, { quantityReg: 1 });
    const link = `${WEB}/lists/shared/${shared.shareToken}`;
    await page.goto(`/lists/${shared.id}`);
    await expect(page.getByTestId('list-entry-row').first()).toBeVisible({ timeout: 20000 });

    await page.getByTestId('list-print-button').click();
    const option = page.getByTestId('print-qr-option');
    await expect(option).toContainText('A QR code that opens this list');
    // Off until asked for, and a sheet printed that way has none.
    await expect(option.getByRole('checkbox')).not.toBeChecked();
    await page.getByTestId('print-list-confirm').click();
    await expect.poll(() => prints(page)).toBe(1);
    await expect(page.getByTestId('print-table')).toBeAttached();
    await expect(page.getByTestId('print-qr')).toHaveCount(0);
    await closePrintWindow(page);

    await page.getByTestId('list-print-button').click();
    await option.getByRole('checkbox').check();
    await page.getByTestId('print-list-confirm').click();
    await expect.poll(() => prints(page)).toBe(2);

    // The code is for this list's share link, drawn in the page: no picture is fetched for it.
    const qr = page.getByTestId('print-qr');
    await expect(qr).toHaveAttribute('data-url', link);
    await expect(qr).toContainText('Scan to open this list');
    await expect(qr.locator('svg path')).not.toHaveCount(0);
    await expect(qr.locator('img')).toHaveCount(0);
    await page.emulateMedia({ media: 'print' });
    const size = await qr.locator('svg').boundingBox();
    // 24mm square on paper, big enough for a phone to read.
    expect(Math.round(size?.width ?? 0)).toBe(Math.round((24 * 96) / 25.4));
    expect(Math.round(size?.height ?? 0)).toBe(Math.round(size?.width ?? 0));
    await page.emulateMedia({ media: 'screen' });
    await closePrintWindow(page);
    await expect(page.getByTestId('print-root')).toHaveCount(0);

    // A private list has no link, so there is nothing to offer.
    const kept = await createTestList(request, `${MARKER}Private QR`);
    await addTestCard(request, kept.id, TEST_CARDS.serraAngel, { quantityReg: 1 });
    await page.goto(`/lists/${kept.id}`);
    await expect(page.getByTestId('list-entry-row').first()).toBeVisible({ timeout: 20000 });
    await page.getByTestId('list-print-button').click();
    await expect(page.getByTestId('print-list-dialog')).toBeVisible();
    await expect(page.getByTestId('print-qr-option')).toHaveCount(0);
    await page.getByTestId('print-list-confirm').click();
    await expect(page.getByTestId('print-table')).toBeAttached();
    await expect(page.getByTestId('print-qr')).toHaveCount(0);
  });

  test('a visitor’s printout carries the QR code of the link they opened', async ({ request, browser }) => {
    const list = await createTestList(request, `${MARKER}Visitor QR`, { visibility: 'link' });
    await addTestCard(request, list.id, TEST_CARDS.serraAngel, { quantityReg: 1 });
    const context = await browser.newContext();
    const page = await context.newPage();
    await stubPrint(page);
    await page.goto(`${WEB}/lists/shared/${list.shareToken}`);
    await expect(page.getByTestId('list-entry-row').first()).toBeVisible({ timeout: 20000 });

    await page.getByTestId('list-print-button').click();
    await expect(page.getByTestId('print-qr-option').getByRole('checkbox')).not.toBeChecked();
    await page.getByTestId('print-qr-option').getByRole('checkbox').check();
    await page.getByTestId('print-list-confirm').click();
    await expect.poll(() => prints(page)).toBe(1);
    await expect(page.getByTestId('print-qr')).toHaveAttribute('data-url', `${WEB}/lists/shared/${list.shareToken}`);
    await context.close();
  });
});
