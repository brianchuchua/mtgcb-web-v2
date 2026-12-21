import { expect, test } from '@playwright/test';
import path from 'path';
import { authenticateAsLocalTestUser, getLocalTestJwt } from '../../utils/auth';
import { TEST_CARDS, addTestCard, createTestList, deleteTestLists } from '../../utils/lists';

// Pictures of a list's Sort and Order boxes, on a wide screen and a phone, and of the "Added"
// line a row has while the list is sorted by date. The cards are Revised Edition cards that
// every local database has. The dates are whenever this ran.
const MARKER = 'sort shots ';
const SHOTS_DIR = path.join(process.cwd(), 'test-results', 'manual-screenshots');
const shot = (name: string) => path.join(SHOTS_DIR, `${name}.png`);
const SETTLE = 700;

test.describe('User story: I sort a list by a field and a direction', () => {
  test.beforeEach(async ({ context, request }) => {
    test.skip(!getLocalTestJwt(), 'E2E_TEST_JWT_1337 not set');
    await authenticateAsLocalTestUser(context);
    await deleteTestLists(request, MARKER);
  });

  test.afterEach(async ({ request }) => {
    if (getLocalTestJwt()) await deleteTestLists(request, MARKER);
  });

  test('sort and order boxes, wide and phone', async ({ page, request }) => {
    const reactErrors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() !== 'error') return;
      const text = msg.text();
      if (/Rendered (more|fewer) hooks|Rules of Hooks|hook order|Hydration|validateDOMNesting|unique "key" prop/.test(text)) {
        reactErrors.push(text);
      }
    });

    const list = await createTestList(request, `${MARKER}Nineties rebuy`, { tracking: 'collection' });
    for (const cardId of [TEST_CARDS.swordsToPlowshares, TEST_CARDS.birdsOfParadise, TEST_CARDS.shivanDragon]) {
      await addTestCard(request, list.id, cardId, { quantityReg: 1 });
    }

    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto(`/lists/${list.id}`);
    await expect(page.getByTestId('list-entry-row')).toHaveCount(3);
    await page.waitForTimeout(SETTLE);
    await page.screenshot({ path: shot('lists-sort-01-wide-by-name') });

    await page.getByTestId('list-sort').click();
    await page.waitForTimeout(SETTLE);
    await page.screenshot({ path: shot('lists-sort-02-wide-sort-menu') });
    await page.getByTestId('list-sort-added').click();
    await expect(page.getByTestId('list-entry-added')).toHaveCount(3);
    await page.waitForTimeout(SETTLE);
    await page.screenshot({ path: shot('lists-sort-03-wide-by-date') });

    await page.getByTestId('list-sort').click();
    await page.getByTestId('list-sort-manual').click();
    await page.waitForTimeout(SETTLE);
    await page.screenshot({ path: shot('lists-sort-04-wide-my-order') });

    await page.getByTestId('list-sort').click();
    await page.getByTestId('list-sort-added').click();
    await page.setViewportSize({ width: 390, height: 844 });
    await expect(page.getByTestId('list-entry-added')).toHaveCount(3);
    await page.waitForTimeout(SETTLE);
    await page.getByTestId('list-sort').scrollIntoViewIfNeeded();
    const toolbar = await page.getByTestId('list-sort').evaluate((node) => {
      const sort = node.getBoundingClientRect();
      const order = document.querySelector('[data-testid="list-sort-order"]')!.getBoundingClientRect();
      return { sortWidth: Math.round(sort.width), orderWidth: Math.round(order.width), sameLine: Math.abs(sort.top - order.top) < 4 };
    });
    await page.screenshot({ path: shot('lists-sort-05-phone-by-date') });

    console.log(
      JSON.stringify({
        label: 'sort-order',
        toolbar,
        pageWiderThanScreen: await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth),
        reactErrors,
      }),
    );
  });
});
