import { Page, test } from '@playwright/test';
import path from 'path';
import { LOCAL_TEST_USER_ID, authenticateAsLocalTestUser, getLocalTestJwt } from '../../utils/auth';
import { TEST_CARDS, addTestCard, createTestList, deleteTestLists } from '../../utils/lists';

// User story: a logged-in collector adds cards to lists from browse and collection pages, one at a
// time with the "Add to..." chip and a page at a time from More actions.
// Screenshots go to test-results/manual-screenshots/lists-add-*.png. The lists are made for local
// user 1337 and deleted afterwards. What the collection pages show (owned copies, location pills)
// depends on that user's collection in the local database.

const SHOTS_DIR = path.join(process.cwd(), 'test-results', 'manual-screenshots');
const shot = (name: string) => path.join(SHOTS_DIR, `lists-add-${name}.png`);
const MARKER = 'addshot ';
const BROWSE = '/browse?contentType=cards&name=Shivan%20Dragon';
const COLLECTION = `/collections/${LOCAL_TEST_USER_ID}?contentType=cards&name=Shivan%20Dragon`;

const tile = (page: Page, cardId: number) =>
  page.getByTestId('card-item').filter({ has: page.locator(`img[src*="/normal/${cardId}.jpg"]`) });

const waitForCards = async (page: Page) => {
  await tile(page, TEST_CARDS.shivanDragon).waitFor({ timeout: 30000 });
  await page.waitForLoadState('networkidle');
};

// Popovers fade in, so a shot taken straight away is half transparent.
const settle = (page: Page) => page.waitForTimeout(500);

const watchErrors = (page: Page) => {
  const errors: string[] = [];
  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(msg.text().slice(0, 300));
  });
  page.on('pageerror', (error) => errors.push(`pageerror: ${error.message.slice(0, 300)}`));
  return errors;
};

test.describe('User story: adding cards to lists from browse and collection pages', () => {
  test.describe.configure({ mode: 'serial' });

  test.beforeEach(async ({ context, request }) => {
    test.skip(!getLocalTestJwt(), 'E2E_TEST_JWT_1337 not set');
    await authenticateAsLocalTestUser(context);
    await deleteTestLists(request, MARKER);
  });

  test.afterEach(async ({ request }) => {
    if (getLocalTestJwt()) await deleteTestLists(request, MARKER);
  });

  test('grid pills, the Add Card to List dialog, table columns, card pages, mass panel', async ({ page, request }) => {
    test.setTimeout(240000);
    const errors = watchErrors(page);
    await page.setViewportSize({ width: 1440, height: 1000 });

    const rebuy = await createTestList(request, `${MARKER}Nineties rebuy`);
    const trades = await createTestList(request, `${MARKER}Trade binder`, { type: 'trade' });
    const art = await createTestList(request, `${MARKER}Favourite art`, { type: 'plain' });
    await addTestCard(request, art.id, TEST_CARDS.shivanDragon, { quantityReg: 1 });
    await addTestCard(request, trades.id, TEST_CARDS.shivanDragon, { quantityReg: 2 });
    await addTestCard(request, rebuy.id, TEST_CARDS.shivanDragon, { quantityReg: 4 });

    await page.goto(BROWSE);
    await waitForCards(page);
    await tile(page, TEST_CARDS.shivanDragon).getByTestId('list-pill').first().waitFor();
    await tile(page, TEST_CARDS.shivanDragon).getByTestId('add-to-chip').scrollIntoViewIfNeeded();
    await page.waitForLoadState('networkidle');
    await settle(page);
    await page.screenshot({ path: shot('01-browse-grid-pills') });

    // "+" on a card that is on two lists: the dialog starts on no list and names both below.
    await tile(page, TEST_CARDS.shivanDragon).getByTestId('add-to-chip').click();
    const dialog = page.getByTestId('add-to-list-dialog');
    await dialog.getByTestId('add-to-list-select').waitFor();
    await settle(page);
    await page.screenshot({ path: shot('02-dialog-add') });
    await dialog.getByTestId('add-to-list-select').click();
    await settle(page);
    await page.screenshot({ path: shot('02b-dialog-list-options') });
    console.log(
      JSON.stringify({
        label: 'dialog-few',
        options: await page.locator('[data-testid^="add-to-list-option-"]').count(),
        box: await dialog.locator('.MuiDialog-paper').boundingBox(),
      }),
    );

    // Choosing a list the card is on turns it into an update. One more regular copy, then Update.
    await page.getByTestId(`add-to-list-option-${trades.id}`).click();
    await dialog.getByTestId('add-to-list-quantities').getByLabel('Increase quantity').first().click();
    await settle(page);
    await page.screenshot({ path: shot('02c-dialog-update') });
    await dialog.getByTestId('add-to-list-save').click();
    await page.getByText(/^Updated Shivan Dragon on /).waitFor();
    await page.screenshot({ path: shot('03-toast-after-save') });

    // The foil box of a card with no foil asks before it switches on.
    await tile(page, TEST_CARDS.shivanDragon).getByTestId('list-pill').first().click();
    await dialog.getByRole('spinbutton', { name: 'Foils' }).click({ force: true });
    await page.getByRole('heading', { name: 'Enable Foil Quantity?' }).waitFor();
    await settle(page);
    await page.screenshot({ path: shot('03b-enable-foil-quantity') });
    await page.getByRole('button', { name: 'Cancel' }).last().click();
    await dialog.getByRole('button', { name: 'Cancel' }).click();

    await page.getByTestId('view-mode-toggle-table').first().click();
    await page.getByTestId('card-lists-cell').first().waitFor();
    await page.waitForLoadState('networkidle');
    await page.screenshot({ path: shot('04-browse-table-lists-column') });

    await page.goto(COLLECTION);
    await page.getByTestId('card-lists-cell').first().waitFor({ timeout: 30000 });
    await page.waitForLoadState('networkidle');
    await page.screenshot({ path: shot('05-collection-table-both-columns') });
    console.log(
      JSON.stringify({
        label: 'collection-table',
        headers: await page.locator('thead th').allInnerTexts(),
      }),
    );

    await page.getByTestId('view-mode-toggle-grid').first().click();
    await waitForCards(page);
    await tile(page, TEST_CARDS.shivanDragon).getByTestId('add-to-chip').scrollIntoViewIfNeeded();
    await page.waitForLoadState('networkidle');
    await settle(page);
    await page.screenshot({ path: shot('06-collection-grid') });

    await tile(page, TEST_CARDS.shivanDragon).getByTestId('add-to-chip').click();
    await settle(page);
    await page.screenshot({ path: shot('07-collection-add-to-menu') });
    console.log(
      JSON.stringify({
        label: 'collection-add-to',
        menuItems: await page.getByTestId('add-to-menu').getByRole('menuitem').count(),
        dialogs: await page.getByTestId('add-to-list-dialog').count(),
      }),
    );
    await page.keyboard.press('Escape');
    await page.keyboard.press('Escape');

    await page.getByTestId('collection-more-actions').first().click();
    await page.getByTestId('more-actions-lists').waitFor();
    await settle(page);
    await page.screenshot({ path: shot('08-more-actions-menu') });
    await page.getByTestId('more-actions-lists').click();
    await page.getByTestId('mass-add-list-panel').waitFor();
    await page.getByTestId('mass-add-list-select').click();
    await page.getByTestId(`mass-add-list-option-${rebuy.id}`).click();
    await page.getByTestId('mass-add-list-quantity-foil').fill('1');
    await page.waitForTimeout(400);
    await page.screenshot({ path: shot('09-mass-panel') });
    await page.getByTestId('mass-add-list-cancel').click();

    await page.goto(`/collections/${LOCAL_TEST_USER_ID}/cards/shivan-dragon/${TEST_CARDS.shivanDragon}`);
    await page.getByTestId('add-to-chip').first().waitFor({ timeout: 30000 });
    await page.waitForLoadState('networkidle');
    await page.screenshot({ path: shot('10-collection-card-page') });

    await page.goto(`/browse/cards/shivan-dragon/${TEST_CARDS.shivanDragon}`);
    await page.getByTestId('add-to-chip').first().waitFor({ timeout: 30000 });
    await page.waitForLoadState('networkidle');
    await page.screenshot({ path: shot('11-browse-card-page') });

    console.log(JSON.stringify({ label: 'add-to-list-errors', errors }));
  });

  test('the dialog with many lists, and at phone width', async ({ page, request }) => {
    test.setTimeout(240000);
    const errors = watchErrors(page);
    await page.setViewportSize({ width: 1440, height: 1000 });

    const listNames = [
      'Angels',
      'Birthday gifts',
      'Cube',
      'Dragons',
      'Elves',
      'Favourite art',
      'Goblins',
      'Historic brawl',
      'Islands',
      'Judge promos',
      'Kaladesh inventions',
    ];
    const made = [];
    for (const listName of listNames) {
      made.push(await createTestList(request, `${MARKER}${listName}`));
    }
    await addTestCard(request, made[3].id, TEST_CARDS.shivanDragon, { quantityReg: 2 });
    await addTestCard(request, made[6].id, TEST_CARDS.lightningBolt, { quantityReg: 1 });
    await addTestCard(request, made[2].id, TEST_CARDS.counterspell, { quantityReg: 1 });

    await page.goto(BROWSE);
    await waitForCards(page);
    await tile(page, TEST_CARDS.shivanDragon).getByTestId('add-to-chip').click();
    const dialog = page.getByTestId('add-to-list-dialog');
    await dialog.getByTestId('add-to-list-select').click();
    await page.getByTestId('add-to-list-new').waitFor();
    await settle(page);
    await page.screenshot({ path: shot('12-dialog-many-lists') });
    console.log(
      JSON.stringify({
        label: 'dialog-many',
        options: await page.locator('[data-testid^="add-to-list-option-"]').count(),
        menu: await page.getByRole('listbox').boundingBox(),
      }),
    );
    await page.keyboard.press('Escape');
    await dialog.getByRole('button', { name: 'Cancel' }).click();

    // One tile per row on a phone, so this uses the first card of the search (Alpha Shivan Dragon).
    const firstCard = 228;
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(BROWSE);
    await tile(page, firstCard).waitFor({ timeout: 30000 });
    await page.waitForLoadState('networkidle');
    await tile(page, firstCard).getByTestId('add-to-chip').scrollIntoViewIfNeeded();
    await settle(page);
    await page.screenshot({ path: shot('14-phone-grid') });
    await tile(page, firstCard).getByTestId('add-to-chip').click();
    await dialog.getByTestId('add-to-list-select').click();
    await page.getByTestId(`add-to-list-option-${made[2].id}`).click();
    await settle(page);
    await page.screenshot({ path: shot('15-phone-dialog') });
    console.log(
      JSON.stringify({
        label: 'phone-dialog',
        box: await dialog.locator('.MuiDialog-paper').boundingBox(),
        overflow: await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth),
      }),
    );
    await dialog.getByRole('button', { name: 'Cancel' }).click();

    console.log(JSON.stringify({ label: 'add-to-list-errors-2', errors }));
  });
});
