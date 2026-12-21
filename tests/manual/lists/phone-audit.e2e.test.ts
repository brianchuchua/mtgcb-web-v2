import { Page, test } from '@playwright/test';
import path from 'path';
import { authenticateAsLocalTestUser, getLocalTestJwt } from '../../utils/auth';
import { TEST_CARDS, addTestCard, createTestList, deleteTestLists, setTestCard } from '../../utils/lists';

// Every list view at phone size (390 x 844), to look at before the phone layout is redesigned.
// Logs what spills past the screen and how many tap targets are under 44px.
const MARKER = 'phone ';
const WEB = 'http://local.mtgcb.com:3000';
const SHOTS_DIR = path.join(process.cwd(), 'test-results', 'manual-screenshots', 'phone');
const shot = (name: string) => path.join(SHOTS_DIR, `${name}.png`);
const PHONE = { width: 390, height: 844 };
// Final Fantasy: a long name with a flavor name; Foundations cards come in foil.
const RAGAVAN = 90767;
const ANGEL_FDN = 84731;

const RECAPTCHA_STUB = `
  window.grecaptcha = { ready: (callback) => callback(), execute: () => Promise.resolve('e2e-recaptcha-token'), render: () => 0 };
  window.___grecaptcha_cfg = { clients: {} };
`;

async function measure(page: Page, label: string) {
  const data = await page.evaluate(() => {
    const visible = (el: Element) => {
      const r = el.getBoundingClientRect();
      return r.width > 0 && r.height > 0 && r.bottom > 0 && r.top < window.innerHeight * 3;
    };
    const targets = [...document.querySelectorAll('main button, main a, main input, main [role="button"], [role="dialog"] button')].filter(visible);
    const small = targets.filter((el) => {
      const r = el.getBoundingClientRect();
      return r.width < 44 || r.height < 44;
    });
    const spill = [...document.querySelectorAll('main *')].filter((el) => visible(el) && el.getBoundingClientRect().right > window.innerWidth + 1).length;
    const table = document.querySelector('[data-testid="list-entry-table"]');
    const scroller = table?.closest('.MuiTableContainer-root') ?? table?.parentElement;
    return {
      pageWidth: document.documentElement.scrollWidth,
      screen: window.innerWidth,
      pageHeight: document.documentElement.scrollHeight,
      tapTargets: targets.length,
      under44: small.length,
      under32: small.filter((el) => { const r = el.getBoundingClientRect(); return r.width < 32 || r.height < 32; }).length,
      spillPastScreen: spill,
      tableScrollsSideways: scroller ? scroller.scrollWidth > scroller.clientWidth + 1 : null,
      rowHeight: Math.round(document.querySelector('[data-testid="list-entry-row"]')?.getBoundingClientRect().height ?? 0),
      tileHeight: Math.round(document.querySelector('[data-testid="list-entry-tile"]')?.getBoundingClientRect().height ?? 0),
    };
  });
  console.log(JSON.stringify({ label: 'phone', view: label, ...data }));
}

async function seed(request: Parameters<typeof createTestList>[0], name: string, settings: Record<string, unknown>) {
  const list = await createTestList(request, `${MARKER}${name}`, settings);
  await addTestCard(request, list.id, RAGAVAN, { quantityReg: 1 });
  await addTestCard(request, list.id, ANGEL_FDN, { quantityReg: 1, quantityFoil: 1 });
  await addTestCard(request, list.id, TEST_CARDS.counterspell, { quantityReg: 4 });
  await addTestCard(request, list.id, TEST_CARDS.solRing, { quantityReg: 1, printing: 'any' });
  await addTestCard(request, list.id, TEST_CARDS.lightningBolt, { quantityReg: 2 });
  await addTestCard(request, list.id, TEST_CARDS.birdsOfParadise, { quantityReg: 1 });
  await setTestCard(request, list.id, TEST_CARDS.counterspell, { priority: 'high', note: 'For the cube. Any condition is fine as long as it is not too beaten up.' });
  await setTestCard(request, list.id, RAGAVAN, { priority: 'medium' });
  return list;
}

const twoAcross = (page: import('@playwright/test').Page) =>
  page.evaluate(() => {
    const key = 'mtgcb-display-settings';
    const settings = JSON.parse(window.localStorage.getItem(key) ?? '{}');
    window.localStorage.setItem(key, JSON.stringify({ ...settings, mobileCardsPerRow: 2, listViewMode: 'grid' }));
  });

test.describe('User story: lists on a phone, as they are today', () => {
  test.beforeEach(async ({ context, request, page }) => {
    test.skip(!getLocalTestJwt(), 'E2E_TEST_JWT_1337 not set');
    await authenticateAsLocalTestUser(context);
    await deleteTestLists(request, MARKER);
    await page.setViewportSize(PHONE);
  });
  test.afterEach(async ({ request }) => {
    if (getLocalTestJwt()) await deleteTestLists(request, MARKER);
  });

  test('owner: index, table, panel, menu, select, grid, dialogs', async ({ page, request }) => {
    test.setTimeout(180000);
    const byHand = await seed(request, 'Commander upgrades', { tracking: 'ticks', note: 'Cards for the Atraxa deck. Ask before buying foils.' });
    await setTestCard(request, byHand.id, TEST_CARDS.lightningBolt, { doneReg: 2 });
    const reads = await seed(request, 'Cube wants', { tracking: 'collection' });
    const trade = await seed(request, 'Trade binder', { type: 'trade' });

    await page.goto('/lists');
    await page.getByTestId('list-card').first().waitFor();
    await page.screenshot({ path: shot('01-index') });
    await measure(page, 'index');
    await page.getByTestId('create-list-button').click();
    await page.getByTestId('create-list-type-wishlist').click();
    await page.waitForTimeout(400);
    await page.screenshot({ path: shot('02-create-dialog') });
    await page.keyboard.press('Escape');

    await page.goto(`/lists/${byHand.id}`);
    await page.getByTestId('list-entry-row').nth(4).waitFor();
    await page.waitForLoadState('networkidle');
    await page.screenshot({ path: shot('03-byhand-top') });
    await page.screenshot({ path: shot('04-byhand-full'), fullPage: true });
    await measure(page, 'owner table, checked off by hand');

    await page.getByTestId('list-entry-quantity').first().click();
    await page.waitForTimeout(400);
    await page.screenshot({ path: shot('05-panel') });
    await page.keyboard.press('Escape');
    await page.getByTestId('list-entry-menu').first().click();
    await page.waitForTimeout(300);
    await page.screenshot({ path: shot('06-row-menu') });
    await page.getByTestId('entry-menu-quantity').click();
    await page.waitForTimeout(600);
    await page.screenshot({ path: shot('07-quantity-dialog') });
    await page.keyboard.press('Escape');

    await page.getByTestId('list-select-toggle').click();
    await page.getByTestId('list-entry-row').first().locator('input[type="checkbox"]').first().click();
    await page.waitForTimeout(300);
    await page.screenshot({ path: shot('08-select'), fullPage: true });
    await measure(page, 'owner table, selecting');
    await page.getByTestId('list-select-toggle').click();

    await page.getByTestId('list-share-button').click();
    await page.waitForTimeout(500);
    await page.screenshot({ path: shot('09-share-dialog') });
    await page.keyboard.press('Escape');
    await page.getByTestId('list-settings-button').click();
    await page.waitForTimeout(500);
    await page.screenshot({ path: shot('10-settings-dialog') });
    await page.keyboard.press('Escape');
    await page.getByTestId('list-add-toggle').click();
    await page.waitForTimeout(300);
    await page.screenshot({ path: shot('11a-add-open') });
    await page.getByTestId('list-paste-button').click();
    await page.waitForTimeout(500);
    await page.screenshot({ path: shot('11-paste-dialog') });
    await page.keyboard.press('Escape');

    await page.getByTestId('list-view-grid').click();
    await page.getByTestId('list-entry-tile').first().waitFor();
    await page.waitForLoadState('networkidle');
    await page.screenshot({ path: shot('12-grid-top') });
    await page.mouse.wheel(0, 700);
    await page.waitForTimeout(500);
    await page.screenshot({ path: shot('13-grid-tile') });
    await measure(page, 'owner grid');
    await page.mouse.wheel(0, -700);
    await twoAcross(page);
    await page.reload();
    await page.getByTestId('list-entry-tile').nth(1).waitFor();
    await page.waitForLoadState('networkidle');
    await page.screenshot({ path: shot('13a-grid-two-across'), fullPage: true });
    await measure(page, 'owner grid, two across');
    await page.getByTestId('list-view-table').click();

    await page.goto(`/lists/${reads.id}`);
    await page.getByTestId('list-entry-row').nth(4).waitFor();
    await page.waitForLoadState('networkidle');
    await page.screenshot({ path: shot('14-reads-full'), fullPage: true });
    await measure(page, 'owner table, reads the collection');

    await page.goto(`/lists/${trade.id}`);
    await page.getByTestId('list-entry-row').nth(4).waitFor();
    await page.waitForLoadState('networkidle');
    await page.screenshot({ path: shot('15-trade-full'), fullPage: true });
    await measure(page, 'owner table, trade list');
  });

  test('visitor: gift list and trade list by share link', async ({ request, browser }) => {
    test.setTimeout(120000);
    const gift = await seed(request, 'Birthday list', { visibility: 'link', isGift: true, sharePrices: true });
    const trade = await seed(request, 'Up for trade', { type: 'trade', visibility: 'link', sharePrices: true });
    const context = await browser.newContext({ viewport: PHONE });
    await context.route(/google\.com\/recaptcha\/|gstatic\.com\/recaptcha\//, (route) =>
      route.fulfill({ status: 200, contentType: 'application/javascript', body: RECAPTCHA_STUB }),
    );
    const page = await context.newPage();
    await page.goto(`${WEB}/lists/shared/${gift.shareToken}`);
    await page.getByTestId('list-entry-row').nth(4).waitFor();
    const counterspell = page.getByTestId('list-entry-table').locator(`[data-card-id="${TEST_CARDS.counterspell}"]`);
    await counterspell.getByTestId('list-entry-mark-bought').click();
    await page.waitForTimeout(400);
    await page.screenshot({ path: shot('16-visitor-mark-dialog') });
    await page.getByTestId('mark-bought-save').click();
    await page.getByTestId('list-entry-table-bought').waitFor();
    await page.waitForLoadState('networkidle');
    await page.screenshot({ path: shot('17-visitor-gift-top') });
    await page.screenshot({ path: shot('18-visitor-gift-full'), fullPage: true });
    await measure(page, 'visitor gift list');
    await page.getByTestId('list-entry-detail').first().click();
    await page.waitForTimeout(300);
    await page.screenshot({ path: shot('19-visitor-detail') });
    await page.keyboard.press('Escape');
    await page.getByTestId('list-view-grid').click();
    await page.getByTestId('list-entry-tile').first().waitFor();
    await page.waitForLoadState('networkidle');
    await page.screenshot({ path: shot('21-visitor-grid-one'), fullPage: true });
    await measure(page, 'visitor grid, one across');
    await twoAcross(page);
    await page.reload();
    await page.getByTestId('list-entry-tile').nth(1).waitFor();
    await page.waitForLoadState('networkidle');
    await page.screenshot({ path: shot('22-visitor-grid-two'), fullPage: true });
    await measure(page, 'visitor grid, two across');
    await page.getByTestId('list-view-table').click();

    await page.goto(`${WEB}/lists/shared/${trade.shareToken}`);
    await page.getByTestId('list-entry-row').nth(4).waitFor();
    await page.waitForLoadState('networkidle');
    await page.screenshot({ path: shot('20-visitor-trade-full'), fullPage: true });
    await measure(page, 'visitor trade list');
    await context.close();
  });
});
