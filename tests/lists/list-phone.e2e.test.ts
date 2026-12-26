import { Browser, Page, expect, test } from '@playwright/test';
import { authenticateAsLocalTestUser, getLocalTestJwt } from '../utils/auth';
import { TEST_CARDS, addTestCard, createTestList, deleteTestLists, getTestList } from '../utils/lists';

// A list's table on a phone is stacked rows (direction A of the phone deck, 2026-12-18): the
// picture, the card with its amount under it, then the row's action at full size. Runs as local
// user 1337 against the real local API.
const MARKER = 'phonerows ';
const WEB = 'http://local.mtgcb.com:3000';
const PHONE = { width: 390, height: 844 };
// Final Fantasy: Through the Ages. A long name, printed as "Zidane Tribal".
const RAGAVAN = 90767;

const RECAPTCHA_STUB = `
  window.grecaptcha = { ready: (callback) => callback(), execute: () => Promise.resolve('e2e-recaptcha-token'), render: () => 0 };
  window.___grecaptcha_cfg = { clients: {} };
`;

async function newVisitor(browser: Browser) {
  const context = await browser.newContext({ viewport: PHONE });
  await context.route(/google\.com\/recaptcha\/|gstatic\.com\/recaptcha\//, (route) =>
    route.fulfill({ status: 200, contentType: 'application/javascript', body: RECAPTCHA_STUB }),
  );
  return { context, page: await context.newPage() };
}

const row = (page: Page, cardId: number, table = 'list-entry-table') =>
  page.getByTestId(table).locator(`[data-testid="list-entry-row"][data-card-id="${cardId}"]`);

// Nothing in the list's tables reaches past the screen, and the page does not scroll sideways.
async function expectFits(page: Page) {
  const result = await page.evaluate(() => {
    const past = [...document.querySelectorAll('[data-testid^="list-entry-table"] *')]
      .filter((el) => {
        const box = el.getBoundingClientRect();
        // A progress bar's fill is slid left inside its own clipped track.
        if (el.classList.contains('MuiLinearProgress-bar')) return false;
        return box.width > 0 && (box.right > window.innerWidth + 1 || box.left < -1);
      })
      .map((el) => `${el.tagName} ${el.getAttribute('data-testid') ?? el.className}`.slice(0, 80));
    const scrollers = [...document.querySelectorAll('[data-testid^="list-entry-table"]')].filter(
      (el) => el.scrollWidth > el.clientWidth + 1,
    ).length;
    return { past, scrollers, page: document.documentElement.scrollWidth <= window.innerWidth };
  });
  expect(result).toEqual({ past: [], scrollers: 0, page: true });
}

test.describe('A list on a phone', () => {
  // One at a time: every test clears this file's lists before it starts. Not 'serial', so one
  // failure does not skip the rest.
  test.describe.configure({ mode: 'default' });

  test.beforeEach(async ({ context, request }) => {
    test.skip(!getLocalTestJwt(), 'E2E_TEST_JWT_1337 not set');
    await authenticateAsLocalTestUser(context);
    await deleteTestLists(request, MARKER);
  });

  test.afterAll(async ({ request }) => {
    if (getLocalTestJwt()) await deleteTestLists(request, MARKER);
  });

  test('a visitor’s gift list fits the screen, with both buttons on one line', async ({ request, browser }) => {
    const list = await createTestList(request, `${MARKER}Gift`, { visibility: 'link', isGift: true, sharePrices: true });
    await addTestCard(request, list.id, RAGAVAN, { quantityReg: 1 });
    await addTestCard(request, list.id, TEST_CARDS.counterspell, { quantityReg: 3 });
    const { context, page } = await newVisitor(browser);
    await page.goto(`${WEB}/lists/shared/${list.shareToken}`);
    const counterspell = row(page, TEST_CARDS.counterspell);
    await expect(counterspell).toBeVisible();
    await expectFits(page);

    // No column headings: the row says it all.
    await expect(page.getByTestId('list-entry-table').locator('thead')).toBeHidden();
    await expect(counterspell.getByTestId('list-entry-image')).toBeVisible();
    await expect(counterspell.getByTestId('list-entry-quantity')).toContainText('3 regular');
    // One line each, side by side.
    const mark = await row(page, RAGAVAN).getByTestId('list-entry-mark-bought').boundingBox();
    const buy = await row(page, RAGAVAN).getByTestId('list-entry-buy').boundingBox();
    expect(mark!.height).toBeLessThan(50);
    expect(Math.abs(mark!.y - buy!.y)).toBeLessThan(4);
    expect(mark!.width).toBeGreaterThan(150);
    // The long name has the row's width, not a narrow column.
    const name = await row(page, RAGAVAN).getByTestId('list-entry-name').boundingBox();
    expect(name!.height).toBeLessThan(60);

    // Mark two of three: the bought row has its tag and Undo on screen.
    await counterspell.getByTestId('list-entry-mark-bought').click();
    await page.getByTestId('mark-bought-dialog').getByRole('spinbutton').first().fill('2');
    await page.getByTestId('mark-bought-save').click();
    await expect(page.getByTestId('list-tab-done')).toHaveText('Already bought · 1');
    await page.getByTestId('list-tab-done').click();
    const boughtRow = row(page, TEST_CARDS.counterspell, 'list-entry-table-bought');
    await boughtRow.scrollIntoViewIfNeeded();
    await expect(boughtRow.getByTestId('list-entry-bought-tag')).toBeInViewport();
    await expect(boughtRow.getByTestId('list-entry-unbought')).toBeInViewport();
    await expectFits(page);
    await boughtRow.getByTestId('list-entry-unbought').click();
    await expect(page.getByTestId('list-tabs')).toHaveCount(0);
    await context.close();
  });

  test('the owner checks a card off with a status button, and the amount says what it is', async ({ page, request }) => {
    await page.setViewportSize(PHONE);
    const list = await createTestList(request, `${MARKER}By hand`, { tracking: 'ticks' });
    await addTestCard(request, list.id, TEST_CARDS.serraAngel, { quantityReg: 2 });
    await addTestCard(request, list.id, RAGAVAN, { quantityReg: 1 });
    await page.goto(`/lists/${list.id}`);
    const angel = row(page, TEST_CARDS.serraAngel);
    await expect(angel).toBeVisible();
    await expectFits(page);

    await expect(angel.getByTestId('list-entry-quantity')).toHaveText('Want 2');
    await expect(angel.getByTestId('list-entry-tick')).toHaveCount(0);
    const status = angel.getByTestId('list-entry-tick-status');
    await expect(status).toHaveText('Mark as acquired');
    await status.click();
    await page.getByTestId('list-tab-done').click();
    const done = row(page, TEST_CARDS.serraAngel, 'list-entry-table-done').getByTestId('list-entry-tick-status');
    await expect(done).toHaveText('Acquired');
    expect((await getTestList(request, list.id)).entries.find((e: any) => e.cardId === TEST_CARDS.serraAngel).doneReg).toBe(2);
    await done.click();
    await expect(angel.getByTestId('list-entry-tick-status')).toHaveText('Mark as acquired');

    // The amount still opens the card's panel, and the menu is a full-size target.
    await angel.getByTestId('list-entry-quantity').click();
    await expect(page.getByTestId('list-quantity-popover')).toBeVisible();
    await page.keyboard.press('Escape');
    const menu = await angel.getByTestId('list-entry-menu').boundingBox();
    expect(Math.min(menu!.width, menu!.height)).toBeGreaterThanOrEqual(44);
  });

  test('selecting keeps the picture, and the status button is off', async ({ page, request }) => {
    await page.setViewportSize(PHONE);
    const list = await createTestList(request, `${MARKER}Select`, { tracking: 'ticks' });
    await addTestCard(request, list.id, TEST_CARDS.serraAngel, { quantityReg: 1 });
    await addTestCard(request, list.id, TEST_CARDS.counterspell, { quantityReg: 1 });
    await page.goto(`/lists/${list.id}`);
    await page.getByTestId('list-select-toggle').click();
    const angel = row(page, TEST_CARDS.serraAngel);
    await expect(angel.getByTestId('list-entry-image')).toBeVisible();
    await expect(angel.getByTestId('list-entry-tick-status')).toBeDisabled();
    await angel.getByTestId('list-select-row').click();
    await expect(page.getByTestId('list-select-count')).toContainText('1');
    await expectFits(page);
    // There are no column headings on a phone, but the box that selects every card stays.
    await expect(page.getByTestId('list-entry-table').locator('thead')).toContainText('Select all');
    await page.getByTestId('list-select-all').click();
    await expect(page.getByTestId('list-select-count')).toContainText('2');
    await page.getByTestId('list-select-all').click();
    await expect(page.getByTestId('list-select-count')).toContainText('0');
    await page.getByTestId('list-select-toggle').click();
  });

  test('a list that reads the collection, and a trade list, fit the screen', async ({ page, request }) => {
    await page.setViewportSize(PHONE);
    const reads = await createTestList(request, `${MARKER}Reads`, { tracking: 'collection' });
    await addTestCard(request, reads.id, RAGAVAN, { quantityReg: 1 });
    const trade = await createTestList(request, `${MARKER}Trade`, { type: 'trade' });
    await addTestCard(request, trade.id, RAGAVAN, { quantityReg: 1 });

    await page.goto(`/lists/${reads.id}`);
    await expect(row(page, RAGAVAN).getByTestId('list-entry-quantity')).toHaveText('Want 1');
    await expect(row(page, RAGAVAN).getByTestId('list-entry-have')).toBeVisible();
    await expectFits(page);

    await page.goto(`/lists/${trade.id}`);
    await expect(row(page, RAGAVAN).getByTestId('list-entry-quantity')).toHaveText('Offering 1');
    await expect(row(page, RAGAVAN).getByTestId('list-entry-tick-status')).toHaveText('Mark as traded');
    await expectFits(page);
  });

  test('the owner’s page top is short: icons for Print and Settings, one Add cards button', async ({ page, request }) => {
    await page.setViewportSize(PHONE);
    const list = await createTestList(request, `${MARKER}Top`, { tracking: 'ticks', note: 'Cards for the deck.' });
    await addTestCard(request, list.id, TEST_CARDS.serraAngel, { quantityReg: 2 });
    await addTestCard(request, list.id, TEST_CARDS.counterspell, { quantityReg: 1 });
    await page.goto(`/lists/${list.id}`);
    const first = page.getByTestId('list-entry-row').first();
    await expect(first).toBeVisible();

    // The first card starts on the first screen. It used to be more than a screen down.
    expect((await first.boundingBox())!.y).toBeLessThan(620);
    // Share, Buy, Print and Settings on one line; the last two as icons that still say what they are.
    const tops = await Promise.all(
      ['list-share-button', 'list-buy-button', 'list-print-button', 'list-settings-button'].map(
        async (id) => (await page.getByTestId(id).boundingBox())!.y,
      ),
    );
    expect(Math.max(...tops) - Math.min(...tops)).toBeLessThan(6);
    await expect(page.getByTestId('list-print-button')).toHaveAccessibleName('Print');
    await expect(page.getByTestId('list-settings-button')).toHaveAccessibleName('Settings');
    await page.getByTestId('list-settings-button').click();
    await expect(page.getByRole('dialog')).toBeVisible();
    await page.keyboard.press('Escape');

    // The ways to add are behind one button.
    await expect(page.getByTestId('list-add-row')).toBeHidden();
    await page.getByTestId('list-add-toggle').click();
    await expect(page.getByTestId('list-add-toggle')).toHaveCount(0);
    await expect(page.getByLabel('Search for a card to add')).toBeVisible();
    await expect(page.getByTestId('list-paste-button')).toBeVisible();
    await expect(page.locator('html')).toHaveJSProperty('scrollWidth', 390);
  });

  test('an empty list on a phone has the ways to add open', async ({ page, request }) => {
    await page.setViewportSize(PHONE);
    const list = await createTestList(request, `${MARKER}Empty`);
    await page.goto(`/lists/${list.id}`);
    await expect(page.getByTestId('list-empty')).toBeVisible();
    await expect(page.getByTestId('list-add-toggle')).toHaveCount(0);
    await expect(page.getByTestId('list-paste-button')).toBeVisible();
  });

  test('a visitor can switch to the grid, two across, and mark a gift from a tile', async ({ request, browser }) => {
    const list = await createTestList(request, `${MARKER}Gift grid`, { visibility: 'link', isGift: true, sharePrices: true });
    await addTestCard(request, list.id, RAGAVAN, { quantityReg: 1 });
    await addTestCard(request, list.id, TEST_CARDS.counterspell, { quantityReg: 3 });
    const { context, page } = await newVisitor(browser);
    // Only on the first load, so the view picked below is still there after a reload.
    await context.addInitScript(() => {
      if (window.localStorage.getItem('mtgcb-display-settings')) return;
      window.localStorage.setItem('mtgcb-display-settings', JSON.stringify({ mobileCardsPerRow: 2 }));
    });
    await page.goto(`${WEB}/lists/shared/${list.shareToken}`);
    await expect(page.getByTestId('list-entry-table')).toBeVisible();
    await page.getByTestId('list-view-grid').click();
    await expect(page.getByTestId('list-entry-table')).toHaveCount(0);

    const tile = (cardId: number, grid = 'list-entry-grid') =>
      page.getByTestId(grid).locator(`[data-testid="list-entry-tile"][data-card-id="${cardId}"]`);
    await expect(tile(RAGAVAN)).toBeVisible();
    await expect(tile(TEST_CARDS.counterspell).getByTestId('list-entry-tile-label')).toHaveText('Wants 3 regular');
    // Two across: the tiles sit side by side.
    const a = (await tile(RAGAVAN).boundingBox())!;
    const b = (await tile(TEST_CARDS.counterspell).boundingBox())!;
    expect(Math.abs(a.y - b.y)).toBeLessThan(4);
    expect(a.width).toBeLessThan(200);
    // The buttons are one over the other and inside the tile.
    const buy = (await tile(RAGAVAN).getByTestId('list-entry-buy').boundingBox())!;
    const mark = (await tile(RAGAVAN).getByTestId('list-entry-mark-bought').boundingBox())!;
    expect(mark.y).toBeGreaterThan(buy.y + buy.height - 1);
    expect(mark.x).toBeGreaterThanOrEqual(a.x);
    expect(mark.x + mark.width).toBeLessThanOrEqual(a.x + a.width + 1);
    expect(mark.height).toBeLessThan(50);
    await expect(page.locator('html')).toHaveJSProperty('scrollWidth', 390);

    // The last copy is marked by the tap: the card moves to "Already bought", with Undo.
    await tile(RAGAVAN).getByTestId('list-entry-mark-bought').click();
    await expect(tile(RAGAVAN)).toHaveCount(0);
    await page.getByTestId('list-tab-done').click();
    const boughtTile = tile(RAGAVAN, 'list-entry-grid-bought');
    await expect(boughtTile.getByTestId('list-entry-tile-label')).toHaveText('Bought 1 regular');
    await expect(boughtTile.getByTestId('list-entry-bought-tag')).toHaveText('Bought by you');
    await boughtTile.getByTestId('list-entry-unbought').click();
    await expect(page.getByTestId('list-tabs')).toHaveCount(0);
    await expect(tile(RAGAVAN).getByTestId('list-entry-mark-bought')).toBeVisible();

    // More than one copy left asks how many, as the table does.
    await tile(TEST_CARDS.counterspell).getByTestId('list-entry-mark-bought').click();
    await expect(page.getByTestId('mark-bought-dialog')).toBeVisible();
    await page.keyboard.press('Escape');

    // The choice is kept, and the table is one tap back.
    await page.reload();
    await expect(tile(RAGAVAN)).toBeVisible();
    await page.getByTestId('list-view-table').click();
    await expect(row(page, RAGAVAN)).toBeVisible();
    await context.close();
  });

  test('a visitor’s grid shows no prices where the owner shares none', async ({ request, browser }) => {
    const list = await createTestList(request, `${MARKER}No prices`, { visibility: 'link', sharePrices: false });
    await addTestCard(request, list.id, TEST_CARDS.counterspell, { quantityReg: 1 });
    const { context, page } = await newVisitor(browser);
    await page.goto(`${WEB}/lists/shared/${list.shareToken}`);
    await page.getByTestId('list-view-grid').click();
    const tile = page.getByTestId('list-entry-tile').first();
    await expect(tile).toBeVisible();
    await expect(tile.getByTestId('list-entry-tile-label')).toHaveText('Wants 1 regular');
    await expect(tile).not.toContainText('$');
    await expect(tile).not.toContainText('N/A');
    await context.close();
  });

  test('the owner’s grid two across fits, with the status button inside the tile', async ({ page, request }) => {
    await page.setViewportSize(PHONE);
    await page.addInitScript(() => {
      window.localStorage.setItem('mtgcb-display-settings', JSON.stringify({ mobileCardsPerRow: 2, listViewMode: 'grid' }));
    });
    const list = await createTestList(request, `${MARKER}Owner grid`, { tracking: 'ticks' });
    await addTestCard(request, list.id, RAGAVAN, { quantityReg: 1 });
    await addTestCard(request, list.id, TEST_CARDS.counterspell, { quantityReg: 4 });
    await page.goto(`/lists/${list.id}`);
    const tile = page.locator(`[data-testid="list-entry-tile"][data-card-id="${RAGAVAN}"]`);
    await expect(tile).toBeVisible();
    const box = (await tile.boundingBox())!;
    expect(box.width).toBeLessThan(200);
    const status = (await tile.getByTestId('list-entry-tile-status').boundingBox())!;
    expect(status.x).toBeGreaterThanOrEqual(box.x);
    expect(status.x + status.width).toBeLessThanOrEqual(box.x + box.width + 1);
    expect(status.height).toBeLessThan(40);
    await tile.getByTestId('list-entry-tile-status').click();
    await page.getByTestId('list-tab-done').click();
    await expect(tile.getByTestId('list-entry-tile-status')).toHaveText('Acquired');
    await expect(page.locator('html')).toHaveJSProperty('scrollWidth', 390);
  });

  test('on a wider screen it is still a table with a checkbox', async ({ page, request }) => {
    const list = await createTestList(request, `${MARKER}Wide`, { tracking: 'ticks' });
    await addTestCard(request, list.id, TEST_CARDS.serraAngel, { quantityReg: 2 });
    await page.goto(`/lists/${list.id}`);
    const angel = row(page, TEST_CARDS.serraAngel);
    await expect(page.getByTestId('list-entry-table').locator('thead')).toBeVisible();
    await expect(angel.getByTestId('list-entry-tick')).toBeVisible();
    await expect(angel.getByTestId('list-entry-tick-status')).toHaveCount(0);
    await expect(angel.getByTestId('list-entry-quantity')).toHaveText('2');
    await expect(angel.getByTestId('list-entry-rarity')).toBeVisible();
  });

  test('"Delete List" in settings scrolls its question into view', async ({ page, request }) => {
    // The question is under everything else in the dialog. It opened below the fold and the
    // button looked like it did nothing (Brian, 2026-12-20).
    const list = await createTestList(request, `${MARKER}Delete ask`);
    await addTestCard(request, list.id, TEST_CARDS.serraAngel, { quantityReg: 1 });
    await page.goto(`/lists/${list.id}`);
    await page.getByTestId('list-settings-button').click();
    await page.getByTestId('list-delete-button').click();
    const confirm = page.getByTestId('list-delete-confirm');
    await expect(confirm).toBeInViewport({ ratio: 1 });
    await expect(page.getByText('Delete this list and every card on it?')).toBeInViewport();
  });
});
