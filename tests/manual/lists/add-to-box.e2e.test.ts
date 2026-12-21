import { expect, test } from '@playwright/test';
import path from 'path';
import { LOCAL_TEST_USER_ID, authenticateAsLocalTestUser, getLocalTestJwt } from '../../utils/auth';
import { TEST_CARDS, addTestCard, createTestList, deleteTestLists } from '../../utils/lists';

// Screenshots of the box "Add to..." opens on a card, next to the Add Card to Location dialog it
// should feel like. The collection page is local user 1337's, so what the location dialog shows
// depends on that user's collection in the local database.
const MARKER = 'box shots ';
const SHOTS_DIR = path.join(process.cwd(), 'test-results', 'manual-screenshots');
const shot = (name: string) => path.join(SHOTS_DIR, `${name}.png`);
const SETTLE = 700;

test.describe('User story: I put a card on a list from its tile', () => {
  test.beforeEach(async ({ context, request }) => {
    test.skip(!getLocalTestJwt(), 'E2E_TEST_JWT_1337 not set');
    await authenticateAsLocalTestUser(context);
    await deleteTestLists(request, MARKER);
  });

  test.afterEach(async ({ request }) => {
    if (getLocalTestJwt()) await deleteTestLists(request, MARKER);
  });

  test('the Add to box and the location dialog', async ({ page, request }) => {
    const reactErrors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() !== 'error') return;
      const text = msg.text();
      if (/Rendered (more|fewer) hooks|Rules of Hooks|hook order|Hydration|validateDOMNesting|unique "key" prop/.test(text)) {
        reactErrors.push(text);
      }
    });

    const wishlist = await createTestList(request, `${MARKER}Nineties rebuy`);
    await createTestList(request, `${MARKER}Trade pile`, { type: 'trade' });
    await createTestList(request, `${MARKER}Favourite art`, { type: 'plain' });
    await addTestCard(request, wishlist.id, TEST_CARDS.serraAngel, { quantityReg: 2 });

    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto(`/collections/${LOCAL_TEST_USER_ID}?contentType=cards&name=Serra%20Angel&setId=4`);
    const tile = page.locator(`[data-testid="card-item"][data-card-id="${TEST_CARDS.serraAngel}"]`).first();
    const anyChip = page.getByTestId('add-to-chip').first();
    await expect(anyChip).toBeVisible({ timeout: 30000 });
    await page.waitForTimeout(SETTLE);
    await page.screenshot({ path: shot('lists-box-01-tiles') });

    const chip = (await tile.count()) ? tile.getByTestId('add-to-chip') : anyChip;
    await chip.click();
    await expect(page.getByTestId('add-to-menu')).toBeVisible();
    await page.waitForTimeout(SETTLE);
    await page.screenshot({ path: shot('lists-box-02-add-to-menu') });

    await page.getByTestId('add-to-list').click();
    const dialog = page.getByTestId('add-to-list-dialog');
    await expect(dialog.getByTestId('add-to-list-select')).toBeVisible();
    await page.waitForTimeout(SETTLE);
    await page.screenshot({ path: shot('lists-box-03-add-to-list') });

    await dialog.getByTestId('add-to-list-select').click();
    await page.waitForTimeout(SETTLE);
    await page.screenshot({ path: shot('lists-box-04-list-options') });
    await page.getByRole('option', { name: /Nineties rebuy/ }).click();
    await page.waitForTimeout(SETTLE);
    await page.screenshot({ path: shot('lists-box-05-list-chosen') });
    await dialog.getByTestId('add-to-list-save').click();
    await expect(dialog).toHaveCount(0);

    // The pill for that list opens the same dialog as an update.
    const pill = page.getByTestId('list-pill').first();
    await expect(pill).toBeVisible();
    await page.waitForTimeout(SETTLE);
    await page.screenshot({ path: shot('lists-box-06-pill-on-tile') });
    await pill.click();
    await expect(dialog.getByTestId('add-to-list-select')).toBeVisible();
    await page.waitForTimeout(SETTLE);
    await page.screenshot({ path: shot('lists-box-07-update') });
    await dialog.getByRole('button', { name: 'Cancel' }).click();

    await page.getByTestId('add-to-chip').first().click();
    const location = page.getByTestId('add-to-location');
    const hasLocation = (await location.getAttribute('aria-disabled')) !== 'true';
    if (hasLocation) {
      await location.click();
      await page.waitForTimeout(SETTLE);
      await page.screenshot({ path: shot('lists-box-08-location-dialog') });
    }
    await page.keyboard.press('Escape');

    await page.setViewportSize({ width: 390, height: 844 });
    await page.waitForTimeout(SETTLE);
    await page.getByTestId('add-to-chip').first().click();
    await page.getByTestId('add-to-list').click();
    await expect(dialog.getByTestId('add-to-list-select')).toBeVisible();
    await page.waitForTimeout(SETTLE);
    await page.screenshot({ path: shot('lists-box-09-add-to-list-phone') });

    console.log(JSON.stringify({ label: 'add-to-box', hasLocation, reactErrors }));
    expect(reactErrors).toEqual([]);
  });
});
