import { test } from '@playwright/test';
import path from 'path';
import { authenticateAsLocalTestUser, getLocalTestJwt, resetCollectionEntry } from '../../utils/auth';
import { addTestCard, createTestList, deleteTestLists, getTestList } from '../../utils/lists';

const SHOTS_DIR = path.join(process.cwd(), 'test-results', 'manual-screenshots');
const shot = (name: string) => path.join(SHOTS_DIR, `${name}.png`);
const MARKER = 'E2E owned-column ';
// Revised cards no other list test touches. This changes local user 1337's collection and puts
// the old numbers back.
const WRATH = 1396;
const TERROR = 1351;

test.describe('User story: I change what I own from a list that counts my collection', () => {
  test.beforeEach(async ({ context }) => {
    test.skip(!getLocalTestJwt(), 'E2E_TEST_JWT_1337 not set');
    await authenticateAsLocalTestUser(context);
  });

  test('the In my collection column and its boxes, desktop and phone', async ({ page, request }) => {
    const list = await createTestList(request, `${MARKER}Wishlist`, { tracking: 'collection' });
    await addTestCard(request, list.id, WRATH, { quantityReg: 2 });
    await addTestCard(request, list.id, TERROR, { quantityReg: 1, printing: 'any' });
    const was = (await getTestList(request, list.id)).entries.find((entry: any) => entry.cardId === WRATH);
    try {
      await resetCollectionEntry(request, WRATH, { quantityReg: 1 });
      await page.setViewportSize({ width: 1280, height: 900 });
      await page.goto(`/lists/${list.id}`);
      await page.getByTestId('list-entry-owned').first().waitFor();
      await page.screenshot({ path: shot('owned-01-desktop') });
      await page.locator(`[data-card-id="${WRATH}"]`).getByTestId('list-entry-owned').click();
      await page.getByTestId('list-owned-popover').waitFor();
      await page.waitForTimeout(400);
      await page.screenshot({ path: shot('owned-02-desktop-open') });
      await page.keyboard.press('Escape');

      await page.setViewportSize({ width: 390, height: 844 });
      await page.goto(`/lists/${list.id}`);
      await page.getByTestId('list-entry-owned-narrow').first().waitFor();
      await page.getByTestId('list-entry-row').first().scrollIntoViewIfNeeded();
      await page.screenshot({ path: shot('owned-03-phone') });
      await page.locator(`[data-card-id="${WRATH}"]`).getByTestId('list-entry-owned-narrow').click();
      await page.getByTestId('list-owned-popover').waitFor();
      await page.waitForTimeout(400);
      await page.screenshot({ path: shot('owned-04-phone-open') });
      console.log(JSON.stringify({ label: 'owned-column', url: page.url() }));
    } finally {
      await resetCollectionEntry(request, WRATH, { quantityReg: was.ownedReg, quantityFoil: was.ownedFoil });
      await deleteTestLists(request, MARKER);
    }
  });
});
