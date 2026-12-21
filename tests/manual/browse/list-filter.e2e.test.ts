import { test } from '@playwright/test';
import path from 'path';
import { LOCAL_TEST_USER_ID, authenticateAsLocalTestUser, getLocalTestJwt } from '../../utils/auth';
import { TEST_CARDS, addTestCard, createTestList, deleteTestLists } from '../../utils/lists';

const SHOTS_DIR = path.join(process.cwd(), 'test-results', 'manual-screenshots');
const shot = (name: string) => path.join(SHOTS_DIR, `${name}.png`);
const MARKER = 'listfiltershots ';

// Pictures of the search options' list filter: closed, open, and with a list picked.
test.describe('User story: filter cards by one of my lists', () => {
  test.use({ viewport: { width: 1400, height: 1000 } });

  test.beforeEach(async ({ context }) => {
    test.skip(!getLocalTestJwt(), 'E2E_TEST_JWT_1337 not set');
    await authenticateAsLocalTestUser(context);
  });

  test.afterAll(async ({ request }) => {
    if (getLocalTestJwt()) await deleteTestLists(request, MARKER);
  });

  test('the filter on a collection page', async ({ page, request }) => {
    const list = await createTestList(request, `${MARKER}Modern Wants`, { type: 'wishlist' });
    await addTestCard(request, list.id, TEST_CARDS.serraAngel);
    await addTestCard(request, list.id, TEST_CARDS.solRing);

    await page.goto(`/collections/${LOCAL_TEST_USER_ID}?contentType=cards`);
    await page.getByTestId('list-filter-selector').waitFor();
    await page.screenshot({ path: shot('list-filter-01-closed') });
    await page.getByTestId('list-filter-select').click();
    await page.getByTestId(`list-filter-option-${list.id}`).waitFor();
    await page.screenshot({ path: shot('list-filter-02-open') });
    await page.getByTestId(`list-filter-option-${list.id}`).click();
    await page.waitForFunction(() => document.querySelectorAll('[data-testid="card-name"]').length === 2);
    await page.screenshot({ path: shot('list-filter-03-picked') });
    console.log(JSON.stringify({ label: 'list-filter', url: page.url() }));
  });
});
