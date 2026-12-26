import { APIRequestContext, Browser, Page, expect, test } from '@playwright/test';
import { authenticateAsLocalTestUser, getLocalTestJwt } from '../utils/auth';
import { createTestList, deleteTestLists, getTestList } from '../utils/lists';

// A long list draws only the rows near the screen (2026-12-18, from 100 cards). These check
// that everything a short list does still works when most of its rows are not in the page:
// checking off, selecting, finding, "My order" by mouse and keyboard, the phone's stacked
// rows and a visitor's gift list. Runs as local user 1337 against the real local API.
const MARKER = 'longlist ';
const API = 'http://local.mtgcb.com:5000';
const WEB = 'http://local.mtgcb.com:3000';
const COUNT = 140;

const RECAPTCHA_STUB = `
  window.grecaptcha = { ready: (callback) => callback(), execute: () => Promise.resolve('e2e-recaptcha-token'), render: () => 0 };
  window.___grecaptcha_cfg = { clients: {} };
`;

async function longList(request: APIRequestContext, label: string, settings: Record<string, unknown> = {}, count = COUNT) {
  const list = await createTestList(request, `${MARKER}${label}`, settings);
  const found = await request.post(`${API}/cards/search`, {
    data: { limit: 500, offset: 2000, select: ['id'], sortBy: 'releasedAt', sortDirection: 'asc' },
  });
  const ids = ((await found.json()).data?.cards ?? []).map((card: any) => Number(card.id)).slice(0, count);
  const added = await request.post(`${API}/lists/${list.id}/cards/mass`, {
    headers: { Cookie: `MTGCB_AuthToken=${getLocalTestJwt()}` },
    data: { cardIds: ids, quantityReg: 1, quantityFoil: 0 },
  });
  expect((await added.json()).data?.added).toBe(count);
  return list;
}

const savedOrder = async (request: APIRequestContext, listId: number, query = ""): Promise<number[]> =>
  (await getTestList(request, listId, query)).entries.map((entry: any) => entry.cardId as number);

const table = (page: Page, testId = 'list-entry-table') => page.getByTestId(testId);
const rows = (page: Page, testId = 'list-entry-table') => table(page, testId).getByTestId('list-entry-row');
const row = (page: Page, cardId: number, testId = 'list-entry-table') =>
  table(page, testId).locator(`[data-testid="list-entry-row"][data-card-id="${cardId}"]`);
const drawnIds = (page: Page) =>
  rows(page).evaluateAll((els) => els.map((el) => Number(el.getAttribute('data-card-id'))));

// The rows on screen cover the screen: no blank gap where rows should be.
async function expectNoGap(page: Page) {
  await expect
    .poll(async () =>
      page.evaluate(() => {
        const boxes = [...document.querySelectorAll('[data-testid="list-entry-table"] [data-testid="list-entry-row"]')].map((el) =>
          el.getBoundingClientRect(),
        );
        const tableBox = document.querySelector('[data-testid="list-entry-table"]')!.getBoundingClientRect();
        const from = Math.max(0, tableBox.top + 60);
        const to = Math.min(window.innerHeight, tableBox.bottom - 4);
        if (to <= from) return true;
        const top = Math.min(...boxes.map((box) => box.top));
        const bottom = Math.max(...boxes.map((box) => box.bottom));
        return boxes.length > 0 && top <= from && bottom >= to;
      }),
    )
    .toBe(true);
}

async function openInMyOrder(page: Page, listId: number) {
  await page.goto(`/lists/${listId}`);
  await expect(rows(page).first()).toBeVisible();
  const sorted = page.waitForResponse((response) => response.url().includes('sortBy=manual'));
  await page.getByTestId('list-sort').click();
  await page.getByTestId('list-sort-manual').click();
  await sorted;
  await expect(page.getByTestId('list-sort-manual')).toBeHidden();
  await expect(rows(page).first().getByTestId('list-entry-drag')).toBeVisible();
}

test.describe('A long list', () => {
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

  test('draws only the rows near the screen, and scrolls to every card', async ({ page, request }) => {
    const list = await longList(request, 'Scroll');
    const order = await savedOrder(request, list.id, '?sortBy=name');
    await page.goto(`/lists/${list.id}`);
    await expect(rows(page).first()).toBeVisible();
    await expect(table(page)).toHaveAttribute('data-virtual', 'true');
    // The first row is drawn a moment before the rest.
    await expect.poll(() => rows(page).count()).toBeGreaterThan(8);
    const drawn = await drawnIds(page);
    expect(drawn.length).toBeLessThan(COUNT / 2);
    // The rows drawn are the first ones, in the API's order.
    expect(drawn).toEqual(order.slice(0, drawn.length));
    // The page is as tall as the whole list, so the scroll bar is honest.
    const tall = await page.evaluate(() => document.documentElement.scrollHeight);
    expect(tall).toBeGreaterThan(COUNT * 60);

    // The heading lines up with the rows and scrolls away with them.
    const head = await table(page).locator('thead th').nth(1).boundingBox();
    const cell = await rows(page).first().locator('td').nth(1).boundingBox();
    expect(Math.abs(head!.x - cell!.x)).toBeLessThan(2);
    await expect(table(page).locator('thead')).toHaveCSS('position', 'static');

    // The columns are where they were wherever the page is scrolled to: rows coming and going
    // do not resize them.
    const columns = () =>
      table(page)
        .locator('thead th')
        .evaluateAll((cells) => cells.map((cell) => Math.round(cell.getBoundingClientRect().width)));
    const widths = await columns();

    // Half way, then the end: the rows are there, with no blank gap.
    await page.evaluate((y) => window.scrollTo(0, y), tall / 2);
    await expectNoGap(page);
    expect(await columns()).toEqual(widths);
    expect(await drawnIds(page)).toContain(order[Math.floor(COUNT / 2)]);
    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
    await expect(row(page, order[COUNT - 1])).toBeVisible();
    await expectNoGap(page);
    expect(await columns()).toEqual(widths);
    // Scrolling by wheel, as a person does, never shows a gap either.
    for (let i = 0; i < 6; i += 1) {
      await page.mouse.wheel(0, -1400);
      await expectNoGap(page);
      expect(await columns()).toEqual(widths);
    }
    await page.evaluate(() => window.scrollTo(0, 0));
    await expect(row(page, order[0])).toBeVisible();
    await expect(page.locator('html')).toHaveJSProperty('scrollLeft', 0);
  });

  test('checks a card off, opens its panel and its menu, far down the list', async ({ page, request }) => {
    const list = await longList(request, 'Check', { tracking: 'ticks' });
    const order = await savedOrder(request, list.id, '?sortBy=name');
    await page.goto(`/lists/${list.id}`);
    await expect(rows(page).first()).toBeVisible();
    const far = order[100];
    await expect(row(page, far)).toHaveCount(0);
    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight * 0.7));
    await expect(row(page, far)).toBeVisible();
    await row(page, far).scrollIntoViewIfNeeded();

    await row(page, far).getByTestId('list-entry-quantity').click();
    await expect(page.getByTestId('list-quantity-popover')).toBeVisible();
    await page.keyboard.press('Escape');
    await row(page, far).getByTestId('list-entry-menu').click();
    await expect(page.getByTestId('entry-menu-quantity')).toBeVisible();
    await page.keyboard.press('Escape');

    await row(page, far).getByTestId('list-entry-tick').click();
    await expect(page.getByTestId('list-tab-done')).toHaveText('Acquired · 1');
    await expect(row(page, far)).toHaveCount(0);
    expect((await getTestList(request, list.id)).entries.find((e: any) => e.cardId === far).doneReg).toBe(1);
    await expect(table(page)).toHaveAttribute('data-virtual', 'true');
    // The other tab is one click from the top, and a table of one card is not a long list.
    await page.getByTestId('list-tab-done').click();
    await expect(row(page, far, 'list-entry-table-done')).toBeVisible();
    await expect(table(page, 'list-entry-table-done')).not.toHaveAttribute('data-virtual', 'true');
    await row(page, far, 'list-entry-table-done').getByTestId('list-entry-tick').click();
    await expect(page.getByTestId('list-entry-table-done')).toHaveCount(0);
  });

  test('select all takes every card, drawn or not', async ({ page, request }) => {
    const list = await longList(request, 'Select', { tracking: 'ticks' });
    const order = await savedOrder(request, list.id, '?sortBy=name');
    await page.goto(`/lists/${list.id}`);
    await expect(rows(page).first()).toBeVisible();
    await page.getByTestId('list-select-toggle').click();
    await page.getByTestId('list-select-all').click();
    await expect(page.getByTestId('list-select-count')).toHaveText(`${COUNT} selected`);
    // A row that was not drawn when everything was selected is checked when it is.
    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
    await expect(row(page, order[COUNT - 1]).getByTestId('list-select-row')).toBeChecked();
    await row(page, order[COUNT - 1]).getByTestId('list-select-row').click();
    await expect(page.getByTestId('list-select-count')).toHaveText(`${COUNT - 1} selected`);

    await page.getByTestId('list-select-check').click();
    await expect(rows(page)).toHaveCount(1);
    const saved = (await getTestList(request, list.id)).entries;
    expect(saved.filter((e: any) => e.doneReg === 1).length).toBe(COUNT - 1);
    expect(saved.find((e: any) => e.cardId === order[COUNT - 1]).doneReg).toBe(0);
  });

  test('finding narrows it to a short table and back', async ({ page, request }) => {
    const list = await longList(request, 'Find');
    const entries = (await getTestList(request, list.id, '?sortBy=name')).entries;
    const target = entries[120];
    await page.goto(`/lists/${list.id}`);
    await expect(rows(page).first()).toBeVisible();
    await page.getByTestId('list-find').fill(target.name);
    await expect(row(page, target.cardId)).toBeVisible();
    await expect(table(page)).not.toHaveAttribute('data-virtual', 'true');
    expect(await rows(page).count()).toBeLessThan(20);
    await page.getByTestId('list-find').fill('');
    await expect(table(page)).toHaveAttribute('data-virtual', 'true');
    await expect(row(page, entries[0].cardId)).toBeVisible();
  });

  test('My order: a short drag by the handle is saved', async ({ page, request }) => {
    // Tall enough that the drop is not at the screen's edge, where the page scrolls by itself.
    await page.setViewportSize({ width: 1280, height: 1200 });
    const list = await longList(request, 'Drag');
    await openInMyOrder(page, list.id);
    const before = await savedOrder(request, list.id, '?sortBy=manual');
    const [a, b, c, d] = before;
    const handle = (await row(page, a).getByTestId('list-entry-drag').boundingBox())!;
    const target = (await row(page, c).boundingBox())!;
    await page.mouse.move(handle.x + 5, handle.y + 5);
    await page.mouse.down();
    await page.mouse.move(handle.x + 5, handle.y + 13, { steps: 3 });
    // A copy of the row follows the pointer.
    await expect(page.getByTestId('list-entry-drag-copy')).toBeVisible();
    await page.mouse.move(handle.x + 5, target.y + target.height / 2 + 4, { steps: 15 });
    await page.mouse.up();
    await expect(page.getByTestId('list-entry-drag-copy')).toHaveCount(0);
    await expect.poll(() => drawnIds(page).then((ids) => ids.slice(0, 4))).toEqual([b, c, a, d]);
    await expect.poll(() => savedOrder(request, list.id, '?sortBy=manual').then((ids) => ids.slice(0, 4))).toEqual([b, c, a, d]);
    expect((await savedOrder(request, list.id, '?sortBy=manual')).length).toBe(COUNT);
  });

  test('My order: a long drag scrolls the page, outlives its own row, and is saved', async ({ page, request }) => {
    test.setTimeout(120000);
    const list = await longList(request, 'Long drag');
    await openInMyOrder(page, list.id);
    const before = await savedOrder(request, list.id, '?sortBy=manual');
    const moved = before[0];
    const handle = (await row(page, moved).getByTestId('list-entry-drag').boundingBox())!;
    const height = page.viewportSize()!.height;
    await page.mouse.move(handle.x + 5, handle.y + 5);
    await page.mouse.down();
    await page.mouse.move(handle.x + 5, handle.y + 13, { steps: 3 });
    await page.mouse.move(handle.x + 5, height - 8, { steps: 20 });
    // Held at the bottom edge, the page scrolls by itself. Keep it there until the row that
    // was picked up is far behind and no longer drawn.
    await expect
      .poll(
        async () => {
          await page.mouse.move(handle.x + 5 + Math.random(), height - 8);
          return page.evaluate(() => window.scrollY);
        },
        { timeout: 60000, intervals: [200] },
      )
      .toBeGreaterThan(5000);
    await expect(row(page, moved)).toHaveCount(0);
    await expect(page.getByTestId('list-entry-drag-copy')).toBeVisible();
    // Back up a little from the edge so the page stops, then drop on the row under the pointer.
    await page.mouse.move(handle.x + 5, height / 2, { steps: 10 });
    await page.waitForTimeout(400);
    // The rows have opened a slot under the pointer. The rows either side of it are where
    // the card should land.
    const beside = await page.evaluate((y) => {
      const boxes = [...document.querySelectorAll('[data-testid="list-entry-table"] [data-testid="list-entry-row"]')].map((el) => ({
        id: Number(el.getAttribute('data-card-id')),
        box: el.getBoundingClientRect(),
      }));
      const above = boxes.filter((row) => row.box.bottom <= y + 2).sort((p, q) => q.box.bottom - p.box.bottom)[0];
      const below = boxes.filter((row) => row.box.top >= y - 2).sort((p, q) => p.box.top - q.box.top)[0];
      return { above: above?.id ?? null, below: below?.id ?? null, gap: above && below ? below.box.top - above.box.bottom : 0 };
    }, height / 2);
    expect(beside.above).not.toBeNull();
    expect(beside.below).not.toBeNull();
    expect(beside.gap).toBeGreaterThan(40);
    const scrollAtDrop = await page.evaluate(() => window.scrollY);
    await page.mouse.up();
    await expect(page.getByTestId('list-entry-drag-copy')).toHaveCount(0);

    // The card is saved where it was dropped: next to the row under the pointer, far from the top.
    await expect.poll(async () => (await savedOrder(request, list.id, '?sortBy=manual')).indexOf(moved)).toBeGreaterThan(40);
    const after = await savedOrder(request, list.id, '?sortBy=manual');
    expect(after.length).toBe(COUNT);
    expect([...after].sort()).toEqual([...before].sort());
    expect(after[after.indexOf(moved) - 1]).toBe(beside.above);
    expect(after[after.indexOf(moved) + 1]).toBe(beside.below);
    // Everything but the moved card keeps its order.
    expect(after.filter((id) => id !== moved)).toEqual(before.filter((id) => id !== moved));
    // The page did not jump away from where the card was dropped.
    await expect(row(page, moved)).toBeVisible();
    const scrollAfter = await page.evaluate(() => window.scrollY);
    expect(Math.abs(scrollAfter - scrollAtDrop)).toBeLessThan(400);
  });

  test('My order: the keyboard moves a card, and Escape puts it back', async ({ page, request }) => {
    const list = await longList(request, 'Keys');
    await openInMyOrder(page, list.id);
    const before = await savedOrder(request, list.id, '?sortBy=manual');
    const [a, b, c, d] = before;
    const press = async (key: string) => {
      await page.keyboard.press(key);
      await page.waitForTimeout(250);
    };
    await row(page, a).getByTestId('list-entry-drag').focus();
    await press('Space');
    await press('ArrowDown');
    await press('ArrowDown');
    await press('Space');
    await expect.poll(() => savedOrder(request, list.id, '?sortBy=manual').then((ids) => ids.slice(0, 4))).toEqual([b, c, a, d]);

    await row(page, b).getByTestId('list-entry-drag').focus();
    await press('Space');
    await press('ArrowDown');
    await press('Escape');
    await page.waitForTimeout(500);
    expect((await savedOrder(request, list.id, '?sortBy=manual')).slice(0, 4)).toEqual([b, c, a, d]);
  });

  test('My order: the row menu sends a card to the bottom of a long list', async ({ page, request }) => {
    const list = await longList(request, 'Menu move');
    await openInMyOrder(page, list.id);
    const before = await savedOrder(request, list.id, '?sortBy=manual');
    await row(page, before[1]).getByTestId('list-entry-menu').click();
    await page.getByTestId('entry-menu-move-bottom').click();
    await expect.poll(() => savedOrder(request, list.id, '?sortBy=manual').then((ids) => ids[COUNT - 1])).toBe(before[1]);
    await expect(row(page, before[1])).toHaveCount(0);
    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
    await expect(row(page, before[1])).toBeVisible();
  });

  test('on a phone it is stacked rows that fit, top to bottom', async ({ page, request }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    const list = await longList(request, 'Phone', { tracking: 'ticks' });
    const order = await savedOrder(request, list.id, '?sortBy=name');
    await page.goto(`/lists/${list.id}`);
    await expect(rows(page).first()).toBeVisible();
    await expect(table(page)).toHaveAttribute('data-virtual', 'true');
    await expect(table(page).locator('thead')).toBeHidden();
    const first = rows(page).first();
    await expect(first.getByTestId('list-entry-tick-status')).toHaveText('Mark as acquired');
    // Stacked: the amount is under the name, not beside it.
    const name = (await first.getByTestId('list-entry-name').boundingBox())!;
    const amount = (await first.getByTestId('list-entry-quantity').boundingBox())!;
    expect(amount.y).toBeGreaterThan(name.y + name.height - 2);
    const fits = () =>
      page.evaluate(
        () =>
          document.documentElement.scrollWidth <= window.innerWidth &&
          [...document.querySelectorAll('[data-testid="list-entry-row"]')].every((el) => el.getBoundingClientRect().right <= window.innerWidth + 1),
      );
    expect(await fits()).toBe(true);
    expect(await rows(page).count()).toBeLessThan(COUNT / 2);
    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
    await expect(row(page, order[COUNT - 1])).toBeVisible();
    await expectNoGap(page);
    expect(await fits()).toBe(true);
    await row(page, order[COUNT - 1]).getByTestId('list-entry-tick-status').click();
    await page.getByTestId('list-tab-done').click();
    await expect(row(page, order[COUNT - 1], 'list-entry-table-done').getByTestId('list-entry-tick-status')).toHaveText('Acquired');
  });

  test('a visitor’s long gift list: a card far down is marked, and moves to Already bought', async ({ request, browser }) => {
    const list = await longList(request, 'Gift', { visibility: 'link', isGift: true, sharePrices: true });
    const context = await browser.newContext();
    await context.route(/google\.com\/recaptcha\/|gstatic\.com\/recaptcha\//, (route) =>
      route.fulfill({ status: 200, contentType: 'application/javascript', body: RECAPTCHA_STUB }),
    );
    const page = await context.newPage();
    await page.goto(`${WEB}/lists/shared/${list.shareToken}`);
    await expect(rows(page).first()).toBeVisible();
    await expect(table(page)).toHaveAttribute('data-virtual', 'true');
    expect(await rows(page).count()).toBeLessThan(COUNT / 2);
    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight * 0.6));
    await expectNoGap(page);
    const ids = await drawnIds(page);
    const far = ids[Math.floor(ids.length / 2)];
    await row(page, far).scrollIntoViewIfNeeded();
    await row(page, far).getByTestId('list-entry-mark-bought').click();
    await expect(row(page, far)).toHaveCount(0);
    await page.getByTestId('list-tab-done').click();
    await expect(row(page, far, 'list-entry-table-bought').getByTestId('list-entry-bought-tag')).toHaveText('Bought by you');
    await context.close();
  });
});
