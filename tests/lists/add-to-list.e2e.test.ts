import { APIRequestContext, Page, expect, test } from '@playwright/test';
import { LOCAL_TEST_USER_ID, authenticateAsLocalTestUser, getLocalTestJwt } from '../utils/auth';
import { TEST_CARDS, addTestCard, createTestList, deleteTestLists, getTestList, getTestLists } from '../utils/lists';

// Adding cards to lists from browse and collection pages: the "Add to..." chip, the Add Card to
// List dialog, list pills, the Lists column, the Lists display setting and the mass panel. Runs
// as local user 1337 against the real local API. Every list is made here and deleted afterwards. The user's
// collection is only read, never changed.
const MARKER = 'addto ';
const name = (label: string) => `E2E ${MARKER}${label}`;
const API = 'http://local.mtgcb.com:5000';
const CARD = TEST_CARDS.shivanDragon;
// Limited Edition Alpha Shivan Dragon: the first card of the search, oldest first.
const FIRST_CARD = 228;
const BROWSE = '/browse?contentType=cards&name=Shivan%20Dragon';
const COLLECTION = `/collections/${LOCAL_TEST_USER_ID}?contentType=cards&name=Shivan%20Dragon`;

const tile = (page: Page, cardId: number = CARD) =>
  page.getByTestId('card-item').filter({ has: page.locator(`img[src*="/normal/${cardId}.jpg"]`) });

const row = (page: Page, cardSetName = 'Revised Edition') => page.locator('tbody tr').filter({ hasText: cardSetName });

const gotoCards = async (page: Page, url: string) => {
  await page.goto(url);
  await expect(tile(page)).toBeVisible({ timeout: 30000 });
};

const gotoTable = async (page: Page, url: string) => {
  await gotoCards(page, url);
  await page.getByTestId('view-mode-toggle-table').first().click();
  await expect(row(page)).toBeVisible();
};

const dialog = (page: Page) => page.getByTestId('add-to-list-dialog');
const regular = (page: Page) => dialog(page).getByRole('spinbutton', { name: 'Regular' });
const foil = (page: Page) => dialog(page).getByRole('spinbutton', { name: 'Foils' });
const finishIndex = (finish: 'regular' | 'foil') => (finish === 'regular' ? 0 : 1);
const plus = (page: Page, finish: 'regular' | 'foil') =>
  dialog(page).getByTestId('add-to-list-quantities').getByLabel('Increase quantity').nth(finishIndex(finish));
const minus = (page: Page, finish: 'regular' | 'foil') =>
  dialog(page).getByTestId('add-to-list-quantities').getByLabel('Decrease quantity').nth(finishIndex(finish));
const saveButton = (page: Page) => dialog(page).getByTestId('add-to-list-save');

// On a browse page "Add to..." goes straight to the dialog. On your own collection it asks
// Location or List first, with or without a location made, so this takes List when asked.
const openDialog = async (page: Page, cardId: number = CARD) => {
  await tile(page, cardId).getByTestId('add-to-chip').click();
  const select = dialog(page).getByTestId('add-to-list-select');
  const listItem = page.getByTestId('add-to-list');
  await expect(select.or(listItem)).toBeVisible();
  if (await listItem.isVisible()) await listItem.click();
  await expect(select).toBeVisible();
};

const openDialogFromMenu = async (page: Page, cardId: number = CARD) => {
  await tile(page, cardId).getByTestId('add-to-chip').click();
  await page.getByTestId('add-to-list').click();
  await expect(dialog(page).getByTestId('add-to-list-select')).toBeVisible();
};

const chooseList = async (page: Page, listId: number) => {
  await dialog(page).getByTestId('add-to-list-select').click();
  await page.getByTestId(`add-to-list-option-${listId}`).click();
  await expect(page.getByRole('listbox')).toHaveCount(0);
};

// The dropdown shows every list the user has, and other test files make and delete lists while
// this one runs. This hands the page only the lists this file made.
const onlyThisFilesLists = async (page: Page) => {
  await page.route(/:5000\/lists(\?.*)?$/, async (route) => {
    if (route.request().method() !== 'GET') return route.continue();
    const response = await route.fetch();
    const body = await response.json();
    body.data = (body.data ?? []).filter((list: { name: string }) => list.name.startsWith(`E2E ${MARKER}`));
    return route.fulfill({ response, json: body });
  });
};

const entryFor = async (request: APIRequestContext, listId: number, cardId: number = CARD) => {
  const list = await getTestList(request, listId);
  return (list?.entries ?? []).find((entry: { cardId: number }) => entry.cardId === cardId);
};

// addedAt has to differ for "most recently added" to be decided.
const pause = () => new Promise((resolve) => setTimeout(resolve, 1100));

// The list a person last used is kept in the browser. Tests put it there the way the app does.
const rememberList = async (page: Page, list: { id: number; name: string }, userId: number = LOCAL_TEST_USER_ID) => {
  await page.evaluate(
    ({ id, listName, user }) => {
      window.localStorage.setItem('mtgcb_last_list', JSON.stringify({ userId: user, id, name: listName }));
      window.dispatchEvent(new Event('mtgcb-last-list-change'));
    },
    { id: list.id, listName: list.name, user: userId },
  );
};

// The list dropdown is off until the lists have loaded, and a click on it then does nothing.
const openMassPanel = async (page: Page) => {
  await page.getByTestId('browse-add-all-to-list').first().click();
  await expect(page.getByTestId('mass-add-list-panel')).toBeVisible();
  await expect(page.getByTestId('mass-add-list-select')).not.toHaveClass(/Mui-disabled/);
};

const rememberedList = (page: Page) => page.evaluate(() => window.localStorage.getItem('mtgcb_last_list'));

test.describe('Add to list', () => {
  // One at a time: every test clears this file's lists before it starts. Not 'serial', so one
  // failure does not skip the rest.
  test.describe.configure({ mode: 'default' });

  test.beforeEach(async ({ context, request, page }) => {
    test.skip(!getLocalTestJwt(), 'E2E_TEST_JWT_1337 not set');
    await authenticateAsLocalTestUser(context);
    await deleteTestLists(request, MARKER);
    await page.setViewportSize({ width: 1440, height: 1000 });
  });

  test.afterEach(async ({ request }) => {
    if (getLocalTestJwt()) await deleteTestLists(request, MARKER);
  });

  test.describe('logged out', () => {
    test('has no "Add to..." chip, no list pills, no Lists column and no Add all to list button', async ({ browser }) => {
      const context = await browser.newContext({ baseURL: 'http://local.mtgcb.com:3000' });
      const page = await context.newPage();
      await page.setViewportSize({ width: 1440, height: 1000 });
      const searches: string[] = [];
      page.on('request', (req) => {
        if (req.url().includes('/cards/search')) searches.push(req.postData() ?? '');
      });

      await gotoCards(page, BROWSE);
      await expect(page.getByTestId('add-to-chip')).toHaveCount(0);
      await expect(page.getByTestId('list-pill')).toHaveCount(0);
      await expect(page.getByTestId('browse-add-all-to-list')).toHaveCount(0);

      await page.getByTestId('view-mode-toggle-table').first().click();
      await expect(row(page)).toBeVisible();
      await expect(page.locator('thead th').filter({ hasText: /^Lists$/ })).toHaveCount(0);
      await expect(page.getByTestId('card-lists-cell')).toHaveCount(0);

      await page.getByRole('button', { name: 'Card Table Settings' }).click();
      await expect(page.getByLabel('Locations')).toBeVisible();
      await expect(page.getByLabel('Lists')).toHaveCount(0);

      expect(searches.length).toBeGreaterThan(0);
      expect(searches.some((body) => body.includes('includeLists'))).toBe(false);
      await context.close();
    });

    test('the browse card page has no chip', async ({ browser }) => {
      const context = await browser.newContext({ baseURL: 'http://local.mtgcb.com:3000' });
      const page = await context.newPage();
      await page.goto(`/browse/cards/shivan-dragon/${CARD}`);
      await expect(page.getByRole('heading', { name: 'Shivan Dragon' }).first()).toBeVisible({ timeout: 30000 });
      await page.waitForLoadState('networkidle');
      await expect(page.getByTestId('add-to-chip')).toHaveCount(0);
      await context.close();
    });
  });

  test.describe('the chip and pills on a browse tile', () => {
    test('every card has the chip, and card search asks for lists', async ({ page }) => {
      const searches: string[] = [];
      page.on('request', (req) => {
        if (req.url().includes('/cards/search')) searches.push(req.postData() ?? '');
      });
      await gotoCards(page, BROWSE);

      await expect(tile(page).getByTestId('add-to-chip')).toBeVisible();
      await expect(tile(page).getByTestId('add-to-chip')).toHaveText('Add to...');
      // Every tile on screen has one, whether or not the card is owned.
      const tiles = await page.getByTestId('card-item').count();
      expect(tiles).toBeGreaterThan(1);
      await expect(page.getByTestId('add-to-chip')).toHaveCount(tiles);
      await expect(page.getByText('Add card to location')).toHaveCount(0);
      await expect.poll(() => searches.some((body) => JSON.parse(body || '{}').includeLists === true)).toBe(true);
    });

    test('adding from the dialog shows a pill, one toast, and saves to the list', async ({ page, request }) => {
      const list = await createTestList(request, `${MARKER}Tile add`);
      await gotoCards(page, BROWSE);
      await expect(tile(page).getByTestId('list-pill')).toHaveCount(0);

      await openDialog(page);
      await expect(dialog(page).getByRole('heading', { name: 'Add Card to List' })).toBeVisible();
      await expect(dialog(page)).toContainText('Add Shivan Dragon (Revised Edition) to:');
      await chooseList(page, list.id);
      await expect(dialog(page).getByTestId('add-to-list-select')).toContainText(name('Tile add'));
      await expect(regular(page)).toHaveValue('1');
      await expect(foil(page)).toHaveValue('0');

      // Nothing is saved until Add.
      expect(await entryFor(request, list.id)).toBeUndefined();
      await expect(saveButton(page)).toHaveText('Add');
      await saveButton(page).click();
      await expect(dialog(page)).toHaveCount(0);

      const toast = page.getByText(`Added Shivan Dragon to ${name('Tile add')}`);
      await expect(toast).toBeVisible();
      await expect(toast).toHaveCount(1);
      const pill = tile(page).getByTestId('list-pill');
      await expect(pill).toHaveCount(1);
      await expect(pill).toContainText(name('Tile add'));
      await expect(pill).toContainText('1R');
      // With a pill showing, the chip shrinks to "+".
      await expect(tile(page).getByTestId('add-to-chip')).toHaveText('+');

      const entry = await entryFor(request, list.id);
      expect(entry).toMatchObject({ cardId: CARD, quantityReg: 1, quantityFoil: 0 });
    });

    test('a list pill has an X that asks, then takes the card off the list', async ({ page, request }) => {
      const list = await createTestList(request, `${MARKER}Pill remove`);
      await addTestCard(request, list.id, CARD, { quantityReg: 2 });
      await gotoCards(page, BROWSE);
      const pill = tile(page).getByTestId('list-pill');
      await expect(pill).toContainText(name('Pill remove'));

      // The X asks first and does not open the quantity dialog.
      await pill.getByTestId('list-pill-remove').click();
      const ask = page.getByTestId('list-pill-remove-dialog');
      await expect(ask).toContainText(`Remove Shivan Dragon from ${name('Pill remove')}?`);
      await expect(dialog(page)).toHaveCount(0);
      await ask.getByRole('button', { name: 'Cancel' }).click();
      await expect(ask).toHaveCount(0);
      expect(await entryFor(request, list.id)).toMatchObject({ quantityReg: 2 });
      await expect(pill).toHaveCount(1);

      await pill.getByTestId('list-pill-remove').click();
      await page.getByTestId('list-pill-remove-confirm').click();
      await expect(page.getByText(`Removed Shivan Dragon from ${name('Pill remove')}`)).toBeVisible();
      await expect(tile(page).getByTestId('list-pill')).toHaveCount(0);
      expect(await entryFor(request, list.id)).toBeUndefined();
    });

    test('an add follows the list\'s printing default', async ({ page, request }) => {
      const anyList = await createTestList(request, `${MARKER}Any printing`, { printingDefault: 'any' });
      const exactList = await createTestList(request, `${MARKER}Exact printing`, { printingDefault: 'exact' });
      await gotoCards(page, BROWSE);
      for (const list of [anyList, exactList]) {
        await openDialog(page);
        await chooseList(page, list.id);
        await saveButton(page).click();
        await expect(dialog(page)).toHaveCount(0);
      }
      await expect(tile(page).getByTestId('list-pill')).toHaveCount(2);

      expect((await entryFor(request, anyList.id)).printing).toBe('any');
      expect((await entryFor(request, exactList.id)).printing).toBe('exact');
    });

    test('names the two lists most recently added to, then "+1 more"', async ({ page, request }) => {
      const first = await createTestList(request, `${MARKER}First`);
      const second = await createTestList(request, `${MARKER}Second`);
      const third = await createTestList(request, `${MARKER}Third`);
      await addTestCard(request, first.id, CARD);
      await pause();
      await addTestCard(request, second.id, CARD, { quantityReg: 3 });

      await gotoCards(page, BROWSE);
      const pills = tile(page).getByTestId('list-pill');
      await expect(pills).toHaveCount(2);
      await expect(pills.nth(0)).toContainText(name('Second'));
      await expect(pills.nth(0)).toContainText('3R');
      await expect(pills.nth(1)).toContainText(name('First'));
      await expect(tile(page).getByTestId('list-pill-more')).toHaveCount(0);

      await pause();
      await openDialog(page);
      await chooseList(page, third.id);
      await saveButton(page).click();

      await expect(tile(page).getByTestId('list-pill-more')).toHaveText('+1 more');
      await expect(pills).toHaveCount(2);
      await expect(pills.nth(0)).toContainText(name('Third'));
      await expect(pills.nth(1)).toContainText(name('Second'));

      // "+1 more" opens the dialog too, with every list the card is on written out.
      await tile(page).getByTestId('list-pill-more').click();
      // No list is chosen yet, so all three are listed, each with how many are on it.
      await expect(dialog(page)).toContainText('Already on');
      const others = dialog(page).getByTestId('add-to-list-other');
      await expect(others).toHaveCount(3);
      await expect(others.filter({ hasText: name('Third') })).toHaveText(`${name('Third')}1`);
      await expect(others.filter({ hasText: name('Second') })).toHaveText(`${name('Second')}3`);
      await expect(others.filter({ hasText: name('First') })).toHaveText(`${name('First')}1`);
      await expect(dialog(page).getByTestId('add-to-list-membership')).not.toContainText('•');
      await expect(dialog(page)).not.toContainText('On your lists');
    });

    test('clicking a pill opens the dialog on that list, as an update', async ({ page, request }) => {
      const list = await createTestList(request, `${MARKER}Pill click`);
      await createTestList(request, `${MARKER}Pill click other`);
      await addTestCard(request, list.id, CARD, { quantityReg: 2 });
      await gotoCards(page, BROWSE);
      await tile(page).getByTestId('list-pill').click();

      await expect(dialog(page).getByRole('heading', { name: 'Change Quantity on List' })).toBeVisible();
      await expect(dialog(page)).toContainText('Shivan Dragon (Revised Edition) is on:');
      await expect(dialog(page).getByTestId('add-to-list-select')).toContainText(name('Pill click'));
      await expect(regular(page)).toHaveValue('2');
      // Nothing has changed yet, so there is nothing to save.
      await expect(saveButton(page)).toHaveText('Save');
      await expect(saveButton(page)).toBeDisabled();
      // The pill did not open the card page.
      await expect(page).toHaveURL(/\/browse\?/);
    });
  });

  test.describe('the quantity boxes', () => {
    test('show the quantity on the list and set it', async ({ page, request }) => {
      const list = await createTestList(request, `${MARKER}Stepper`);
      await addTestCard(request, list.id, CARD, { quantityReg: 2 });
      await gotoCards(page, BROWSE);
      await tile(page).getByTestId('list-pill').click();

      await expect(regular(page)).toHaveValue('2');
      await expect(foil(page)).toHaveValue('0');
      await plus(page, 'regular').click();
      await plus(page, 'regular').click();
      await minus(page, 'regular').click();
      await expect(regular(page)).toHaveValue('3');
      await saveButton(page).click();

      await expect(page.getByText(`Updated Shivan Dragon on ${name('Stepper')}`)).toHaveCount(1);
      await expect(tile(page).getByTestId('list-pill')).toContainText('3R');
      expect(await entryFor(request, list.id)).toMatchObject({ quantityReg: 3, quantityFoil: 0 });
    });

    test('taking both to 0 removes the card from the list and the pill from the tile', async ({ page, request }) => {
      const list = await createTestList(request, `${MARKER}Remove`);
      await addTestCard(request, list.id, CARD, { quantityReg: 1 });
      await gotoCards(page, BROWSE);
      await expect(tile(page).getByTestId('list-pill')).toHaveCount(1);

      await tile(page).getByTestId('list-pill').click();
      await minus(page, 'regular').click();
      await expect(regular(page)).toHaveValue('0');
      await expect(minus(page, 'regular')).toBeDisabled();
      await expect(dialog(page)).toContainText('With none of either, the card comes off the list.');
      await expect(saveButton(page)).toHaveText('Remove');
      await saveButton(page).click();

      await expect(page.getByText(`Removed Shivan Dragon from ${name('Remove')}`)).toHaveCount(1);
      await expect(tile(page).getByTestId('list-pill')).toHaveCount(0);
      await expect(tile(page).getByTestId('add-to-chip')).toHaveText('Add to...');
      expect(await entryFor(request, list.id)).toBeUndefined();
      // Taking a card off a list is not using the list.
      expect(await rememberedList(page)).toBeNull();
    });

    test('a card not on the list cannot be added with none of either', async ({ page, request }) => {
      const list = await createTestList(request, `${MARKER}Nothing`);
      await gotoCards(page, BROWSE);
      await openDialog(page);
      await chooseList(page, list.id);
      await minus(page, 'regular').click();
      await expect(regular(page)).toHaveValue('0');
      await expect(saveButton(page)).toHaveText('Add');
      await expect(saveButton(page)).toBeDisabled();
    });

    test('are held to 0..9999', async ({ page, request }) => {
      const list = await createTestList(request, `${MARKER}Limits`);
      await gotoCards(page, BROWSE);
      await openDialog(page);
      await chooseList(page, list.id);
      await expect(regular(page)).toHaveAttribute('min', '0');
      await expect(regular(page)).toHaveAttribute('max', '9999');
      await regular(page).fill('123456');
      await regular(page).blur();
      await expect(regular(page)).toHaveValue('9999');
      await expect(plus(page, 'regular')).toBeDisabled();
      await saveButton(page).click();
      await expect(tile(page).getByTestId('list-pill')).toContainText('9999R');
      expect(await entryFor(request, list.id)).toMatchObject({ quantityReg: 9999 });
    });

    test('the foil box is off for a card that does not come in foil', async ({ page, request }) => {
      const list = await createTestList(request, `${MARKER}No foil`);
      await gotoCards(page, BROWSE);
      await openDialog(page);
      await chooseList(page, list.id);
      // Revised Edition Shivan Dragon is non-foil only.
      await expect(foil(page)).toBeDisabled();
      await expect(plus(page, 'foil')).toBeDisabled();
      await expect(regular(page)).toBeEnabled();
      await expect(plus(page, 'regular')).toBeEnabled();
    });

    test('"Enable Foil Quantity?" switches the foil box on, and the foil is saved', async ({ page, request }) => {
      const list = await createTestList(request, `${MARKER}Override foil`);
      await gotoCards(page, BROWSE);
      await openDialog(page);
      await chooseList(page, list.id);
      await expect(foil(page)).toBeDisabled();

      // Cancel leaves the box off.
      await foil(page).click({ force: true });
      await expect(page.getByRole('heading', { name: 'Enable Foil Quantity?' })).toBeVisible();
      await page.getByRole('button', { name: 'Cancel' }).last().click();
      await expect(page.getByRole('heading', { name: 'Enable Foil Quantity?' })).toBeHidden();
      await expect(foil(page)).toBeDisabled();

      await foil(page).click({ force: true });
      await page.getByRole('button', { name: 'Enable Field' }).click();
      await expect(foil(page)).toBeEnabled();
      await plus(page, 'foil').click();
      await plus(page, 'foil').click();
      await expect(foil(page)).toHaveValue('2');
      await saveButton(page).click();

      await expect(page.getByText(`Added Shivan Dragon to ${name('Override foil')}`)).toBeVisible();
      await expect(tile(page).getByTestId('list-pill')).toContainText('1R');
      await expect(tile(page).getByTestId('list-pill')).toContainText('2F');
      expect(await entryFor(request, list.id)).toMatchObject({ quantityReg: 1, quantityFoil: 2 });

      // Next time the box is on already, because the list holds foils, and it can go up or down.
      await tile(page).getByTestId('list-pill').click();
      await expect(foil(page)).toBeEnabled();
      await expect(foil(page)).toHaveValue('2');
      await plus(page, 'foil').click();
      await saveButton(page).click();
      await expect.poll(async () => (await entryFor(request, list.id))?.quantityFoil).toBe(3);
    });

    test('both boxes work for a card that comes both ways, and foil only is saved as foil', async ({
      page,
      request,
    }) => {
      const foilCardInfo = (await shivanDragons(request, 50)).find((card) => card.canBeFoil && card.canBeNonFoil);
      test.skip(!foilCardInfo, 'No Shivan Dragon that comes both ways in the local database');
      const foilCard = Number(foilCardInfo?.id);

      // Its card page, because the grid only renders the tiles that are scrolled into view.
      const list = await createTestList(request, `${MARKER}Foil`);
      await page.goto(`/browse/cards/shivan-dragon/${foilCard}`);
      const addRow = page.getByTestId('card-add-to-row');
      await expect(addRow.getByTestId('add-to-chip')).toBeVisible({ timeout: 30000 });
      await addRow.getByTestId('add-to-chip').click();
      await chooseList(page, list.id);
      await expect(regular(page)).toBeEnabled();
      await expect(foil(page)).toBeEnabled();
      await minus(page, 'regular').click();
      await plus(page, 'foil').click();
      await plus(page, 'foil').click();
      await saveButton(page).click();

      await expect(addRow.getByTestId('list-pill')).toContainText('2F');
      expect(await entryFor(request, list.id, foilCard)).toMatchObject({ quantityReg: 0, quantityFoil: 2 });
    });

    test('a foil-only card starts on one foil, and "Enable Non-Foil Quantity?" switches regular on', async ({
      page,
      request,
    }) => {
      const foilOnly = (await shivanDragons(request, 50)).find((card) => card.canBeFoil && !card.canBeNonFoil);
      test.skip(!foilOnly, 'No foil-only Shivan Dragon in the local database');
      const foilOnlyCard = Number(foilOnly?.id);

      const list = await createTestList(request, `${MARKER}Foil only`);
      await page.goto(`/browse/cards/shivan-dragon/${foilOnlyCard}`);
      const addRow = page.getByTestId('card-add-to-row');
      await expect(addRow.getByTestId('add-to-chip')).toBeVisible({ timeout: 30000 });
      await addRow.getByTestId('add-to-chip').click();
      await chooseList(page, list.id);
      await expect(regular(page)).toBeDisabled();
      await expect(regular(page)).toHaveValue('0');
      await expect(foil(page)).toBeEnabled();
      await expect(foil(page)).toHaveValue('1');
      await saveButton(page).click();
      await expect(addRow.getByTestId('list-pill')).toContainText('1F');
      expect(await entryFor(request, list.id, foilOnlyCard)).toMatchObject({ quantityReg: 0, quantityFoil: 1 });

      await addRow.getByTestId('list-pill').click();
      await regular(page).click({ force: true });
      await expect(page.getByRole('heading', { name: 'Enable Non-Foil Quantity?' })).toBeVisible();
      await page.getByRole('button', { name: 'Enable Field' }).click();
      await plus(page, 'regular').click();
      await saveButton(page).click();
      await expect
        .poll(async () => entryFor(request, list.id, foilOnlyCard))
        .toMatchObject({ quantityReg: 1, quantityFoil: 1 });
    });

    test('Cancel saves nothing and shows no toast', async ({ page, request }) => {
      const list = await createTestList(request, `${MARKER}No change`);
      await addTestCard(request, list.id, CARD, { quantityReg: 2 });
      const puts: string[] = [];
      page.on('request', (req) => {
        if (req.method() === 'PUT' && req.url().includes('/lists/')) puts.push(req.url());
      });
      await gotoCards(page, BROWSE);
      await tile(page).getByTestId('list-pill').click();
      await plus(page, 'regular').click();
      await expect(saveButton(page)).toBeEnabled();
      // Put back to where it started, there is nothing to save again.
      await minus(page, 'regular').click();
      await expect(saveButton(page)).toBeDisabled();
      await plus(page, 'regular').click();
      await dialog(page).getByRole('button', { name: 'Cancel' }).click();
      await expect(dialog(page)).toHaveCount(0);
      await page.waitForTimeout(800);
      expect(puts).toEqual([]);
      await expect(page.locator('.notistack-Snackbar')).toHaveCount(0);
      await expect(tile(page).getByTestId('list-pill')).toContainText('2R');

      // Opening it again starts from the list, not from what was typed and cancelled.
      await tile(page).getByTestId('list-pill').click();
      await expect(regular(page)).toHaveValue('2');
    });

    test('one save is one request and one toast', async ({ page, request }) => {
      const list = await createTestList(request, `${MARKER}One save`);
      const puts: string[] = [];
      page.on('request', (req) => {
        if (req.method() === 'PUT' && req.url().includes('/lists/')) puts.push(req.url());
      });
      await gotoCards(page, BROWSE);
      await openDialog(page);
      await chooseList(page, list.id);
      for (let click = 0; click < 4; click += 1) await plus(page, 'regular').click();
      await saveButton(page).click();

      await expect(page.locator('.notistack-Snackbar')).toHaveCount(1);
      await expect.poll(() => puts.length).toBe(1);
      expect((await entryFor(request, list.id)).quantityReg).toBe(5);
    });
  });

  test.describe('the list dropdown', () => {
    test('has every list in the order the API returned, then New list', async ({ page, request }) => {
      // Other test files make and delete lists while this runs, so the page is handed only the
      // lists this file made.
      await onlyThisFilesLists(page);
      for (const label of ['Dragons', 'Angels', 'Cube', 'Birds']) {
        await createTestList(request, `${MARKER}${label}`);
      }
      await createTestList(request, `${MARKER}Plain one`, { type: 'plain' });
      await createTestList(request, `${MARKER}Trades`, { type: 'trade' });

      await gotoCards(page, BROWSE);
      await openDialog(page);
      await dialog(page).getByTestId('add-to-list-select').click();
      const options = page.locator('[data-testid^="add-to-list-option-"]');
      await expect(options).toHaveCount(6);
      const apiOrder = (await getTestLists(request))
        .map((list) => list.name as string)
        .filter((listName) => listName.startsWith(`E2E ${MARKER}`));
      const shown = await options.evaluateAll((rows) => rows.map((row) => row.getAttribute('data-list-name')));
      expect(shown).toEqual(apiOrder);

      // The kind is named, except for a plain list.
      await expect(options.filter({ hasText: name('Angels') })).toContainText('(Wishlist)');
      await expect(options.filter({ hasText: name('Trades') })).toContainText('(Trade List)');
      await expect(options.filter({ hasText: name('Plain one') })).toHaveText(name('Plain one'));
      await expect(page.getByRole('option').last()).toHaveText('New List');
    });

    test('choosing a list the card is already on turns Add into Update', async ({ page, request }) => {
      const onIt = await createTestList(request, `${MARKER}On it`);
      const notOnIt = await createTestList(request, `${MARKER}Not on it`);
      await addTestCard(request, onIt.id, CARD, { quantityReg: 3 });
      await gotoCards(page, BROWSE);
      await openDialog(page);

      await chooseList(page, notOnIt.id);
      await expect(dialog(page).getByRole('heading', { name: 'Add Card to List' })).toBeVisible();
      await expect(regular(page)).toHaveValue('1');
      await expect(saveButton(page)).toHaveText('Add');

      await chooseList(page, onIt.id);
      await expect(dialog(page).getByRole('heading', { name: 'Change Quantity on List' })).toBeVisible();
      await expect(regular(page)).toHaveValue('3');
      await expect(saveButton(page)).toHaveText('Save');
      // The boxes are for this list, so it is not listed a second time under them.
      await expect(dialog(page).getByTestId('add-to-list-membership')).toHaveCount(0);

      await chooseList(page, notOnIt.id);
      await expect(regular(page)).toHaveValue('1');
      await expect(saveButton(page)).toHaveText('Add');
    });

    test('the boxes are named for the list, and the other lists the card is on sit under them', async ({
      page,
      request,
    }) => {
      const wish = await createTestList(request, `${MARKER}Named wish`, { type: 'wishlist' });
      const plain = await createTestList(request, `${MARKER}Named plain`, { type: 'plain' });
      await addTestCard(request, wish.id, CARD, { quantityReg: 2 });
      await gotoCards(page, BROWSE);
      await openDialog(page);

      // A plain list: "On this list". The wishlist the card is on is listed with its amount.
      await chooseList(page, plain.id);
      const boxes = dialog(page).getByTestId('add-to-list-quantities');
      // The card is not on this list yet, so the boxes say what they will do.
      await expect(boxes).toContainText('How many to add');
      await expect(boxes).not.toContainText('On this list');
      await expect(dialog(page)).not.toContainText('Quantities');
      await expect(dialog(page)).toContainText('Also on');
      const other = dialog(page).getByTestId('add-to-list-other');
      await expect(other).toHaveCount(1);
      await expect(other).toHaveText(`${name('Named wish')}2`);

      // A click on it moves the boxes to that list, in its kind's word.
      await other.click();
      await expect(dialog(page).getByRole('heading', { name: 'Change Quantity on List' })).toBeVisible();
      await expect(dialog(page).getByTestId('add-to-list-select')).toContainText(name('Named wish'));
      await expect(boxes).toContainText('On this list · Want');
      await expect(regular(page)).toHaveValue('2');
      await expect(saveButton(page)).toHaveText('Save');
      await expect(dialog(page).getByTestId('add-to-list-membership')).toHaveCount(0);
      // Nothing was saved by looking.
      expect(await entryFor(request, wish.id)).toMatchObject({ quantityReg: 2, quantityFoil: 0 });
      expect(await entryFor(request, plain.id)).toBeFalsy();
    });

    test('with no lists it offers to make one, and the new list is ready to add to', async ({ page, request }) => {
      await onlyThisFilesLists(page);
      await gotoCards(page, BROWSE);
      await tile(page).getByTestId('add-to-chip').click();
      await expect(dialog(page).getByTestId('add-to-list-empty')).toContainText('You have no lists yet.');
      await expect(saveButton(page)).toBeDisabled();

      await dialog(page).getByTestId('add-to-list-create').click();
      await page.getByTestId('create-list-name').fill(name('First ever'));
      await page.getByTestId('create-list-submit').click();
      await expect(page.getByTestId('create-list-dialog')).toBeHidden();

      await expect(dialog(page).getByTestId('add-to-list-select')).toContainText(name('First ever'));
      await saveButton(page).click();
      await expect(tile(page).getByTestId('list-pill')).toContainText(name('First ever'));
      const created = (await getTestLists(request)).find((list) => list.name === name('First ever'));
      expect(await entryFor(request, created.id)).toMatchObject({ quantityReg: 1 });
    });
  });

  test.describe('New list', () => {
    test('creates a list from the dropdown, and it comes back selected', async ({ page, request }) => {
      const already = await createTestList(request, `${MARKER}Already here`);
      await gotoCards(page, BROWSE);
      await openDialog(page);
      await chooseList(page, already.id);
      await dialog(page).getByTestId('add-to-list-select').click();
      await page.getByTestId('add-to-list-new').click();

      await expect(page.getByTestId('create-list-dialog')).toBeVisible();
      await page.getByTestId('create-list-name').fill(name('Made in dialog'));
      await page.getByTestId('create-list-type-wishlist').click();
      await page.getByTestId('create-list-submit').click();
      await expect(page.getByTestId('create-list-dialog')).toBeHidden();

      const created = (await getTestLists(request)).find((list) => list.name === name('Made in dialog'));
      expect(created).toBeTruthy();
      // Made for this card, so it comes back selected with one copy. Nothing is added until Add.
      await expect(dialog(page).getByTestId('add-to-list-select')).toContainText(name('Made in dialog'));
      await expect(regular(page)).toHaveValue('1');
      expect(await entryFor(request, created.id)).toBeUndefined();
      await saveButton(page).click();
      await expect(tile(page).getByTestId('list-pill')).toContainText(name('Made in dialog'));
      expect(await entryFor(request, created.id)).toMatchObject({ quantityReg: 1 });
      expect(await entryFor(request, already.id)).toBeUndefined();
    });

    test('backing out of New list keeps the list that was selected', async ({ page, request }) => {
      const already = await createTestList(request, `${MARKER}Kept`);
      await gotoCards(page, BROWSE);
      await openDialog(page);
      await chooseList(page, already.id);
      await dialog(page).getByTestId('add-to-list-select').click();
      await page.getByTestId('add-to-list-new').click();
      await page.getByTestId('create-list-dialog').getByRole('button', { name: 'Cancel' }).click();
      await expect(page.getByTestId('create-list-dialog')).toBeHidden();
      await expect(dialog(page).getByTestId('add-to-list-select')).toContainText(name('Kept'));
    });
  });

  test.describe('table view', () => {
    test('has a Lists column with its own chip when logged in', async ({ page, request }) => {
      const list = await createTestList(request, `${MARKER}Table`);
      await gotoTable(page, BROWSE);

      await expect(page.locator('thead th').filter({ hasText: /^Lists$/ })).toHaveCount(1);
      const cell = row(page).getByTestId('card-lists-cell');
      await expect(cell.getByTestId('add-to-chip')).toHaveText('Add to list');

      await cell.getByTestId('add-to-chip').click();
      // The table chip is lists only: locations keep their own column and chip.
      await expect(page.getByTestId('add-to-menu')).toHaveCount(0);
      await chooseList(page, list.id);
      await plus(page, 'regular').click();
      await saveButton(page).click();

      await expect(cell.getByTestId('list-pill')).toContainText(name('Table'));
      await expect(cell.getByTestId('list-pill')).toContainText('2R');
      await expect(cell.getByTestId('add-to-chip')).toHaveText('+');
      expect(await entryFor(request, list.id)).toMatchObject({ quantityReg: 2 });
    });

    test('a collection table keeps Locations and Lists as separate columns', async ({ page, request }) => {
      const list = await createTestList(request, `${MARKER}Collection table`);
      await addTestCard(request, list.id, CARD);
      await mockLocations(page, [{ id: 900001, name: 'E2E Binder', description: null, parentId: null, children: [] }]);
      await gotoTable(page, COLLECTION);

      const headers = await page.locator('thead th').allInnerTexts();
      const clean = headers.map((header) => header.trim());
      expect(clean).toContain('Locations');
      expect(clean).toContain('Lists');
      expect(clean.indexOf('Lists')).toBe(clean.indexOf('Locations') + 1);
      await expect(row(page).getByTestId('card-lists-cell').getByTestId('list-pill')).toContainText(
        name('Collection table'),
      );
    });
  });

  test.describe('the Lists display setting', () => {
    test('off hides the pills but keeps the chip, and card search stops asking for lists', async ({ page, request }) => {
      const list = await createTestList(request, `${MARKER}Setting`);
      await addTestCard(request, list.id, CARD, { quantityReg: 2 });
      await gotoCards(page, BROWSE);
      await expect(tile(page).getByTestId('list-pill')).toHaveCount(1);

      await page.getByRole('button', { name: 'Card Display Settings' }).click();
      const toggle = page.getByLabel('Lists');
      await expect(toggle).toBeChecked();
      await toggle.uncheck();
      await page.keyboard.press('Escape');

      await expect(tile(page).getByTestId('list-pill')).toHaveCount(0);
      await expect(tile(page).getByTestId('add-to-chip')).toHaveText('Add to...');

      // The table has its own Lists toggle. With both off nothing asks for lists.
      await page.getByTestId('view-mode-toggle-table').first().click();
      await expect(row(page)).toBeVisible();
      await expect(page.locator('thead th').filter({ hasText: /^Lists$/ })).toHaveCount(1);
      await page.getByRole('button', { name: 'Card Table Settings' }).click();
      await page.getByLabel('Lists').uncheck();
      await page.keyboard.press('Escape');
      await expect(page.locator('thead th').filter({ hasText: /^Lists$/ })).toHaveCount(0);
      await expect(page.getByTestId('card-lists-cell')).toHaveCount(0);

      const searches: string[] = [];
      page.on('request', (req) => {
        if (req.url().includes('/cards/search')) searches.push(req.postData() ?? '');
      });
      await page.reload();
      await expect(row(page)).toBeVisible({ timeout: 30000 });
      await page.waitForLoadState('networkidle');
      expect(searches.length).toBeGreaterThan(0);
      expect(searches.some((body) => body.includes('includeLists'))).toBe(false);
      await expect(page.locator('thead th').filter({ hasText: /^Lists$/ })).toHaveCount(0);

      // The chip still works with the setting off: the dialog looks the card's lists up itself.
      await page.getByTestId('view-mode-toggle-grid').first().click();
      await expect(tile(page)).toBeVisible();
      await expect(tile(page).getByTestId('list-pill')).toHaveCount(0);
      await openDialog(page);
      await chooseList(page, list.id);
      await expect(dialog(page).getByRole('heading', { name: 'Change Quantity on List' })).toBeVisible();
      await expect(regular(page)).toHaveValue('2');
      await plus(page, 'regular').click();
      await saveButton(page).click();
      await expect(page.getByText(`Updated Shivan Dragon on ${name('Setting')}`)).toBeVisible();
      await expect.poll(async () => (await entryFor(request, list.id))?.quantityReg).toBe(3);
    });

    test('is on by default', async ({ page }) => {
      await gotoCards(page, BROWSE);
      await page.getByRole('button', { name: 'Card Display Settings' }).click();
      await expect(page.getByLabel('Lists')).toBeChecked();
      await expect(page.getByLabel('Locations')).toBeVisible();
      await expect(page.getByLabel('"Add to..." button')).toBeChecked();
    });

    test('the "Add to..." button can be hidden, the pills stay, and it is remembered', async ({ page, request }) => {
      const list = await createTestList(request, `${MARKER}Hide chip`);
      await addTestCard(request, list.id, CARD);
      await gotoCards(page, BROWSE);
      await expect(tile(page).getByTestId('add-to-chip')).toBeVisible();

      await page.getByRole('button', { name: 'Card Display Settings' }).click();
      await page.getByLabel('"Add to..." button').uncheck();
      await page.keyboard.press('Escape');

      await expect(page.getByTestId('add-to-chip')).toHaveCount(0);
      const pill = tile(page).getByTestId('list-pill');
      await expect(pill).toContainText(name('Hide chip'));
      // A tile with nothing left to show has no empty row under it.
      await expect(tile(page, FIRST_CARD).getByTestId('card-add-to-row')).toHaveCount(0);

      // The pill still opens the dialog.
      await pill.click();
      await expect(dialog(page).getByRole('heading', { name: 'Change Quantity on List' })).toBeVisible();
      await dialog(page).getByRole('button', { name: 'Cancel' }).click();

      await page.reload();
      await expect(tile(page)).toBeVisible({ timeout: 30000 });
      await expect(page.getByTestId('add-to-chip')).toHaveCount(0);

      await page.getByRole('button', { name: 'Card Display Settings' }).click();
      await page.getByLabel('"Add to..." button').check();
      await page.keyboard.press('Escape');
      await expect(tile(page).getByTestId('add-to-chip')).toBeVisible();
    });
  });

  test.describe('mass add from More actions', () => {
    test('adds every card on a browse page to the list, adding to what is already there', async ({ page, request }) => {
      const list = await createTestList(request, `${MARKER}Mass`);
      // A second list, so the panel has nothing to start on.
      await createTestList(request, `${MARKER}Mass other`);
      await addTestCard(request, list.id, CARD, { quantityReg: 2 });
      await gotoCards(page, BROWSE);

      await openMassPanel(page);
      const panel = page.getByTestId('mass-add-list-panel');
      await expect(panel).toBeVisible();
      const pageCards = await panelCardCount(page);
      expect(pageCards).toBe(20);
      await expect(page.getByTestId('mass-add-list-apply')).toBeDisabled();

      await page.getByTestId('mass-add-list-select').click();
      await page.getByTestId(`mass-add-list-option-${list.id}`).click();
      await expect(page.getByTestId('mass-add-list-description')).toHaveText(
        `Will add 1 regular of ${pageCards} cards to "${name('Mass')}"`,
      );
      await expect(panel).toContainText('Cards already on the list get the quantity added to what they have.');
      await page.getByTestId('mass-add-list-apply').click();

      // Foil-only printings on the page have no regular copy to add, and the toast says so.
      const onPage = await shivanDragons(request, pageCards);
      const regularCapable = onPage.filter((card) => card.canBeNonFoil).length;
      const foilOnly = pageCards - regularCapable;
      const skipText = foilOnly > 0 ? `. ${foilOnly} skipped (no regular version)` : '';
      await expect(
        page.getByText(
          `Added ${regularCapable - 1} cards to ${name('Mass')}, added to 1 card already on it${skipText}`,
          { exact: true },
        ),
      ).toBeVisible();
      await expect(panel).toBeHidden();

      const saved = await getTestList(request, list.id);
      expect(saved.entries).toHaveLength(regularCapable);
      // 2 were there, 1 was added: not skipped, not replaced.
      expect(saved.entries.find((entry: { cardId: number }) => entry.cardId === CARD).quantityReg).toBe(3);
      const others = saved.entries.filter((entry: { cardId: number }) => entry.cardId !== CARD);
      expect(others.every((entry: { quantityReg: number; quantityFoil: number }) => entry.quantityReg === 1)).toBe(true);
      expect(others.every((entry: { quantityFoil: number }) => entry.quantityFoil === 0)).toBe(true);

      // The page shows the new pills without a reload.
      await expect(tile(page).getByTestId('list-pill')).toContainText('3R');
    });

    test('has regular and foil quantities, held to 0..9999, and reports foil skips', async ({ page, request }) => {
      const list = await createTestList(request, `${MARKER}Mass foil`);
      await gotoCards(page, BROWSE);
      await openMassPanel(page);
      const pageCards = await panelCardCount(page);

      const regular = page.getByTestId('mass-add-list-quantity-regular');
      const foil = page.getByTestId('mass-add-list-quantity-foil');
      await expect(regular).toHaveValue('1');
      await expect(foil).toHaveValue('0');
      for (const input of [regular, foil]) {
        await expect(input).toHaveAttribute('min', '0');
        await expect(input).toHaveAttribute('max', '9999');
      }
      await regular.fill('123456');
      await expect(regular).toHaveValue('9999');
      await regular.fill('-3');
      await expect(regular).toHaveValue('0');

      await page.getByTestId('mass-add-list-select').click();
      await page.getByTestId(`mass-add-list-option-${list.id}`).click();
      // Nothing to add with both at 0.
      await expect(page.getByTestId('mass-add-list-apply')).toBeDisabled();
      await expect(page.getByTestId('mass-add-list-description')).toHaveText('Set a quantity to add');

      await foil.fill('2');
      await expect(page.getByTestId('mass-add-list-description')).toHaveText(
        `Will add 2 foil of ${pageCards} cards to "${name('Mass foil')}"`,
      );
      await page.getByTestId('mass-add-list-apply').click();

      // Revised Shivan Dragon does not come in foil, so at least that one is skipped.
      const onPage = await shivanDragons(request, pageCards);
      const foilCapable = onPage.filter((card) => card.canBeFoil).length;
      expect(foilCapable).toBeLessThan(pageCards);
      await expect(page.getByText(`${pageCards - foilCapable} skipped (no foil version)`)).toBeVisible();
      await expect(page.getByText(`Added ${foilCapable} cards to ${name('Mass foil')}`)).toBeVisible();
      const saved = await getTestList(request, list.id);
      expect(saved.entries).toHaveLength(foilCapable);
      expect(saved.entries.find((entry: { cardId: number }) => entry.cardId === CARD)).toBeUndefined();
      expect(saved.entries.every((entry: { quantityFoil: number; quantityReg: number }) => entry.quantityFoil === 2)).toBe(
        true,
      );
    });

    test('Cancel closes the panel and adds nothing', async ({ page, request }) => {
      const list = await createTestList(request, `${MARKER}Mass cancel`);
      await gotoCards(page, BROWSE);
      await openMassPanel(page);
      await page.getByTestId('mass-add-list-select').click();
      await page.getByTestId(`mass-add-list-option-${list.id}`).click();
      await page.getByTestId('mass-add-list-cancel').click();
      await expect(page.getByTestId('mass-add-list-panel')).toBeHidden();
      expect((await getTestList(request, list.id)).entries).toHaveLength(0);
    });

    test('is in the collection page\'s More actions next to Mass Update', async ({ page, request }) => {
      const list = await createTestList(request, `${MARKER}Mass collection`);
      await gotoCards(page, COLLECTION);

      await page.getByTestId('collection-more-actions').first().click();
      await expect(page.getByRole('menuitem', { name: 'Mass Update' })).toBeVisible();
      await page.getByTestId('more-actions-lists').click();
      const pageCards = await panelCardCount(page);
      await page.getByTestId('mass-add-list-select').click();
      await page.getByTestId(`mass-add-list-option-${list.id}`).click();
      await page.getByTestId('mass-add-list-apply').click();

      const regularCapable = (await shivanDragons(request, pageCards)).filter((card) => card.canBeNonFoil).length;
      await expect(page.getByText(`Added ${regularCapable} cards to ${name('Mass collection')}`)).toBeVisible();
      expect((await getTestList(request, list.id)).entries).toHaveLength(regularCapable);
    });
  });

  test.describe('the Location or List menu', () => {
    test('offers Location with no location made, and is skipped on Browse', async ({ page, request }) => {
      await createTestList(request, `${MARKER}No locations`);
      await mockLocations(page, []);
      await gotoCards(page, COLLECTION);
      await tile(page).getByTestId('add-to-chip').click();
      await expect(page.getByTestId('add-to-menu').getByRole('menuitem')).toHaveCount(2);
      await expect(page.getByTestId('add-to-location')).toContainText('Location');
      await page.keyboard.press('Escape');

      // A card on Browse cannot go in a location, so there is nothing to ask.
      await gotoCards(page, BROWSE);
      await tile(page).getByTestId('add-to-chip').click();
      await expect(dialog(page).getByTestId('add-to-list-select')).toBeVisible();
      await expect(page.getByTestId('add-to-menu')).toHaveCount(0);
    });

    test('offers Location and List once there is one', async ({ page, request }) => {
      const list = await createTestList(request, `${MARKER}With locations`);
      await mockLocations(page, [{ id: 900001, name: 'E2E Binder', description: null, parentId: null, children: [] }]);
      await gotoCards(page, COLLECTION);
      await expect(page.getByText('Add card to location')).toHaveCount(0);
      await tile(page).getByTestId('add-to-chip').click();

      const menu = page.getByTestId('add-to-menu');
      await expect(menu.getByRole('menuitem')).toHaveCount(2);
      const locationItem = page.getByTestId('add-to-location');
      await expect(locationItem).toContainText('Location');
      await expect(page.getByTestId('add-to-list')).toHaveText('List');
      // Nothing opened behind the menu, and the tile did not open the card page.
      await expect(dialog(page)).toHaveCount(0);
      await expect(page).toHaveURL(/\/collections\/\d+\?/);

      const owned = await ownedQuantity(request, CARD);
      if (owned === 0) {
        // Nothing to put anywhere: the row is there but cannot be used, and says why.
        await expect(locationItem).toHaveAttribute('aria-disabled', 'true');
        await expect(locationItem).toContainText('None of this card in your collection');
      } else {
        await locationItem.click();
        await expect(menu).toBeHidden();
        await expect(page.getByRole('heading', { name: /Add Card to Location|Update Card Location/ })).toBeVisible();
        await page.getByRole('button', { name: 'Cancel' }).click();
        await tile(page).getByTestId('add-to-chip').click();
      }

      await page.getByTestId('add-to-list').click();
      await expect(menu).toBeHidden();
      await chooseList(page, list.id);
      await saveButton(page).click();
      await expect(tile(page).getByTestId('list-pill')).toContainText(name('With locations'));
      expect(await entryFor(request, list.id)).toMatchObject({ quantityReg: 1 });
    });

    test('Escape closes the menu and nothing opens', async ({ page, request }) => {
      await createTestList(request, `${MARKER}Escape`);
      await mockLocations(page, [{ id: 900001, name: 'E2E Binder', description: null, parentId: null, children: [] }]);
      await gotoCards(page, COLLECTION);
      await tile(page).getByTestId('add-to-chip').click();
      await expect(page.getByTestId('add-to-list')).toBeVisible();
      await page.keyboard.press('Escape');
      await expect(page.getByTestId('add-to-list')).toBeHidden();
      await expect(dialog(page)).toHaveCount(0);
    });

    test('is never on a browse page', async ({ page, request }) => {
      await createTestList(request, `${MARKER}Browse`);
      await mockLocations(page, [{ id: 900001, name: 'E2E Binder', description: null, parentId: null, children: [] }]);
      await gotoCards(page, BROWSE);
      await openDialog(page);
      await expect(page.getByTestId('add-to-menu')).toHaveCount(0);
    });
  });

  test.describe('card pages', () => {
    test('the collection card page has the chip and pills', async ({ page, request }) => {
      const list = await createTestList(request, `${MARKER}Card page`);
      await addTestCard(request, list.id, CARD, { quantityReg: 4 });
      await page.goto(`/collections/${LOCAL_TEST_USER_ID}/cards/shivan-dragon/${CARD}`);

      const addRow = page.getByTestId('card-add-to-row');
      await expect(addRow.getByTestId('list-pill')).toContainText(name('Card page'), { timeout: 30000 });
      await expect(addRow.getByTestId('list-pill')).toContainText('4R');
      await addRow.getByTestId('list-pill').click();
      await minus(page, 'regular').click();
      await saveButton(page).click();
      await expect(addRow.getByTestId('list-pill')).toContainText('3R');
      expect(await entryFor(request, list.id)).toMatchObject({ quantityReg: 3 });
    });

    test('the browse card page has the chip and pills', async ({ page, request }) => {
      const list = await createTestList(request, `${MARKER}Browse card page`);
      await page.goto(`/browse/cards/shivan-dragon/${CARD}`);

      const addRow = page.getByTestId('card-add-to-row');
      await expect(addRow.getByTestId('add-to-chip')).toHaveText('Add to list', { timeout: 30000 });
      await addRow.getByTestId('add-to-chip').click();
      await chooseList(page, list.id);
      await saveButton(page).click();
      await expect(addRow.getByTestId('list-pill')).toContainText(name('Browse card page'));
      expect(await entryFor(request, list.id)).toMatchObject({ quantityReg: 1 });
    });
  });

  test.describe('the list used last', () => {
    test('is never offered on a card as a chip of its own', async ({ page, request }) => {
      const list = await createTestList(request, `${MARKER}Unoffered`);
      await gotoCards(page, BROWSE);
      await rememberList(page, { id: list.id, name: name('Unoffered') });

      // A chip only names a list the card is on, the way a location pill does.
      await expect(page.getByTestId('quick-add-chip')).toHaveCount(0);
      await expect(page.getByTestId('list-pill')).toHaveCount(0);
      const tiles = await page.getByTestId('card-item').count();
      await expect(page.getByTestId('add-to-chip').filter({ hasText: 'Add to...' })).toHaveCount(tiles);
      await expect(page.getByText(name('Unoffered'))).toHaveCount(0);
    });

    test('is not remembered until a list has been used', async ({ page, request }) => {
      await createTestList(request, `${MARKER}Unused`);
      await createTestList(request, `${MARKER}Unused other`);
      await onlyThisFilesLists(page);
      await gotoCards(page, BROWSE);
      expect(await rememberedList(page)).toBeNull();
      await openDialog(page);
      // Two lists and neither used: the dialog starts on none, and Add waits for a choice.
      await expect(dialog(page).getByTestId('add-to-list-select')).not.toContainText('E2E');
      await expect(saveButton(page)).toBeDisabled();
    });

    test('the dialog starts on it for the next card, so adding is two clicks', async ({ page, request }) => {
      const list = await createTestList(request, `${MARKER}Quick`);
      await createTestList(request, `${MARKER}Quick other`);
      await gotoCards(page, BROWSE);

      await openDialog(page);
      await chooseList(page, list.id);
      await saveButton(page).click();
      await expect(tile(page).getByTestId('list-pill')).toHaveCount(1);
      expect(JSON.parse((await rememberedList(page)) ?? '{}')).toMatchObject({ id: list.id, name: name('Quick') });

      await openDialog(page, FIRST_CARD);
      await expect(dialog(page).getByTestId('add-to-list-select')).toContainText(name('Quick'));
      await expect(saveButton(page)).toBeEnabled();
      await saveButton(page).click();
      const other = tile(page, FIRST_CARD);
      await expect(other.getByTestId('list-pill')).toContainText(name('Quick'));
      await expect(other.getByTestId('list-pill')).toContainText('1R');
      await expect(page).toHaveURL(/\/browse\?/);
      expect(await entryFor(request, list.id, FIRST_CARD)).toMatchObject({ quantityReg: 1, quantityFoil: 0 });
      expect(await entryFor(request, list.id)).toMatchObject({ quantityReg: 1 });
    });

    test('the dialog does not start on it for a card that is already there', async ({ page, request }) => {
      const list = await createTestList(request, `${MARKER}Already on`);
      await createTestList(request, `${MARKER}Already on other`);
      await addTestCard(request, list.id, CARD, { quantityReg: 2 });
      await gotoCards(page, BROWSE);
      await rememberList(page, { id: list.id, name: name('Already on') });

      // "+" is for adding, so it does not open as an update of the list the card is on.
      await openDialog(page);
      await expect(dialog(page).getByRole('heading', { name: 'Add Card to List' })).toBeVisible();
      await expect(dialog(page).getByTestId('add-to-list-select')).not.toContainText(name('Already on'));
      await expect(saveButton(page)).toBeDisabled();
    });

    test('works from the table and from a card page', async ({ page, request }) => {
      const list = await createTestList(request, `${MARKER}Elsewhere`);
      await createTestList(request, `${MARKER}Elsewhere other`);
      await gotoTable(page, BROWSE);
      await rememberList(page, { id: list.id, name: name('Elsewhere') });

      const cell = row(page).getByTestId('card-lists-cell');
      await cell.getByTestId('add-to-chip').click();
      await expect(dialog(page).getByTestId('add-to-list-select')).toContainText(name('Elsewhere'));
      await saveButton(page).click();
      await expect(cell.getByTestId('list-pill')).toContainText('1R');
      expect(await entryFor(request, list.id)).toMatchObject({ quantityReg: 1 });

      await page.goto(`/browse/cards/shivan-dragon/${FIRST_CARD}`);
      const addRow = page.getByTestId('card-add-to-row');
      await expect(addRow.getByTestId('add-to-chip')).toBeVisible({ timeout: 30000 });
      await addRow.getByTestId('add-to-chip').click();
      await expect(dialog(page).getByTestId('add-to-list-select')).toContainText(name('Elsewhere'));
      await saveButton(page).click();
      await expect(addRow.getByTestId('list-pill')).toContainText(name('Elsewhere'));
      expect(await entryFor(request, list.id, FIRST_CARD)).toMatchObject({ quantityReg: 1 });
    });

    test('a list that has been deleted is forgotten when the dialog opens', async ({ page, request }) => {
      const list = await createTestList(request, `${MARKER}Deleted`);
      await gotoCards(page, BROWSE);
      await rememberList(page, { id: list.id, name: name('Deleted') });
      await deleteTestLists(request, MARKER);
      await createTestList(request, `${MARKER}Still here`);
      await createTestList(request, `${MARKER}Still here too`);

      await openDialog(page);
      await expect(dialog(page).getByTestId('add-to-list-select')).not.toContainText(name('Deleted'));
      await expect(saveButton(page)).toBeDisabled();
      await expect.poll(() => rememberedList(page)).toBeNull();
    });

    test('a list deleted while the dialog is open says so and adds nothing', async ({ page, request }) => {
      const list = await createTestList(request, `${MARKER}Gone`);
      await gotoCards(page, BROWSE);
      await openDialog(page);
      await chooseList(page, list.id);
      await deleteTestLists(request, MARKER);
      await saveButton(page).click();
      await expect(page.getByText('List not found')).toBeVisible();
      // The dialog stays open so nothing looks saved.
      await expect(dialog(page)).toBeVisible();
      await expect(tile(page).getByTestId('list-pill')).toHaveCount(0);
    });

    test('is not used for another account on the same browser, or from a broken value', async ({ page, request }) => {
      const list = await createTestList(request, `${MARKER}Not yours`);
      await createTestList(request, `${MARKER}Not yours other`);
      await onlyThisFilesLists(page);
      await gotoCards(page, BROWSE);

      await rememberList(page, { id: list.id, name: name('Not yours') }, 424242);
      await openDialog(page);
      await expect(dialog(page).getByTestId('add-to-list-select')).not.toContainText('E2E');
      await dialog(page).getByRole('button', { name: 'Cancel' }).click();

      await page.evaluate(() => {
        window.localStorage.setItem('mtgcb_last_list', '{"userId":1337,"id":"<img src=x onerror=alert(1)>","name":5}');
        window.dispatchEvent(new Event('mtgcb-last-list-change'));
      });
      await openDialog(page);
      await expect(dialog(page).getByTestId('add-to-list-select')).not.toContainText('E2E');
      await expect(saveButton(page)).toBeDisabled();
    });

    test('follows a rename, and forgets a list deleted from its settings', async ({ page, request }) => {
      const list = await createTestList(request, `${MARKER}Rename me`);
      await gotoCards(page, BROWSE);
      await rememberList(page, { id: list.id, name: name('Rename me') });

      await page.goto(`/lists/${list.id}`);
      await page.getByTestId('list-settings-button').click();
      await page.getByTestId('list-settings-name').fill(name('Renamed'));
      await page.getByTestId('list-settings-save').click();
      await expect(page.getByTestId('list-name')).toHaveText(name('Renamed'));
      expect(JSON.parse((await rememberedList(page)) ?? '{}')).toMatchObject({ id: list.id, name: name('Renamed') });

      await page.getByTestId('list-settings-button').click();
      await page.getByTestId('list-delete-button').click();
      await page.getByTestId('list-delete-confirm').click();
      await page.waitForURL(/\/lists$/);
      expect(await rememberedList(page)).toBeNull();
    });
  });

  test.describe('the Add all to list button', () => {
    test('is a named button on a wide screen and an icon with the same name on a narrow one', async ({ page }) => {
      await gotoCards(page, BROWSE);
      const button = page.getByTestId('browse-add-all-to-list').first();
      await expect(button).toHaveText('Add all to list');
      await expect(button).toHaveAttribute('aria-label', 'Add all to a list');
      await button.click();
      await expect(page.getByTestId('mass-add-list-panel')).toBeVisible();
      // A second click closes the panel again.
      await button.click();
      await expect(page.getByTestId('mass-add-list-panel')).toBeHidden();

      await page.setViewportSize({ width: 390, height: 844 });
      const narrow = page.getByTestId('browse-add-all-to-list').first();
      await expect(narrow).toBeVisible();
      await expect(narrow).toHaveText('');
      await expect(narrow).toHaveAttribute('aria-label', 'Add all to a list');
    });

    test('the panel keeps Apply where it is when a list is picked, and a mass add is remembered', async ({ page, request }) => {
      const list = await createTestList(request, `${MARKER}Steady`);
      await createTestList(request, `${MARKER}Steady other`);
      await gotoCards(page, BROWSE);
      await openMassPanel(page);
      const apply = page.getByTestId('mass-add-list-apply');
      await expect(apply).toBeDisabled();
      const before = await apply.boundingBox();

      await page.getByTestId('mass-add-list-select').click();
      await page.getByTestId(`mass-add-list-option-${list.id}`).click();
      await expect(apply).toBeEnabled();
      const after = await apply.boundingBox();
      expect(Math.abs((after?.y ?? 0) - (before?.y ?? -100))).toBeLessThan(2);

      await apply.click();
      await expect(page.getByTestId('mass-add-list-panel')).toBeHidden();
      expect(JSON.parse((await rememberedList(page)) ?? '{}')).toMatchObject({ id: list.id });

      // Opening it again starts on that list.
      await openMassPanel(page);
      await expect(page.getByTestId('mass-add-list-select')).toContainText(name('Steady'));
    });

    test('the collection page menu calls it the same thing', async ({ page }) => {
      await gotoCards(page, COLLECTION);
      await page.getByTestId('collection-more-actions').first().click();
      await expect(page.getByTestId('more-actions-lists')).toHaveText('Add all to a list');
    });
  });

  test.describe('on a phone', () => {
    test('the dialog fits the screen and adds the card', async ({ page, request }) => {
      const list = await createTestList(request, `${MARKER}Phone`);
      await page.setViewportSize({ width: 390, height: 844 });
      // One tile per row on a phone, so use the first card on the page.
      await page.goto(BROWSE);
      await expect(tile(page, FIRST_CARD)).toBeVisible({ timeout: 30000 });
      await openDialog(page, FIRST_CARD);
      await chooseList(page, list.id);

      const paper = dialog(page).locator('.MuiDialog-paper');
      const box = await paper.boundingBox();
      expect(box?.x ?? -1).toBeGreaterThanOrEqual(0);
      expect((box?.x ?? 0) + (box?.width ?? 999)).toBeLessThanOrEqual(390);
      await expect(saveButton(page)).toBeInViewport();
      await expect(regular(page)).toBeInViewport();
      await expect(foil(page)).toBeInViewport();
      // Nothing scrolls sideways.
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);

      await saveButton(page).click();
      await expect(dialog(page)).toHaveCount(0);
      await expect(tile(page, FIRST_CARD).getByTestId('list-pill')).toContainText(name('Phone'));
      expect(await entryFor(request, list.id, FIRST_CARD)).toMatchObject({ quantityReg: 1 });
    });

    test('on a desktop it is the same width as the location dialog', async ({ page, request }) => {
      await createTestList(request, `${MARKER}Desktop`);
      await gotoCards(page, BROWSE);
      await openDialog(page);
      await expect.poll(async () => (await dialog(page).locator('.MuiDialog-paper').boundingBox())?.width).toBe(600);
    });
  });
});

// The panel's heading says how many cards are on the page. The grid is virtualized, so counting
// tiles would only count the ones scrolled into view.
async function panelCardCount(page: Page): Promise<number> {
  const heading = page.getByTestId('mass-add-list-panel').getByText(/Add \d+ Cards? on this Page to a List/);
  await expect(heading).toBeVisible();
  return Number(((await heading.innerText()).match(/Add (\d+) Card/) ?? [])[1]);
}

interface FinishInfo {
  id: string;
  canBeFoil: boolean;
  canBeNonFoil: boolean;
}

// The cards the browse page shows for "Shivan Dragon", in its default order (oldest first).
async function shivanDragons(request: APIRequestContext, limit: number): Promise<FinishInfo[]> {
  const response = await request.post(`${API}/cards/search`, {
    data: {
      name: 'Shivan Dragon',
      limit,
      offset: 0,
      sortBy: 'releasedAt',
      sortDirection: 'asc',
      select: ['id', 'canBeFoil', 'canBeNonFoil'],
    },
  });
  return (await response.json()).data.cards;
}

async function ownedQuantity(request: APIRequestContext, cardId: number): Promise<number> {
  const response = await request.post(`${API}/cards/search`, {
    headers: { cookie: `MTGCB_AuthToken=${getLocalTestJwt()}` },
    data: {
      id: String(cardId),
      userId: LOCAL_TEST_USER_ID,
      priceType: 'market',
      limit: 1,
      select: ['id', 'quantityReg', 'quantityFoil'],
    },
  });
  const card = (await response.json()).data?.cards?.[0];
  return (card?.quantityReg ?? 0) + (card?.quantityFoil ?? 0);
}

// Stands in for the user's locations so the test does not have to add or delete real ones.
async function mockLocations(page: Page, locations: unknown[]): Promise<void> {
  await page.route(`${API}/locations/hierarchy*`, async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ success: true, data: locations }),
    });
  });
}
