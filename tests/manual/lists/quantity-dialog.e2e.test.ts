import { test } from '@playwright/test';
import path from 'path';
import { authenticateAsLocalTestUser, getLocalTestJwt } from '../../utils/auth';
import { TEST_CARDS, addTestCard, createTestList, deleteTestLists } from '../../utils/lists';

// "Quantity and printing" beside the card's panel, to compare the two by eye: the list's amount
// under a blue edge and the collection's under a green one in both.
const MARKER = 'qtydialog ';
const SHOTS_DIR = path.join(process.cwd(), 'test-results', 'manual-screenshots');
const shot = (name: string) => path.join(SHOTS_DIR, `${name}.png`);

test.describe('User story: changing how many of a card are on a list', () => {
  test.beforeEach(async ({ context, request }) => {
    test.skip(!getLocalTestJwt(), 'E2E_TEST_JWT_1337 not set');
    await authenticateAsLocalTestUser(context);
    await deleteTestLists(request, MARKER);
  });
  test.afterEach(async ({ request }) => {
    if (getLocalTestJwt()) await deleteTestLists(request, MARKER);
  });

  test('the panel and the dialog, on a wishlist and a plain list', async ({ page, request }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    for (const kind of ['wishlist', 'plain'] as const) {
      const list = await createTestList(request, `${MARKER}${kind}`, { type: kind });
      await addTestCard(request, list.id, TEST_CARDS.serraAngel, { quantityReg: 2 });
      await page.goto(`/lists/${list.id}`);
      const row = page.locator(`[data-testid="list-entry-row"][data-card-id="${TEST_CARDS.serraAngel}"]`);
      await row.getByTestId('list-entry-quantity').click();
      await page.getByTestId('list-quantity-popover').waitFor();
      await page.screenshot({ path: shot(`qty-${kind}-01-panel`) });
      await page.keyboard.press('Escape');
      await row.getByTestId('list-entry-menu').click();
      await page.getByTestId('entry-menu-quantity').click();
      await page.getByTestId('entry-printing-image').waitFor();
      await page.waitForTimeout(400);
      await page.screenshot({ path: shot(`qty-${kind}-02-dialog`) });
      console.log(JSON.stringify({ label: 'quantity-dialog', kind, url: page.url() }));
    }
  });
});
