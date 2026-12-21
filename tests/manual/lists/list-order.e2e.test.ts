import { test } from '@playwright/test';
import path from 'path';
import { authenticateAsLocalTestUser, getLocalTestJwt } from '../../utils/auth';
import { TEST_CARDS, addTestCard, createTestList, deleteTestLists, setTestCard } from '../../utils/lists';

// Priorities and "My order" on a list: the tags, the drag handles, a row in mid-drag, the row
// menu's moves, the phone layout, the grid and what a visitor sees.
const SHOTS_DIR = path.join(process.cwd(), 'test-results', 'manual-screenshots');
const shot = (name: string) => path.join(SHOTS_DIR, `${name}.png`);
const MARKER = 'order manual ';
const WEB = 'http://local.mtgcb.com:3000';
const CARDS = [
  TEST_CARDS.serraAngel,
  TEST_CARDS.lightningBolt,
  TEST_CARDS.counterspell,
  TEST_CARDS.swordsToPlowshares,
  TEST_CARDS.birdsOfParadise,
];

test.describe('User story: I put the cards on a list in my own order and mark what I want most', () => {
  test.beforeEach(async ({ context }) => {
    test.skip(!getLocalTestJwt(), 'E2E_TEST_JWT_1337 not set');
    await authenticateAsLocalTestUser(context);
  });
  test.afterAll(async ({ request }) => {
    if (getLocalTestJwt()) await deleteTestLists(request, MARKER);
  });

  test('priorities, drag and drop, menu moves', async ({ page, request, browser }) => {
    const reactErrors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') reactErrors.push(msg.text().slice(0, 200));
    });
    const list = await createTestList(request, `${MARKER}Wants`, { visibility: 'link' });
    for (const cardId of CARDS) await addTestCard(request, list.id, cardId, { quantityReg: 1 });
    await setTestCard(request, list.id, CARDS[3], { priority: 'high', note: 'The one I want most' });
    await setTestCard(request, list.id, CARDS[1], { priority: 'medium' });
    await setTestCard(request, list.id, CARDS[4], { priority: 'low' });

    await page.setViewportSize({ width: 1280, height: 1100 });
    await page.goto(`/lists/${list.id}`);
    await page.getByTestId('list-entry-row').nth(4).waitFor();
    await page.screenshot({ path: shot('order-01-priority-tags'), fullPage: true });

    await page.getByTestId('list-entry-priority-button').first().click();
    await page.getByTestId('list-priority-menu').waitFor();
    await page.waitForTimeout(300);
    await page.screenshot({ path: shot('order-02-priority-menu') });
    await page.keyboard.press('Escape');

    await page.getByTestId('list-sort').click();
    await page.getByTestId('list-sort-manual').waitFor();
    await page.waitForTimeout(300);
    await page.screenshot({ path: shot('order-03-sort-choices') });
    await page.getByTestId('list-sort-manual').click();
    await page.getByTestId('list-entry-drag').nth(4).waitFor();
    await page.waitForTimeout(500);
    await page.screenshot({ path: shot('order-04-my-order'), fullPage: true });

    // Mid-drag: the last row carried up to the second place.
    const handle = (await page.getByTestId('list-entry-drag').nth(4).boundingBox())!;
    const target = (await page.getByTestId('list-entry-row').nth(1).boundingBox())!;
    await page.mouse.move(handle.x + 10, handle.y + 10);
    await page.mouse.down();
    await page.mouse.move(handle.x + 10, handle.y - 10, { steps: 3 });
    await page.mouse.move(handle.x + 10, target.y + target.height / 2 - 6, { steps: 15 });
    await page.waitForTimeout(400);
    await page.screenshot({ path: shot('order-05-mid-drag'), fullPage: true });
    await page.mouse.up();
    await page.waitForTimeout(800);
    await page.screenshot({ path: shot('order-06-after-drop'), fullPage: true });

    await page.getByTestId('list-entry-menu').nth(0).click();
    await page.getByTestId('entry-menu-move-down').waitFor();
    await page.waitForTimeout(300);
    await page.screenshot({ path: shot('order-07-row-menu') });
    await page.keyboard.press('Escape');

    await page.getByTestId('list-view-grid').click();
    await page.getByTestId('list-entry-tile').first().waitFor();
    await page.waitForTimeout(800);
    await page.screenshot({ path: shot('order-08-grid'), fullPage: true });
    await page.getByTestId('list-view-table').click();

    await page.setViewportSize({ width: 390, height: 844 });
    await page.getByTestId('list-entry-drag').first().waitFor();
    await page.waitForTimeout(500);
    await page.screenshot({ path: shot('order-09-phone-my-order'), fullPage: true });

    const visitor = await browser.newContext({ viewport: { width: 1280, height: 1000 } });
    const visitorPage = await visitor.newPage();
    await visitorPage.goto(`${WEB}/lists/shared/${list.shareToken}`);
    await visitorPage.getByTestId('list-entry-row').nth(4).waitFor();
    await visitorPage.screenshot({ path: shot('order-10-visitor'), fullPage: true });
    await visitor.close();

    console.log(JSON.stringify({ label: 'order-flow', reactErrors }));
  });
});
