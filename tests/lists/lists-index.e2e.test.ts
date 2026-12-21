import { Page, expect, test } from '@playwright/test';
import { authenticateAsLocalTestUser, getLocalTestJwt } from '../utils/auth';
import { TEST_CARDS, addTestCard, createTestList, deleteTestLists, getTestLists } from '../utils/lists';

// The lists page: paging, the find box, the kind filter, sorting and each card's three buttons.
// Runs as local user 1337 against the real local API. That user may hold other lists, so every
// check narrows to this file's lists with the find box first.
const MARKER = 'index ';
const FOUND = `E2E ${MARKER}`;
const INDEX_KEY = 'mtgcb-lists-index';
const name = (label: string) => `${FOUND}${label}`;

const cards = (page: Page) => page.getByTestId('list-card');
const cardNames = (page: Page) => page.getByTestId('list-card-name').allTextContents();
const card = (page: Page, label: string) => cards(page).filter({ hasText: name(label) });
const range = (page: Page) => page.getByTestId('pagination-top').getByTestId('page-info');

// Waits for the search itself. The box searches a moment after typing stops and goes back to
// the first page then, so a click made before that would be undone.
const find = async (page: Page, text: string) => {
  const searched = page.waitForResponse((response) => response.url().includes('/lists/page') && response.url().includes('search='));
  await page.getByTestId('lists-find').fill(text);
  await searched;
};
const pick = async (page: Page, box: string, option: string) => {
  await page.getByTestId(box).click();
  await page.getByTestId(option).click();
  await expect(page.getByTestId(option)).toBeHidden();
};

test.describe('The lists page', () => {
  // The lists are made once and shared: these tests read, and the ones that change a list make
  // their own.
  test.describe.configure({ mode: 'serial' });

  test.beforeAll(async ({ request }) => {
    if (!getLocalTestJwt()) return;
    await deleteTestLists(request, MARKER);
    // Fourteen lists: more than the smallest page (9), so the page has paging.
    for (let index = 1; index <= 10; index += 1) {
      await createTestList(request, `${MARKER}Wish ${String(index).padStart(2, '0')}`);
    }
    await createTestList(request, `${MARKER}Plain one`, { type: 'plain' });
    await createTestList(request, `${MARKER}Plain two`, { type: 'plain' });
    await createTestList(request, `${MARKER}Trade one`, { type: 'trade' });
    const edited = await createTestList(request, `${MARKER}Edited last`);
    await addTestCard(request, edited.id, TEST_CARDS.lightningBolt, { quantityReg: 2 });
  });

  test.afterAll(async ({ request }) => {
    if (getLocalTestJwt()) await deleteTestLists(request, MARKER);
  });

  test.beforeEach(async ({ context, page }) => {
    test.skip(!getLocalTestJwt(), 'E2E_TEST_JWT_1337 not set');
    await authenticateAsLocalTestUser(context);
    // Nine to a page, by name, whatever an earlier test left stored.
    await page.addInitScript(
      ([key]) => {
        if (!window.sessionStorage.getItem('index-test-seeded')) {
          window.localStorage.setItem(key, JSON.stringify({ pageSize: 9, sortBy: 'name', sortDirection: 'asc' }));
          window.sessionStorage.setItem('index-test-seeded', '1');
        }
      },
      [INDEX_KEY],
    );
    await page.goto('/lists');
    await expect(page.getByTestId('lists-grid')).toBeVisible();
  });

  test('finds lists by part of a name and pages through them', async ({ page }) => {
    await find(page, FOUND.toLowerCase());
    await expect(range(page)).toContainText('1-9 of 14');
    await expect(cards(page)).toHaveCount(9);
    // Name order, from the API.
    expect((await cardNames(page)).slice(0, 3)).toEqual([name('Edited last'), name('Plain one'), name('Plain two')]);

    await page.getByTestId('pagination-top').getByTestId('pagination-next').click();
    await expect(range(page)).toContainText('10-14 of 14');
    await expect(cards(page)).toHaveCount(5);
    expect(await cardNames(page)).toEqual(['06', '07', '08', '09', '10'].map((number) => name(`Wish ${number}`)));

    // Typing more goes back to the first page.
    await find(page, `${FOUND}Wish 0`);
    await expect(cards(page)).toHaveCount(9);
    await expect(range(page)).toContainText('1-9 of 9');
  });

  test('says so when nothing is found, and Clear brings the lists back', async ({ page }) => {
    await find(page, `${FOUND}no such list`);
    await expect(page.getByTestId('lists-none-found')).toContainText(`No list matches "${FOUND}no such list".`);
    await expect(cards(page)).toHaveCount(0);
    await expect(page.getByTestId('lists-pagination')).toHaveCount(0);

    await page.getByTestId('lists-find-clear').click();
    await expect(page.getByTestId('lists-find')).toHaveValue('');
    await expect(cards(page).first()).toBeVisible();
    await expect(page.getByTestId('lists-none-found')).toHaveCount(0);
  });

  test('filters by kind', async ({ page }) => {
    await find(page, FOUND);
    await pick(page, 'lists-kind', 'lists-kind-plain');
    await expect(cards(page)).toHaveCount(2);
    expect(await cardNames(page)).toEqual([name('Plain one'), name('Plain two')]);

    await pick(page, 'lists-kind', 'lists-kind-trade');
    await expect(cards(page)).toHaveCount(1);
    await expect(card(page, 'Trade one').getByTestId('list-type-tag')).toHaveText('Trade List');

    await pick(page, 'lists-kind', 'lists-kind-wishlist');
    await expect(range(page)).toContainText('1-9 of 11');
    await pick(page, 'lists-kind', 'lists-kind-all');
    await expect(range(page)).toContainText('1-9 of 14');
  });

  test('sorts by name or by the last edit, either way, and remembers it', async ({ page }) => {
    await find(page, FOUND);
    await expect(cards(page)).toHaveCount(9);

    await pick(page, 'lists-sort-order', 'lists-sort-order-desc');
    await expect.poll(async () => (await cardNames(page))[0]).toBe(name('Wish 10'));

    // The list a card was added to last is the newest edit.
    await pick(page, 'lists-sort', 'lists-sort-edited');
    await expect(page.getByTestId('lists-sort-order')).toContainText('DESC');
    await expect.poll(async () => (await cardNames(page))[0]).toBe(name('Edited last'));

    await pick(page, 'lists-sort-order', 'lists-sort-order-asc');
    await expect.poll(async () => (await cardNames(page))[0]).toBe(name('Wish 01'));

    const stored = await page.evaluate((key) => JSON.parse(window.localStorage.getItem(key) ?? '{}'), INDEX_KEY);
    expect(stored).toMatchObject({ pageSize: 9, sortBy: 'edited', sortDirection: 'asc' });

    await page.reload();
    await expect(page.getByTestId('lists-sort')).toContainText('Last edited');
    await expect(page.getByTestId('lists-sort-order')).toContainText('ASC');
  });

  test('a card shows its totals, read for the lists on the page', async ({ page }) => {
    await find(page, `${FOUND}Edited last`);
    await expect(cards(page)).toHaveCount(1);
    await expect(card(page, 'Edited last').getByTestId('list-card-count')).toContainText('2 still wanted');
  });

  test('Share and Settings on a card open the list page’s own dialogs', async ({ page, request }) => {
    await createTestList(request, `${MARKER}Zz rename me`);
    await page.reload();
    await find(page, `${FOUND}Zz`);
    await expect(cards(page)).toHaveCount(1);

    await card(page, 'Zz rename me').getByTestId('list-card-share').click();
    await expect(page.getByTestId('share-list-dialog')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.getByTestId('share-list-dialog')).toHaveCount(0);

    await card(page, 'Zz rename me').getByTestId('list-card-settings').click();
    const settings = page.getByTestId('list-settings-dialog');
    await expect(settings).toBeVisible();
    await settings.getByLabel('Name').fill(name('Zz renamed'));
    await settings.getByRole('button', { name: 'Save' }).click();
    await expect(settings).toHaveCount(0);
    await expect(card(page, 'Zz renamed')).toBeVisible();
    await expect(card(page, 'Zz rename me')).toHaveCount(0);
  });

  test('Delete on a card asks first, and Cancel keeps the list', async ({ page, request }) => {
    await createTestList(request, `${MARKER}Zz delete me`);
    await page.reload();
    await find(page, `${FOUND}Zz delete`);
    await expect(cards(page)).toHaveCount(1);

    await card(page, 'Zz delete me').getByTestId('list-card-delete').click();
    const dialog = page.getByTestId('delete-list-dialog');
    await expect(dialog).toContainText(`Delete ${name('Zz delete me')}?`);
    await expect(dialog).toContainText('Your collection is not changed.');
    await dialog.getByRole('button', { name: 'Cancel' }).click();
    await expect(dialog).toHaveCount(0);
    await expect(card(page, 'Zz delete me')).toBeVisible();

    await card(page, 'Zz delete me').getByTestId('list-card-delete').click();
    await page.getByTestId('delete-list-confirm').click();
    await expect(dialog).toHaveCount(0);
    await expect(page.getByTestId('lists-none-found')).toBeVisible();
    expect((await getTestLists(request)).some((list) => list.name === name('Zz delete me'))).toBe(false);
  });

  test('deleting the only list on the last page steps back a page', async ({ page }) => {
    // Ten wishlists: a page of 9 and a last page of one.
    await find(page, `${FOUND}Wish`);
    await expect(range(page)).toContainText('1-9 of 10');
    await page.getByTestId('pagination-top').getByTestId('pagination-next').click();
    await expect(cards(page)).toHaveCount(1);

    await card(page, 'Wish 10').getByTestId('list-card-delete').click();
    await page.getByTestId('delete-list-confirm').click();
    await expect(range(page)).toContainText('1-9 of 9');
    await expect(cards(page)).toHaveCount(9);
  });

  test('one list has the find box and the type filter, and no sort or paging', async ({ page }) => {
    // Local user 1337 holds many lists, so the page is handed an answer with one.
    await page.route('**/lists/page**', async (route) => {
      const response = await route.fetch();
      const body = await response.json();
      body.data.lists = body.data.lists.slice(0, 1);
      body.data.totalCount = 1;
      body.data.totalLists = 1;
      await route.fulfill({ response, json: body });
    });
    await page.reload();
    await expect(cards(page)).toHaveCount(1);
    await expect(page.getByTestId('lists-find')).toBeVisible();
    await expect(page.getByTestId('lists-kind')).toBeVisible();
    await expect(page.getByTestId('lists-sort')).toHaveCount(0);
    await expect(page.getByTestId('lists-pagination')).toHaveCount(0);
  });

  test('ten lists have paging, nine do not', async ({ page }) => {
    let total = 10;
    await page.route('**/lists/page**', async (route) => {
      const response = await route.fetch();
      const body = await response.json();
      body.data.lists = body.data.lists.slice(0, 9);
      body.data.totalCount = total;
      body.data.totalLists = total;
      await route.fulfill({ response, json: body });
    });
    await page.reload();
    await expect(range(page)).toContainText('1-9 of 10');
    total = 9;
    await page.reload();
    await expect(cards(page)).toHaveCount(9);
    await expect(page.getByTestId('lists-pagination')).toHaveCount(0);
  });

  test('on a phone the page fits the screen and the buttons are still there', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await find(page, FOUND);
    await expect(cards(page).first()).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    await expect(cards(page).first().getByTestId('list-card-delete')).toBeVisible();
    const sort = await page.getByTestId('lists-sort').boundingBox();
    expect(sort?.width ?? 0).toBeGreaterThan(150);
  });
});
