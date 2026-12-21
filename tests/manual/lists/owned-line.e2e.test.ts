import { test } from '@playwright/test';
import path from 'path';
import { authenticateAsLocalTestUser, getLocalTestJwt } from '../../utils/auth';
import { TEST_CARDS, addTestCard, createTestList, deleteTestLists } from '../../utils/lists';

const SHOTS_DIR = path.join(process.cwd(), 'test-results', 'manual-screenshots');
const shot = (name: string) => path.join(SHOTS_DIR, `${name}.png`);
const MARKER = 'E2E owned-line ';

// What is owned, to read only, under the list's boxes on a list that does not count the collection.
test.describe('User story: I change how many of a card are on a plain list', () => {
  test.beforeEach(async ({ context }) => {
    test.skip(!getLocalTestJwt(), 'E2E_TEST_JWT_1337 not set');
    await authenticateAsLocalTestUser(context);
  });
  test.afterAll(async ({ request }) => {
    if (getLocalTestJwt()) await deleteTestLists(request, MARKER);
  });

  test('the panel on a plain list, desktop and phone', async ({ page, request }) => {
    const list = await createTestList(request, `${MARKER}Favorites`, { type: 'plain' });
    await addTestCard(request, list.id, TEST_CARDS.solRing, { quantityReg: 2 });
    await addTestCard(request, list.id, TEST_CARDS.serraAngel, { quantityReg: 1 });
    for (const [name, size] of [
      ['desktop', { width: 1280, height: 800 }],
      ['phone', { width: 390, height: 844 }],
    ] as const) {
      await page.setViewportSize(size);
      await page.goto(`/lists/${list.id}`);
      await page.getByTestId('list-entry-quantity').first().click();
      await page.getByTestId('list-owned-popover').getByTestId('editable-card-quantity-regular').waitFor();
      await page.waitForTimeout(400);
      await page.screenshot({ path: shot(`owned-line-${name}`) });
    }
    console.log(JSON.stringify({ label: 'owned-line', url: page.url() }));
  });
});
