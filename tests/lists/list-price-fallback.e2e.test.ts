import { expect, test } from '@playwright/test';
import { authenticateAsLocalTestUser, getLocalTestJwt } from '../utils/auth';
import { TEST_CARDS, addTestCard, createTestList, deleteTestLists, getTestList } from '../utils/lists';

// A price that is not the type chosen has an info button saying so, in the table and on a tile.
// Runs as local user 1337 against the real local API. Which cards lack a market price changes
// with the price data, so the page is handed the list with one card's price marked as the low
// price. The API's own answer is checked first.
const MARKER = 'pricefallback ';

test.describe('A price of another type says so', () => {
  test.use({ viewport: { width: 1280, height: 900 } });

  test.beforeEach(async ({ context }) => {
    test.skip(!getLocalTestJwt(), 'E2E_TEST_JWT_1337 not set');
    await authenticateAsLocalTestUser(context);
  });

  test.afterAll(async ({ request }) => {
    if (getLocalTestJwt()) await deleteTestLists(request, MARKER);
  });

  test('the table and the grid have an info button on that card only', async ({ page, request }) => {
    const list = await createTestList(request, `${MARKER}List`, { type: 'plain' });
    await addTestCard(request, list.id, TEST_CARDS.serraAngel, { quantityReg: 1 });
    await addTestCard(request, list.id, TEST_CARDS.counterspell, { quantityReg: 1 });

    // The API names the type each regular price came from.
    for (const entry of (await getTestList(request, list.id)).entries) {
      if (entry.priceReg) expect(['market', 'low', 'average', 'high']).toContain(entry.priceRegType);
    }

    await page.route(new RegExp(`:5000/lists/${list.id}(\\?|$)`), async (route) => {
      if (route.request().method() !== 'GET') return route.continue();
      const response = await route.fetch();
      const body = await response.json();
      for (const entry of body.data.entries) {
        entry.priceReg = entry.priceReg || 1.5;
        entry.priceRegType = entry.cardId === TEST_CARDS.serraAngel ? 'low' : 'market';
      }
      body.data.priceType = 'market';
      await route.fulfill({ response, json: body });
    });

    await page.goto(`/lists/${list.id}`);
    const row = (cardId: number) => page.locator(`[data-testid="list-entry-row"][data-card-id="${cardId}"]`);
    await expect(row(TEST_CARDS.serraAngel)).toBeVisible({ timeout: 20000 });
    const info = row(TEST_CARDS.serraAngel).getByTestId('list-entry-each').getByTestId('list-entry-price-info');
    await expect(info).toBeVisible();
    await expect(row(TEST_CARDS.counterspell).getByTestId('list-entry-price-info')).toHaveCount(0);
    await info.click();
    await expect(page.getByTestId('list-entry-price-info-text')).toContainText(
      'Market price is not available. Showing low price instead.',
    );
    await page.keyboard.press('Escape');

    // The tile uses the card tile's own info button and words.
    await page.getByTestId('list-view-grid').click();
    const tile = (cardId: number) => page.locator(`[data-testid="list-entry-tile"][data-card-id="${cardId}"]`);
    await expect(tile(TEST_CARDS.serraAngel)).toBeVisible();
    await expect(tile(TEST_CARDS.serraAngel).getByTestId('InfoOutlinedIcon')).toBeVisible();
    await expect(tile(TEST_CARDS.counterspell).getByTestId('InfoOutlinedIcon')).toHaveCount(0);
    await tile(TEST_CARDS.serraAngel).getByTestId('InfoOutlinedIcon').click();
    await expect(page.getByText('Market price is not available. Showing low price instead.')).toBeVisible();
    await page.keyboard.press('Escape');

    // On paper that price has an asterisk and the small print says why.
    await page.evaluate(() => {
      window.print = () => {};
    });
    await page.getByTestId('list-print-button').click();
    await page.getByTestId('print-list-confirm').click();
    await page.emulateMedia({ media: 'print' });
    const printRow = (name: string) => page.getByTestId('print-row').filter({ hasText: name });
    await expect(printRow('Serra Angel').getByTestId('print-price')).toHaveText(/^\$[\d.,]+\*$/);
    await expect(printRow('Counterspell').getByTestId('print-price')).toHaveText(/^\$[\d.,]+$/);
    await expect(page.getByTestId('print-footnote')).toHaveText(
      '* No market price. Another price type is shown. Prices are estimates from TCGPlayer on the day this was printed. No guarantee is made for any price or total.',
    );
  });
});
