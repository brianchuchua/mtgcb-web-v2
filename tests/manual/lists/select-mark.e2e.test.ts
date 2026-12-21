import { test } from '@playwright/test';
import path from 'path';
import { authenticateAsLocalTestUser, getLocalTestJwt } from '../../utils/auth';
import { TEST_CARDS, addTestCard, createTestList, deleteTestLists } from '../../utils/lists';

// The Select bar with its "Mark as ..." buttons, at desktop and phone widths. Nothing is marked.
const SHOTS_DIR = path.join(process.cwd(), 'test-results', 'manual-screenshots');
const MARKER = 'selectmark ';

test.describe('User story: marking several cards as acquired or traded', () => {
  test.describe.configure({ mode: 'serial' });
  test.beforeEach(async ({ context }) => {
    test.skip(!getLocalTestJwt(), 'E2E_TEST_JWT_1337 not set');
    await authenticateAsLocalTestUser(context);
  });
  test.afterAll(async ({ request }) => {
    if (getLocalTestJwt()) await deleteTestLists(request, MARKER);
  });

  for (const [name, width] of [['desktop', 1280], ['phone', 390]] as const) {
    test(`the bar on a trade list, ${name}`, async ({ page, request }) => {
      await page.setViewportSize({ width, height: 800 });
      const list = await createTestList(request, `${MARKER}${name}`, { type: 'trade' });
      for (const cardId of [TEST_CARDS.serraAngel, TEST_CARDS.counterspell, TEST_CARDS.solRing]) {
        await addTestCard(request, list.id, cardId, { quantityReg: 1 });
      }
      await page.goto(`/lists/${list.id}`);
      await page.getByTestId('list-entry-row').first().waitFor({ timeout: 20000 });
      await page.getByTestId('list-select-toggle').click();
      await page.getByTestId('list-select-row').first().check();
      await page.getByTestId('list-select-bar').scrollIntoViewIfNeeded();
      await page.screenshot({ path: path.join(SHOTS_DIR, `select-mark-${name}.png`) });
      const box = await page.getByTestId('list-select-bar').boundingBox();
      console.log(JSON.stringify({ label: 'select-mark', name, barHeight: box?.height, barWidth: box?.width }));
    });
  }
});
