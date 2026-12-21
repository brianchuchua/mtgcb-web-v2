import { test } from '@playwright/test';
import path from 'path';
import { authenticateAsLocalTestUser, getLocalTestJwt } from '../../utils/auth';
import { TEST_CARDS, addTestCard, createTestList, deleteTestLists, setTestCard } from '../../utils/lists';

// User story: a collector fills a wishlist, opens every dialog on it, and a visitor opens its link.
// Taken for a UX review, so every dialog is given time to finish fading in before the screenshot.
// Screenshots go to test-results/manual-screenshots/lists-ux-*.png. The lists are made for local
// user 1337 and deleted afterwards.

const SHOTS_DIR = path.join(process.cwd(), 'test-results', 'manual-screenshots');
const shot = (name: string) => path.join(SHOTS_DIR, `lists-ux-${name}.png`);
const MARKER = 'ux ';
const SETTLE = 700;

test.describe('User story: a wishlist from empty to shared', () => {
  test.beforeEach(async ({ context, request }) => {
    test.skip(!getLocalTestJwt(), 'E2E_TEST_JWT_1337 not set');
    await authenticateAsLocalTestUser(context);
    await deleteTestLists(request, MARKER);
  });

  test.afterEach(async ({ request }) => {
    if (getLocalTestJwt()) await deleteTestLists(request, MARKER);
  });

  test('happy path: every dialog on a wishlist, then the visitor view', async ({ page, request, browser }) => {
    test.setTimeout(180000);
    const errors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') errors.push(msg.text().slice(0, 300));
    });

    const wishlist = await createTestList(request, `${MARKER}Nineties rebuy`, {
      note: 'Cards I had as a kid and lost in the flood.',
      visibility: 'link',
      isGift: true,
    });
    await addTestCard(request, wishlist.id, TEST_CARDS.serraAngel, { quantityReg: 1 });
    await addTestCard(request, wishlist.id, TEST_CARDS.lightningBolt, { quantityReg: 4, note: 'The Revised one' });
    await addTestCard(request, wishlist.id, TEST_CARDS.counterspell, { quantityReg: 2 });
    await addTestCard(request, wishlist.id, TEST_CARDS.solRing, { quantityReg: 1, printing: 'any' });
    await addTestCard(request, wishlist.id, TEST_CARDS.birdsOfParadise, { quantityReg: 1 });
    await addTestCard(request, wishlist.id, TEST_CARDS.swordsToPlowshares, { quantityReg: 1 });
    await setTestCard(request, wishlist.id, TEST_CARDS.lightningBolt, { doneReg: 2 });
    await setTestCard(request, wishlist.id, TEST_CARDS.birdsOfParadise, { doneReg: 1 });
    const empty = await createTestList(request, `${MARKER}Commander upgrades`);

    await page.setViewportSize({ width: 1440, height: 1000 });

    await page.goto(`/lists/${empty.id}`);
    await page.getByTestId('owner-list').waitFor();
    await page.waitForLoadState('networkidle');
    await page.getByRole('link', { name: /add cards/i }).click();
    await page.waitForURL(/\/browse/);
    await page.waitForLoadState('networkidle');
    await page.waitForTimeout(1500);
    await page.screenshot({ path: shot('01-add-cards-lands-on-browse') });
    console.log(JSON.stringify({ label: 'ux-add-cards', url: page.url() }));

    await page.goto(`/lists/${wishlist.id}`);
    await page.getByTestId('list-entry-row').first().waitFor();
    await page.waitForLoadState('networkidle');
    await page.screenshot({ path: shot('02-wishlist') });

    await page.getByTestId('list-entry-menu').first().click();
    await page.getByTestId('entry-menu-note').waitFor();
    await page.waitForTimeout(SETTLE);
    await page.screenshot({ path: shot('03-row-menu') });
    await page.getByTestId('entry-menu-quantity').click();
    await page.getByTestId('entry-quantity-dialog').waitFor();
    await page.waitForTimeout(SETTLE);
    await page.screenshot({ path: shot('04-quantity-and-printing') });
    await page.keyboard.press('Escape');
    await page.waitForTimeout(SETTLE);

    await page.getByTestId('list-settings-button').click();
    await page.getByTestId('list-settings-dialog').waitFor();
    await page.waitForTimeout(SETTLE);
    await page.screenshot({ path: shot('05-settings') });
    await page.keyboard.press('Escape');
    await page.waitForTimeout(SETTLE);

    await page.getByTestId('list-share-button').click();
    await page.getByTestId('share-list-dialog').waitFor();
    await page.waitForTimeout(SETTLE);
    await page.screenshot({ path: shot('06-share') });
    await page.keyboard.press('Escape');
    await page.waitForTimeout(SETTLE);

    await page.getByTestId('list-buy-button').click();
    await page.getByTestId('buy-list-dialog').waitFor();
    await page.waitForTimeout(SETTLE);
    await page.screenshot({ path: shot('07-buy') });
    await page.keyboard.press('Escape');

    const visitorContext = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
    const visitor = await visitorContext.newPage();
    await visitor.goto(`http://local.mtgcb.com:3000/lists/shared/${wishlist.shareToken}`);
    await visitor.getByTestId('visitor-list').waitFor();
    await visitor.waitForLoadState('networkidle');
    await visitor.waitForTimeout(SETTLE);
    await visitor.screenshot({ path: shot('08-visitor-gift-list') });
    await visitor.setViewportSize({ width: 390, height: 844 });
    await visitor.waitForTimeout(SETTLE);
    await visitor.screenshot({ path: shot('09-visitor-gift-list-phone'), fullPage: true });
    await visitorContext.close();

    console.log(JSON.stringify({ label: 'lists-ux', errors }));
  });
});
