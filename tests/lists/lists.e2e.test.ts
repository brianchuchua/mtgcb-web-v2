import { APIRequestContext, Locator, Page, expect, test } from '@playwright/test';
import { LOCAL_TEST_USER_ID, authenticateAsLocalTestUser, getLocalTestJwt } from '../utils/auth';
import {
  TEST_CARDS,
  addTestCard,
  createTestList,
  deleteTestLists,
  getTestList,
  getTestLists,
  setTestCard,
} from '../utils/lists';

// The Lists page and a list as its owner sees it. Runs as local user 1337 against the real local
// API. Every list is made here and deleted afterwards.
const MARKER = 'owner ';

// The row's minus and plus show a click at once and save it after a short pause, so what the API
// holds is asked for until it matches.
const expectSaved = (request: APIRequestContext, listId: number, expected: Record<string, unknown>) =>
  expect
    .poll(async () => (await getTestList(request, listId)).entries[0], { timeout: 10000 })
    .toMatchObject(expected);

// The dialog's printing box: a type-to-find dropdown. `typed` narrows it, which a card with more
// printings than the box draws at once needs.
const printingBox = (page: Page) => page.getByTestId('entry-quantity-dialog').getByRole('combobox', { name: 'Printing' });
const pickPrinting = async (page: Page, option: string | number, typed?: string) => {
  await printingBox(page).click();
  if (typed) await printingBox(page).fill(typed);
  await page.getByTestId(`entry-printing-option-${option}`).click();
};
// The printing asks before it changes. The rest of the dialog saves by itself, so Done only closes.
const changePrintingAndClose = async (page: Page) => {
  await page.getByTestId('entry-printing-apply').click();
  await expect(page.getByTestId('entry-printing-confirm')).toHaveCount(0);
  await page.getByTestId('entry-quantity-done').click();
  await expect(page.getByTestId('entry-quantity-dialog')).toHaveCount(0);
};

// Another printing of a card on a list, through the same endpoint the dialog's dropdown reads.
const otherPrintingOf = async (request: APIRequestContext, listId: number, cardId: number): Promise<number> => {
  const response = await request.get(`http://local.mtgcb.com:5000/lists/${listId}/cards/${cardId}/printings`, {
    headers: { Cookie: `MTGCB_AuthToken=${getLocalTestJwt()}` },
  });
  const printings = (await response.json()).data as { cardId: number; canBeNonFoil: boolean }[];
  const other = printings.find((printing) => printing.cardId !== cardId && printing.canBeNonFoil);
  if (!other) throw new Error('No other printing found');
  return other.cardId;
};

// How many of a card are on the list is a button in its row. It opens Regular and Foil boxes.
const boxes = (page: Page) => page.getByTestId('list-quantity-popover');
// The list's own half. The panel has the collection's Regular and Foils boxes under it.
const listBoxes = (page: Page) => boxes(page).getByTestId('list-quantity-boxes');
const step = (page: Page, finish: 'regular' | 'foil', direction: 'plus' | 'minus') =>
  boxes(page)
    .getByLabel(direction === 'plus' ? 'Increase quantity' : 'Decrease quantity')
    .nth(finish === 'regular' ? 0 : 1);
const openQuantity = async (page: Page, row: Locator) => {
  await row.getByTestId('list-entry-quantity').click();
  await expect(boxes(page)).toBeVisible();
  // The panel grows into place. Clicks by position have to wait for it to stop moving.
  await page.waitForTimeout(350);
};

// A real card that comes in both finishes and that TCGplayer has a set code for.
async function findCardWithBothFinishes(request: APIRequestContext): Promise<{
  id: number;
  name: string;
  tcgplayerName: string | null;
  tcgplayerSetCode: string;
}> {
  const response = await request.post('http://local.mtgcb.com:5000/cards/search', {
    data: {
      canBeFoil: true,
      canBeNonFoil: true,
      limit: 50,
      sortBy: 'name',
      sortDirection: 'asc',
      select: ['id', 'name', 'tcgplayerName', 'tcgplayerSetCode', 'canBeFoil', 'canBeNonFoil'],
    },
  });
  const cards = (await response.json()).data.cards as any[];
  const card = cards.find((item) => item.canBeFoil && item.canBeNonFoil && item.tcgplayerSetCode);
  if (!card) throw new Error('No card with both finishes and a TCGplayer set code in the first page of results');
  return { ...card, id: Number(card.id) };
}
const name = (label: string) => `E2E ${MARKER}${label}`;

// A real card that comes in both finishes, so a list row can carry regular and foil copies.
const firstFoilCapableCard = async (request: APIRequestContext): Promise<number> => {
  const response = await request.post('http://local.mtgcb.com:5000/cards/search', {
    data: { name: 'Serra Angel', limit: 100, offset: 0, select: ['id', 'canBeFoil', 'canBeNonFoil'] },
  });
  const cards: { id: string; canBeFoil: boolean; canBeNonFoil: boolean }[] = (await response.json()).data?.cards ?? [];
  const card = cards.find((option) => option.canBeFoil && option.canBeNonFoil);
  if (!card) throw new Error('No Serra Angel printing with both finishes in the local database');
  return Number(card.id);
};

test.describe('Lists', () => {
  test.describe.configure({ mode: 'serial' });

  test.beforeEach(async ({ context, request }) => {
    test.skip(!getLocalTestJwt(), 'E2E_TEST_JWT_1337 not set');
    await authenticateAsLocalTestUser(context);
    await deleteTestLists(request, MARKER);
  });

  test.afterEach(async ({ request }) => {
    if (getLocalTestJwt()) await deleteTestLists(request, MARKER);
  });

  test.describe('Lists page', () => {
    test('sends a logged-out visitor to the login page', async ({ browser }) => {
      const context = await browser.newContext();
      const page = await context.newPage();
      await page.goto('http://local.mtgcb.com:3000/lists');
      await page.waitForURL(/\/login\?redirectTo=%2Flists/);
      await context.close();
    });

    test('has a Lists item in the menu that opens the page', async ({ page }) => {
      await page.setViewportSize({ width: 1440, height: 900 });
      await page.goto('/');
      await page.waitForLoadState('networkidle');
      const item = page.getByTestId('sidenav-lists');
      if (!(await item.isVisible())) {
        await page.getByText('Manage Collection').first().click();
      }
      await item.click();
      await page.waitForURL(/\/lists$/);
      await expect(page.getByRole('heading', { name: 'Lists', level: 1 })).toBeVisible();
    });

    test('shows each list with its kind, sharing, and totals', async ({ page, request }) => {
      const wishlist = await createTestList(request, `${MARKER}Wishlist card`, { note: 'A note on the card' });
      await addTestCard(request, wishlist.id, TEST_CARDS.lightningBolt, { quantityReg: 4 });
      await setTestCard(request, wishlist.id, TEST_CARDS.lightningBolt, { doneReg: 1 });
      await createTestList(request, `${MARKER}Plain card`, { type: 'plain' });
      await createTestList(request, `${MARKER}Trade card`, { type: 'trade', visibility: 'link' });

      await page.goto('/lists');
      const card = (label: string) => page.getByTestId('list-card').filter({ hasText: name(label) });

      await expect(card('Wishlist card')).toBeVisible();
      await expect(card('Wishlist card').getByTestId('list-type-tag')).toHaveText('Wishlist');
      await expect(card('Wishlist card').getByTestId('list-visibility-tag')).toHaveText('Private');
      await expect(card('Wishlist card')).toContainText('A note on the card');
      await expect(card('Wishlist card').getByTestId('list-card-count')).toContainText('3 still wanted');
      await expect(card('Wishlist card').getByTestId('list-card-count')).toContainText('1 acquired');

      // A plain list carries no kind label.
      await expect(card('Plain card').getByTestId('list-type-tag')).toHaveCount(0);
      await expect(card('Plain card').getByTestId('list-card-count')).toContainText('0 cards');

      await expect(card('Trade card').getByTestId('list-type-tag')).toHaveText('Trade List');
      await expect(card('Trade card').getByTestId('list-visibility-tag')).toHaveText('Shared link');
    });

    test('opens a list from its name', async ({ page, request }) => {
      const list = await createTestList(request, `${MARKER}Open me`);
      await page.goto('/lists');
      await page.getByTestId('list-card-name').filter({ hasText: name('Open me') }).click();
      await page.waitForURL(new RegExp(`/lists/${list.id}$`));
      await expect(page.getByTestId('list-name')).toHaveText(name('Open me'));
    });
  });

  test.describe('Create List', () => {
    test('starts on a plain list, and Create is off only until there is a name', async ({ page }) => {
      await page.goto('/lists');
      await page.getByTestId('create-list-button').click();
      const dialog = page.getByTestId('create-list-dialog');

      await expect(dialog.getByTestId('create-list-type-plain')).toHaveAttribute('aria-checked', 'true');
      for (const type of ['wishlist', 'trade']) {
        await expect(dialog.getByTestId(`create-list-type-${type}`)).toHaveAttribute('aria-checked', 'false');
      }
      await expect(page.getByTestId('create-list-submit')).toBeDisabled();

      await page.getByTestId('create-list-name').fill(name('Has a name'));
      await expect(page.getByTestId('create-list-submit')).toBeEnabled();

      await dialog.getByTestId('create-list-type-trade').click();
      await expect(dialog.getByTestId('create-list-type-trade')).toHaveAttribute('aria-checked', 'true');
      await expect(dialog.getByTestId('create-list-type-plain')).toHaveAttribute('aria-checked', 'false');

      await page.getByTestId('create-list-name').fill('   ');
      await expect(page.getByTestId('create-list-submit')).toBeDisabled();
    });

    test('a name and Enter is enough, and the next list starts on the kind made last', async ({ page, request }) => {
      await page.goto('/lists');
      await page.getByTestId('create-list-button').click();
      await page.getByTestId('create-list-type-wishlist').click();
      await page.getByTestId('create-list-name').fill(name('Made with Enter'));
      await page.getByTestId('create-list-name').press('Enter');

      await page.waitForURL(/\/lists\/\d+$/);
      await expect(page.getByTestId('list-name')).toHaveText(name('Made with Enter'));
      const created = (await getTestLists(request)).filter((list) => list.name === name('Made with Enter'));
      // Enter made it once, not twice.
      expect(created).toHaveLength(1);
      expect(created[0]).toMatchObject({ type: 'wishlist' });

      await page.goto('/lists');
      await page.getByTestId('create-list-button').click();
      const dialog = page.getByTestId('create-list-dialog');
      await expect(dialog.getByTestId('create-list-type-wishlist')).toHaveAttribute('aria-checked', 'true');

      // Enter with no name does nothing.
      await page.getByTestId('create-list-name').press('Enter');
      await expect(dialog).toBeVisible();
      await expect(page).toHaveURL(/\/lists$/);

      // Enter in the note is a new line, not Create.
      await page.getByTestId('create-list-name').fill(name('Note with lines'));
      await page.getByTestId('create-list-note').fill('One');
      await page.getByTestId('create-list-note').press('Enter');
      await page.getByTestId('create-list-note').pressSequentially('Two');
      await expect(dialog).toBeVisible();
      await expect(page.getByTestId('create-list-note')).toHaveValue('One\nTwo');
      expect((await getTestLists(request)).some((list) => list.name === name('Note with lines'))).toBe(false);
    });

    test('creates the list and opens it', async ({ page, request }) => {
      await page.goto('/lists');
      await page.getByTestId('create-list-button').click();
      await page.getByTestId('create-list-name').fill(name('Made in the dialog'));
      await page.getByTestId('create-list-type-wishlist').click();
      await page.getByTestId('create-list-note').fill('From the create dialog');
      await page.getByTestId('create-list-submit').click();

      await page.waitForURL(/\/lists\/\d+$/);
      await expect(page.getByTestId('list-name')).toHaveText(name('Made in the dialog'));
      await expect(page.getByTestId('list-note')).toHaveText('From the create dialog');
      await expect(page.getByTestId('list-type-tag')).toHaveText('Wishlist');

      const created = (await getTestLists(request)).find((list) => list.name === name('Made in the dialog'));
      expect(created).toMatchObject({ type: 'wishlist', tracking: 'collection', visibility: 'private', note: 'From the create dialog' });
    });

    test('keeps password managers from offering a person’s name for the list name', async ({ page, request }) => {
      await page.goto('/lists');
      await page.getByTestId('create-list-button').click();
      for (const testId of ['create-list-name', 'create-list-note']) {
        const field = page.getByTestId(testId);
        await expect(field).toHaveAttribute('autocomplete', 'off');
        await expect(field).toHaveAttribute('data-1p-ignore', 'true');
        await expect(field).toHaveAttribute('data-lpignore', 'true');
        await expect(field).toHaveAttribute('data-bwignore', 'true');
        // Not "name": that is what a manager reads as a person's name.
        await expect(field).not.toHaveAttribute('name', 'name');
      }
      await expect(page.getByLabel('List name')).toBeVisible();
      await page.keyboard.press('Escape');

      const list = await createTestList(request, `${MARKER}Autofill`);
      await page.goto(`/lists/${list.id}`);
      await page.getByTestId('list-settings-button').click();
      await expect(page.getByTestId('list-settings-name')).toHaveAttribute('data-1p-ignore', 'true');
      await expect(page.getByTestId('list-settings-name')).toHaveAttribute('autocomplete', 'off');
    });

    test('limits the name to 255 characters and the note to 1000', async ({ page }) => {
      await page.goto('/lists');
      await page.getByTestId('create-list-button').click();
      await expect(page.getByTestId('create-list-name')).toHaveAttribute('maxlength', '255');
      await expect(page.getByTestId('create-list-note')).toHaveAttribute('maxlength', '1000');

      await page.getByTestId('create-list-name').fill('x'.repeat(300));
      expect((await page.getByTestId('create-list-name').inputValue()).length).toBe(255);
    });

    test('says so when the name is already taken, and keeps the dialog open', async ({ page, request }) => {
      await createTestList(request, `${MARKER}Taken`);
      await page.goto('/lists');
      await page.getByTestId('create-list-button').click();
      await page.getByTestId('create-list-name').fill(name('Taken'));
      await page.getByTestId('create-list-type-plain').click();
      await page.getByTestId('create-list-submit').click();

      await expect(page.getByTestId('create-list-error')).toContainText('List with this name already exists');
      await expect(page.getByTestId('create-list-dialog')).toBeVisible();
      await expect(page).toHaveURL(/\/lists$/);
    });
  });

  test.describe('A list, as its owner', () => {
    test('ticks a single copy off with a checkbox and moves it to the finished tab', async ({ page, request }) => {
      const list = await createTestList(request, `${MARKER}Ticking`);
      await addTestCard(request, list.id, TEST_CARDS.serraAngel, { quantityReg: 1 });
      await addTestCard(request, list.id, TEST_CARDS.counterspell, { quantityReg: 1 });

      await page.goto(`/lists/${list.id}`);
      const open = page.getByTestId('list-entry-table');
      await expect(open.getByTestId('list-entry-row')).toHaveCount(2);
      await expect(page.getByTestId('list-stat-remaining')).toHaveText('2 cards');

      // The box follows the server: it changes once the tick is saved, so click it rather than check().
      await open.locator(`[data-card-id="${TEST_CARDS.serraAngel}"]`).getByTestId('list-entry-tick').click();

      await expect(page.getByTestId('list-tab-done')).toHaveText('Acquired · 1');
      await expect(page.getByTestId('list-tab-open')).toHaveText('Still wanted · 1');
      await expect(open.getByTestId('list-entry-row')).toHaveCount(1);
      await page.getByTestId('list-tab-done').click();
      await expect(page.getByTestId('list-entry-table-done').getByTestId('list-entry-name')).toHaveText('Serra Angel');
      await expect(page.getByTestId('list-stat-remaining')).toHaveText('1 card');
      await expect(page.getByTestId('list-stat-have')).toHaveText('1 card');
      expect((await getTestList(request, list.id)).entries.find((e: any) => e.cardId === TEST_CARDS.serraAngel).doneReg).toBe(1);

      await page
        .getByTestId('list-entry-table-done')
        .locator(`[data-card-id="${TEST_CARDS.serraAngel}"]`)
        .getByTestId('list-entry-tick')
        .click();
      await expect(page.getByTestId('list-tabs')).toHaveCount(0);
      await expect(open.getByTestId('list-entry-row')).toHaveCount(2);
    });

    test('one checkbox marks the whole card, however many copies and whichever finishes', async ({ page, request }) => {
      const list = await createTestList(request, `${MARKER}One box`);
      await addTestCard(request, list.id, TEST_CARDS.lightningBolt, { quantityReg: 4 });
      await setTestCard(request, list.id, TEST_CARDS.lightningBolt, { quantityFoil: 2, allowAnyFinish: true });

      await page.goto(`/lists/${list.id}`);
      const row = page.locator(`[data-card-id="${TEST_CARDS.lightningBolt}"]`);
      // No box or count for each finish: the card is done or it is not.
      await expect(row.getByRole('checkbox')).toHaveCount(1);
      await expect(row.getByTestId('list-entry-tick')).not.toBeChecked();
      await expect(row).not.toContainText('of 4');

      await row.getByTestId('list-entry-tick').click();
      const done = page.getByTestId('list-entry-table-done').locator(`[data-card-id="${TEST_CARDS.lightningBolt}"]`);
      await expect(done.getByTestId('list-entry-tick')).toBeChecked({ timeout: 10000 });
      expect((await getTestList(request, list.id)).entries[0]).toMatchObject({ doneReg: 4, doneFoil: 2 });
      await expect(page.getByTestId('list-stat-have')).toHaveText('6 cards');

      await done.getByTestId('list-entry-tick').click();
      await expect(row.getByTestId('list-entry-tick')).not.toBeChecked({ timeout: 10000 });
      await expect(page.getByTestId('list-tabs')).toHaveCount(0);
      expect((await getTestList(request, list.id)).entries[0]).toMatchObject({ doneReg: 0, doneFoil: 0 });
    });

    test('a card only partly checked off before shows as not done, and one click finishes it', async ({ page, request }) => {
      const list = await createTestList(request, `${MARKER}Partly`);
      await addTestCard(request, list.id, TEST_CARDS.lightningBolt, { quantityReg: 4 });
      await setTestCard(request, list.id, TEST_CARDS.lightningBolt, { doneReg: 2 });

      await page.goto(`/lists/${list.id}`);
      const row = page.locator(`[data-card-id="${TEST_CARDS.lightningBolt}"]`);
      await expect(row.getByTestId('list-entry-tick')).not.toBeChecked();
      await row.getByTestId('list-entry-tick').click();
      await expect
        .poll(async () => (await getTestList(request, list.id)).entries[0].doneReg, { timeout: 10000 })
        .toBe(4);
    });

    test('adds, edits and clears a note from the row menu', async ({ page, request }) => {
      const list = await createTestList(request, `${MARKER}Notes`);
      await addTestCard(request, list.id, TEST_CARDS.serraAngel, { quantityReg: 1 });

      await page.goto(`/lists/${list.id}`);
      await page.getByTestId('list-entry-menu').click();
      await expect(page.getByTestId('entry-menu-note')).toHaveText('Add a note');
      await page.getByTestId('entry-menu-note').click();
      await expect(page.getByTestId('entry-note-input')).toHaveAttribute('maxlength', '1000');
      await page.getByTestId('entry-note-input').fill('Only if it drops under $20');
      await page.getByTestId('entry-note-save').click();
      await expect(page.getByTestId('list-entry-note')).toHaveText('“Only if it drops under $20”');

      await page.getByTestId('list-entry-menu').click();
      await expect(page.getByTestId('entry-menu-note')).toHaveText('Edit note');
      await page.getByTestId('entry-menu-note').click();
      await expect(page.getByTestId('entry-note-input')).toHaveValue('Only if it drops under $20');
      await page.getByTestId('entry-note-input').fill('');
      await page.getByTestId('entry-note-save').click();
      await expect(page.getByTestId('list-entry-note')).toHaveCount(0);
      expect((await getTestList(request, list.id)).entries[0].note).toBeNull();
    });

    test('changes quantity and printing, and holds the quantity to 0..9999', async ({ page, request }) => {
      const list = await createTestList(request, `${MARKER}Quantity`);
      await addTestCard(request, list.id, TEST_CARDS.solRing, { quantityReg: 1 });

      await page.goto(`/lists/${list.id}`);
      await page.getByTestId('list-entry-menu').click();
      await page.getByTestId('entry-menu-quantity').click();

      // The same Regular and Foils boxes as the Add Card to List dialog.
      const quantityBoxes = page.getByTestId('entry-quantity-boxes');
      // No lighter layer on the dialog: with one, the minus and plus look darker than the dialog.
      const overlay = await page
        .getByTestId('entry-quantity-dialog')
        .locator('.MuiDialog-paper')
        .evaluate((paper) => getComputedStyle(paper).backgroundImage);
      // Flat paper is 'none' or a see-through gradient, never one with any white in it.
      expect(overlay === 'none' || !/rgba\([^)]*, 0?\.\d*[1-9]\d*\)|rgb\(/.test(overlay)).toBe(true);
      const regular = quantityBoxes.getByRole('spinbutton', { name: 'Regular' });
      await expect(regular).toHaveAttribute('min', '0');
      await expect(regular).toHaveAttribute('max', '9999');
      await expect(quantityBoxes.getByLabel('Increase quantity')).toHaveCount(2);
      await regular.fill('123456');
      await regular.blur();
      await expect(regular).toHaveValue('9999');
      await regular.fill('3');
      await regular.blur();
      // Saved by itself, with the dialog still open.
      await expectSaved(request, list.id, { quantityReg: 3 });
      // Sol Ring in Revised does not come in foil.
      await expect(quantityBoxes.getByRole('spinbutton', { name: 'Foils' })).toBeDisabled();

      // Printing is one dropdown: "Any printing", then every printing of the card. It starts on
      // the printing the card is, with that printing's picture beside it.
      await expect(printingBox(page)).toHaveValue(/^Revised Edition/);
      await expect(page.getByTestId('entry-printing-image')).toHaveAttribute('src', new RegExp(`/${TEST_CARDS.solRing}\\.jpg`));
      await printingBox(page).click();
      await expect(page.getByTestId('entry-printing-option-any')).toContainText('Cheapest:');
      // Sol Ring has more printings than the box draws at once: it says how many and to type.
      await expect(page.locator('[data-testid^="entry-printing-option-"]')).toHaveCount(101);
      await expect(page.getByTestId('entry-printing-many')).toHaveText(/^\d+ printings\. Type a set name to find one\.$/);
      // Typing a set name finds a printing that was not drawn, and "Any printing" stays on offer.
      await printingBox(page).fill('Revised');
      await expect(page.getByTestId(`entry-printing-option-${TEST_CARDS.solRing}`)).toContainText('Revised Edition');
      await expect(page.getByTestId('entry-printing-option-any')).toBeVisible();
      await page.getByTestId('entry-printing-option-any').click();
      await expect(printingBox(page)).toHaveValue('Any printing');
      // The printing is the one thing that asks first. Cancel puts the box back.
      await expect(page.getByTestId('entry-printing-ask')).toHaveText('Change to Any printing?');
      await page.getByTestId('entry-printing-cancel').click();
      await expect(printingBox(page)).toHaveValue(/^Revised Edition/);
      await expect(page.getByTestId('entry-printing-confirm')).toHaveCount(0);
      expect((await getTestList(request, list.id)).entries[0].printing).toBe('exact');
      await pickPrinting(page, 'any');
      await changePrintingAndClose(page);

      const row = page.locator(`[data-card-id="${TEST_CARDS.solRing}"]`);
      await expect(row.getByTestId('list-entry-quantity')).toHaveText('3');
      await expect(row).toContainText('Any printing');
      await expect(row).toContainText('cheapest of');
      expect((await getTestList(request, list.id)).entries[0]).toMatchObject({ quantityReg: 3, printing: 'any' });
    });

    test('an any-printing card is pinned to the printing picked, and what is shown is what is pinned', async ({ page, request }) => {
      const list = await createTestList(request, `${MARKER}Pin printing`);
      await addTestCard(request, list.id, TEST_CARDS.solRing, { quantityReg: 2, printing: 'any', note: 'Keep me' });
      const any = (await getTestList(request, list.id)).entries[0];
      const cheapest = any.cheapestCardId as number;
      expect(cheapest).not.toBe(TEST_CARDS.solRing);

      await page.goto(`/lists/${list.id}`);
      // The name opens the printing in the picture, not the one the card was added as.
      await expect(page.getByTestId('list-entry-name')).toHaveAttribute('href', new RegExp(`/${cheapest}$`));
      await page.getByTestId('list-entry-menu').click();
      await page.getByTestId('entry-menu-quantity').click();
      const dialog = page.getByTestId('entry-quantity-dialog');
      await expect(printingBox(page)).toHaveValue('Any printing');
      // Nothing names the printing it was first added as.
      await expect(dialog).not.toContainText('Revised Edition');
      await expect(dialog).not.toContainText('exact printing');
      await expect(page.getByTestId('entry-printing-image')).toHaveAttribute('src', new RegExp(`/${cheapest}\\.jpg`));

      // Pick the cheapest printing by name: the picture stays, and the card is now that printing.
      const picked = `${any.cheapestSetName}`;
      await pickPrinting(page, cheapest, picked);
      expect((await printingBox(page).inputValue()).startsWith(picked)).toBe(true);
      await page.getByTestId('entry-printing-apply').click();
      // The dialog stays open on the card under its new printing.
      await expect(page.getByTestId('entry-printing-confirm')).toHaveCount(0);
      await expect(dialog.getByTestId('entry-quantity-printing')).toHaveText(picked);
      await expect(dialog.getByTestId('entry-quantity-boxes').getByRole('spinbutton', { name: 'Regular' })).toHaveValue('2');
      await page.getByTestId('entry-quantity-done').click();
      await expect(dialog).toHaveCount(0);

      const row = page.locator(`[data-testid="list-entry-row"][data-card-id="${cheapest}"]`);
      await expect(row).toBeVisible();
      await expect(row).not.toContainText('Any printing');
      await expect(row.getByTestId('list-entry-image')).toHaveAttribute('src', new RegExp(`/${cheapest}\\.jpg`));
      await expect(row.getByTestId('list-entry-note')).toContainText('Keep me');
      expect((await getTestList(request, list.id)).entries).toEqual([
        expect.objectContaining({ cardId: cheapest, printing: 'exact', quantityReg: 2, note: 'Keep me' }),
      ]);

      // And back to any printing from there.
      await page.getByTestId('list-entry-menu').click();
      await page.getByTestId('entry-menu-quantity').click();
      expect((await printingBox(page).inputValue()).startsWith(picked)).toBe(true);
      await pickPrinting(page, 'any');
      await changePrintingAndClose(page);
      await expect(row).toContainText('Any printing');
      expect((await getTestList(request, list.id)).entries[0]).toMatchObject({ cardId: cheapest, printing: 'any' });
    });

    test('a basic land, with hundreds of printings, is found by typing its set', async ({ page, request }) => {
      // Forest (216) from Unstable. A basic land has more printings than any one page of the API
      // holds elsewhere; this endpoint sends them all and the box draws the first hundred.
      const FOREST = 34055;
      const list = await createTestList(request, `${MARKER}Basic land`);
      await addTestCard(request, list.id, FOREST, { quantityReg: 1, printing: 'any' });
      const response = await request.get(`http://local.mtgcb.com:5000/lists/${list.id}/cards/${FOREST}/printings`, {
        headers: { Cookie: `MTGCB_AuthToken=${getLocalTestJwt()}` },
      });
      const printings = (await response.json()).data as { cardId: number; setName: string; collectorNumber: string }[];
      expect(printings.length).toBeGreaterThan(500);
      expect(new Set(printings.map((printing) => printing.cardId)).size).toBe(printings.length);
      // The oldest printing is the last one sent, far past what is drawn.
      const oldest = printings[printings.length - 1];

      await page.goto(`/lists/${list.id}`);
      await page.getByTestId('list-entry-menu').click();
      await page.getByTestId('entry-menu-quantity').click();
      await expect(page.getByTestId('entry-printing-many')).toHaveText(
        `${printings.length} printings. Type a set name to find one.`,
      );
      await printingBox(page).click();
      await expect(page.locator('[data-testid^="entry-printing-option-"]')).toHaveCount(101);
      await expect(page.getByTestId(`entry-printing-option-${oldest.cardId}`)).toHaveCount(0);

      await printingBox(page).fill(`${oldest.setName} #${oldest.collectorNumber}`);
      await page.getByTestId(`entry-printing-option-${oldest.cardId}`).click();
      await expect(page.getByTestId('entry-printing-image')).toHaveAttribute('src', new RegExp(`/${oldest.cardId}\.jpg`));
      await changePrintingAndClose(page);
      await expect(page.locator(`[data-testid="list-entry-row"][data-card-id="${oldest.cardId}"]`)).toBeVisible();
      expect((await getTestList(request, list.id)).entries).toEqual([
        expect.objectContaining({ cardId: oldest.cardId, printing: 'exact', quantityReg: 1 }),
      ]);
    });

    test('picking a printing that is already on the list says so and joins the two', async ({ page, request }) => {
      const list = await createTestList(request, `${MARKER}Join printing`);
      await addTestCard(request, list.id, TEST_CARDS.solRing, { quantityReg: 2 });
      const other = await otherPrintingOf(request, list.id, TEST_CARDS.solRing);
      await addTestCard(request, list.id, other, { quantityReg: 1 });

      await page.goto(`/lists/${list.id}`);
      await page.locator(`[data-testid="list-entry-row"][data-card-id="${other}"]`).getByTestId('list-entry-menu').click();
      await page.getByTestId('entry-menu-quantity').click();
      await expect(page.getByTestId('entry-printing-confirm')).toHaveCount(0);
      await printingBox(page).click();
      await printingBox(page).fill('Revised');
      await expect(page.getByTestId(`entry-printing-option-${TEST_CARDS.solRing}`)).toContainText('Already on this list');
      await page.getByTestId(`entry-printing-option-${TEST_CARDS.solRing}`).click();
      await expect(page.getByTestId('entry-printing-ask')).toHaveText(
        'That printing is already on this list. Changing adds these copies to it.',
      );
      // Done without "Change printing" changes nothing.
      await page.getByTestId('entry-quantity-done').click();
      await expect(page.getByTestId('list-entry-row')).toHaveCount(2);
      await page.locator(`[data-testid="list-entry-row"][data-card-id="${other}"]`).getByTestId('list-entry-menu').click();
      await page.getByTestId('entry-menu-quantity').click();
      await pickPrinting(page, TEST_CARDS.solRing, 'Revised');
      await changePrintingAndClose(page);

      await expect(page.getByTestId('list-entry-row')).toHaveCount(1);
      await expect(page.getByTestId('list-entry-quantity')).toHaveText('3');
      expect((await getTestList(request, list.id)).entries).toEqual([
        expect.objectContaining({ cardId: TEST_CARDS.solRing, quantityReg: 3, printing: 'exact' }),
      ]);
    });

    test('changes the printing from the one "Quantity and printing" menu item', async ({ page, request }) => {
      const list = await createTestList(request, `${MARKER}Printing`);
      await addTestCard(request, list.id, TEST_CARDS.solRing, { quantityReg: 1, printing: 'any' });

      await page.goto(`/lists/${list.id}`);
      await page.getByTestId('list-entry-menu').click();
      await expect(page.getByTestId('entry-menu-quantity')).toHaveText('Quantity and printing');
      await expect(page.getByTestId('entry-menu-printing')).toHaveCount(0);
      // Note, quantity and printing, priority, copy, move to another list, remove.
      await expect(page.getByRole('menuitem')).toHaveCount(6);
      await page.getByTestId('entry-menu-quantity').click();
      // Picking the printing the card already is underneath keeps the card and makes it exact.
      await pickPrinting(page, TEST_CARDS.solRing, 'Revised');
      await changePrintingAndClose(page);

      await expect(page.locator(`[data-card-id="${TEST_CARDS.solRing}"]`)).toContainText('Revised Edition');
      expect((await getTestList(request, list.id)).entries[0]).toMatchObject({
        cardId: TEST_CARDS.solRing,
        printing: 'exact',
      });
    });

    test('takes a card off the list when its quantity is set to zero', async ({ page, request }) => {
      const list = await createTestList(request, `${MARKER}Zero`);
      await addTestCard(request, list.id, TEST_CARDS.serraAngel, { quantityReg: 1 });
      await addTestCard(request, list.id, TEST_CARDS.counterspell, { quantityReg: 1 });

      await page.goto(`/lists/${list.id}`);
      await page.locator(`[data-card-id="${TEST_CARDS.serraAngel}"]`).getByTestId('list-entry-menu').click();
      await page.getByTestId('entry-menu-quantity').click();
      const regular = page.getByTestId('entry-quantity-boxes').getByRole('spinbutton', { name: 'Regular' });
      await regular.fill('0');
      // No zero is saved: the dialog gives way to the same question as "Remove from list".
      await expect(page.getByTestId('entry-quantity-dialog')).toHaveCount(0);
      await expect(page.getByTestId('entry-remove-dialog')).toContainText('Remove Serra Angel?');
      await page.getByTestId('entry-remove-confirm').click();

      await expect(page.getByTestId('list-entry-row')).toHaveCount(1);
      expect((await getTestList(request, list.id)).entries.map((e: any) => e.cardId)).toEqual([TEST_CARDS.counterspell]);
    });

    test('removes a card after asking, and Cancel keeps it', async ({ page, request }) => {
      const list = await createTestList(request, `${MARKER}Remove`);
      await addTestCard(request, list.id, TEST_CARDS.serraAngel, { quantityReg: 1 });

      await page.goto(`/lists/${list.id}`);
      await page.getByTestId('list-entry-menu').click();
      await page.getByTestId('entry-menu-remove').click();
      await page.getByTestId('entry-remove-dialog').getByRole('button', { name: 'Cancel' }).click();
      await expect(page.getByTestId('list-entry-row')).toHaveCount(1);

      await page.getByTestId('list-entry-menu').click();
      await page.getByTestId('entry-menu-remove').click();
      await page.getByTestId('entry-remove-confirm').click();
      await expect(page.getByTestId('list-entry-row')).toHaveCount(0);
      await expect(page.getByTestId('list-empty')).toContainText('No cards on this list yet');
      expect((await getTestList(request, list.id)).entries).toEqual([]);
    });

    test('copies a card to another list', async ({ page, request }) => {
      const source = await createTestList(request, `${MARKER}Copy from`);
      const target = await createTestList(request, `${MARKER}Copy to`, { type: 'plain' });
      await addTestCard(request, source.id, TEST_CARDS.lightningBolt, { quantityReg: 3, note: 'Goes along' });

      await page.goto(`/lists/${source.id}`);
      await page.getByTestId('list-entry-menu').click();
      await page.getByTestId('entry-menu-copy').click();
      await expect(page.getByTestId('entry-copy-save')).toBeDisabled();
      await page.getByTestId('entry-copy-select').click();
      // The list being copied from is not offered.
      await expect(page.getByRole('option', { name: name('Copy from') })).toHaveCount(0);
      await page.getByRole('option', { name: name('Copy to') }).click();
      await page.getByTestId('entry-copy-save').click();
      await expect(page.getByText(`Copied Lightning Bolt to ${name('Copy to')}`)).toBeVisible();

      expect((await getTestList(request, target.id)).entries[0]).toMatchObject({
        cardId: TEST_CARDS.lightningBolt,
        quantityReg: 3,
        note: 'Goes along',
      });
      expect((await getTestList(request, source.id)).entries).toHaveLength(1);
    });

    test('shows the larger picture while the mouse is over a card’s name or thumbnail', async ({ page, request }) => {
      const list = await createTestList(request, `${MARKER}Hover`);
      await addTestCard(request, list.id, TEST_CARDS.serraAngel, { quantityReg: 1 });
      await addTestCard(request, list.id, TEST_CARDS.counterspell, { quantityReg: 1 });
      await page.goto(`/lists/${list.id}`);

      const preview = page.locator('#card-preview-container');
      const picture = preview.locator('img').first();
      const row = (cardId: number) => page.locator(`[data-testid="list-entry-row"][data-card-id="${cardId}"]`);
      await expect(row(TEST_CARDS.serraAngel)).toBeVisible();
      await expect(preview).toBeHidden();

      await row(TEST_CARDS.serraAngel).getByTestId('list-entry-name').hover();
      await expect(preview).toBeVisible();
      await expect(picture).toHaveAttribute('src', new RegExp(`/${TEST_CARDS.serraAngel}\.`));

      // Straight on to another card's thumbnail: the picture changes with it.
      await row(TEST_CARDS.counterspell).getByTestId('list-entry-image').hover();
      await expect(preview).toBeVisible();
      await expect(picture).toHaveAttribute('src', new RegExp(`/${TEST_CARDS.counterspell}\.`));

      await page.getByTestId('list-name').hover();
      await expect(preview).toBeHidden();

      // The name is still a link to the card, in the owner's own collection.
      await row(TEST_CARDS.serraAngel).getByTestId('list-entry-name').click();
      await expect(page).toHaveURL(new RegExp(`/collections/${LOCAL_TEST_USER_ID}/cards/serra-angel/${TEST_CARDS.serraAngel}$`));
      await expect(page.getByRole('heading', { name: 'Serra Angel' }).first()).toBeVisible();
      await expect(page.locator('#card-preview-container')).toHaveCount(0);
    });

    test('switches between the table and card images', async ({ page, request }) => {
      const list = await createTestList(request, `${MARKER}Views`);
      await addTestCard(request, list.id, TEST_CARDS.serraAngel, { quantityReg: 1 });
      await addTestCard(request, list.id, TEST_CARDS.lightningBolt, { quantityReg: 4 });

      await page.goto(`/lists/${list.id}`);
      await expect(page.getByTestId('list-entry-table')).toBeVisible();
      await page.getByTestId('list-view-grid').click();
      await expect(page.getByTestId('list-entry-tile')).toHaveCount(2);
      await expect(page.getByTestId('list-entry-table')).toHaveCount(0);
      await page.getByTestId('list-view-table').click();
      await expect(page.getByTestId('list-entry-row')).toHaveCount(2);
    });

    test('reads the collection when the list is set to, with no tick boxes', async ({ page, request }) => {
      const list = await createTestList(request, `${MARKER}Reads`, { tracking: 'collection' });
      await addTestCard(request, list.id, TEST_CARDS.solRing, { quantityReg: 2, printing: 'any' });
      const api = await getTestList(request, list.id);

      await page.goto(`/lists/${list.id}`);
      const row = page.locator(`[data-card-id="${TEST_CARDS.solRing}"]`);
      await expect(row.getByTestId('list-entry-have')).toContainText(`${api.entries[0].haveReg} of 2`);
      await expect(row.getByTestId('list-entry-tick')).toHaveCount(0);
      await expect(page.getByTestId('list-summary')).toContainText('In your collection');
      await expect(page.getByTestId('list-summary')).not.toContainText('counts as');
    });

    test('shows what is owned on a trade list and has no Buy button', async ({ page, request }) => {
      const list = await createTestList(request, `${MARKER}Trades`, { type: 'trade' });
      await addTestCard(request, list.id, TEST_CARDS.serraAngel, { quantityReg: 2 });
      const owned = (await getTestList(request, list.id)).entries[0].ownedReg;

      await page.goto(`/lists/${list.id}`);
      await expect(page.locator(`[data-card-id="${TEST_CARDS.serraAngel}"]`)).toContainText(`own ${owned}`);
      await expect(page.getByTestId('list-buy-button')).toHaveCount(0);
      await expect(page.getByTestId('list-share-button')).toBeVisible();
      await expect(page.getByTestId('list-summary')).toContainText('Up for trade');
    });
  });

  test.describe('Quantity in the row', () => {
    test('the number opens Regular and Foil boxes, and a plus and a minus there save by themselves', async ({ page, request }) => {
      const list = await createTestList(request, `${MARKER}Row quantity`);
      await addTestCard(request, list.id, TEST_CARDS.serraAngel, { quantityReg: 1 });

      await page.goto(`/lists/${list.id}`);
      const row = page.locator(`[data-card-id="${TEST_CARDS.serraAngel}"]`);
      const quantity = row.getByTestId('list-entry-quantity');
      await expect(quantity).toHaveText('1');
      // No minus or plus in the row itself: the number opens the boxes.
      await expect(row.getByLabel('Increase quantity')).toHaveCount(0);
      await openQuantity(page, row);
      await expect(boxes(page)).toContainText('Want');
      await expect(boxes(page)).toContainText('Serra Angel');
      await expect(listBoxes(page).getByRole('spinbutton', { name: 'Regular' })).toHaveValue('1');
      // This Serra Angel does not come in foil, so that box is off until asked for.
      await expect(listBoxes(page).getByRole('spinbutton', { name: 'Foils' })).toBeDisabled();

      await step(page, 'regular', 'plus').click();
      await expect(quantity).toHaveText('2');
      await step(page, 'regular', 'plus').click();
      await expect(quantity).toHaveText('3');
      await expect(page.getByTestId('list-stat-remaining')).toHaveText('3 cards');
      await expectSaved(request, list.id, { quantityReg: 3, quantityFoil: 0 });

      await step(page, 'regular', 'minus').click();
      await expect(quantity).toHaveText('2');
      await expectSaved(request, list.id, { quantityReg: 2 });
      await expect(page.getByTestId('entry-quantity-dialog')).toHaveCount(0);
      await expect(boxes(page)).toBeVisible();
      await page.keyboard.press('Escape');
      await expect(boxes(page)).toHaveCount(0);
    });

    test('taking the last copy off asks the same question as "Remove from list"', async ({ page, request }) => {
      const list = await createTestList(request, `${MARKER}Row last copy`);
      await addTestCard(request, list.id, TEST_CARDS.serraAngel, { quantityReg: 2, note: 'Keep me' });

      await page.goto(`/lists/${list.id}`);
      const row = page.locator(`[data-card-id="${TEST_CARDS.serraAngel}"]`);
      const minus = step(page, 'regular', 'minus');
      const dialog = page.getByTestId('entry-remove-dialog');
      await openQuantity(page, row);

      // Two to one is an ordinary step.
      await minus.click();
      await expect(row.getByTestId('list-entry-quantity')).toHaveText('1');
      await expect(dialog).toHaveCount(0);
      await expectSaved(request, list.id, { quantityReg: 1 });

      // One to none asks first, and Cancel leaves the card alone. The boxes get out of the way.
      await minus.click();
      await expect(boxes(page)).toHaveCount(0);
      await expect(dialog).toContainText('Remove Serra Angel?');
      await expect(dialog).toContainText('It comes off this list, along with its note.');
      await dialog.getByRole('button', { name: 'Cancel' }).click();
      await expect(dialog).toHaveCount(0);
      await expect(row.getByTestId('list-entry-quantity')).toHaveText('1');
      await expectSaved(request, list.id, { quantityReg: 1, note: 'Keep me' });

      // The row menu opens the very same dialog.
      await row.getByTestId('list-entry-menu').click();
      await page.getByTestId('entry-menu-remove').click();
      await expect(dialog).toContainText('Remove Serra Angel?');
      await dialog.getByRole('button', { name: 'Cancel' }).click();

      // A typed 0 asks too.
      await openQuantity(page, row);
      await listBoxes(page).getByRole('spinbutton', { name: 'Regular' }).fill('0');
      await expect(dialog).toContainText('Remove Serra Angel?');
      await dialog.getByRole('button', { name: 'Cancel' }).click();
      await expect(row.getByTestId('list-entry-quantity')).toHaveText('1');

      await openQuantity(page, row);
      await expect(listBoxes(page).getByRole('spinbutton', { name: 'Regular' })).toHaveValue('1');
      await minus.click();
      await dialog.getByTestId('entry-remove-confirm').click();
      await expect(row).toHaveCount(0);
      await expect.poll(async () => (await getTestList(request, list.id)).entries).toHaveLength(0);
      // Nothing saved late puts it back.
      await page.waitForTimeout(1200);
      expect((await getTestList(request, list.id)).entries).toHaveLength(0);
    });

    test('with one regular and one foil, a minus takes that finish off without asking', async ({ page, request }) => {
      const list = await createTestList(request, `${MARKER}Row two finishes`);
      await addTestCard(request, list.id, TEST_CARDS.serraAngel, { quantityReg: 1 });
      await setTestCard(request, list.id, TEST_CARDS.serraAngel, { quantityFoil: 1, allowAnyFinish: true });

      await page.goto(`/lists/${list.id}`);
      const row = page.locator(`[data-card-id="${TEST_CARDS.serraAngel}"]`);
      await expect(row.getByTestId('list-entry-quantity')).toHaveText('1 + 1 foil');
      await openQuantity(page, row);
      await step(page, 'foil', 'minus').click();
      await expect(page.getByTestId('entry-remove-dialog')).toHaveCount(0);
      await expect(row.getByTestId('list-entry-quantity')).toHaveText('1');
      await expectSaved(request, list.id, { quantityReg: 1, quantityFoil: 0 });
      // Let the list be read again: a click while a save is on its way never asks to remove.
      await page.waitForTimeout(500);

      // Now it is the last copy, so the regular minus asks.
      await step(page, 'regular', 'minus').click();
      await expect(page.getByTestId('entry-remove-dialog')).toContainText('Remove Serra Angel?');
    });

    test('stepping the quantity keeps the note and printing, and brings the ticks down with it', async ({ page, request }) => {
      const list = await createTestList(request, `${MARKER}Row ticks`);
      await addTestCard(request, list.id, TEST_CARDS.counterspell, { quantityReg: 4, note: 'Keep me' });
      await setTestCard(request, list.id, TEST_CARDS.counterspell, { doneReg: 2 });

      await page.goto(`/lists/${list.id}`);
      const row = page.locator(`[data-card-id="${TEST_CARDS.counterspell}"]`);
      await openQuantity(page, row);
      await step(page, 'regular', 'minus').click();
      await expect(row.getByTestId('list-entry-quantity')).toHaveText('3');
      await expectSaved(request, list.id, { quantityReg: 3, doneReg: 2, note: 'Keep me', printing: 'exact' });

      // Two wanted and two ticked off: the card is finished and moves down.
      await step(page, 'regular', 'minus').click();
      const done = page.getByTestId('list-entry-table-done');
      await expect(done.getByTestId('list-entry-quantity')).toHaveText('2');
      // The boxes stayed open while the row moved down behind them.
      await expect(boxes(page)).toBeVisible();
      // Below what is ticked off, the ticks come down too: never more ticks than copies.
      await step(page, 'regular', 'minus').click();
      await expect(done.getByTestId('list-entry-quantity')).toHaveText('1');
      await expectSaved(request, list.id, { quantityReg: 1, doneReg: 1, note: 'Keep me' });
    });

    // Clicks by position with no waiting, the way a person clicks: Playwright's own click() waits
    // for a button to be enabled, which hides a button that swallows clicks while it is saving.
    const burst = async (page: Page, locator: Locator, clicks: number, gapMs: number) => {
      const box = await locator.boundingBox();
      if (!box) throw new Error('Nothing to click');
      for (let click = 0; click < clicks; click++) {
        await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
        await page.waitForTimeout(gapMs);
      }
    };

    for (const gapMs of [40, 150, 350]) {
      test(`five clicks ${gapMs} ms apart add five, and the last value is what is saved`, async ({ page, request }) => {
        const list = await createTestList(request, `${MARKER}Row burst ${gapMs}`);
        await addTestCard(request, list.id, TEST_CARDS.serraAngel, { quantityReg: 1 });
        const saves: string[] = [];
        page.on('request', (sent) => {
          if (sent.method() === 'PUT' && sent.url().includes(`/lists/${list.id}/cards/`)) saves.push(sent.postData() ?? '');
        });

        await page.goto(`/lists/${list.id}`);
        const row = page.locator(`[data-card-id="${TEST_CARDS.serraAngel}"]`);
        await expect(row.getByTestId('list-entry-quantity')).toHaveText('1');
        await openQuantity(page, row);
        await burst(page, step(page, 'regular', 'plus'), 5, gapMs);

        // Every click shows straight away, and the number never steps back while it saves.
        await expect(row.getByTestId('list-entry-quantity')).toHaveText('6');
        await expect
          .poll(async () => (await getTestList(request, list.id)).entries[0].quantityReg, { timeout: 10000 })
          .toBe(6);
        await page.waitForTimeout(1200);
        await expect(row.getByTestId('list-entry-quantity')).toHaveText('6');
        expect((await getTestList(request, list.id)).entries[0].quantityReg).toBe(6);
        await expect(page.getByTestId('list-stat-remaining')).toHaveText('6 cards');

        // Whatever was sent on the way, the last thing sent is the last value clicked.
        expect(saves.length).toBeGreaterThan(0);
        expect(JSON.parse(saves[saves.length - 1])).toEqual({ quantityReg: 6 });
        // Clicks inside one pause are one save. Never more saves than clicks, and each later save
        // carries a higher number: nothing is sent twice or out of order.
        if (gapMs <= 40) expect(saves).toHaveLength(1);
        expect(saves.length).toBeLessThanOrEqual(5);
        const sent = saves.map((body) => JSON.parse(body).quantityReg as number);
        expect(sent).toEqual([...sent].sort((x, y) => x - y));
        expect(new Set(sent).size).toBe(sent.length);
        for (const body of saves) expect(Object.keys(JSON.parse(body))).toEqual(['quantityReg']);
      });
    }

    test('fast clicks down to nothing save one copy and then ask about removing, by themselves', async ({
      page,
      request,
    }) => {
      const list = await createTestList(request, `${MARKER}Row burst down`);
      await addTestCard(request, list.id, TEST_CARDS.serraAngel, { quantityReg: 3 });

      await page.goto(`/lists/${list.id}`);
      const row = page.locator(`[data-card-id="${TEST_CARDS.serraAngel}"]`);
      await openQuantity(page, row);
      await burst(page, step(page, 'regular', 'minus'), 8, 50);

      // The run of clicks shows one copy, saves it, and only then asks about removing. It used
      // to stop at 1 and wait for another click (Brian, 2026-12-20). Nothing is removed unasked.
      await expect(row.getByTestId('list-entry-quantity')).toHaveText('1');
      await expect(page.getByTestId('entry-remove-dialog')).toContainText('Remove Serra Angel?', { timeout: 10000 });
      expect((await getTestList(request, list.id)).entries[0]?.quantityReg).toBe(1);
      await page.getByTestId('entry-remove-dialog').getByRole('button', { name: 'Cancel' }).click();
      await expect(page.getByTestId('list-entry-row')).toHaveCount(1);
      await openQuantity(page, row);
      // The box did not get stuck on the refused 0: one plus is one more.
      await expect(listBoxes(page).getByRole('spinbutton', { name: 'Regular' })).toHaveValue('1');
      await step(page, 'regular', 'plus').click();
      await expect(row.getByTestId('list-entry-quantity')).toHaveText('2');
      await expectSaved(request, list.id, { quantityReg: 2 });
      // The box says it saved, as the collection's boxes do, and only the one that changed.
      // (A field's label is in the page twice: once shown, once to size the outline's gap.)
      await expect(listBoxes(page).getByTestId('list-quantity-saved-regular').first()).toBeVisible();
      await expect(listBoxes(page).getByTestId('list-quantity-saved-foil')).toHaveCount(0);
    });

    test('clicking regular and then foil saves both', async ({ page, request }) => {
      const list = await createTestList(request, `${MARKER}Row both finishes`);
      const foilCard = await firstFoilCapableCard(request);
      await addTestCard(request, list.id, foilCard, { quantityReg: 1, quantityFoil: 1 });

      await page.goto(`/lists/${list.id}`);
      const row = page.locator(`[data-card-id="${foilCard}"]`);
      await expect(row.getByTestId('list-entry-quantity')).toHaveText('1 + 1 foil');
      await openQuantity(page, row);
      // Inside one pause: with a single shared timer the foil click would replace the regular one.
      await burst(page, step(page, 'regular', 'plus'), 2, 50);
      await burst(page, step(page, 'foil', 'plus'), 3, 50);

      await expect(row.getByTestId('list-entry-quantity')).toHaveText('3 + 4 foil');
      await expect
        .poll(
          async () => {
            const entry = (await getTestList(request, list.id)).entries[0];
            return `${entry.quantityReg}/${entry.quantityFoil}`;
          },
          { timeout: 10000 },
        )
        .toBe('3/4');
      await page.waitForTimeout(1200);
      await expect(row.getByTestId('list-entry-quantity')).toHaveText('3 + 4 foil');
    });

    test('leaving the page right after a click still saves it', async ({ page, request }) => {
      const list = await createTestList(request, `${MARKER}Row leave`);
      await addTestCard(request, list.id, TEST_CARDS.serraAngel, { quantityReg: 1 });

      await page.goto(`/lists/${list.id}`);
      const row = page.locator(`[data-card-id="${TEST_CARDS.serraAngel}"]`);
      await openQuantity(page, row);
      await burst(page, step(page, 'regular', 'plus'), 2, 30);
      // Closed and straight to the index, well inside the pause before the save.
      await page.keyboard.press('Escape');
      await page.getByRole('link', { name: 'Lists', exact: true }).first().click();
      await page.waitForURL(/\/lists$/);
      await expect
        .poll(async () => (await getTestList(request, list.id)).entries[0].quantityReg, { timeout: 10000 })
        .toBe(3);
    });

    test('a failed save says so and puts the number back', async ({ page, request }) => {
      const list = await createTestList(request, `${MARKER}Row fails`);
      await addTestCard(request, list.id, TEST_CARDS.serraAngel, { quantityReg: 2 });
      await page.goto(`/lists/${list.id}`);
      await page.route(`**/lists/${list.id}/cards/**`, (route) =>
        route.request().method() === 'PUT'
          ? route.fulfill({
              status: 500,
              contentType: 'application/json',
              body: JSON.stringify({ success: false, data: null, error: { message: 'Something broke', code: 'INTERNAL' } }),
            })
          : route.continue(),
      );

      const row = page.locator(`[data-card-id="${TEST_CARDS.serraAngel}"]`);
      await openQuantity(page, row);
      await step(page, 'regular', 'plus').click();
      // The box shows the click at once. The row follows what is saved, so it never leaves 2.
      await expect(listBoxes(page).getByRole('spinbutton', { name: 'Regular' })).toHaveValue('3');
      await expect(page.getByText('Something broke')).toBeVisible();
      await expect(listBoxes(page).getByRole('spinbutton', { name: 'Regular' })).toHaveValue('2');
      await expect(row.getByTestId('list-entry-quantity')).toHaveText('2');
      expect((await getTestList(request, list.id)).entries[0].quantityReg).toBe(2);
    });

    test('on a phone the number opens the same boxes, and the menu still changes it', async ({ page, request }) => {
      const list = await createTestList(request, `${MARKER}Row phone`);
      await addTestCard(request, list.id, TEST_CARDS.serraAngel, { quantityReg: 2 });
      await page.setViewportSize({ width: 390, height: 844 });

      await page.goto(`/lists/${list.id}`);
      // A phone's stacked row has no column heading, so the amount carries its word.
      const row = page.locator(`[data-card-id="${TEST_CARDS.serraAngel}"]`);
      await expect(row.getByTestId('list-entry-quantity')).toHaveText('Want 2');
      await openQuantity(page, row);
      const panel = await boxes(page).boundingBox();
      expect(panel && panel.x >= 0 && panel.x + panel.width <= 390).toBe(true);
      await step(page, 'regular', 'plus').click();
      await expect(row.getByTestId('list-entry-quantity')).toHaveText('Want 3');
      await expectSaved(request, list.id, { quantityReg: 3 });
      await page.keyboard.press('Escape');
      await expect(boxes(page)).toHaveCount(0);
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      expect(overflow).toBeLessThanOrEqual(0);

      await row.getByTestId('list-entry-menu').click();
      await page.getByTestId('entry-menu-quantity').click();
      await page.getByTestId('entry-quantity-boxes').getByRole('spinbutton', { name: 'Regular' }).fill('5');
      await page.getByTestId('entry-quantity-boxes').getByRole('spinbutton', { name: 'Regular' }).blur();
      await page.getByTestId('entry-quantity-done').click();
      await expect(row.getByTestId('list-entry-quantity')).toHaveText('Want 5');
    });

    test('a visitor gets the number, and it is not a button', async ({ request, browser }) => {
      const list = await createTestList(request, `${MARKER}Row visitor`, { visibility: 'link' });
      await addTestCard(request, list.id, TEST_CARDS.serraAngel, { quantityReg: 2 });
      const context = await browser.newContext();
      const visitor = await context.newPage();
      await visitor.goto(`/lists/shared/${list.shareToken}`);
      await expect(visitor.getByTestId('list-entry-quantity')).toHaveText('2 regular');
      await expect(visitor.getByRole('button', { name: /Change for Serra Angel/ })).toHaveCount(0);
      await visitor.getByTestId('list-entry-quantity').click();
      await expect(visitor.getByTestId('list-quantity-popover')).toHaveCount(0);
      await context.close();
    });

    test('the row says which finish, and a foil or a mix is set from the row', async ({ page, request }) => {
      const list = await createTestList(request, `${MARKER}Row mix`);
      const foilCard = await firstFoilCapableCard(request);
      await addTestCard(request, list.id, foilCard, { quantityReg: 2 });

      await page.goto(`/lists/${list.id}`);
      const row = page.locator(`[data-card-id="${foilCard}"]`);
      await expect(row.getByTestId('list-entry-quantity')).toHaveText('2');
      await openQuantity(page, row);
      await expect(listBoxes(page).getByRole('spinbutton', { name: 'Foils' })).toBeEnabled();

      // Two regular becomes one of each.
      await step(page, 'foil', 'plus').click();
      await step(page, 'regular', 'minus').click();
      await expect(row.getByTestId('list-entry-quantity')).toHaveText('1 + 1 foil');
      await expectSaved(request, list.id, { quantityReg: 1, quantityFoil: 1 });

      // And then foil alone, which the row names.
      await page.waitForTimeout(500);
      await step(page, 'regular', 'minus').click();
      await expect(row.getByTestId('list-entry-quantity')).toHaveText('1 foil');
      await expectSaved(request, list.id, { quantityReg: 0, quantityFoil: 1 });
      await expect(page.getByTestId('entry-remove-dialog')).toHaveCount(0);

      // A typed number saves too.
      await listBoxes(page).getByRole('spinbutton', { name: 'Foils' }).fill('4');
      await expect(row.getByTestId('list-entry-quantity')).toHaveText('4 foil');
      await expectSaved(request, list.id, { quantityFoil: 4 });
    });

    test('a finish the card does not come in asks "Enable Foil Quantity?" first', async ({ page, request }) => {
      const list = await createTestList(request, `${MARKER}Row override`);
      await addTestCard(request, list.id, TEST_CARDS.serraAngel, { quantityReg: 1 });
      const saves: string[] = [];
      page.on('request', (sent) => {
        if (sent.method() === 'PUT' && sent.url().includes(`/lists/${list.id}/cards/`)) saves.push(sent.postData() ?? '');
      });

      await page.goto(`/lists/${list.id}`);
      const row = page.locator(`[data-card-id="${TEST_CARDS.serraAngel}"]`);
      await openQuantity(page, row);
      const foilBox = listBoxes(page).getByRole('spinbutton', { name: 'Foils' });
      await expect(foilBox).toBeDisabled();

      await foilBox.click({ force: true });
      await expect(page.getByRole('heading', { name: 'Enable Foil Quantity?' })).toBeVisible();
      await page.getByRole('button', { name: 'Cancel' }).last().click();
      await expect(page.getByRole('heading', { name: 'Enable Foil Quantity?' })).toBeHidden();
      await expect(foilBox).toBeDisabled();
      await expect(boxes(page)).toBeVisible();

      await foilBox.click({ force: true });
      await page.getByRole('button', { name: 'Enable Field' }).click();
      await expect(foilBox).toBeEnabled();
      await step(page, 'foil', 'plus').click();
      await expect(row.getByTestId('list-entry-quantity')).toHaveText('1 + 1 foil');
      await expectSaved(request, list.id, { quantityReg: 1, quantityFoil: 1 });
      expect(JSON.parse(saves[saves.length - 1])).toEqual({ quantityFoil: 1, allowAnyFinish: true });

      // Once the list holds that finish it stays on, here and after the boxes are opened again.
      await page.keyboard.press('Escape');
      await openQuantity(page, row);
      await expect(listBoxes(page).getByRole('spinbutton', { name: 'Foils' })).toBeEnabled();
      await step(page, 'foil', 'plus').click();
      await expectSaved(request, list.id, { quantityFoil: 2 });
    });
  });

  test.describe('Keeping track, and ticks', () => {
    test('says what was checked off is kept when tracking moves away, and it comes back', async ({ page, request }) => {
      const list = await createTestList(request, `${MARKER}Ticks kept`);
      await addTestCard(request, list.id, TEST_CARDS.serraAngel, { quantityReg: 1 });
      await setTestCard(request, list.id, TEST_CARDS.serraAngel, { doneReg: 1 });

      await page.goto(`/lists/${list.id}`);
      await expect(page.getByTestId('list-tab-done')).toHaveText('Acquired · 1');
      await page.getByTestId('list-settings-button').click();
      // A plain list keeps no track. Nothing in the dialog says so: the kind's card does.
      await page.getByTestId('list-settings-type-plain').check();
      await expect(page.getByTestId('list-settings-dialog')).not.toContainText('What you checked off is kept');
      await page.getByTestId('list-settings-save').click();
      await expect(page.getByTestId('list-tabs')).toHaveCount(0);
      await expect(page.getByTestId('list-entry-tick')).toHaveCount(0);
      expect(await getTestList(request, list.id)).toMatchObject({ type: 'plain', tracking: 'off' });
      expect((await getTestList(request, list.id)).entries[0]).toMatchObject({ doneReg: 1 });

      // Back to a wishlist it reads the collection, so there is nothing to say; checked off again, it is all there.
      await page.getByTestId('list-settings-button').click();
      await page.getByTestId('list-settings-type-wishlist').check();
      await expect(page.getByTestId('list-settings-tracking-collection')).toBeChecked();
      await page.getByTestId('list-settings-tracking-ticks').check();
      await page.getByTestId('list-settings-save').click();
      await expect(page.getByTestId('list-tab-done')).toHaveText('Acquired · 1');
    });
  });

  test.describe('List settings', () => {
    test('renames the list, changes its kind and tracking, and keeps the cards', async ({ page, request }) => {
      const list = await createTestList(request, `${MARKER}Settings`);
      await addTestCard(request, list.id, TEST_CARDS.serraAngel, { quantityReg: 1 });

      await page.goto(`/lists/${list.id}`);
      await page.getByTestId('list-settings-button').click();
      await expect(page.getByTestId('list-settings-name')).toHaveAttribute('maxlength', '255');
      await expect(page.getByTestId('list-settings-note')).toHaveAttribute('maxlength', '1000');
      await page.getByTestId('list-settings-name').fill(name('Settings renamed'));
      await page.getByTestId('list-settings-note').fill('New note');
      // The kinds are the Create List dialog's cards, each with the same description.
      const createAbout: Record<string, string> = {
        plain: 'A general list of cards. Favorites, ideas, or cards to look into.',
        wishlist: 'Cards you want to buy or trade for. Can be shared as a gift list.',
        trade: 'Cards you want to sell or trade away.',
      };
      for (const [kind, about] of Object.entries(createAbout)) {
        await expect(page.getByTestId(`list-settings-type-${kind}`)).toContainText(about);
      }
      await expect(page.getByTestId('list-settings-dialog')).not.toContainText('Changing it keeps');
      await expect(page.getByTestId('list-settings-dialog')).not.toContainText(/tick/i);

      // Tracking is one question in the kind's word, with a card and a sample row per answer.
      const tracking = (choice: string) => page.getByTestId(`list-settings-tracking-${choice}`);
      await expect(page.getByTestId('list-settings-tracking-question')).toHaveText(
        'When does a card count as acquired?',
      );
      await expect(tracking('collection')).toContainText('When it is in my collection');
      await expect(tracking('ticks')).toContainText('When I check it off');
      // Only a wishlist is asked, and "never" is not an answer: that is a plain list.
      await expect(tracking('off')).toHaveCount(0);
      await expect(page.getByTestId('list-settings-tracking-collection-sample')).toHaveText('Serra Angel2 of 4');
      await expect(page.getByTestId('list-settings-tracking-ticks-sample').locator('svg')).toHaveCount(1);
      await expect(page.getByTestId('list-settings-dialog')).not.toContainText('Keeping track');
      await page.getByTestId('list-settings-type-trade').check();
      await expect(page.getByTestId('list-settings-tracking-question')).toHaveCount(0);
      await expect(tracking('collection')).toHaveCount(0);
      await expect(tracking('ticks')).toHaveCount(0);
      // A kind with one answer is asked nothing and told nothing here.
      await expect(page.getByTestId('list-settings-tracking-fixed')).toHaveCount(0);
      await expect(page.getByTestId('list-settings-dialog')).not.toContainText('Each card gets a Traded checkbox');
      await page.getByTestId('list-settings-type-plain').check();
      await expect(page.getByTestId('list-settings-tracking-question')).toHaveCount(0);
      await expect(page.getByTestId('list-settings-tracking-fixed')).toHaveCount(0);
      await expect(page.getByTestId('list-settings-dialog')).not.toContainText('no checkboxes and no progress');
      await page.getByTestId('list-settings-printing-any').check();
      await page.getByTestId('list-settings-save').click();

      await expect(page.getByTestId('list-name')).toHaveText(name('Settings renamed'));
      await expect(page.getByTestId('list-note')).toHaveText('New note');
      await expect(page.getByTestId('list-type-tag')).toHaveCount(0);
      // A plain list counts nothing and has nothing to change about it.
      await expect(page.getByTestId('list-summary')).not.toContainText('Change');
      await expect(page.getByTestId('list-summary')).not.toContainText(/Counts|checked off/);
      await expect(page.getByRole('checkbox')).toHaveCount(0);
      await expect(page.getByTestId('list-entry-row')).toHaveCount(1);
      expect(await getTestList(request, list.id)).toMatchObject({
        name: name('Settings renamed'),
        type: 'plain',
        tracking: 'off',
        printingDefault: 'any',
      });
    });

    test('a trade list has no read-from-collection choice, and picking Trade list moves off it', async ({ page, request }) => {
      const list = await createTestList(request, `${MARKER}To trade`, { tracking: 'collection' });

      await page.goto(`/lists/${list.id}`);
      await page.getByTestId('list-settings-button').click();
      await expect(page.getByTestId('list-settings-tracking-collection')).toBeChecked();
      await page.getByTestId('list-settings-type-trade').check();
      await expect(page.getByTestId('list-settings-tracking-collection')).toHaveCount(0);
      await expect(page.getByTestId('list-settings-tracking-ticks')).toHaveCount(0);
      await page.getByTestId('list-settings-save').click();

      await expect(page.getByTestId('list-type-tag')).toHaveText('Trade List');
      await expect(page.getByTestId('list-summary')).not.toContainText('counts as');
      await expect(page.getByTestId('list-summary')).not.toContainText('Change');
      expect(await getTestList(request, list.id)).toMatchObject({ type: 'trade', tracking: 'ticks' });
    });

    test('refuses an empty name', async ({ page, request }) => {
      const list = await createTestList(request, `${MARKER}Empty name`);
      await page.goto(`/lists/${list.id}`);
      await page.getByTestId('list-settings-button').click();
      await page.getByTestId('list-settings-name').fill('  ');
      await page.getByTestId('list-settings-save').click();
      await expect(page.getByTestId('list-settings-error')).toHaveText('Give the list a name.');
      expect((await getTestList(request, list.id)).name).toBe(name('Empty name'));
    });

    test('deletes the list only after a second click', async ({ page, request }) => {
      const list = await createTestList(request, `${MARKER}Delete me`);
      await page.goto(`/lists/${list.id}`);
      await page.getByTestId('list-settings-button').click();
      await expect(page.getByTestId('list-delete-confirm')).toHaveCount(0);
      await page.getByTestId('list-delete-button').click();
      expect(await getTestList(request, list.id)).toBeTruthy();

      await page.getByTestId('list-delete-confirm').click();
      await page.waitForURL(/\/lists$/);
      await expect(page.getByTestId('list-card').filter({ hasText: name('Delete me') })).toHaveCount(0);
      expect(await getTestList(request, list.id)).toBeFalsy();
    });
  });

  test.describe('Buy', () => {
    test('totals what is left to buy and sends it to TCGplayer', async ({ page, request }) => {
      const list = await createTestList(request, `${MARKER}Buy`);
      await addTestCard(request, list.id, TEST_CARDS.lightningBolt, { quantityReg: 4 });
      await addTestCard(request, list.id, TEST_CARDS.solRing, { quantityReg: 1, printing: 'any' });
      await addTestCard(request, list.id, TEST_CARDS.serraAngel, { quantityReg: 1 });
      await setTestCard(request, list.id, TEST_CARDS.lightningBolt, { doneReg: 1 });
      await setTestCard(request, list.id, TEST_CARDS.serraAngel, { doneReg: 1 });

      await page.goto(`/lists/${list.id}`);
      await expect(page.getByTestId('list-buy-button')).toHaveText('Buy All 4');
      await page.getByTestId('list-buy-button').click();

      const dialog = page.getByTestId('buy-list-dialog');
      await expect(dialog).toContainText('Cards on the list');
      await expect(dialog).toContainText('Already acquired');
      await expect(dialog.getByTestId('buy-list-to-buy')).toHaveText('4 cards');
      await expect(dialog).toContainText('3 sent as exact printings, 1 as any printing');
      // TCGplayer only.
      await expect(dialog).not.toContainText('Card Kingdom');
      await expect(dialog).not.toContainText('Mana Pool');

      // Regular cards only: one import button, with the reminder to leave Foil unchecked.
      await expect(dialog.getByTestId('buy-list-finish-notice')).toContainText('make sure "Foil" is unchecked');
      await expect(dialog.getByTestId('buy-list-import-foil-1')).toHaveCount(0);
      const regular = dialog.getByTestId('buy-list-import-regular-1');
      await expect(regular).toContainText('Import Regular Cards');
      await expect(regular).toContainText('2 cards, 4 total');

      // The dialog posts a form to TCGplayer in a new tab. Catch the request instead of leaving the site.
      const posted: string[] = [];
      await page.context().route('https://store.tcgplayer.com/massentry**', async (route) => {
        posted.push(route.request().postData() ?? '');
        await route.fulfill({ status: 200, contentType: 'text/html', body: '<html><body>stub</body></html>' });
      });
      const popup = page.waitForEvent('popup');
      await regular.click();
      await (await popup).waitForLoadState();

      const params = new URLSearchParams(posted[0]);
      expect(params.get('c')).toBe('3 Lightning Bolt [3ED]||1 Sol Ring');
      expect(params.get('affiliateurl')).toContain('partner.tcgplayer.com');
      // The dialog stays open and shows what has been sent.
      await expect(regular).toContainText('\u2713');
    });

    test('sends regular and foil copies to TCGplayer as two separate imports', async ({ page, request }) => {
      const list = await createTestList(request, `${MARKER}Buy both finishes`);
      const foilCard = await findCardWithBothFinishes(request);
      await addTestCard(request, list.id, TEST_CARDS.lightningBolt, { quantityReg: 2 });
      await addTestCard(request, list.id, foilCard.id, { quantityReg: 1, quantityFoil: 3 });

      await page.goto(`/lists/${list.id}`);
      await expect(page.getByTestId('list-buy-button')).toHaveText('Buy All 6');
      await page.getByTestId('list-buy-button').click();

      const dialog = page.getByTestId('buy-list-dialog');
      await expect(dialog.getByTestId('buy-list-finish-notice')).toContainText('grouping foils and regulars separately');
      await expect(dialog.getByTestId('buy-list-finish-notice')).toContainText('make sure only "Foil" is checked');
      const regular = dialog.getByTestId('buy-list-import-regular-1');
      const foil = dialog.getByTestId('buy-list-import-foil-1');
      await expect(regular).toContainText('2 cards, 3 total');
      await expect(foil).toContainText('Import Foil Cards');
      await expect(foil).toContainText('1 card, 3 total');

      const posted: string[] = [];
      await page.context().route('https://store.tcgplayer.com/massentry**', async (route) => {
        posted.push(new URLSearchParams(route.request().postData() ?? '').get('c') ?? '');
        await route.fulfill({ status: 200, contentType: 'text/html', body: '<html><body>stub</body></html>' });
      });

      let popup = page.waitForEvent('popup');
      await foil.click();
      await (await popup).waitForLoadState();
      popup = page.waitForEvent('popup');
      await regular.click();
      await (await popup).waitForLoadState();

      const foilLine = `3 ${foilCard.tcgplayerName || foilCard.name} [${foilCard.tcgplayerSetCode}]`;
      expect(posted).toHaveLength(2);
      // The foil import holds only the foil copies, and the regular one only the regular copies.
      expect(posted[0]).toBe(foilLine);
      expect(posted[1].split('||').sort()).toEqual(
        ['2 Lightning Bolt [3ED]', `1 ${foilCard.tcgplayerName || foilCard.name} [${foilCard.tcgplayerSetCode}]`].sort(),
      );
      await expect(foil).toContainText('\u2713');
      await expect(regular).toContainText('\u2713');
      await expect(dialog).toBeVisible();
    });

    test('a list with only foil copies gets one foil import and the foil reminder', async ({ page, request }) => {
      const list = await createTestList(request, `${MARKER}Buy foil only`);
      const foilCard = await findCardWithBothFinishes(request);
      await addTestCard(request, list.id, foilCard.id, { quantityFoil: 2 });

      await page.goto(`/lists/${list.id}`);
      await page.getByTestId('list-buy-button').click();
      const dialog = page.getByTestId('buy-list-dialog');
      await expect(dialog.getByTestId('buy-list-finish-notice')).toContainText('you must mark them as foils');
      await expect(dialog.getByTestId('buy-list-import-regular-1')).toHaveCount(0);
      await expect(dialog.getByTestId('buy-list-import-foil-1')).toContainText('1 card, 2 total');
    });

    test('a plain list buys everything, and an empty list cannot be bought', async ({ page, request }) => {
      const plain = await createTestList(request, `${MARKER}Buy all`, { type: 'plain' });
      await addTestCard(request, plain.id, TEST_CARDS.counterspell, { quantityReg: 2 });
      const empty = await createTestList(request, `${MARKER}Buy nothing`);

      await page.goto(`/lists/${plain.id}`);
      await expect(page.getByTestId('list-buy-button')).toHaveText('Buy All 2');

      await page.goto(`/lists/${empty.id}`);
      await expect(page.getByTestId('list-buy-button')).toBeDisabled();
    });
  });

  test.describe('Someone else’s list', () => {
    test('a list id that does not exist says not found', async ({ page }) => {
      await page.goto('/lists/2147483647');
      await expect(page.getByTestId('list-not-found')).toBeVisible();
      await page.goto('/lists/not-a-number');
      await expect(page.getByTestId('list-not-found')).toBeVisible();
    });
  });
});
