import { Browser, test } from '@playwright/test';
import path from 'path';
import { authenticateAsLocalTestUser, getLocalTestJwt } from '../../utils/auth';
import { TEST_CARDS, addTestCard, createTestList, deleteTestLists } from '../../utils/lists';

// Only the visitor who marked a gift as bought is offered Undo; the owner can clear a mark.
const SHOTS_DIR = path.join(process.cwd(), 'test-results', 'manual-screenshots');
const shot = (name: string) => path.join(SHOTS_DIR, `${name}.png`);
const MARKER = 'E2E Gift undo manual ';
const WEB = 'http://local.mtgcb.com:3000';
const RECAPTCHA_STUB = `window.grecaptcha = { ready: (cb) => cb(), execute: () => Promise.resolve('e2e-token') };`;

async function newVisitor(browser: Browser) {
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  await context.route(/google\.com\/recaptcha\/|gstatic\.com\/recaptcha\//, (route) =>
    route.fulfill({ status: 200, contentType: 'application/javascript', body: RECAPTCHA_STUB }),
  );
  return { context, page: await context.newPage() };
}

test.describe('User story: a gift mark can only be undone by whoever made it', () => {
  test.beforeEach(async ({ context }) => {
    test.skip(!getLocalTestJwt(), 'E2E_TEST_JWT_1337 not set');
    await authenticateAsLocalTestUser(context);
  });
  test.afterAll(async ({ request }) => {
    if (getLocalTestJwt()) await deleteTestLists(request, MARKER);
  });

  test('two visitors and the owner', async ({ page, request, browser }) => {
    const list = await createTestList(request, `${MARKER}Birthday`, { isGift: true, giftSurprise: false });
    await addTestCard(request, list.id, TEST_CARDS.serraAngel, { quantityReg: 1 });
    await addTestCard(request, list.id, TEST_CARDS.counterspell, { quantityReg: 2 });
    const url = `${WEB}/lists/shared/${list.shareToken}`;

    const first = await newVisitor(browser);
    await first.page.goto(url);
    await first.page.locator(`[data-card-id="${TEST_CARDS.serraAngel}"]`).getByTestId('list-entry-mark-bought').click();
    await first.page.locator(`[data-card-id="${TEST_CARDS.counterspell}"]`).getByTestId('list-entry-mark-bought').click();
    // Two are wanted, so it asks how many. One.
    await first.page.getByTestId('mark-bought-save').click();
    await first.page.getByTestId('list-entry-table-bought').waitFor();
    await first.page.locator(`[data-card-id="${TEST_CARDS.counterspell}"]`).getByTestId('list-entry-unbought').waitFor();
    await first.page.screenshot({ path: shot('gift-undo-01-marker'), fullPage: true });

    const second = await newVisitor(browser);
    await second.page.goto(url);
    await second.page.getByTestId('list-entry-table-bought').waitFor();
    await second.page.screenshot({ path: shot('gift-undo-02-someone-else'), fullPage: true });
    await second.page.setViewportSize({ width: 390, height: 800 });
    await second.page.screenshot({ path: shot('gift-undo-03-someone-else-phone'), fullPage: true });
    console.log(JSON.stringify({ label: 'undo-buttons', first: await first.page.getByTestId('list-entry-unbought').count(), second: await second.page.getByTestId('list-entry-unbought').count() }));

    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto(`/lists/${list.id}`);
    const angel = page.locator(`[data-testid="list-entry-row"][data-card-id="${TEST_CARDS.serraAngel}"]`);
    // The larger picture on hover, over the name and over the thumbnail.
    await angel.getByTestId('list-entry-name').hover();
    await page.locator('#card-preview-container img').first().waitFor();
    await page.waitForTimeout(600);
    await page.screenshot({ path: shot('gift-undo-04a-hover-name') });
    await page.getByTestId('list-entry-image').first().hover();
    await page.waitForTimeout(600);
    await page.screenshot({ path: shot('gift-undo-04b-hover-image') });
    await page.getByTestId('list-name').hover();
    await angel.getByTestId('list-entry-menu').click();
    await page.getByTestId('entry-menu-clear-bought').waitFor();
    await page.screenshot({ path: shot('gift-undo-04-owner-menu') });
    await page.getByTestId('entry-menu-clear-bought').click();
    await page.getByTestId('entry-clear-bought-dialog').waitFor();
    await page.getByTestId('list-entry-row-menu').waitFor({ state: 'hidden' });
    await page.waitForTimeout(400);
    await page.screenshot({ path: shot('gift-undo-05-owner-confirm') });
    await first.context.close();
    await second.context.close();
  });
});
