import { Page, expect, test } from '@playwright/test';
import { LOCAL_TEST_USER_ID, authenticateAsLocalTestUser, getLocalTestJwt, resetCollectionEntry } from '../utils/auth';
import { TEST_CARDS } from '../utils/lists';

// The Print button in the paging bar: it prints what the page is showing. The browser's print
// window cannot be driven, so window.print is replaced with a counter and the page drawn for
// paper is read from the DOM. Revised Edition has 306 cards in every database.
const API = 'http://local.mtgcb.com:5000';
const REVISED = 306;

const stubPrint = (page: Page) =>
  page.addInitScript(() => {
    (window as any).__prints = 0;
    window.print = () => {
      (window as any).__prints += 1;
    };
  });
const prints = (page: Page) => page.evaluate(() => (window as any).__prints as number);
const fact = (page: Page, label: string) => page.getByTestId('print-fact').filter({ hasText: label });
const printRow = (page: Page, name: string) => page.getByTestId('print-row').filter({ hasText: name });

const openDialog = async (page: Page) => {
  const button = page.getByTestId('pagination-top').getByTestId('print-view-button');
  await expect(button).toBeEnabled({ timeout: 30000 });
  await button.click();
  return page.getByTestId('print-view-dialog');
};

const confirm = async (page: Page) => {
  await expect(page.getByTestId('print-view-confirm')).toBeEnabled({ timeout: 60000 });
  await page.getByTestId('print-view-confirm').click();
  await expect.poll(() => prints(page)).toBeGreaterThan(0);
};

test.describe('Printing what a page shows', () => {
  test.use({ viewport: { width: 1280, height: 900 } });
  test.beforeEach(async ({ page }) => {
    await stubPrint(page);
  });

  test('a set on Browse prints every card, not only the page on screen', async ({ page }) => {
    await page.goto('/browse/sets/revised-edition');
    const dialog = await openDialog(page);

    await expect(dialog.getByTestId('print-which-all')).toContainText(`All ${REVISED} cards`);
    await expect(dialog.getByTestId('print-which-all').getByRole('radio')).toBeChecked();
    // Browse has no collection: nothing about owned or missing.
    await expect(dialog.getByTestId('print-owned-missing')).toHaveCount(0);
    await expect(dialog.getByTestId('print-column-owned')).toHaveCount(0);
    // No count line and no page estimate: the choices above carry the counts (Brian, 2026-12-20).
    await expect(dialog.getByTestId('print-view-confirm')).toHaveAttribute('data-rows', String(REVISED), { timeout: 60000 });
    await expect(dialog).not.toContainText(/About \d+ pages?/);
    await expect(dialog).not.toContainText(`${REVISED} cards.`);
    await expect(page.getByTestId('print-root')).toHaveCount(0);
    await confirm(page);

    await expect(dialog).toHaveCount(0);
    await expect(page.getByTestId('print-title')).toHaveText('Revised Edition');
    await expect(page.getByTestId('print-table')).toHaveAttribute('data-layout', 'detailed');
    await expect(page.getByTestId('print-row')).toHaveCount(REVISED);
    await expect(fact(page, 'Cards')).toContainText(String(REVISED));
    await expect(fact(page, 'Total, one of each')).toContainText('$');
    await expect(printRow(page, 'Serra Angel')).toContainText('Uncommon');
    await expect(page.getByTestId('print-footnote')).toContainText('TCGPlayer');
    // One set: no set headings and no checked boxes.
    await expect(page.getByTestId('print-group')).toHaveCount(0);
    await expect(page.locator('[data-testid="print-row"][data-done="true"]')).toHaveCount(0);
    expect(await page.title()).toBe('Revised Edition');

    await page.evaluate(() => window.dispatchEvent(new Event('afterprint')));
    await expect(page.getByTestId('print-root')).toHaveCount(0);
  });

  test('only the page on screen, as a compact checklist, and the layout is remembered', async ({ page }) => {
    await page.goto('/browse/sets/revised-edition');
    const dialog = await openDialog(page);
    await dialog.getByTestId('print-which-page').click();
    await dialog.getByTestId('print-layout-compact').click();
    // A compact sheet has no columns to choose.
    await expect(dialog.getByTestId('print-column-rarity')).toHaveCount(0);
    const onPage = await page.getByTestId('pagination-top').getByTestId('page-info').innerText();
    const pageSize = Number(/1-(\d+) of/.exec(onPage)?.[1]);
    await expect(dialog.getByTestId('print-view-confirm')).toHaveAttribute('data-rows', String(pageSize));
    await confirm(page);

    await expect(page.getByTestId('print-table')).toHaveAttribute('data-layout', 'compact');
    await expect(page.getByTestId('print-row')).toHaveCount(pageSize);
    await expect(fact(page, 'Total')).toHaveCount(0);
    await page.evaluate(() => window.dispatchEvent(new Event('afterprint')));

    const again = await openDialog(page);
    await expect(again.getByTestId('print-layout-compact').getByRole('radio')).toBeChecked();
  });

  test('columns can be left out', async ({ page }) => {
    await page.goto('/browse/sets/revised-edition');
    const dialog = await openDialog(page);
    await dialog.getByTestId('print-which-page').click();
    await dialog.getByTestId('print-column-price').click();
    await dialog.getByTestId('print-column-rarity').click();
    await dialog.getByTestId('print-column-type').click();
    await confirm(page);

    const headings = await page.getByTestId('print-table').locator('th').allInnerTexts();
    expect(headings.map((text) => text.trim().toLowerCase()).filter(Boolean)).toEqual(['no.', 'card', 'type']);
    await expect(page.getByTestId('print-total')).toHaveCount(0);
    await expect(page.getByTestId('print-footnote')).toHaveCount(0);
  });

  test('color columns are off until picked, and the mana font is loaded before printing', async ({ page }) => {
    await page.addInitScript(() => {
      window.print = () => {
        (window as any).__prints += 1;
        (window as any).__manaFont = [...document.fonts].some((f) => /Mana/.test(f.family) && f.status === 'loaded');
      };
    });
    await page.goto('/browse/sets/revised-edition');
    const dialog = await openDialog(page);
    for (const key of ['manaCost', 'color', 'colorIdentity']) {
      const box = dialog.getByTestId(`print-column-${key}`);
      await expect(box.getByRole('checkbox')).not.toBeChecked();
      await box.click();
    }
    await confirm(page);

    expect(await page.evaluate(() => (window as any).__manaFont)).toBe(true);
    const symbols = (name: string, column: string) =>
      printRow(page, name).getByTestId(column).locator('.ms').evaluateAll((all) => all.map((el) => el.getAttribute('aria-label')));
    expect(await symbols('Serra Angel', 'print-mana-cost')).toEqual(['3 Generic Mana', 'White Mana', 'White Mana']);
    expect(await symbols('Serra Angel', 'print-color')).toEqual(['White Mana']);
    expect(await symbols('Sol Ring', 'print-color')).toEqual(['Colorless Mana']);
    expect(await symbols('Tundra', 'print-color')).toEqual(['Colorless Mana']);
    expect(await symbols('Tundra', 'print-color-identity')).toEqual(['White Mana', 'Blue Mana']);
  });

  test('colors can print as letters, in both layouts, and the choice is remembered', async ({ page }) => {
    await page.goto('/browse/sets/revised-edition');
    const dialog = await openDialog(page);
    // Nothing to ask until a color column is on the sheet.
    await expect(dialog.getByTestId('print-colors-text')).toHaveCount(0);
    for (const key of ['manaCost', 'color', 'colorIdentity']) await dialog.getByTestId(`print-column-${key}`).click();
    await expect(dialog.getByTestId('print-colors-symbols').getByRole('radio')).toBeChecked();
    await dialog.getByTestId('print-colors-text').click();
    await confirm(page);
    await expect(page.getByTestId('print-root').locator('.ms')).toHaveCount(0);
    await expect(printRow(page, 'Serra Angel').getByTestId('print-mana-cost')).toHaveText('3WW');
    await expect(printRow(page, 'Sol Ring').getByTestId('print-color')).toHaveText('C');
    await expect(printRow(page, 'Tundra').getByTestId('print-color')).toHaveText('C');
    await expect(printRow(page, 'Tundra').getByTestId('print-color-identity')).toHaveText('WU');
    await page.evaluate(() => window.dispatchEvent(new Event('afterprint')));

    const again = await openDialog(page);
    await again.getByTestId('print-layout-compact').click();
    await expect(again.getByTestId('print-colors-text').getByRole('radio')).toBeChecked();
    await expect(page.getByTestId('print-view-confirm')).toBeEnabled({ timeout: 60000 });
    await page.getByTestId('print-view-confirm').click();
    await expect(page.getByTestId('print-table')).toHaveAttribute('data-layout', 'compact');
    await expect(printRow(page, 'Serra Angel').getByTestId('print-color')).toHaveText('W');
  });

  test('a compact checklist can carry the color and no other column', async ({ page }) => {
    await page.goto('/browse/sets/revised-edition');
    const dialog = await openDialog(page);
    await dialog.getByTestId('print-layout-compact').click();
    await expect(dialog.getByTestId('print-column-manaCost')).toHaveCount(0);
    await dialog.getByTestId('print-column-color').click();
    await confirm(page);
    await expect(page.getByTestId('print-table')).toHaveAttribute('data-layout', 'compact');
    await expect(printRow(page, 'Serra Angel').getByTestId('print-color').locator('.ms-w')).toHaveCount(1);
  });

  test('a search across sets names the set on each row and can carry a QR code', async ({ page }) => {
    await page.goto('/browse?contentType=cards&name=serra+angel&sortBy=name');
    const dialog = await openDialog(page);
    await expect(dialog.getByTestId('print-qr-option').getByRole('checkbox')).not.toBeChecked();
    await dialog.getByTestId('print-qr-option').click();
    if (await dialog.getByTestId('print-which-all').count()) await dialog.getByTestId('print-which-all').click();
    await confirm(page);

    await expect(page.getByTestId('print-title')).toHaveText('Cards');
    const headings = await page.getByTestId('print-table').locator('th').allInnerTexts();
    expect(headings.map((text) => text.trim().toLowerCase())).toContain('set');
    await expect(page.locator('.print-note')).toContainText('Searching cards matching "serra angel"');
    await expect(page.getByTestId('print-qr')).toHaveAttribute('data-url', /\/browse\?.*name=serra/);
  });

  test('a foil price among regular ones says foil', async ({ page }) => {
    await page.goto('/browse/sets/hatsune-miku-digital-sensation');
    await openDialog(page);
    await confirm(page);
    const price = (name: string) => printRow(page, name).getByTestId('print-price');
    await expect(price('Child of Alara (Rainbow Foil)')).toHaveText(/^\$[\d,.]+ foil$/);
    await expect(price('Chord of Calling').first()).toHaveText(/^\$[\d,.]+$/);
  });

  test('a page of sets prints as a table of sets', async ({ page }) => {
    await page.goto('/browse?contentType=sets&setName=edition');
    const dialog = await openDialog(page);
    await expect(dialog.getByRole('heading')).toHaveText('Print a List of Sets');
    // Sets have one layout.
    await expect(dialog.getByTestId('print-layout-compact')).toHaveCount(0);
    if (await dialog.getByTestId('print-which-all').count()) await dialog.getByTestId('print-which-all').click();
    await confirm(page);

    await expect(page.getByTestId('print-table')).toHaveAttribute('data-layout', 'sets');
    await expect(printRow(page, 'Revised Edition')).toContainText('3ED');
    await expect(printRow(page, 'Revised Edition')).toContainText(String(REVISED));
    // The last column's numbers end inside the page's edge. Flush on it, the right side of a
    // digit was shaved off on paper (Brian, 2026-12-20).
    await page.emulateMedia({ media: 'print' });
    const edge = await page.evaluate(() => {
      const table = document.querySelector('[data-testid="print-table"]') as HTMLElement;
      const cells = [...table.querySelectorAll('tbody td:last-child, thead th:last-child')];
      const textRight = Math.max(
        ...cells.map((cell) => {
          const range = document.createRange();
          range.selectNodeContents(cell);
          return range.getBoundingClientRect().right;
        }),
      );
      return table.getBoundingClientRect().right - textRight;
    });
    expect(edge).toBeGreaterThanOrEqual(1.5);
    await page.emulateMedia({ media: 'screen' });
    const headings = await page.getByTestId('print-table').locator('th').allInnerTexts();
    // The first column is a box to check off by hand, empty outside a collection.
    expect(headings.map((text) => text.trim().toLowerCase())).toEqual(['', 'set', 'code', 'released', 'cards']);
    await expect(printRow(page, 'Revised Edition').locator('.print-box')).toHaveCount(1);
    await expect(printRow(page, 'Revised Edition').locator('.print-box')).toHaveText('');
    await expect(printRow(page, 'Revised Edition')).not.toHaveAttribute('data-done', 'true');
  });

  test('more than 2,000 cards cannot all be printed', async ({ page }) => {
    await page.goto('/browse?contentType=cards');
    const dialog = await openDialog(page);
    await expect(dialog.getByTestId('print-which-all').getByRole('radio')).toBeDisabled();
    await expect(dialog.getByTestId('print-which-page').getByRole('radio')).toBeChecked();
    await expect(dialog.getByTestId('print-too-many')).toContainText('More than 2,000 cards');
    // Nothing more is read from the API for a page that is already on screen.
    await expect(page.getByTestId('print-view-confirm')).toBeEnabled();
  });

  test('a big search starts on the page on screen and reads the rest only when asked', async ({ page }) => {
    let bigReads = 0;
    page.on('request', (request) => {
      if (request.url() === `${API}/cards/search` && request.postDataJSON()?.limit === 500) bigReads += 1;
    });
    await page.goto('/browse?contentType=cards&name=angel');
    const dialog = await openDialog(page);
    await expect(dialog.getByTestId('print-which-page').getByRole('radio')).toBeChecked();
    await expect(dialog.getByTestId('print-view-confirm')).toHaveAttribute('data-rows', /^\d+$/);
    expect(bigReads).toBe(0);
    await dialog.getByTestId('print-which-all').click();
    await expect(dialog.getByTestId('print-view-confirm')).toHaveAttribute('data-rows', /^\d{3,}$/, { timeout: 60000 });
    expect(bigReads).toBeGreaterThan(1);
  });

  test('the button is in the bar on a phone too', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/browse/sets/revised-edition');
    const dialog = await openDialog(page);
    await expect(dialog.getByTestId('print-view-confirm')).toBeVisible();
    const box = await page.getByTestId('pagination-top').boundingBox();
    expect(box && box.width).toBeLessThanOrEqual(390);
  });
});

test.describe('Printing a collection', () => {
  test.describe.configure({ mode: 'serial' });
  test.use({ viewport: { width: 1280, height: 900 } });
  test.beforeEach(async ({ context, page, request }) => {
    test.skip(!getLocalTestJwt(), 'E2E_TEST_JWT_1337 not set');
    await authenticateAsLocalTestUser(context);
    await stubPrint(page);
    await resetCollectionEntry(request, TEST_CARDS.solRing, { quantityReg: 2, quantityFoil: 0 });
  });
  test.afterAll(async ({ request }) => {
    if (getLocalTestJwt()) await resetCollectionEntry(request, TEST_CARDS.solRing);
  });

  test('a set in my collection prints owned cards checked, or only what is missing', async ({ page }) => {
    await page.goto(`/collections/${LOCAL_TEST_USER_ID}/revised-edition`);
    const dialog = await openDialog(page);
    await expect(dialog.getByTestId('print-owned-both').getByRole('radio')).toBeChecked();
    await expect(dialog.getByTestId('print-owned-both')).toContainText(`All cards (${REVISED})`, { timeout: 60000 });
    const ownedText = await dialog.getByTestId('print-owned-owned').innerText();
    const owned = Number(/\((\d+)\)/.exec(ownedText)?.[1]);
    expect(owned).toBeGreaterThanOrEqual(1);
    await expect(dialog.getByTestId('print-owned-missing')).toContainText(`Missing cards (${REVISED - owned})`);
    // My own collection is not public here, so there is no page for a QR code to open.
    await confirm(page);

    await expect(page.getByTestId('print-title')).toHaveText('Revised Edition');
    await expect(page.getByTestId('print-subtitle')).toContainText('collection');
    await expect(page.getByTestId('print-row')).toHaveCount(REVISED);
    await expect(page.locator('[data-testid="print-row"][data-done="true"]')).toHaveCount(owned);
    await expect(printRow(page, 'Sol Ring')).toHaveAttribute('data-done', 'true');
    await expect(printRow(page, 'Sol Ring').getByTestId('print-owned')).toHaveText('2');
    await page.evaluate(() => window.dispatchEvent(new Event('afterprint')));

    const again = await openDialog(page);
    await again.getByTestId('print-owned-missing').click();
    await expect(again.getByTestId('print-view-confirm')).toHaveAttribute('data-rows', String(REVISED - owned), {
      timeout: 60000,
    });
    await confirm(page);
    await expect(page.getByTestId('print-subtitle')).toContainText('Missing cards');
    await expect(page.getByTestId('print-row')).toHaveCount(REVISED - owned);
    await expect(printRow(page, 'Sol Ring')).toHaveCount(0);
    await expect(page.locator('[data-testid="print-row"][data-done="true"]')).toHaveCount(0);
  });

  // The case this was asked for: foils of a card and no regular copy (Dredrik, 2026-12-21).
  test('a card owned only in foil can be printed as missing its regular copy', async ({ page, request }) => {
    const FATED_FIREPOWER = 95996;
    const FIRE_NATION_CADETS = 95998;
    await resetCollectionEntry(request, FATED_FIREPOWER, { quantityFoil: 4 });
    await resetCollectionEntry(request, FIRE_NATION_CADETS, { quantityReg: 1 });
    try {
      await page.goto(`/collections/${LOCAL_TEST_USER_ID}/avatar-the-last-airbender?name=fi`);
      const dialog = await openDialog(page);
      await dialog.getByTestId('print-owned-missing').click();
      await expect(dialog.getByTestId('print-finish-any')).toHaveCount(0);
      const more = dialog.getByRole('button', { name: 'More options' });
      await more.click();
      await expect(more).toHaveAttribute('aria-expanded', 'true');
      const missing = dialog.getByTestId('print-owned-missing');
      await expect(missing).toContainText(/\(\d+\)/, { timeout: 60000 });
      const count = async () => Number(/\((\d+)\)/.exec(await missing.innerText())?.[1]);
      const before = await count();
      await expect(dialog.getByTestId('print-finish-label')).toHaveText('Missing means');
      await dialog.getByTestId('print-finish-regular').click();
      await expect.poll(count).toBe(before + 1);

      // The same choice, worded for the other sides.
      await dialog.getByTestId('print-owned-owned').click();
      await expect(dialog.getByTestId('print-finish-label')).toHaveText('Owned means');
      await dialog.getByTestId('print-owned-both').click();
      await expect(dialog.getByTestId('print-finish-label')).toHaveText('Check off cards with');
      await expect(dialog.getByTestId('print-finish-regular')).toContainText('A regular copy');
      await missing.click();
      await confirm(page);

      const row = printRow(page, 'Fated Firepower');
      await expect(row).toHaveCount(1);
      await expect(row).not.toHaveAttribute('data-done', 'true');
      await expect(row.getByTestId('print-owned')).toHaveText('4 foil');
      await expect(printRow(page, 'Fire Nation Cadets')).toHaveCount(0);
      await expect(page.getByTestId('print-subtitle')).toContainText('Cards with no regular copy');
      await page.evaluate(() => window.dispatchEvent(new Event('afterprint')));

      // Remembered, and open so the pick is in sight.
      await page.reload();
      await openDialog(page);
      await expect(dialog.getByTestId('print-owned-missing').getByRole('radio')).toBeChecked();
      await expect(dialog.getByTestId('print-finish-regular').getByRole('radio')).toBeChecked();
      // Going back to any copy does not fold it away under the pointer.
      await dialog.getByTestId('print-finish-any').click();
      await expect(dialog.getByTestId('print-finish-foil')).toBeVisible();

      await dialog.getByTestId('print-finish-foil').click();
      await dialog.getByTestId('print-owned-owned').click();
      await confirm(page);
      await expect(page.getByTestId('print-table').locator('th').last()).toHaveText('Foil price');
      await expect(page.getByTestId('print-total')).toContainText('one foil of each');
      await page.evaluate(() => window.dispatchEvent(new Event('afterprint')));

      // Browse offers no such pick, so the remembered one changes nothing there.
      await page.goto('/browse/sets/avatar-the-last-airbender?name=fi');
      await openDialog(page);
      await confirm(page);
      await expect(page.getByTestId('print-table').locator('th').last()).toHaveText('Price');
    } finally {
      await resetCollectionEntry(request, FATED_FIREPOWER);
      await resetCollectionEntry(request, FIRE_NATION_CADETS);
    }
  });

  test('my sets print with how much of each is collected', async ({ page }) => {
    await page.goto(`/collections/${LOCAL_TEST_USER_ID}?contentType=sets&setName=revised`);
    const dialog = await openDialog(page);
    await confirm(page);
    await expect(dialog).toHaveCount(0);
    const headings = await page.getByTestId('print-table').locator('th').allInnerTexts();
    expect(headings.map((text) => text.trim().toLowerCase()).filter(Boolean)).toEqual(
      expect.arrayContaining(['set', 'collected', 'complete']),
    );
    await expect(printRow(page, 'Revised Edition')).toContainText(`of ${REVISED}`);
    await expect(page.getByTestId('print-title')).toContainText('collection');
  });

  // Uses whichever goal user 1337 has first in this database.
  test('a goal starts on what it still needs and prints how many', async ({ page, request }) => {
    // Picks remembered from a page with no goal are not the goal's.
    await page.addInitScript(() => {
      localStorage.setItem('mtgcb-print-view', JSON.stringify({ layout: 'detailed', columns: {}, owned: 'owned', finish: 'foil' }));
    });
    const response = await request.get(`${API}/goals/${LOCAL_TEST_USER_ID}?limit=50`, {
      headers: { cookie: `MTGCB_AuthToken=${getLocalTestJwt()}` },
    });
    const goals: Array<{ id: number; name: string; isActive?: boolean }> = (await response.json()).data?.goals ?? [];
    const goal = goals.find((entry) => entry.isActive !== false);
    test.skip(!goal, 'user 1337 has no goal in this database');

    await page.goto(`/collections/${LOCAL_TEST_USER_ID}/revised-edition?goalId=${goal!.id}`);
    const dialog = await openDialog(page);
    await expect(dialog.getByTestId('print-owned-missing')).toContainText('Cards the goal still needs');
    await expect(dialog.getByTestId('print-owned-missing').getByRole('radio')).toBeChecked();
    await expect(dialog.getByTestId('print-column-need').getByRole('checkbox')).toBeChecked();
    // The goal says which finishes it wants.
    await expect(dialog.getByTestId('print-more-options')).toHaveCount(0);
    await expect(page.getByTestId('print-view-confirm')).toBeEnabled({ timeout: 60000 });
    const rows = Number(await dialog.getByTestId('print-view-confirm').getAttribute('data-rows'));
    test.skip(!rows, 'the goal needs nothing from Revised in this database');
    await confirm(page);

    await expect(page.getByTestId('print-subtitle')).toContainText(`Goal: ${goal!.name}`);
    await expect(page.getByTestId('print-subtitle')).toContainText('Cards the goal still needs');
    await expect(page.getByTestId('print-row')).toHaveCount(rows);
    await expect(page.getByTestId('print-need').first()).not.toHaveText('\u2014');
    await expect(page.getByTestId('print-table').locator('th').last()).toHaveText('Price');
    await expect(page.locator('[data-testid="print-row"][data-done="true"]')).toHaveCount(0);
  });
});
