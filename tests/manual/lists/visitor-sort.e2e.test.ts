import { test } from '@playwright/test';
import path from 'path';
import { authenticateAsLocalTestUser, getLocalTestJwt } from '../../utils/auth';
import { TEST_CARDS, addTestCard, createTestList, deleteTestLists, getTestList, setTestCard } from '../../utils/lists';

// The sort dropdown a visitor gets on a gift list's shared link, on a desktop and on a phone.
const SHOTS_DIR = path.join(process.cwd(), 'test-results', 'manual-screenshots');
const shot = (name: string) => path.join(SHOTS_DIR, `${name}.png`);
const MARKER = 'visitor sort manual ';
const WEB = 'http://local.mtgcb.com:3000';

test.describe('User story: I open a gift list someone sent me and put it in the order I want', () => {
  test.beforeEach(async ({ context }) => {
    test.skip(!getLocalTestJwt(), 'E2E_TEST_JWT_1337 not set');
    await authenticateAsLocalTestUser(context);
  });
  test.afterAll(async ({ request }) => {
    if (getLocalTestJwt()) await deleteTestLists(request, MARKER);
  });

  test('sort dropdown on the shared link', async ({ request, browser }) => {
    const list = await createTestList(request, `${MARKER}Birthday`, { visibility: 'link', isGift: true, sharePrices: true });
    for (const cardId of [TEST_CARDS.serraAngel, TEST_CARDS.lightningBolt, TEST_CARDS.counterspell, TEST_CARDS.birdsOfParadise]) {
      await addTestCard(request, list.id, cardId, { quantityReg: 1 });
    }
    await setTestCard(request, list.id, TEST_CARDS.counterspell, { priority: 'high' });
    const { shareToken } = await getTestList(request, list.id);

    const visitor = await browser.newContext({ viewport: { width: 1280, height: 950 } });
    const page = await visitor.newPage();
    const errors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') errors.push(msg.text().slice(0, 200));
    });
    await page.goto(`${WEB}/lists/shared/${shareToken}`);
    await page.getByTestId('list-entry-row').nth(3).waitFor();
    await page.screenshot({ path: shot('visitor-sort-01-default') });
    await page.getByTestId('list-sort').click();
    await page.getByTestId('list-sort-name').waitFor();
    await page.waitForTimeout(300);
    await page.screenshot({ path: shot('visitor-sort-02-choices') });
    await page.getByTestId('list-sort-price').click();
    await page.waitForTimeout(800);
    await page.screenshot({ path: shot('visitor-sort-03-price') });
    await page.setViewportSize({ width: 390, height: 844 });
    await page.waitForTimeout(500);
    await page.screenshot({ path: shot('visitor-sort-04-phone'), fullPage: true });
    await visitor.close();
    console.log(JSON.stringify({ label: 'visitor-sort', errors }));
  });
});
