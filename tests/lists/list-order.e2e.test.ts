import { Browser, Page, expect, test } from '@playwright/test';
import { authenticateAsLocalTestUser, getLocalTestJwt } from '../utils/auth';
import { TEST_CARDS, addTestCard, createTestList, deleteTestLists, getTestList, setTestCard } from '../utils/lists';

// A card's priority on a list, the "Priority" sort, and "My order": dragging a row by its
// handle and the row menu's moves. Runs as local user 1337 against the real local API.
const MARKER = 'order ';
const WEB = 'http://local.mtgcb.com:3000';
const CARDS = [
  TEST_CARDS.serraAngel,
  TEST_CARDS.lightningBolt,
  TEST_CARDS.counterspell,
  TEST_CARDS.swordsToPlowshares,
  TEST_CARDS.birdsOfParadise,
];

type Request = Parameters<typeof getTestList>[0];

const row = (page: Page, cardId: number) => page.locator(`[data-testid="list-entry-row"][data-card-id="${cardId}"]`);

const idsIn = (page: Page, tableTestId = 'list-entry-table') =>
  page
    .getByTestId(tableTestId)
    .getByTestId('list-entry-row')
    .evaluateAll((rows) => rows.map((element) => Number(element.getAttribute('data-card-id'))));

const savedOrder = async (request: Request, listId: number, query = '?sortBy=manual') =>
  (await getTestList(request, listId, query)).entries.map((entry: any) => entry.cardId as number);

const savedPriority = async (request: Request, listId: number, cardId: number) =>
  (await getTestList(request, listId)).entries.find((entry: any) => entry.cardId === cardId).priority;

// Waits for the dropdown to close: until it has, it covers the page and takes the next click.
const pickSort = async (page: Page, choice: string) => {
  // "added-asc" is the field and the way it runs: the Sort box, then the Order box.
  const [field, way] = choice.split('-');
  await page.getByTestId('list-sort').click();
  await page.getByTestId(`list-sort-${field}`).click();
  await expect(page.getByTestId(`list-sort-${field}`)).toBeHidden();
  if (!way) return;
  await page.getByTestId('list-sort-order').click();
  await page.getByTestId(`list-sort-order-${way}`).click();
  await expect(page.getByTestId(`list-sort-order-${way}`)).toBeHidden();
};

const menuAction = async (page: Page, cardId: number, item: string) => {
  await row(page, cardId).getByTestId('list-entry-menu').click();
  await page.getByTestId(item).click();
};

// Drags a row by its handle and drops it on another row, which takes that row's place.
const dragOnto = async (page: Page, cardId: number, ontoCardId: number) => {
  const handle = await row(page, cardId).getByTestId('list-entry-drag').boundingBox();
  const target = await row(page, ontoCardId).boundingBox();
  if (!handle || !target) throw new Error('row not on screen');
  const startX = handle.x + handle.width / 2;
  const startY = handle.y + handle.height / 2;
  const endY = target.y + target.height / 2 + (target.y > handle.y ? 6 : -6);
  await page.mouse.move(startX, startY);
  await page.mouse.down();
  await page.mouse.move(startX, startY + (endY > startY ? 8 : -8), { steps: 3 });
  await page.mouse.move(startX, endY, { steps: 15 });
  await page.mouse.up();
};

// One key at the pace of a person: the rows slide into place between presses.
const press = async (page: Page, key: string) => {
  await page.keyboard.press(key);
  await page.waitForTimeout(250);
};

// A list with the test cards on it, added one at a time so the order added is the order here.
async function listWith(request: Request, label: string, settings: Record<string, unknown> = {}, cards = CARDS) {
  const list = await createTestList(request, `${MARKER}${label}`, settings);
  for (const cardId of cards) {
    await addTestCard(request, list.id, cardId, { quantityReg: 1 });
    await new Promise((resolve) => setTimeout(resolve, 12));
  }
  return list;
}

async function openInMyOrder(page: Page, listId: number, count = CARDS.length) {
  await page.goto(`/lists/${listId}`);
  await expect(page.getByTestId('list-entry-row')).toHaveCount(count);
  const sorted = page.waitForResponse((response) => response.url().includes('sortBy=manual'));
  await pickSort(page, 'manual');
  await sorted;
  await expect(page.getByTestId('list-entry-drag')).toHaveCount(count);
}

async function newVisitor(browser: Browser) {
  const context = await browser.newContext();
  return { context, page: await context.newPage() };
}

test.describe('List priorities and order', () => {
  // Tall enough for five rows under the page header: a mouse cannot drag a row it cannot reach.
  test.use({ viewport: { width: 1280, height: 1200 } });
  // One at a time, like the other list files: each test deletes this file's lists when it ends.
  test.describe.configure({ mode: 'serial' });

  test.beforeEach(async ({ context, request }) => {
    test.skip(!getLocalTestJwt(), 'E2E_TEST_JWT_1337 not set');
    await authenticateAsLocalTestUser(context);
    await deleteTestLists(request, MARKER);
  });

  test.afterEach(async ({ request }) => {
    if (getLocalTestJwt()) await deleteTestLists(request, MARKER);
  });

  test.describe('Priority', () => {
    test('is set from the row menu, changed from its tag, and taken off', async ({ page, request }) => {
      const list = await listWith(request, 'Priority');
      const [angel, bolt] = CARDS;
      await page.goto(`/lists/${list.id}`);
      await expect(page.getByTestId('list-entry-row')).toHaveCount(CARDS.length);
      await expect(page.getByTestId('list-entry-priority')).toHaveCount(0);

      await menuAction(page, angel, 'entry-menu-priority');
      // Nothing set yet: None is the one ticked.
      await expect(page.getByTestId('list-priority-none')).toHaveClass(/Mui-selected/);
      await page.getByTestId('list-priority-high').click();
      await expect(row(page, angel).getByTestId('list-entry-priority')).toHaveText('High priority');
      await expect(page.getByTestId('list-entry-priority')).toHaveCount(1);
      expect(await savedPriority(request, list.id, angel)).toBe('high');

      // The tag opens the same menu.
      await row(page, angel).getByTestId('list-entry-priority-button').click();
      await expect(page.getByTestId('list-priority-high')).toHaveClass(/Mui-selected/);
      await page.getByTestId('list-priority-low').click();
      await expect(row(page, angel).getByTestId('list-entry-priority')).toHaveText('Low priority');
      expect(await savedPriority(request, list.id, angel)).toBe('low');

      await menuAction(page, bolt, 'entry-menu-priority');
      await page.getByTestId('list-priority-medium').click();
      await expect(row(page, bolt).getByTestId('list-entry-priority')).toHaveText('Medium priority');

      // Picking the one it already has saves nothing and changes nothing.
      await row(page, bolt).getByTestId('list-entry-priority-button').click();
      await page.getByTestId('list-priority-medium').click();
      await expect(page.getByTestId('list-priority-menu')).toHaveCount(0);
      await expect(row(page, bolt).getByTestId('list-entry-priority')).toHaveText('Medium priority');

      await row(page, angel).getByTestId('list-entry-priority-button').click();
      await page.getByTestId('list-priority-none').click();
      await expect(row(page, angel).getByTestId('list-entry-priority')).toHaveCount(0);
      expect(await savedPriority(request, list.id, angel)).toBeNull();
      expect(await savedPriority(request, list.id, bolt)).toBe('medium');

      // Escape leaves it alone.
      await row(page, bolt).getByTestId('list-entry-priority-button').click();
      await page.keyboard.press('Escape');
      await expect(page.getByTestId('list-priority-menu')).toHaveCount(0);
      expect(await savedPriority(request, list.id, bolt)).toBe('medium');
    });

    test('keeps the card’s quantity, note and tick when it changes', async ({ page, request }) => {
      const list = await listWith(request, 'Priority keeps', {}, [CARDS[0]]);
      await setTestCard(request, list.id, CARDS[0], { quantityReg: 3, doneReg: 1, note: 'for the cube' });
      await page.goto(`/lists/${list.id}`);
      await menuAction(page, CARDS[0], 'entry-menu-priority');
      await page.getByTestId('list-priority-high').click();
      await expect(row(page, CARDS[0]).getByTestId('list-entry-priority')).toHaveText('High priority');
      const saved = (await getTestList(request, list.id)).entries[0];
      expect(saved).toMatchObject({ priority: 'high', quantityReg: 3, doneReg: 1, note: 'for the cube' });
    });

    test('sorts the most wanted first, in the table and the grid', async ({ page, request }) => {
      const list = await listWith(request, 'Priority sort');
      await setTestCard(request, list.id, CARDS[3], { priority: 'high' });
      await setTestCard(request, list.id, CARDS[1], { priority: 'medium' });
      await setTestCard(request, list.id, CARDS[4], { priority: 'low' });
      const expected = await savedOrder(request, list.id, '?sortBy=priority');
      expect(expected.slice(0, 3)).toEqual([CARDS[3], CARDS[1], CARDS[4]]);

      await page.goto(`/lists/${list.id}`);
      await expect(page.getByTestId('list-entry-row')).toHaveCount(CARDS.length);
      await pickSort(page, 'priority');
      await expect.poll(() => idsIn(page)).toEqual(expected);
      // Sorting by priority is not "My order": nothing to drag.
      await expect(page.getByTestId('list-entry-drag')).toHaveCount(0);

      // Raising a card moves it up as soon as it is saved.
      await menuAction(page, expected[4], 'entry-menu-priority');
      await page.getByTestId('list-priority-high').click();
      await expect.poll(async () => (await idsIn(page)).slice(0, 2).sort()).toEqual([CARDS[3], expected[4]].sort());

      await page.getByTestId('list-view-grid').click();
      await expect(page.getByTestId('list-entry-tile').first()).toBeVisible();
      const tiles = await page
        .getByTestId('list-entry-tile')
        .evaluateAll((items) => items.map((item) => Number(item.getAttribute('data-card-id'))));
      expect(tiles).toEqual((await savedOrder(request, list.id, '?sortBy=priority')).slice(0, tiles.length));
      await expect(
        page.locator(`[data-testid="list-entry-tile"][data-card-id="${CARDS[3]}"]`).getByTestId('list-entry-priority'),
      ).toHaveText('High priority');
    });
  });

  test.describe('My order', () => {
    test('starts as the order the cards were added, with a handle on every row', async ({ page, request }) => {
      const list = await listWith(request, 'Starts');
      await page.goto(`/lists/${list.id}`);
      await expect(page.getByTestId('list-entry-row')).toHaveCount(CARDS.length);
      // No handles in any other sort.
      await expect(page.getByTestId('list-entry-drag')).toHaveCount(0);

      await pickSort(page, 'manual');
      await expect(page.getByTestId('list-sort')).toContainText('My custom order');
      await expect.poll(() => idsIn(page)).toEqual(CARDS);
      await expect(page.getByTestId('list-entry-drag')).toHaveCount(CARDS.length);
      const handle = row(page, CARDS[0]).getByTestId('list-entry-drag');
      await expect(handle).toHaveAttribute('aria-label', 'Move Serra Angel');
      // A phone must drag the row, not scroll the page.
      expect(await handle.evaluate((element) => getComputedStyle(element).touchAction)).toBe('none');

      await pickSort(page, 'name');
      await expect(page.getByTestId('list-entry-drag')).toHaveCount(0);
    });

    test('drags a card up and down by its handle, and the order is saved', async ({ page, request }) => {
      const list = await listWith(request, 'Drag');
      const [a, b, c, d, e] = CARDS;
      await openInMyOrder(page, list.id);

      await dragOnto(page, e, b);
      await expect.poll(() => idsIn(page)).toEqual([a, e, b, c, d]);
      await expect.poll(() => savedOrder(request, list.id)).toEqual([a, e, b, c, d]);

      await dragOnto(page, a, c);
      await expect.poll(() => idsIn(page)).toEqual([e, b, c, a, d]);
      await expect.poll(() => savedOrder(request, list.id)).toEqual([e, b, c, a, d]);

      // To the very top and the very bottom.
      await dragOnto(page, d, e);
      await expect.poll(() => idsIn(page)).toEqual([d, e, b, c, a]);
      await dragOnto(page, d, a);
      await expect.poll(() => idsIn(page)).toEqual([e, b, c, a, d]);
      await expect.poll(() => savedOrder(request, list.id)).toEqual([e, b, c, a, d]);

      // Still there after a reload, and the other sorts are untouched.
      await page.reload();
      await expect(page.getByTestId('list-entry-row')).toHaveCount(CARDS.length);
      await expect.poll(() => idsIn(page)).toEqual([e, b, c, a, d]);
      await pickSort(page, 'added-asc');
      await expect.poll(() => idsIn(page)).toEqual(CARDS);
    });

    test('a drag that ends where it began, or off the table, changes nothing', async ({ page, request }) => {
      const list = await listWith(request, 'Drag nowhere');
      await openInMyOrder(page, list.id);
      const moves: string[] = [];
      page.on('request', (sent) => {
        if (sent.url().includes('/position')) moves.push(sent.url());
      });

      await dragOnto(page, CARDS[2], CARDS[2]);
      // A plain click on the handle is not a drag.
      await row(page, CARDS[1]).getByTestId('list-entry-drag').click();
      // Escape in the middle of a drag puts the row back.
      const handle = await row(page, CARDS[0]).getByTestId('list-entry-drag').boundingBox();
      if (!handle) throw new Error('no handle');
      await page.mouse.move(handle.x + 5, handle.y + 5);
      await page.mouse.down();
      await page.mouse.move(handle.x + 5, handle.y + 150, { steps: 10 });
      await page.keyboard.press('Escape');
      await page.mouse.up();

      await expect.poll(() => idsIn(page)).toEqual(CARDS);
      expect(moves).toEqual([]);
      expect(await savedOrder(request, list.id)).toEqual(CARDS);
    });

    test('moves a card with the keyboard', async ({ page, request }) => {
      const list = await listWith(request, 'Keyboard');
      const [a, b, c, d, e] = CARDS;
      await openInMyOrder(page, list.id);

      await row(page, a).getByTestId('list-entry-drag').focus();
      await press(page, 'Space');
      await press(page, 'ArrowDown');
      await press(page, 'ArrowDown');
      await press(page, 'Space');
      await expect.poll(() => idsIn(page)).toEqual([b, c, a, d, e]);
      await expect.poll(() => savedOrder(request, list.id)).toEqual([b, c, a, d, e]);

      await row(page, e).getByTestId('list-entry-drag').focus();
      await press(page, 'Enter');
      await press(page, 'ArrowUp');
      await press(page, 'Enter');
      await expect.poll(() => idsIn(page)).toEqual([b, c, a, e, d]);
      await expect.poll(() => savedOrder(request, list.id)).toEqual([b, c, a, e, d]);
    });

    test('moves a card from the row menu, and greys out the moves that go nowhere', async ({ page, request }) => {
      const list = await listWith(request, 'Menu moves');
      const [a, b, c, d, e] = CARDS;
      await page.goto(`/lists/${list.id}`);
      await expect(page.getByTestId('list-entry-row')).toHaveCount(CARDS.length);
      // The moves are only offered in "My order".
      await row(page, c).getByTestId('list-entry-menu').click();
      await expect(page.getByTestId('entry-menu-priority')).toBeVisible();
      await expect(page.getByTestId('entry-menu-move-up')).toHaveCount(0);
      await page.keyboard.press('Escape');

      await pickSort(page, 'manual');
      await expect(page.getByTestId('list-entry-drag')).toHaveCount(CARDS.length);

      await menuAction(page, c, 'entry-menu-move-up');
      await expect.poll(() => idsIn(page)).toEqual([a, c, b, d, e]);
      await menuAction(page, c, 'entry-menu-move-down');
      await expect.poll(() => idsIn(page)).toEqual([a, b, c, d, e]);
      await menuAction(page, d, 'entry-menu-move-top');
      await expect.poll(() => idsIn(page)).toEqual([d, a, b, c, e]);
      await menuAction(page, a, 'entry-menu-move-bottom');
      await expect.poll(() => idsIn(page)).toEqual([d, b, c, e, a]);
      await expect.poll(() => savedOrder(request, list.id)).toEqual([d, b, c, e, a]);

      await row(page, d).getByTestId('list-entry-menu').click();
      await expect(page.getByTestId('entry-menu-move-top')).toHaveAttribute('aria-disabled', 'true');
      await expect(page.getByTestId('entry-menu-move-up')).toHaveAttribute('aria-disabled', 'true');
      await expect(page.getByTestId('entry-menu-move-down')).not.toHaveAttribute('aria-disabled', 'true');
      await page.keyboard.press('Escape');
      await row(page, a).getByTestId('list-entry-menu').click();
      await expect(page.getByTestId('entry-menu-move-down')).toHaveAttribute('aria-disabled', 'true');
      await expect(page.getByTestId('entry-menu-move-bottom')).toHaveAttribute('aria-disabled', 'true');
      await expect(page.getByTestId('entry-menu-move-up')).not.toHaveAttribute('aria-disabled', 'true');
    });

    test('several quick moves all count', async ({ page, request }) => {
      const list = await listWith(request, 'Quick');
      const [a, b, c, d, e] = CARDS;
      await openInMyOrder(page, list.id);

      // No waiting between them: each is sent while the one before may still be saving.
      await menuAction(page, e, 'entry-menu-move-top');
      await menuAction(page, d, 'entry-menu-move-top');
      await menuAction(page, a, 'entry-menu-move-bottom');
      await menuAction(page, c, 'entry-menu-move-up');

      await expect.poll(() => idsIn(page)).toEqual([d, e, c, b, a]);
      await expect.poll(() => savedOrder(request, list.id)).toEqual([d, e, c, b, a]);
      // And it settles on what was saved.
      await page.waitForLoadState('networkidle');
      expect(await idsIn(page)).toEqual([d, e, c, b, a]);
    });

    test('a failed move says so and puts the card back', async ({ page, request }) => {
      const list = await listWith(request, 'Move fails');
      await openInMyOrder(page, list.id);
      await page.route(/\/lists\/\d+\/cards\/\d+\/position$/, (route) =>
        route.fulfill({
          status: 500,
          contentType: 'application/json',
          body: JSON.stringify({ success: false, data: null, error: { message: 'Nope', code: 'SERVER_ERROR' } }),
        }),
      );

      await menuAction(page, CARDS[4], 'entry-menu-move-top');
      await expect(page.getByText(/Nope|Could not move that card/).first()).toBeVisible();
      await expect.poll(() => idsIn(page)).toEqual(CARDS);
      expect(await savedOrder(request, list.id)).toEqual(CARDS);
    });

    test('on a ticked list, moves stay inside the cards still to get and leave the finished ones alone', async ({ page, request }) => {
      const list = await listWith(request, 'Ticked');
      const [a, b, c, d, e] = CARDS;
      await setTestCard(request, list.id, b, { doneReg: 1 });
      await setTestCard(request, list.id, d, { doneReg: 1 });
      // The finished cards are on their own tab.
      await openInMyOrder(page, list.id, 3);
      await expect.poll(() => idsIn(page)).toEqual([a, c, e]);
      await page.getByTestId('list-tab-done').click();
      await expect.poll(() => idsIn(page, 'list-entry-table-done')).toEqual([b, d]);
      await page.getByTestId('list-tab-open').click();

      await menuAction(page, e, 'entry-menu-move-top');
      await expect.poll(() => idsIn(page)).toEqual([e, a, c]);
      await expect.poll(() => savedOrder(request, list.id)).toEqual([e, a, b, c, d]);

      // Last among the cards still to get is not last on the list.
      await dragOnto(page, e, c);
      await expect.poll(() => idsIn(page)).toEqual([a, c, e]);
      await expect.poll(() => savedOrder(request, list.id)).toEqual([a, b, c, e, d]);

      // The finished cards have an order of their own to change.
      await page.getByTestId('list-tab-done').click();
      await expect.poll(() => idsIn(page, 'list-entry-table-done')).toEqual([b, d]);
      await menuAction(page, d, 'entry-menu-move-up');
      await expect.poll(() => idsIn(page, 'list-entry-table-done')).toEqual([d, b]);
      await page.getByTestId('list-tab-open').click();
      await expect.poll(() => idsIn(page)).toEqual([a, c, e]);
      await expect.poll(() => savedOrder(request, list.id)).toEqual([a, d, b, c, e]);
    });

    test('has no handles while selecting, and the grid moves cards from the menu', async ({ page, request }) => {
      const list = await listWith(request, 'Modes');
      const [a, b, c, d, e] = CARDS;
      await openInMyOrder(page, list.id);

      await page.getByTestId('list-select-toggle').click();
      await expect(page.getByTestId('list-entry-drag')).toHaveCount(0);
      await expect(page.getByTestId('list-select-row')).toHaveCount(CARDS.length);
      await page.getByTestId('list-select-toggle').click();
      await expect(page.getByTestId('list-entry-drag')).toHaveCount(CARDS.length);

      await page.getByTestId('list-view-grid').click();
      const tile = (cardId: number) => page.locator(`[data-testid="list-entry-tile"][data-card-id="${cardId}"]`);
      const tileIds = () =>
        page
          .getByTestId('list-entry-tile')
          .evaluateAll((items) => items.map((item) => Number(item.getAttribute('data-card-id'))));
      await expect(tile(a)).toBeVisible();
      await expect(page.getByTestId('list-entry-drag')).toHaveCount(0);
      // The grid only draws the rows on screen, so this uses the second tile.
      await tile(b).getByTestId('list-entry-menu').click();
      await page.getByTestId('entry-menu-move-top').click();
      await expect.poll(() => savedOrder(request, list.id)).toEqual([b, a, c, d, e]);
      await expect.poll(async () => (await tileIds()).slice(0, 2)).toEqual([b, a]);
      await tile(b).getByTestId('list-entry-menu').click();
      await page.getByTestId('entry-menu-move-bottom').click();
      await expect.poll(() => savedOrder(request, list.id)).toEqual([a, c, d, e, b]);
      await expect.poll(async () => (await tileIds()).slice(0, 2)).toEqual([a, c]);
    });

    test('a card added later goes to the end', async ({ page, request }) => {
      const list = await listWith(request, 'Late', {}, CARDS.slice(0, 3));
      const [a, b, c] = CARDS;
      await openInMyOrder(page, list.id, 3);
      await menuAction(page, c, 'entry-menu-move-top');
      await expect.poll(() => savedOrder(request, list.id)).toEqual([c, a, b]);

      await addTestCard(request, list.id, TEST_CARDS.solRing, { quantityReg: 1 });
      await page.reload();
      await expect(page.getByTestId('list-entry-row')).toHaveCount(4);
      await expect.poll(() => idsIn(page)).toEqual([c, a, b, TEST_CARDS.solRing]);
    });
  });

  test.describe('A visitor', () => {
    test('sees the priorities and the owner’s order, with nothing to change', async ({ request, browser }) => {
      const list = await listWith(request, 'Visitor', { visibility: 'link' });
      const [a, b, c, d, e] = CARDS;
      await setTestCard(request, list.id, c, { priority: 'high' });
      await setTestCard(request, list.id, a, { priority: 'low' });
      // The owner's order: e first.
      const moved = await request.put(`http://local.mtgcb.com:5000/lists/${list.id}/cards/${e}/position`, {
        headers: { Authorization: `Bearer ${getLocalTestJwt()}` },
        data: { beforeCardId: a },
      });
      expect(moved.status()).toBe(200);

      const { context, page } = await newVisitor(browser);
      await page.goto(`${WEB}/lists/shared/${list.shareToken}`);
      await expect(page.getByTestId('visitor-list')).toBeVisible();
      await expect(page.getByTestId('list-entry-row')).toHaveCount(CARDS.length);
      // The owner made an order of their own, so that is what a visitor starts on.
      await expect.poll(() => idsIn(page)).toEqual([e, a, b, c, d]);
      await expect(row(page, c).getByTestId('list-entry-priority')).toHaveText('High priority');
      await expect(row(page, a).getByTestId('list-entry-priority')).toHaveText('Low priority');
      await expect(page.getByTestId('list-entry-priority')).toHaveCount(2);
      await expect(page.getByTestId('list-entry-priority-button')).toHaveCount(0);
      await expect(page.getByTestId('list-entry-drag')).toHaveCount(0);
      await expect(page.getByTestId('list-entry-menu')).toHaveCount(0);
      await expect(page.getByTestId('list-sort')).toContainText("'s order");
      await pickSort(page, 'priority');
      // Most wanted first, then the owner's order.
      await expect.poll(() => idsIn(page)).toEqual([c, a, e, b, d]);
      await context.close();
    });

    test('changes the order on a shared list', async ({ request, browser }) => {
      const list = await listWith(request, 'Visitor sort', { visibility: 'link', sharePrices: true });
      const [a, , c, , e] = CARDS;
      await setTestCard(request, list.id, c, { priority: 'high' });
      const moved = await request.put(`http://local.mtgcb.com:5000/lists/${list.id}/cards/${e}/position`, {
        headers: { Authorization: `Bearer ${getLocalTestJwt()}` },
        data: { beforeCardId: a },
      });
      expect(moved.status()).toBe(200);
      const owner = (await getTestList(request, list.id)).ownerUsername;

      const { context, page } = await newVisitor(browser);
      await page.goto(`${WEB}/lists/shared/${list.shareToken}`);
      await expect(page.getByTestId('list-entry-row')).toHaveCount(CARDS.length);
      await expect.poll(() => idsIn(page)).toEqual(await savedOrder(request, list.id, '?sortBy=manual'));
      await expect(page.getByTestId('list-sort')).toContainText(`${owner}'s order`);

      await page.getByTestId('list-sort').click();
      await expect(page.getByRole('option')).toHaveText([
        'Priority',
        'Name',
        'Set and collector number',
        'Rarity',
        `${owner}'s order`,
        'Price',
        'Date added',
      ]);
      await page.keyboard.press('Escape');
      await expect(page.getByRole('option')).toHaveCount(0);
      // The owner's order runs one way, so there is no direction to pick for it.
      await expect(page.getByTestId('list-sort-order').getByRole('combobox')).toHaveAttribute('aria-disabled', 'true');

      for (const [choice, query] of [
        ['name', '?sortBy=name'],
        ['collector', '?sortBy=collectorNumber'],
        ['rarity', '?sortBy=rarity'],
        ['manual', '?sortBy=manual'],
        ['price-desc', '?sortBy=price&sortDirection=desc'],
        ['price-asc', '?sortBy=price&sortDirection=asc'],
        ['added-desc', '?sortBy=added&sortDirection=desc'],
        ['added-asc', '?sortBy=added&sortDirection=asc'],
        ['priority', '?sortBy=priority'],
      ]) {
        await pickSort(page, choice);
        await expect.poll(() => idsIn(page), { message: choice }).toEqual(await savedOrder(request, list.id, query));
      }
      // Still nothing a visitor can change on the list itself.
      await expect(page.getByTestId('list-entry-drag')).toHaveCount(0);
      await expect(page.getByTestId('list-entry-menu')).toHaveCount(0);
      await context.close();
    });

    test('changes the order on a gift list’s shared link, and keeps it after marking a card', async ({ request, browser }) => {
      const list = await listWith(request, 'Gift sort', { visibility: 'link', isGift: true, sharePrices: false });
      const [a, b, c, d, e] = CARDS;
      await setTestCard(request, list.id, d, { priority: 'high' });
      const { shareToken } = await getTestList(request, list.id);

      const { context, page } = await newVisitor(browser);
      await page.goto(`${WEB}/lists/shared/${shareToken}`);
      await expect(page.getByTestId('list-entry-row')).toHaveCount(CARDS.length);
      // No order of the owner's own on this list, so it starts by priority.
      await expect.poll(() => idsIn(page)).toEqual(await savedOrder(request, list.id, '?sortBy=priority'));
      expect((await idsIn(page))[0]).toBe(d);
      await expect(page.getByTestId('list-sort')).toContainText('Priority');

      // Prices are not shared, so there is no price order to pick.
      await page.getByTestId('list-sort').click();
      await expect(page.getByTestId('list-sort-name')).toBeVisible();
      await expect(page.getByTestId('list-sort-price')).toHaveCount(0);
      await page.getByTestId('list-sort-added').click();
      await expect(page.getByTestId('list-sort-added')).toBeHidden();
      // Date added starts newest first, and each row says when its card was added.
      await expect(page.getByTestId('list-sort-order')).toContainText('DESC');
      await expect(row(page, e).getByTestId('list-entry-added')).toContainText('Added ');
      await expect.poll(() => idsIn(page)).toEqual([e, d, c, b, a]);

      await row(page, c).getByTestId('list-entry-mark-bought').click();
      await expect(page.getByTestId('list-tab-done')).toHaveText('Already bought · 1');
      await expect.poll(() => idsIn(page)).toEqual([e, d, b, a]);
      await expect(page.getByTestId('list-sort')).toContainText('Date added');

      // Turning a phone on its side draws the page again. The order picked is kept.
      await page.setViewportSize({ width: 390, height: 844 });
      await expect(page.getByTestId('list-sort')).toContainText('Date added');
      await expect.poll(() => idsIn(page)).toEqual([e, d, b, a]);
      await page.setViewportSize({ width: 1280, height: 1200 });
      await expect(page.getByTestId('list-sort')).toContainText('Date added');
      await expect.poll(() => idsIn(page)).toEqual([e, d, b, a]);
      await context.close();
    });

    test('does not get a price order by asking the API for one', async ({ request }) => {
      const list = await listWith(request, 'Hidden price', { visibility: 'link', sharePrices: false });
      await setTestCard(request, list.id, CARDS[4], { priority: 'high' });
      const read = async (query: string) =>
        (await (await request.get(`http://local.mtgcb.com:5000/lists/shared/${list.shareToken}${query}`)).json()).data.entries.map(
          (entry: any) => entry.cardId,
        );
      const usual = await read('');
      expect(await read('?sortBy=price')).toEqual(usual);
      expect(await read('?sortBy=price&sortDirection=asc')).toEqual(usual);
    });
  });
});
