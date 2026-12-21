import { test } from '@playwright/test';
import path from 'path';
import { authenticateAsLocalTestUser, getLocalTestJwt } from '../../utils/auth';
import { addTestCard, createTestList, deleteTestLists } from '../../utils/lists';

// The offer shown after checking a card off. Nothing is accepted, so the collection is untouched.
const SHOTS_DIR = path.join(process.cwd(), 'test-results', 'manual-screenshots');
const shot = (name: string) => path.join(SHOTS_DIR, `${name}.png`);
const MARKER = 'offershot ';

test.describe('User story: checking a card off offers to change my collection', () => {
  test.describe.configure({ mode: 'serial' });
  test.use({ viewport: { width: 1280, height: 800 } });
  test.beforeEach(async ({ context }) => {
    test.skip(!getLocalTestJwt(), 'E2E_TEST_JWT_1337 not set');
    await authenticateAsLocalTestUser(context);
  });
  test.afterAll(async ({ request }) => {
    if (getLocalTestJwt()) await deleteTestLists(request, MARKER);
  });

  test('the offer on a wishlist', async ({ page, request }) => {
    const list = await createTestList(request, `${MARKER}Wishlist`);
    await addTestCard(request, list.id, 1160, { quantityReg: 2 });
    await addTestCard(request, list.id, 1161, { quantityReg: 1 });
    await page.goto(`/lists/${list.id}`);
    await page.getByTestId('list-entry-row').first().waitFor({ timeout: 20000 });
    await page.getByTestId('list-entry-tick').first().click();
    await page.getByTestId('list-collection-offer').waitFor();
    await page.screenshot({ path: shot('check-offer-01-wishlist') });
    console.log(JSON.stringify({ label: 'check-offer', button: await page.getByTestId('list-collection-offer').innerText() }));
  });
});
