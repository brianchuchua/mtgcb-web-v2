import { test } from '@playwright/test';
import path from 'path';
import { authenticateAsLocalTestUser, getLocalTestJwt } from '../../utils/auth';
import { TEST_CARDS, addTestCard, createTestList, deleteTestLists } from '../../utils/lists';

// The "Add cards" row on a list page: heading, search box, "or", and two matching buttons.
const shot = (name: string) => path.join(process.cwd(), 'test-results', 'manual-screenshots', `${name}.png`);
const MARKER = 'add row manual ';

test.describe('User story: I can see at a glance the ways to add cards to my list', () => {
  test.beforeEach(async ({ context }) => {
    test.skip(!getLocalTestJwt(), 'E2E_TEST_JWT_1337 not set');
    await authenticateAsLocalTestUser(context);
  });
  test.afterAll(async ({ request }) => {
    if (getLocalTestJwt()) await deleteTestLists(request, MARKER);
  });

  test('the add row on a desktop and a phone', async ({ page, request }) => {
    const list = await createTestList(request, `${MARKER}Wants`);
    await addTestCard(request, list.id, TEST_CARDS.serraAngel, { quantityReg: 1 });
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto(`/lists/${list.id}`);
    await page.getByTestId('list-add-heading').waitFor();
    await page.getByTestId('list-entry-row').first().waitFor();
    await page.screenshot({ path: shot('add-row-01-desktop') });
    await page.setViewportSize({ width: 390, height: 844 });
    await page.waitForTimeout(400);
    await page.screenshot({ path: shot('add-row-02-phone'), fullPage: true });
  });
});
