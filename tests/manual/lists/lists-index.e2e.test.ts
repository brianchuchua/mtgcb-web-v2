import { expect, test } from '@playwright/test';
import path from 'path';
import { authenticateAsLocalTestUser, getLocalTestJwt } from '../../utils/auth';
import { TEST_CARDS, addTestCard, createTestList, deleteTestLists } from '../../utils/lists';

// Pictures of the lists page with enough lists for its find box, kind filter and paging, wide
// and on a phone. Local user 1337's other lists show too, so the counts depend on the database.
const MARKER = 'index shots ';
const SHOTS_DIR = path.join(process.cwd(), 'test-results', 'manual-screenshots');
const shot = (name: string) => path.join(SHOTS_DIR, `${name}.png`);
const SETTLE = 700;

test.describe('User story: I look through my lists', () => {
  test.beforeEach(async ({ context, request }) => {
    test.skip(!getLocalTestJwt(), 'E2E_TEST_JWT_1337 not set');
    await authenticateAsLocalTestUser(context);
    await deleteTestLists(request, MARKER);
  });

  test.afterEach(async ({ request }) => {
    if (getLocalTestJwt()) await deleteTestLists(request, MARKER);
  });

  test('toolbar, paging and card buttons, wide and phone', async ({ page, request }) => {
    const reactErrors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() !== 'error') return;
      const text = msg.text();
      if (/Rendered (more|fewer) hooks|Rules of Hooks|hook order|Hydration|validateDOMNesting|unique "key" prop/.test(text)) {
        reactErrors.push(text);
      }
    });

    const kinds = ['wishlist', 'trade', 'plain'] as const;
    for (let index = 0; index < 14; index += 1) {
      const list = await createTestList(request, `${MARKER}${['Modern wants', 'Trade binder', 'Cube ideas'][index % 3]} ${index + 1}`, {
        type: kinds[index % 3],
        ...(index === 0 ? { tracking: 'collection', note: 'Cards for the Modern deck.' } : {}),
      });
      if (index < 4) await addTestCard(request, list.id, TEST_CARDS.lightningBolt, { quantityReg: index + 1 });
    }

    await page.addInitScript(() => window.localStorage.setItem('mtgcb-lists-index', JSON.stringify({ pageSize: 9 })));
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/lists');
    await expect(page.getByTestId('list-card').first()).toBeVisible();
    await page.waitForTimeout(SETTLE);
    await page.screenshot({ path: shot('lists-index-01-wide') });

    await page.getByTestId('lists-find').fill('no such list');
    await expect(page.getByTestId('lists-none-found')).toBeVisible();
    await page.screenshot({ path: shot('lists-index-02-none-found') });
    await page.getByTestId('lists-find-clear').click();

    await page.getByTestId('list-card-delete').first().click();
    await expect(page.getByTestId('delete-list-dialog')).toBeVisible();
    await page.waitForTimeout(SETTLE);
    await page.screenshot({ path: shot('lists-index-03-delete') });
    await page.getByTestId('delete-list-dialog').getByRole('button', { name: 'Cancel' }).click();

    await page.setViewportSize({ width: 390, height: 844 });
    await expect(page.getByTestId('list-card').first()).toBeVisible();
    await page.waitForTimeout(SETTLE);
    await page.screenshot({ path: shot('lists-index-04-phone') });

    console.log(
      JSON.stringify({
        label: 'lists-index',
        cards: await page.getByTestId('list-card').count(),
        pageWiderThanScreen: await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth),
        reactErrors,
      }),
    );
  });
});
