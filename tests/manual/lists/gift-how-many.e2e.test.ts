import { Browser, test } from '@playwright/test';
import path from 'path';
import { authenticateAsLocalTestUser, getLocalTestJwt } from '../../utils/auth';
import { TEST_CARDS, addTestCard, createTestList, deleteTestLists } from '../../utils/lists';

// With more than one copy of a gift left, "Mark as bought" asks how many and in which finish.
// Screenshots: test-results/manual-screenshots/gift-how-many-*.png. Abolish (6362) is a local
// card that comes in both finishes.
const SHOTS_DIR = path.join(process.cwd(), 'test-results', 'manual-screenshots');
const shot = (name: string) => path.join(SHOTS_DIR, `${name}.png`);
const MARKER = 'E2E Gift how many manual ';
const WEB = 'http://local.mtgcb.com:3000';
const RECAPTCHA_STUB = `window.grecaptcha = { ready: (cb) => cb(), execute: () => Promise.resolve('e2e-token') };`;
const ABOLISH = 6362;

async function newVisitor(browser: Browser, viewport = { width: 1280, height: 800 }) {
  const context = await browser.newContext({ viewport });
  await context.route(/google\.com\/recaptcha\/|gstatic\.com\/recaptcha\//, (route) =>
    route.fulfill({ status: 200, contentType: 'application/javascript', body: RECAPTCHA_STUB }),
  );
  return { context, page: await context.newPage() };
}

test.describe('User story: I bought several copies of a gift and say so once', () => {
  test.beforeEach(async ({ context }) => {
    test.skip(!getLocalTestJwt(), 'E2E_TEST_JWT_1337 not set');
    await authenticateAsLocalTestUser(context);
  });
  test.afterAll(async ({ request }) => {
    if (getLocalTestJwt()) await deleteTestLists(request, MARKER);
  });

  test('one finish, both finishes, and a phone', async ({ request, browser }) => {
    const list = await createTestList(request, `${MARKER}Birthday`, { isGift: true });
    await addTestCard(request, list.id, TEST_CARDS.counterspell, { quantityReg: 4 });
    await addTestCard(request, list.id, ABOLISH, { quantityReg: 2, quantityFoil: 1 });
    const url = `${WEB}/lists/shared/${list.shareToken}`;
    const errors: string[] = [];

    const { context, page } = await newVisitor(browser);
    page.on('console', (msg) => {
      if (msg.type() === 'error' && /hook/i.test(msg.text())) errors.push(msg.text());
    });
    await page.goto(url);
    await page.locator(`[data-card-id="${TEST_CARDS.counterspell}"]`).getByTestId('list-entry-mark-bought').click();
    await page.getByTestId('mark-bought-save').waitFor();
    await page.waitForTimeout(300);
    await page.screenshot({ path: shot('gift-how-many-01-one-finish') });
    await page.getByTestId('mark-bought-regular').getByLabel('Increase quantity').click();
    await page.getByTestId('mark-bought-save').click();
    await page.locator(`[data-card-id="${TEST_CARDS.counterspell}"]`).getByTestId('list-entry-detail').waitFor();

    await page.locator(`[data-card-id="${ABOLISH}"]`).getByTestId('list-entry-mark-bought').click();
    await page.getByTestId('mark-bought-save').waitFor();
    await page.waitForTimeout(300);
    await page.screenshot({ path: shot('gift-how-many-02-both-finishes') });
    await page.getByRole('button', { name: 'Cancel' }).click();
    await page.waitForTimeout(300);
    await page.screenshot({ path: shot('gift-how-many-03-after'), fullPage: true });
    await context.close();

    const phone = await newVisitor(browser, { width: 390, height: 800 });
    await phone.page.goto(url);
    await phone.page.locator(`[data-card-id="${ABOLISH}"]`).getByTestId('list-entry-mark-bought').first().click();
    await phone.page.getByTestId('mark-bought-save').waitFor();
    await phone.page.waitForTimeout(300);
    await phone.page.screenshot({ path: shot('gift-how-many-04-phone') });
    await phone.context.close();

    console.log(JSON.stringify({ label: 'gift-how-many', errors }));
  });
});
