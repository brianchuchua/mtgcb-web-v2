import { test } from '@playwright/test';
import path from 'path';
import { authenticateAsLocalTestUser, getLocalTestJwt } from '../../utils/auth';
import { TEST_CARDS, addTestCard, createTestList, deleteTestLists, setTestCard } from '../../utils/lists';

// Pictures of what was built from the two decks of 2026-12-18, to look at: the split gift row,
// the grid's status button, Create List's tracking question and a list's two empty states.
const MARKER = 'buildshots ';
const WEB = 'http://local.mtgcb.com:3000';
const SHOTS_DIR = path.join(process.cwd(), 'test-results', 'manual-screenshots');
const shot = (name: string) => path.join(SHOTS_DIR, `${name}.png`);

const RECAPTCHA_STUB = `
  window.grecaptcha = { ready: (callback) => callback(), execute: () => Promise.resolve('e2e-recaptcha-token'), render: () => 0 };
  window.___grecaptcha_cfg = { clients: {} };
`;

test.describe('User story: the builds from the triage decks', () => {
  test.beforeEach(async ({ context, request }) => {
    test.skip(!getLocalTestJwt(), 'E2E_TEST_JWT_1337 not set');
    await authenticateAsLocalTestUser(context);
    await deleteTestLists(request, MARKER);
  });
  test.afterEach(async ({ request }) => {
    if (getLocalTestJwt()) await deleteTestLists(request, MARKER);
  });

  test('gift split, as a visitor, wide and phone', async ({ request, browser }) => {
    const list = await createTestList(request, `${MARKER}Gift`, { visibility: 'link', isGift: true });
    await addTestCard(request, list.id, TEST_CARDS.serraAngel, { quantityReg: 3 });
    await addTestCard(request, list.id, TEST_CARDS.counterspell, { quantityReg: 2 });
    const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
    await context.route(/google\.com\/recaptcha\/|gstatic\.com\/recaptcha\//, (route) =>
      route.fulfill({ status: 200, contentType: 'application/javascript', body: RECAPTCHA_STUB }),
    );
    const page = await context.newPage();
    await page.goto(`${WEB}/lists/shared/${list.shareToken}`);
    await page.locator(`[data-card-id="${TEST_CARDS.serraAngel}"]`).getByTestId('list-entry-mark-bought').click();
    await page.getByTestId('mark-bought-dialog').getByRole('spinbutton').first().fill('2');
    await page.getByTestId('mark-bought-save').click();
    await page.getByTestId('list-entry-table-bought').waitFor();
    await page.waitForLoadState('networkidle');
    await page.screenshot({ path: shot('builds-01-gift-split') });
    await page.setViewportSize({ width: 390, height: 844 });
    await page.getByTestId('list-entry-table-bought').waitFor();
    await page.waitForTimeout(500);
    await page.screenshot({ path: shot('builds-02-gift-split-phone'), fullPage: true });
    console.log(JSON.stringify({ label: 'builds', step: 'gift', url: page.url().replace(/[0-9a-f]{64}/, '<token>') }));
    await context.close();
  });

  test('grid status, create list, empty states', async ({ page, request }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    const list = await createTestList(request, `${MARKER}By hand`, { tracking: 'ticks' });
    await addTestCard(request, list.id, TEST_CARDS.serraAngel, { quantityReg: 2 });
    await addTestCard(request, list.id, TEST_CARDS.counterspell, { quantityReg: 1 });
    await addTestCard(request, list.id, TEST_CARDS.solRing, { quantityReg: 1 });
    await setTestCard(request, list.id, TEST_CARDS.counterspell, { doneReg: 1, priority: 'high', note: 'For the cube' });
    await page.goto(`/lists/${list.id}`);
    await page.getByTestId('list-view-grid').click();
    await page.getByTestId('list-entry-tile-status').nth(2).waitFor();
    await page.waitForLoadState('networkidle');
    await page.getByTestId('list-entry-tile-status').first().scrollIntoViewIfNeeded();
    await page.mouse.wheel(0, 200);
    await page.waitForTimeout(400);
    await page.screenshot({ path: shot('builds-03-grid-status') });
    await page.getByTestId('list-view-table').click();

    const empty = await createTestList(request, `${MARKER}Empty`);
    await page.goto(`/lists/${empty.id}`);
    await page.getByTestId('list-empty').waitFor();
    await page.screenshot({ path: shot('builds-04-empty-list') });

    await page.goto('/lists');
    await page.getByTestId('create-list-button').click();
    await page.getByTestId('create-list-type-wishlist').click();
    await page.getByTestId('create-list-tracking-question').waitFor();
    await page.waitForTimeout(300);
    await page.screenshot({ path: shot('builds-05-create-wishlist') });
    console.log(JSON.stringify({ label: 'builds', step: 'owner', url: page.url() }));
  });
});
