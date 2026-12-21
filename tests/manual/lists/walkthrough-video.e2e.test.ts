import { APIRequestContext, Browser, Locator, Page, expect, test } from '@playwright/test';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { LOCAL_TEST_USER_ID, authenticateAsLocalTestUser, getLocalTestJwt } from '../../utils/auth';
import { TEST_CARDS } from '../../utils/lists';

// Records a video of each part of the lists feature, to sit beside the walk sheet. Not a test:
// nothing here asserts more than it needs to keep the recording going. Each clip is its own test
// so one can be recorded again with -g. Videos go to WALK_OUT (or the temp folder) as <clip>.webm.
//
// The lists it makes have ordinary names, so they are tracked by id in a file and deleted by id.
// Local user 1337 only. Nothing here changes the collection for good: a count that is raised is
// lowered again in the same clip.
const API = 'http://local.mtgcb.com:5000';
const WEB = 'http://local.mtgcb.com:3000';
// Not under test-results: Playwright empties that folder at the start of every run.
const OUT = process.env.WALK_OUT ?? path.join(os.tmpdir(), 'mtgcb-walkthrough');
const IDS_FILE = path.join(OUT, 'list-ids.json');
const DESKTOP = { width: 1280, height: 720 };
const PHONE = { width: 390, height: 844 };

const RECAPTCHA_STUB = `
  window.grecaptcha = {
    ready: (callback) => callback(),
    execute: () => Promise.resolve('e2e-recaptcha-token'),
    render: () => 0,
  };
  window.___grecaptcha_cfg = { clients: {} };
`;

// A dot that follows the pointer and flashes on a click, so the video shows what was pressed.
const POINTER_SCRIPT = `
  (() => {
    if (window.top !== window) return;
    const install = () => {
      if (document.getElementById('walk-pointer')) return;
      const dot = document.createElement('div');
      dot.id = 'walk-pointer';
      dot.style.cssText = 'position:fixed;z-index:2147483647;pointer-events:none;width:22px;height:22px;margin:-11px 0 0 -11px;border-radius:50%;background:rgba(255,193,7,.55);border:2px solid #fff;box-shadow:0 0 6px rgba(0,0,0,.6);left:-50px;top:-50px;transition:transform .12s';
      document.documentElement.appendChild(dot);
      document.addEventListener('mousemove', (e) => { dot.style.left = e.clientX + 'px'; dot.style.top = e.clientY + 'px'; }, true);
      document.addEventListener('mousedown', () => { dot.style.transform = 'scale(1.9)'; }, true);
      document.addEventListener('mouseup', () => { setTimeout(() => { dot.style.transform = 'scale(1)'; }, 140); }, true);
    };
    if (document.documentElement) install();
    document.addEventListener('DOMContentLoaded', install);
  })();
`;

const headers = () => ({ 'content-type': 'application/json', cookie: `MTGCB_AuthToken=${getLocalTestJwt()}` });

const readIds = (): number[] => {
  try {
    return JSON.parse(fs.readFileSync(IDS_FILE, 'utf-8'));
  } catch {
    return [];
  }
};
const rememberId = (id: number) => {
  fs.mkdirSync(OUT, { recursive: true });
  fs.writeFileSync(IDS_FILE, JSON.stringify([...new Set([...readIds(), id])]));
};
const deleteMade = async (request: APIRequestContext) => {
  for (const id of readIds()) await request.delete(`${API}/lists/${id}`, { headers: headers() });
  if (fs.existsSync(IDS_FILE)) fs.writeFileSync(IDS_FILE, '[]');
};

const makeList = async (request: APIRequestContext, name: string, settings: Record<string, unknown> = {}) => {
  const response = await request.post(`${API}/lists`, { headers: headers(), data: { name, type: 'wishlist', ...settings } });
  const body = await response.json();
  if (!body.success) throw new Error(`Could not make list: ${JSON.stringify(body.error)}`);
  rememberId(body.data.id);
  return body.data as { id: number; name: string };
};
const addCard = async (request: APIRequestContext, listId: number, cardId: number, entry: Record<string, unknown> = {}) => {
  const response = await request.post(`${API}/lists/${listId}/cards`, {
    headers: headers(),
    data: { cardId, quantityReg: 1, ...entry },
  });
  const body = await response.json();
  if (!body.success) throw new Error(`Could not add card: ${JSON.stringify(body.error)}`);
};
const patchList = async (request: APIRequestContext, listId: number, data: Record<string, unknown>) => {
  const response = await request.put(`${API}/lists/${listId}`, { headers: headers(), data });
  return (await response.json()).data;
};
const readList = async (request: APIRequestContext, listId: number) =>
  (await (await request.get(`${API}/lists/${listId}`, { headers: headers() })).json()).data;

const STARTER = [
  [TEST_CARDS.serraAngel, { quantityReg: 2 }],
  [TEST_CARDS.lightningBolt, { quantityReg: 4 }],
  [TEST_CARDS.counterspell, { quantityReg: 2 }],
  [TEST_CARDS.swordsToPlowshares, { quantityReg: 1 }],
  [TEST_CARDS.birdsOfParadise, { quantityReg: 1 }],
  [TEST_CARDS.solRing, { quantityReg: 1 }],
] as Array<[number, Record<string, unknown>]>;

const listWithCards = async (request: APIRequestContext, name: string, settings: Record<string, unknown> = {}) => {
  const list = await makeList(request, name, settings);
  for (const [cardId, entry] of STARTER) await addCard(request, list.id, cardId, entry);
  return list;
};

const pause = (page: Page, ms = 700) => page.waitForTimeout(ms);
const row = (page: Page, cardId: number) => page.locator(`[data-testid="list-entry-row"][data-card-id="${cardId}"]`);

// Moves the pointer to the thing first, so the click is seen coming.
const tap = async (target: Locator, after = 800) => {
  const page = target.page();
  await target.scrollIntoViewIfNeeded();
  const box = await target.boundingBox();
  if (box) {
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2, { steps: 18 });
    await pause(page, 250);
  }
  await target.click();
  await pause(page, after);
};
const type = async (target: Locator, text: string, after = 600) => {
  await target.click();
  await target.pressSequentially(text, { delay: 55 });
  await pause(target.page(), after);
};

interface ClipOptions {
  viewport?: { width: number; height: number };
  visitor?: boolean;
}

// One clip: a fresh browser window that is recorded from open to close.
const record = async (browser: Browser, name: string, run: (page: Page) => Promise<void>, options: ClipOptions = {}) => {
  const viewport = options.viewport ?? DESKTOP;
  const dir = path.join(OUT, `raw-${name}`);
  fs.rmSync(dir, { recursive: true, force: true });
  const context = await browser.newContext({ viewport, recordVideo: { dir, size: viewport }, baseURL: WEB });
  context.setDefaultTimeout(12000);
  await context.addInitScript(POINTER_SCRIPT);
  await context.addInitScript(() => {
    window.print = () => {
      (window as unknown as { printed?: number }).printed = ((window as unknown as { printed?: number }).printed ?? 0) + 1;
    };
  });
  if (options.visitor) {
    await context.route(/google\.com\/recaptcha\/|gstatic\.com\/recaptcha\//, (route) =>
      route.fulfill({ status: 200, contentType: 'application/javascript', body: RECAPTCHA_STUB }),
    );
  } else {
    await authenticateAsLocalTestUser(context);
  }
  const page = await context.newPage();
  let failure: unknown;
  try {
    await run(page);
    await pause(page, 1200);
  } catch (error) {
    failure = error;
    await page.screenshot({ path: path.join(OUT, `${name}-failed.png`) }).catch(() => undefined);
  }
  await context.close();
  const video = await page.video()?.path();
  if (video) fs.copyFileSync(video, path.join(OUT, `${name}.webm`));
  console.log(JSON.stringify({ label: 'clip', name, ok: !failure, video: `${name}.webm` }));
  if (failure) throw failure;
};

const openList = async (page: Page, listId: number) => {
  await page.goto(`/lists/${listId}`);
  await expect(page.getByTestId('list-entry-row').first()).toBeVisible({ timeout: 30000 });
  await pause(page, 1200);
};

test.describe('Walkthrough videos of lists', () => {
  test.describe.configure({ timeout: 240000 });

  test.beforeAll(async ({ request }) => {
    if (!getLocalTestJwt()) return;
    fs.mkdirSync(OUT, { recursive: true });
    await deleteMade(request);
  });
  test.beforeEach(async ({ request }) => {
    test.skip(!getLocalTestJwt(), 'E2E_TEST_JWT_1337 not set');
    await deleteMade(request);
  });
  test.afterAll(async ({ request }) => {
    if (getLocalTestJwt() && !process.env.WALK_KEEP) await deleteMade(request);
  });

  test('01 create a list', async ({ browser, request }) => {
    await makeList(request, 'Trade binder', { type: 'trade' });
    await makeList(request, 'Cube ideas', { type: 'plain' });
    await record(browser, '01-create', async (page) => {
      await page.goto('/lists');
      await expect(page.getByTestId('create-list-button')).toBeVisible({ timeout: 30000 });
      await pause(page, 1500);
      await tap(page.getByTestId('create-list-button'));
      await tap(page.getByTestId('create-list-type-trade'), 1100);
      await tap(page.getByTestId('create-list-type-plain'), 1100);
      await tap(page.getByTestId('create-list-type-wishlist'), 1100);
      await type(page.getByTestId('create-list-name'), 'Commander upgrades');
      await tap(page.getByTestId('create-list-tracking-ticks'), 1300);
      await tap(page.getByTestId('create-list-tracking-collection'), 1300);
      await tap(page.getByTestId('create-list-submit'), 500);
      await page.waitForURL(/\/lists\/\d+/, { timeout: 20000 }).catch(() => undefined);
      await page.getByTestId('list-add-input').waitFor({ timeout: 30000 }).catch(() => undefined);
      await pause(page, 2500);
      const made = page.url().match(/\/lists\/(\d+)/);
      if (made) rememberId(Number(made[1]));
    });
    // A list made in the dialog that the page did not open is found by its name.
    const all = (await (await request.get(`${API}/lists?summary=false`, { headers: headers() })).json()).data ?? [];
    for (const list of all) if (list.name === 'Commander upgrades') rememberId(list.id);
  });

  test('02 add cards: the box, a set, and pasting', async ({ browser, request }) => {
    const list = await makeList(request, 'Modern staples');
    await record(browser, '02-add-cards', async (page) => {
      await page.goto(`/lists/${list.id}`);
      await expect(page.getByTestId('list-add-input')).toBeVisible({ timeout: 30000 });
      await pause(page, 1500);
      await tap(page.getByTestId('list-add-info'), 2200);
      await page.keyboard.press('Escape');
      await pause(page);

      await type(page.getByTestId('list-add-set-input'), 'Revised', 1200);
      await tap(page.getByRole('option').filter({ hasText: 'Revised Edition (' }).first(), 1000);
      await type(page.getByTestId('list-add-input'), 'Serra', 1500);
      await tap(page.getByTestId('list-add-option').filter({ hasText: 'Serra Angel' }).first(), 1500);
      await type(page.getByTestId('list-add-input'), 'Lightning B', 1500);
      await tap(page.getByTestId('list-add-option').filter({ hasText: 'Lightning Bolt' }).first(), 1500);
      await type(page.getByTestId('list-add-input'), 'Lightning B', 1500);
      await tap(page.getByTestId('list-add-option').filter({ hasText: 'Lightning Bolt' }).first(), 1800);
      await page.keyboard.press('Escape');
      await pause(page, 900);

      await tap(page.getByTestId('list-paste-button'), 1000);
      const text = page.getByTestId('paste-list-text');
      await text.click();
      await text.pressSequentially('2 Counterspell (3ED)\n1 Sol Ring (ZZZZ)\n1 Birds of Paradise\n1 Not A Real Card', { delay: 25 });
      await pause(page, 1500);
      await tap(page.getByTestId('paste-list-submit'), 2500);
      const choice = page.getByTestId('paste-choice').first();
      if (await choice.isVisible().catch(() => false)) {
        await tap(choice.getByTestId('paste-choice-select'), 1500);
        await tap(page.getByTestId('paste-choice-option-any'), 1200);
        await tap(page.getByTestId('paste-list-submit'), 2500);
      }
      await pause(page, 1500);
      await page.keyboard.press('Escape');
      await pause(page, 2500);
    });
  });

  test('03 amounts, the collection, printing, notes and priority', async ({ browser, request }) => {
    const list = await listWithCards(request, 'Commander upgrades');
    const bolt = TEST_CARDS.lightningBolt;
    await record(browser, '03-card-panel', async (page) => {
      await openList(page, list.id);
      await tap(row(page, bolt).getByTestId('list-entry-quantity'), 1500);
      const half = page.getByTestId('list-quantity-half');
      await tap(half.locator('button').nth(1), 900);
      await tap(half.locator('button').nth(1), 1500);
      const owned = page.getByTestId('list-owned-popover');
      if (await owned.getByTestId('editable-card-quantity-regular').isVisible().catch(() => false)) {
        await tap(owned.locator('button').nth(1), 1800);
        await tap(owned.locator('button').nth(0), 1800);
      }
      await page.keyboard.press('Escape');
      await pause(page, 1200);

      await tap(row(page, TEST_CARDS.solRing).getByTestId('list-entry-menu'), 1200);
      await tap(page.getByTestId('entry-menu-quantity'), 1500);
      await tap(page.getByTestId('entry-printing-select'), 1200);
      await page.keyboard.type('Alpha', { delay: 70 });
      await pause(page, 1500);
      const alpha = page.locator('[data-testid^="entry-printing-option-"]').filter({ hasText: 'Alpha' }).first();
      if (await alpha.isVisible().catch(() => false)) {
        await tap(alpha, 1800);
        await tap(page.getByTestId('entry-printing-apply'), 2500);
      } else {
        await page.keyboard.press('Escape');
      }
      await tap(page.getByTestId('entry-quantity-done'), 1500);

      const angel = TEST_CARDS.serraAngel;
      await tap(row(page, angel).getByTestId('list-entry-menu'), 1000);
      await tap(page.getByTestId('entry-menu-note'), 900);
      await type(page.getByTestId('entry-note-input'), 'Only if it drops under $5', 900);
      await tap(page.getByTestId('entry-note-save'), 1500);
      await tap(row(page, angel).getByTestId('list-entry-menu'), 1000);
      await tap(page.getByTestId('entry-menu-priority'), 900);
      await tap(page.getByTestId('list-priority-high'), 2000);
    });
  });

  test('04 sorting, my order, and the grid', async ({ browser, request }) => {
    const list = await listWithCards(request, 'Commander upgrades');
    await record(browser, '04-sort-grid', async (page) => {
      await openList(page, list.id);
      await tap(page.getByTestId('list-sort'), 1200);
      await tap(page.getByTestId('list-sort-price'), 1800);
      await tap(page.getByTestId('list-sort-order'), 1000);
      await tap(page.getByTestId('list-sort-order-asc'), 1800);
      await tap(page.getByTestId('list-sort'), 1000);
      await tap(page.getByTestId('list-sort-added'), 2200);
      await tap(page.getByTestId('list-sort'), 1000);
      await tap(page.getByTestId('list-sort-manual'), 1800);

      const rows = page.getByTestId('list-entry-row');
      await rows.nth(5).scrollIntoViewIfNeeded();
      await pause(page, 900);
      const handle = await rows.nth(4).getByTestId('list-entry-drag').boundingBox();
      const target = await rows.nth(1).boundingBox();
      if (handle && target) {
        await page.mouse.move(handle.x + handle.width / 2, handle.y + handle.height / 2, { steps: 15 });
        await pause(page, 400);
        await page.mouse.down();
        await page.mouse.move(handle.x + handle.width / 2, handle.y + handle.height / 2 - 8, { steps: 3 });
        await page.mouse.move(handle.x + handle.width / 2, target.y + target.height / 2 - 6, { steps: 40 });
        await pause(page, 600);
        await page.mouse.up();
        await pause(page, 2200);
      }
      await tap(rows.nth(0).getByTestId('list-entry-menu'), 1200);
      await tap(page.getByTestId('entry-menu-move-bottom'), 2200);

      await tap(page.getByTestId('list-view-grid'), 2500);
      await tap(page.getByTestId('list-entry-tile-label').first(), 2000);
      await page.keyboard.press('Escape');
      await pause(page, 800);
      await tap(page.getByTestId('list-display-settings'), 2500);
      await page.keyboard.press('Escape');
      await pause(page, 800);
      await tap(page.getByTestId('list-view-table'), 1800);
    });
  });

  test('05 checking cards off, and the two tabs', async ({ browser, request }) => {
    const list = await listWithCards(request, 'Birthday wishlist', { tracking: 'ticks' });
    await record(browser, '05-check-off', async (page) => {
      await openList(page, list.id);
      await tap(row(page, TEST_CARDS.serraAngel).getByTestId('list-entry-tick'), 3000);
      await tap(row(page, TEST_CARDS.counterspell).getByTestId('list-entry-tick'), 3000);
      await tap(page.getByTestId('list-tab-done'), 2500);
      await tap(row(page, TEST_CARDS.counterspell).getByTestId('list-entry-tick'), 2500);
      await tap(page.getByTestId('list-tab-open'), 2000);
      await tap(page.getByTestId('list-view-grid'), 2000);
      await tap(page.getByTestId('list-entry-tile-status').first(), 3000);
      await tap(page.getByTestId('list-view-table'), 1500);
    });
  });

  test('06 selecting several cards', async ({ browser, request }) => {
    const list = await listWithCards(request, 'Birthday wishlist', { tracking: 'ticks' });
    await makeList(request, 'Trade binder', { type: 'trade' });
    await record(browser, '06-select', async (page) => {
      await openList(page, list.id);
      await tap(page.getByTestId('list-select-toggle'), 1500);
      await tap(row(page, TEST_CARDS.serraAngel).getByTestId('list-select-row'), 700);
      await tap(row(page, TEST_CARDS.lightningBolt).getByTestId('list-select-row'), 700);
      await tap(row(page, TEST_CARDS.solRing).getByTestId('list-select-row'), 1500);
      await tap(page.getByTestId('list-select-copy'), 1200);
      const dialog = page.getByTestId('bulk-copy-dialog');
      await tap(dialog.getByTestId('bulk-copy-select'), 1200);
      await tap(page.getByRole('option', { name: 'Trade binder' }).first(), 1200);
      await tap(dialog.getByTestId('bulk-copy-save'), 2500);
      if (!(await page.getByTestId('list-select-all').isVisible().catch(() => false))) {
        await tap(page.getByTestId('list-select-toggle'), 1200);
      }
      await tap(page.getByTestId('list-select-all'), 1500);
      await tap(page.getByTestId('list-select-check'), 3000);
      await pause(page, 1500);
    });
  });

  test('07 sharing a gift list', async ({ browser, request }) => {
    const list = await listWithCards(request, 'Birthday wishlist', { tracking: 'ticks' });
    await record(browser, '07-share', async (page) => {
      await openList(page, list.id);
      await tap(page.getByTestId('list-share-button'), 1800);
      await tap(page.getByTestId('share-list-prices'), 1000);
      await tap(page.getByTestId('share-list-for-gift'), 1500);
      await pause(page, 1500);
      await tap(page.getByTestId('share-list-save'), 3000);
      await tap(page.getByTestId('list-share-button'), 2500);
      await page.keyboard.press('Escape');
      await pause(page, 1000);
    });

    const shared = await readList(request, list.id);
    const link = `/lists/shared/${shared.shareToken}`;
    await record(
      browser,
      '08-visitor',
      async (page) => {
        await page.goto(link);
        await expect(page.getByTestId('list-entry-row').first()).toBeVisible({ timeout: 30000 });
        await pause(page, 2500);
        const bolt = row(page, TEST_CARDS.lightningBolt);
        await tap(bolt.getByTestId('list-entry-mark-bought'), 1500);
        if (await page.getByTestId('mark-bought-dialog').isVisible().catch(() => false)) {
          const box = page.getByTestId('mark-bought-regular').locator('input');
          await box.fill('2');
          await pause(page, 1200);
          await tap(page.getByTestId('mark-bought-save'), 3000);
        }
        await tap(row(page, TEST_CARDS.solRing).getByTestId('list-entry-mark-bought'), 3000);
        await tap(page.getByTestId('list-tab-done'), 2500);
        await tap(page.getByTestId('list-entry-unbought').first(), 3000);
        await tap(page.getByTestId('list-tab-open'), 2000).catch(() => undefined);
        await tap(page.getByTestId('list-entry-detail').first(), 2500).catch(() => undefined);
        await page.keyboard.press('Escape');
        await tap(page.getByTestId('list-view-grid'), 2500);
        await tap(page.getByTestId('list-view-table'), 1500);
      },
      { visitor: true },
    );

    await record(browser, '09-owner-reveal', async (page) => {
      await openList(page, list.id);
      await pause(page, 1500);
      await tap(page.getByTestId('list-gift-reveal'), 3000);
      await tap(page.getByTestId('list-gift-reveal'), 2000);
      await page.goto(link);
      await expect(page.getByTestId('visitor-list-owner-preview')).toBeVisible({ timeout: 30000 });
      await pause(page, 3000);
    });
  });

  test('10 buying and printing', async ({ browser, request }) => {
    const list = await listWithCards(request, 'Commander upgrades');
    await addCard(request, list.id, TEST_CARDS.shivanDragon, { quantityReg: 1 });
    await patchList(request, list.id, { visibility: 'link' });
    await record(browser, '10-buy-print', async (page) => {
      await openList(page, list.id);
      await tap(page.getByTestId('list-buy-button'), 3500);
      await page.keyboard.press('Escape');
      await pause(page, 1000);
      await tap(page.getByTestId('list-print-button'), 1800);
      await tap(page.getByTestId('print-qr-option'), 900);
      await pause(page, 1200);
      await tap(page.getByTestId('print-list-confirm'), 600);
      await page.emulateMedia({ media: 'print' });
      await pause(page, 5000);
      await page.emulateMedia({ media: 'screen' });
      await page.evaluate(() => window.dispatchEvent(new Event('afterprint')));
      await pause(page, 1200);
    });
  });

  test('11 adding from the collection and browse', async ({ browser, request }) => {
    await makeList(request, 'Commander upgrades');
    const trade = await makeList(request, 'Trade binder', { type: 'trade' });
    await addCard(request, trade.id, TEST_CARDS.shivanDragon, { quantityReg: 1 });
    await record(browser, '11-add-to', async (page) => {
      await page.goto(`/collections/${LOCAL_TEST_USER_ID}?contentType=cards&name=Shivan%20Dragon&includeSets=8`);
      const tile = page
        .getByTestId('card-item')
        .filter({ has: page.locator(`img[src*="/normal/${TEST_CARDS.shivanDragon}.jpg"]`) });
      await expect(tile).toBeVisible({ timeout: 30000 });
      await pause(page, 1500);
      await tile.scrollIntoViewIfNeeded();
      await tap(tile.getByTestId('add-to-chip'), 1200);
      if (await page.getByTestId('add-to-menu').isVisible().catch(() => false)) await tap(page.getByTestId('add-to-list'), 1200);
      const dialog = page.getByTestId('add-to-list-dialog');
      await expect(dialog).toBeVisible();
      await pause(page, 1500);
      await tap(dialog.getByTestId('add-to-list-select'), 1500);
      await tap(page.locator('[data-testid^="add-to-list-option-"]').filter({ hasText: 'Commander upgrades' }).first(), 1500);
      await tap(dialog.getByTestId('add-to-list-save'), 3000);
      await tap(tile.getByTestId('list-pill').first(), 2500);
      await page.keyboard.press('Escape');
      await pause(page, 800);

      await tap(page.getByTestId('collection-more-actions').first(), 1500).catch(() => undefined);
      await tap(page.getByTestId('more-actions-lists'), 2000).catch(() => undefined);
      const panel = page.getByTestId('mass-add-list-panel');
      if (await panel.isVisible().catch(() => false)) {
        await panel.scrollIntoViewIfNeeded();
        await pause(page, 2500);
        await tap(panel.getByTestId('mass-add-list-cancel'), 1200);
      }
    });
  });

  test('12 the lists page', async ({ browser, request }) => {
    const names: Array<[string, Record<string, unknown>]> = [
      ['Commander upgrades', {}],
      ['Birthday wishlist', { tracking: 'ticks' }],
      ['Trade binder', { type: 'trade' }],
      ['Cube ideas', { type: 'plain' }],
      ['Modern staples', {}],
      ['Old school wants', {}],
      ['Pauper trades', { type: 'trade' }],
      ['Favorite art', { type: 'plain' }],
      ['Reserved List dreams', {}],
    ];
    for (const [name, settings] of names) {
      const list = await makeList(request, name, settings);
      await addCard(request, list.id, TEST_CARDS.serraAngel, { quantityReg: 2 });
      await addCard(request, list.id, TEST_CARDS.solRing);
    }
    await record(browser, '12-lists-page', async (page) => {
      await page.goto('/lists');
      await expect(page.getByTestId('list-card').first()).toBeVisible({ timeout: 30000 });
      await pause(page, 2500);
      await type(page.getByTestId('lists-find'), 'trade', 2200);
      await page.getByTestId('lists-find').fill('');
      await pause(page, 1800);
      await tap(page.getByTestId('lists-sort'), 1200);
      await tap(page.getByRole('option', { name: 'Last edited' }), 2000);
      const card = page.getByTestId('list-card').first();
      await tap(card.getByTestId('list-card-settings'), 2500);
      await page.keyboard.press('Escape');
      await pause(page, 900);
      await tap(card.getByTestId('list-card-share'), 2200);
      await page.keyboard.press('Escape');
      await pause(page, 900);
      await tap(card.getByTestId('list-card-delete'), 2500);
      await page.keyboard.press('Escape');
      await pause(page, 900);
    });
  });

  test('13 on a phone', async ({ browser, request }) => {
    const list = await listWithCards(request, 'Birthday wishlist', { tracking: 'ticks' });
    await patchList(request, list.id, { visibility: 'link', isGift: true, giftSurprise: false });
    await record(
      browser,
      '13-phone-owner',
      async (page) => {
        await openList(page, list.id);
        await tap(page.getByTestId('list-add-toggle'), 2500);
        await page.mouse.wheel(0, 300);
        await pause(page, 1500);
        await tap(page.getByTestId('list-entry-tick-status').first(), 3000);
        await tap(page.getByTestId('list-entry-quantity').first(), 2500);
        await page.keyboard.press('Escape');
        await pause(page, 800);
        await tap(page.getByTestId('list-view-grid'), 2500);
        await page.mouse.wheel(0, 500);
        await pause(page, 2000);
      },
      { viewport: PHONE },
    );
    const shared = await readList(request, list.id);
    await record(
      browser,
      '14-phone-visitor',
      async (page) => {
        await page.goto(`/lists/shared/${shared.shareToken}`);
        await expect(page.getByTestId('list-entry-row').first()).toBeVisible({ timeout: 30000 });
        await pause(page, 2500);
        await page.mouse.wheel(0, 350);
        await pause(page, 2000);
        await tap(page.getByTestId('list-entry-mark-bought').nth(2), 2000).catch(() => undefined);
        if (await page.getByTestId('mark-bought-dialog').isVisible().catch(() => false)) {
          await tap(page.getByTestId('mark-bought-save'), 3000);
        }
        await tap(page.getByTestId('list-view-grid'), 2500);
        await page.mouse.wheel(0, 500);
        await pause(page, 2000);
      },
      { viewport: PHONE, visitor: true },
    );
  });

  test('15 printing what a page shows', async ({ browser }) => {
    await record(browser, '15-print-view', async (page) => {
      await page.goto('/browse/sets/revised-edition');
      await expect(page.getByTestId('card-item').first()).toBeVisible({ timeout: 30000 });
      await pause(page, 1500);
      await tap(page.getByTestId('pagination-top').getByTestId('print-view-button'), 2500);
      await tap(page.getByTestId('print-layout-compact'), 1500);
      await tap(page.getByTestId('print-layout-detailed'), 1200);
      await tap(page.getByTestId('print-column-type'), 1200);
      await expect(page.getByTestId('print-view-confirm')).toBeEnabled({ timeout: 30000 });
      await tap(page.getByTestId('print-view-confirm'), 600);
      await page.emulateMedia({ media: 'print' });
      await pause(page, 5000);
      await page.emulateMedia({ media: 'screen' });
      await page.evaluate(() => window.dispatchEvent(new Event('afterprint')));
      await pause(page, 1000);
    });
  });
});
