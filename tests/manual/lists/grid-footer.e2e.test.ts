import { test } from '@playwright/test';
import path from 'path';
import { authenticateAsLocalTestUser, getLocalTestJwt } from '../../utils/auth';
import { TEST_CARDS, addTestCard, createTestList, deleteTestLists, setTestCard } from '../../utils/lists';

const SHOTS_DIR = path.join(process.cwd(), 'test-results', 'manual-screenshots');
const shot = (name: string) => path.join(SHOTS_DIR, `${name}.png`);
const MARKER = 'E2E grid-footer ';

test.describe('User story: I change a card on my list from the grid', () => {
  test.beforeEach(async ({ context }) => {
    test.skip(!getLocalTestJwt(), 'E2E_TEST_JWT_1337 not set');
    await authenticateAsLocalTestUser(context);
  });

  test.afterAll(async ({ request }) => {
    await deleteTestLists(request, MARKER);
  });

  const fill = async (request: any, listId: number) => {
    await addTestCard(request, listId, TEST_CARDS.serraAngel, { quantityReg: 1, note: 'For the cube' });
    await addTestCard(request, listId, TEST_CARDS.lightningBolt, { quantityReg: 4 });
    await addTestCard(request, listId, TEST_CARDS.counterspell, { quantityReg: 1 });
    await setTestCard(request, listId, TEST_CARDS.counterspell, { quantityFoil: 1, allowAnyFinish: true });
    await addTestCard(request, listId, TEST_CARDS.solRing, { quantityReg: 1, printing: 'any' });
    await addTestCard(request, listId, TEST_CARDS.birdsOfParadise, { quantityReg: 3 });
    await setTestCard(request, listId, TEST_CARDS.birdsOfParadise, { priority: 'high' });
  };

  const openGrid = async (page: any, listId: number) => {
    await page.goto(`/lists/${listId}`);
    await page.getByTestId('list-view-grid').click();
    await page.getByTestId('list-entry-tile').first().waitFor();
    await page.waitForTimeout(1500);
  };

  test('the tile label button on each kind of list, desktop and phone', async ({ page, request }) => {
    test.setTimeout(120000);
    const checked = await createTestList(request, `${MARKER}Checked wishlist`, { tracking: 'ticks' });
    await fill(request, checked.id);
    await setTestCard(request, checked.id, TEST_CARDS.serraAngel, { doneReg: 1 });
    await setTestCard(request, checked.id, TEST_CARDS.lightningBolt, { doneReg: 2 });
    const collection = await createTestList(request, `${MARKER}Collection wishlist`, { tracking: 'collection' });
    await fill(request, collection.id);
    const plain = await createTestList(request, `${MARKER}Plain`, { type: 'plain' });
    await fill(request, plain.id);

    await page.setViewportSize({ width: 1440, height: 1000 });
    await openGrid(page, checked.id);
    await page.screenshot({ path: shot('gridfoot-01-checked'), fullPage: true });
    await page.locator(`[data-card-id="${TEST_CARDS.counterspell}"]`).getByTestId('list-entry-quantity').click();
    await page.getByTestId('list-quantity-popover').waitFor();
    await page.waitForTimeout(400);
    await page.screenshot({ path: shot('gridfoot-02-checked-quantity-open') });
    await page.keyboard.press('Escape');

    await openGrid(page, collection.id);
    await page.screenshot({ path: shot('gridfoot-03-collection'), fullPage: true });
    await page.locator(`[data-card-id="${TEST_CARDS.counterspell}"]`).getByTestId('list-entry-quantity').click();
    await page.getByTestId('list-quantity-popover').waitFor();
    await page.waitForTimeout(400);
    await page.screenshot({ path: shot('gridfoot-03b-collection-panel') });
    await page.keyboard.press('Escape');
    await page.getByTestId('list-view-table').click();
    await page.getByTestId('list-entry-row').first().waitFor();
    await page.screenshot({ path: shot('gridfoot-03c-collection-table') });
    await page.locator(`[data-card-id="${TEST_CARDS.counterspell}"]`).getByTestId('list-entry-quantity').click();
    await page.getByTestId('list-quantity-popover').waitFor();
    await page.waitForTimeout(400);
    await page.screenshot({ path: shot('gridfoot-03d-collection-table-panel') });
    const sizes = await page.evaluate(() => {
      const box = (selector: string) =>
        Array.from(document.querySelectorAll(selector)).map((node) => {
          const r = node.getBoundingClientRect();
          return { x: Math.round(r.left), w: Math.round(r.width), h: Math.round(r.height) };
        });
      return {
        list: box('[data-testid="list-quantity-half"] input[type="number"]').map((_, i) => i),
        listButtons: box('[data-testid="list-quantity-half"] button'),
        ownedButtons: box('[data-testid="list-owned-popover"] button'),
      };
    });
    console.log(JSON.stringify({ label: 'panel-sizes', ...sizes }));
    await page.keyboard.press('Escape');
    await page.getByTestId('list-view-grid').click();
    await openGrid(page, plain.id);
    await page.screenshot({ path: shot('gridfoot-04-plain'), fullPage: true });

    await page.setViewportSize({ width: 390, height: 844 });
    await openGrid(page, collection.id);
    await page.getByTestId('list-entry-tile').first().scrollIntoViewIfNeeded();
    await page.screenshot({ path: shot('gridfoot-05-collection-phone') });
    await page.getByTestId('list-entry-quantity').first().click();
    await page.getByTestId('list-quantity-popover').waitFor();
    await page.waitForTimeout(400);
    await page.screenshot({ path: shot('gridfoot-06-collection-phone-panel') });
    await page.keyboard.press('Escape');
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    console.log(JSON.stringify({ label: 'grid-footer', phoneOverflow: overflow }));
  });
});
