import { APIRequestContext, Page, expect, test } from '@playwright/test';
import { authenticateAsLocalTestUser, getLocalTestJwt, resetCollectionEntry } from '../utils/auth';
import { addTestCard, createTestList, deleteTestLists, getTestList, setTestCard } from '../utils/lists';

// Changing how many of a card you own from a list that counts it: the "In my collection" column.
// Runs as local user 1337 against the real local API. These tests change that user's collection,
// so they use three Revised cards no other list test touches and put the old numbers back.
const MARKER = 'owned ';
const CARDS = { wrathOfGod: 1396, terror: 1351, giantGrowth: 1195 };
const SETTINGS_KEY = 'mtgcb-display-settings';

const row = (page: Page, cardId: number) => page.locator(`[data-testid="list-entry-row"][data-card-id="${cardId}"]`);
// A card has one panel. Its second half is the collection's.
const panel = (page: Page) => page.getByTestId('list-quantity-popover');
const popover = (page: Page) => page.getByTestId('list-owned-popover');
const regularBox = (page: Page) => popover(page).getByTestId('editable-card-quantity-regular');
// Each box is minus, number, plus. Regular comes first.
const regularPlus = (page: Page) => popover(page).locator('button').nth(1);

const owned = async (request: APIRequestContext, listId: number, cardId: number) => {
  const entry = (await getTestList(request, listId)).entries.find((candidate: any) => candidate.cardId === cardId);
  return { reg: entry.ownedReg, foil: entry.ownedFoil, haveReg: entry.haveReg };
};

test.describe('In my collection, on a list', () => {
  test.describe.configure({ mode: 'serial' });
  test.use({ viewport: { width: 1280, height: 900 } });

  const before = new Map<number, { reg: number; foil: number }>();

  test.beforeAll(async ({ request }) => {
    if (!getLocalTestJwt()) return;
    const probe = await createTestList(request, `${MARKER}Probe`, { tracking: 'collection' });
    for (const cardId of Object.values(CARDS)) {
      await addTestCard(request, probe.id, cardId, { quantityReg: 1 });
      const now = await owned(request, probe.id, cardId);
      before.set(cardId, { reg: now.reg, foil: now.foil });
    }
    await deleteTestLists(request, MARKER);
  });

  test.beforeEach(async ({ context, request }) => {
    test.skip(!getLocalTestJwt(), 'E2E_TEST_JWT_1337 not set');
    await authenticateAsLocalTestUser(context);
    await deleteTestLists(request, MARKER);
  });

  test.afterEach(async ({ request }) => {
    for (const [cardId, was] of before) {
      await resetCollectionEntry(request, cardId, { quantityReg: was.reg, quantityFoil: was.foil });
    }
    await deleteTestLists(request, MARKER);
  });

  test('a list that reads the collection shows what is owned and changes it in place', async ({ page, request }) => {
    await resetCollectionEntry(request, CARDS.wrathOfGod, { quantityReg: 1 });
    const list = await createTestList(request, `${MARKER}Reads`, { tracking: 'collection' });
    await addTestCard(request, list.id, CARDS.wrathOfGod, { quantityReg: 2 });

    await page.goto(`/lists/${list.id}`);
    const wrath = row(page, CARDS.wrathOfGod);
    await expect(page.getByTestId('list-owned-header')).toHaveText('In my collection');
    await expect(wrath.getByTestId('list-entry-owned')).toHaveText('1');
    await expect(wrath.getByTestId('list-entry-have')).toContainText('1 of 2');
    // One stepper in the row: the list's own. The collection's boxes are not drawn until asked for.
    await expect(page.getByTestId('editable-card-quantity-regular')).toHaveCount(0);

    await wrath.getByTestId('list-entry-owned').click();
    // One panel for the card, with the list's boxes above the collection's, each under its name.
    await expect(panel(page)).toContainText('Wrath of God');
    await expect(panel(page).getByTestId('list-quantity-half')).toContainText('On this list');
    await expect(panel(page).getByTestId('list-quantity-half').getByRole('spinbutton', { name: 'Regular' })).toHaveValue('2');
    await expect(popover(page)).toContainText('In my collection');
    await expect(regularBox(page)).toHaveValue('1');

    await regularPlus(page).click();
    await expect(regularBox(page)).toHaveValue('2');
    // The list is read again after the save, behind the boxes, which stay open.
    await expect(wrath.getByTestId('list-entry-have')).toContainText('2 of 2');
    await expect(wrath.getByTestId('list-entry-owned')).toHaveText('2');
    await expect(popover(page)).toBeVisible();
    await expect(regularBox(page)).toHaveValue('2');
    expect(await owned(request, list.id, CARDS.wrathOfGod)).toMatchObject({ reg: 2, haveReg: 2 });

    // The list's own quantity did not move.
    expect((await getTestList(request, list.id)).entries[0].quantityReg).toBe(2);

    await page.keyboard.press('Escape');
    await expect(popover(page)).toHaveCount(0);
  });

  test('fast clicks all count, and closing straight away still saves', async ({ page, request }) => {
    await resetCollectionEntry(request, CARDS.terror, { quantityReg: 0 });
    const list = await createTestList(request, `${MARKER}Fast`, { tracking: 'collection' });
    await addTestCard(request, list.id, CARDS.terror, { quantityReg: 4 });

    await page.goto(`/lists/${list.id}`);
    await row(page, CARDS.terror).getByTestId('list-entry-owned').click();
    for (let click = 0; click < 5; click += 1) await regularPlus(page).click();
    await page.keyboard.press('Escape');
    await expect(popover(page)).toHaveCount(0);

    await expect(row(page, CARDS.terror).getByTestId('list-entry-owned')).toHaveText('5');
    await expect(row(page, CARDS.terror).getByTestId('list-entry-have')).toContainText('4 of 4');
    expect(await owned(request, list.id, CARDS.terror)).toMatchObject({ reg: 5 });
  });

  test('a typed number saves too, and the boxes stay open when the card finishes', async ({ page, request }) => {
    await resetCollectionEntry(request, CARDS.giantGrowth, { quantityReg: 0 });
    const list = await createTestList(request, `${MARKER}Typed`, { tracking: 'collection' });
    await addTestCard(request, list.id, CARDS.giantGrowth, { quantityReg: 1 });
    await addTestCard(request, list.id, CARDS.terror, { quantityReg: 1 });

    await page.goto(`/lists/${list.id}`);
    await row(page, CARDS.giantGrowth).getByTestId('list-entry-owned').click();
    await regularBox(page).fill('3');
    await regularBox(page).blur();
    // The card is finished, so its row leaves for the other tab. The boxes stay.
    await expect(page.getByTestId('list-tab-done')).toHaveText('Acquired · 1');
    await expect(popover(page)).toBeVisible();
    await expect(panel(page)).toContainText('Giant Growth');
    expect(await owned(request, list.id, CARDS.giantGrowth)).toMatchObject({ reg: 3 });
    await page.keyboard.press('Escape');
    await page.getByTestId('list-tab-done').click();
    await expect(row(page, CARDS.giantGrowth).getByTestId('list-entry-owned')).toHaveText('3');
  });

  test('a finish the card does not come in asks "Enable Foil Quantity?" as the collection pages do', async ({ page, request }) => {
    await resetCollectionEntry(request, CARDS.giantGrowth, { quantityReg: 1 });
    const list = await createTestList(request, `${MARKER}Foil`, { tracking: 'collection' });
    await addTestCard(request, list.id, CARDS.giantGrowth, { quantityReg: 2 });

    await page.goto(`/lists/${list.id}`);
    const growth = row(page, CARDS.giantGrowth);
    await growth.getByTestId('list-entry-owned').click();
    const foilBox = popover(page).getByTestId('editable-card-quantity-foil');
    const foilPlus = popover(page).locator('button').nth(3);
    await expect(foilBox).toBeDisabled();

    // Cancel leaves it off, with the boxes still open.
    await foilBox.click({ force: true });
    await expect(page.getByRole('heading', { name: 'Enable Foil Quantity?' })).toBeVisible();
    await page.getByRole('button', { name: 'Cancel' }).click();
    await expect(page.getByRole('heading', { name: 'Enable Foil Quantity?' })).toBeHidden();
    await expect(popover(page)).toBeVisible();
    await expect(foilBox).toBeDisabled();

    await foilBox.click({ force: true });
    await page.getByRole('button', { name: 'Enable Field' }).click();
    await expect(page.getByRole('heading', { name: 'Enable Foil Quantity?' })).toBeHidden();
    await expect(popover(page)).toBeVisible();
    await expect(foilBox).toBeEnabled();

    await foilPlus.click();
    await expect(foilBox).toHaveValue('1');
    await expect(growth.getByTestId('list-entry-owned')).toHaveText('1 + 1 foil');
    // Still switched on after the list was read again behind it.
    await expect(foilBox).toBeEnabled();
    await foilPlus.click();
    await expect(growth.getByTestId('list-entry-owned')).toHaveText('1 + 2 foil');
    expect(await owned(request, list.id, CARDS.giantGrowth)).toMatchObject({ reg: 1, foil: 2 });
  });

  test('the boxes sit on the same background as on the collection pages', async ({ page, request }) => {
    const list = await createTestList(request, `${MARKER}Look`, { tracking: 'collection' });
    await addTestCard(request, list.id, CARDS.wrathOfGod, { quantityReg: 2 });

    await page.goto(`/lists/${list.id}`);
    await row(page, CARDS.wrathOfGod).getByTestId('list-entry-owned').click();
    await expect(popover(page)).toBeVisible();
    const look = await panel(page).evaluate((paper) => {
      // The first buttons are the list's; the collection's are in the second half.
      const button = paper.querySelector('[data-testid="list-owned-popover"] button') as HTMLElement;
      return {
        overlay: getComputedStyle(paper).backgroundImage,
        paper: getComputedStyle(paper).backgroundColor,
        button: getComputedStyle(button).backgroundColor,
      };
    });
    // No lighter overlay on the panel, so the buttons are not darker than what is around them.
    expect(look.overlay).toBe('none');
    expect([look.paper, 'rgba(0, 0, 0, 0)']).toContain(look.button);
  });

  test('each number sits in the middle of its box, in both halves of the panel', async ({ page, request }) => {
    const list = await createTestList(request, `${MARKER}Centred`, { tracking: 'collection' });
    await addTestCard(request, list.id, CARDS.wrathOfGod, { quantityReg: 2 });

    await page.goto(`/lists/${list.id}`);
    await row(page, CARDS.wrathOfGod).getByTestId('list-entry-owned').click();
    await expect(popover(page)).toBeVisible();
    // How far each input's middle is from the middle of the space between its minus and plus.
    const offsets = await panel(page).evaluate((paper) =>
      [...paper.querySelectorAll('input[type="number"]')].map((input) => {
        const box = (input.closest('.MuiTextField-root') as HTMLElement).getBoundingClientRect();
        const text = input.getBoundingClientRect();
        return Math.round(Math.abs(box.left + box.width / 2 - (text.left + text.width / 2)));
      }),
    );
    expect(offsets).toHaveLength(4);
    for (const offset of offsets) expect(offset).toBeLessThanOrEqual(1);
  });

  test('a trade list has the column, and it replaces the "own" line', async ({ page, request }) => {
    await resetCollectionEntry(request, CARDS.wrathOfGod, { quantityReg: 3 });
    const list = await createTestList(request, `${MARKER}Trade`, { type: 'trade' });
    await addTestCard(request, list.id, CARDS.wrathOfGod, { quantityReg: 2 });

    await page.goto(`/lists/${list.id}`);
    const wrath = row(page, CARDS.wrathOfGod);
    await expect(page.getByTestId('list-owned-header')).toBeVisible();
    await expect(wrath.getByTestId('list-entry-owned')).toHaveText('3');
    await expect(wrath).not.toContainText('own 3');

    // Owning fewer than is offered shows the warning as soon as the list is read again.
    await wrath.getByTestId('list-entry-owned').click();
    await regularBox(page).fill('1');
    await regularBox(page).blur();
    await expect(wrath).toContainText('You only own 1 now.');
    await page.keyboard.press('Escape');

    // The finishes are checked apart, so the warning names the one that is short. Offering
    // 1 + 1 foil while owning 2 foil is short a regular copy; "You only own 2" would be wrong.
    await setTestCard(request, list.id, CARDS.wrathOfGod, { quantityReg: 1, quantityFoil: 1, allowAnyFinish: true });
    await resetCollectionEntry(request, CARDS.wrathOfGod, { quantityReg: 0, quantityFoil: 2 });
    await page.reload();
    await expect(wrath.getByTestId('list-entry-owned')).toHaveText('2 foil');
    await expect(wrath).toContainText('You only own 0 regular now.');
    await expect(wrath).not.toContainText('You only own 2');
  });

  test('a hand-checked wishlist suggests checking a card off only when every wanted copy is owned', async ({ page, request }) => {
    await resetCollectionEntry(request, CARDS.wrathOfGod, { quantityReg: 2, quantityFoil: 0 });
    const list = await createTestList(request, `${MARKER}Suggest`, { tracking: 'ticks' });
    await addTestCard(request, list.id, CARDS.wrathOfGod, { quantityReg: 4 });
    await page.goto(`/lists/${list.id}`);
    const wrath = row(page, CARDS.wrathOfGod);
    await expect(wrath).toBeVisible();
    // Two of the four wanted: nothing is suggested.
    await expect(wrath.getByTestId('list-entry-can-check')).toHaveCount(0);

    await resetCollectionEntry(request, CARDS.wrathOfGod, { quantityReg: 4, quantityFoil: 0 });
    await page.reload();
    await expect(wrath.getByTestId('list-entry-can-check')).toHaveText('You have 4 in your collection. Check it off?');
  });

  test('a list that does not count the collection has no such column', async ({ page, request }) => {
    const checked = await createTestList(request, `${MARKER}Checked`, { tracking: 'ticks' });
    await addTestCard(request, checked.id, CARDS.wrathOfGod, { quantityReg: 1 });
    await page.goto(`/lists/${checked.id}`);
    await expect(row(page, CARDS.wrathOfGod)).toBeVisible();
    await expect(page.getByTestId('list-owned-header')).toHaveCount(0);
    await expect(page.getByTestId('list-entry-owned')).toHaveCount(0);
    // Its panel still has the collection's boxes, under the list's.
    await row(page, CARDS.wrathOfGod).getByTestId('list-entry-quantity').click();
    await expect(panel(page).getByTestId('list-quantity-half')).toContainText('On this list · Want');
    await expect(popover(page).getByTestId('editable-card-quantity-regular')).toBeVisible();
    await expect(page.getByTestId('list-owned-line')).toHaveCount(0);
    await page.keyboard.press('Escape');

    const plain = await createTestList(request, `${MARKER}Plain`, { type: 'plain', tracking: 'off' });
    await addTestCard(request, plain.id, CARDS.wrathOfGod, { quantityReg: 1 });
    await page.goto(`/lists/${plain.id}`);
    await expect(row(page, CARDS.wrathOfGod)).toBeVisible();
    await expect(page.getByTestId('list-owned-header')).toHaveCount(0);
  });

  test('a plain list has the collection boxes in its panel, and each half saves its own number', async ({ page, request }) => {
    await resetCollectionEntry(request, CARDS.wrathOfGod, { quantityReg: 2, quantityFoil: 0 });
    const plain = await createTestList(request, `${MARKER}Plain line`, { type: 'plain' });
    await addTestCard(request, plain.id, CARDS.wrathOfGod, { quantityReg: 3 });

    await page.goto(`/lists/${plain.id}`);
    const wrath = row(page, CARDS.wrathOfGod);
    // The row stays plain: the list's number only.
    await expect(wrath.getByTestId('list-entry-quantity')).toHaveText('3');
    await expect(page.getByTestId('list-owned-header')).toHaveCount(0);
    await wrath.getByTestId('list-entry-quantity').click();
    await expect(panel(page).getByTestId('list-quantity-half')).toContainText('On this list');
    await expect(page.getByTestId('list-owned-line')).toHaveCount(0);
    await expect(regularBox(page)).toHaveValue('2');

    // Changing the list's number leaves the collection alone.
    await panel(page).getByTestId('list-quantity-half').getByRole('button', { name: 'Increase quantity' }).first().click();
    await expect.poll(async () => (await getTestList(request, plain.id)).entries[0].quantityReg, { timeout: 10000 }).toBe(4);
    expect(await owned(request, plain.id, CARDS.wrathOfGod)).toMatchObject({ reg: 2 });

    // Changing the collection's number leaves the list's alone.
    await regularPlus(page).click();
    await expect.poll(async () => (await owned(request, plain.id, CARDS.wrathOfGod)).reg, { timeout: 10000 }).toBe(3);
    expect((await getTestList(request, plain.id)).entries[0].quantityReg).toBe(4);
  });

  test('an any-printing card shows its total as a link to the card, with no boxes', async ({ page, request }) => {
    const list = await createTestList(request, `${MARKER}Any`, { tracking: 'collection' });
    await addTestCard(request, list.id, CARDS.wrathOfGod, { quantityReg: 1, printing: 'any' });
    const entry = (await getTestList(request, list.id)).entries[0];

    await page.goto(`/lists/${list.id}`);
    const control = row(page, entry.cardId).getByTestId('list-entry-owned');
    await expect(control).toHaveAttribute('data-any-printing', 'true');
    await expect(control).toHaveAttribute('href', /\/collections\/1337\/cards\//);
    const total = entry.ownedFoil > 0 ? (entry.ownedReg > 0 ? `${entry.ownedReg} + ${entry.ownedFoil} foil` : `${entry.ownedFoil} foil`) : `${entry.ownedReg}`;
    await expect(control).toHaveText(total);
    await control.hover();
    await expect(popover(page)).toHaveCount(0);
  });

  test('on a phone it sits under the card name and opens the same boxes', async ({ page, request }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await resetCollectionEntry(request, CARDS.wrathOfGod, { quantityReg: 1 });
    const list = await createTestList(request, `${MARKER}Phone`, { tracking: 'collection' });
    await addTestCard(request, list.id, CARDS.wrathOfGod, { quantityReg: 2 });

    await page.goto(`/lists/${list.id}`);
    const wrath = row(page, CARDS.wrathOfGod);
    await expect(page.getByTestId('list-owned-header')).toBeHidden();
    await expect(wrath.getByTestId('list-entry-owned')).toBeHidden();
    await expect(wrath.getByTestId('list-entry-owned-narrow')).toHaveText('In my collection: 1');

    await wrath.getByTestId('list-entry-owned-narrow').click();
    await regularPlus(page).click();
    await expect(wrath.getByTestId('list-entry-owned-narrow')).toHaveText('In my collection: 2');
    const box = await popover(page).boundingBox();
    expect(box && box.x >= 0 && box.x + box.width <= 390).toBe(true);
  });

  test('a visitor never sees the column, and the grid gives the owner the collection\u2019s own boxes', async ({ page, request, browser }) => {
    const list = await createTestList(request, `${MARKER}Shared`, { tracking: 'collection', visibility: 'link' });
    await addTestCard(request, list.id, CARDS.wrathOfGod, { quantityReg: 1 });

    const visitor = await browser.newContext();
    const visitorPage = await visitor.newPage();
    await visitorPage.goto(`/lists/shared/${list.shareToken}`);
    await expect(visitorPage.getByTestId('list-entry-row').first()).toBeVisible();
    await expect(visitorPage.getByTestId('list-owned-header')).toHaveCount(0);
    await expect(visitorPage.getByTestId('list-entry-owned')).toHaveCount(0);
    await expect(visitorPage.getByTestId('list-entry-owned-narrow')).toHaveCount(0);
    await visitor.close();

    await page.addInitScript(
      ([key]) => window.localStorage.setItem(key, JSON.stringify({ listViewMode: 'grid' })),
      [SETTINGS_KEY],
    );
    await resetCollectionEntry(request, CARDS.wrathOfGod, { quantityReg: 0 });
    await addTestCard(request, list.id, CARDS.terror, { quantityReg: 1, printing: 'any' });
    await page.goto(`/lists/${list.id}`);
    const tile = page.locator(`[data-testid="list-entry-tile"][data-card-id="${CARDS.wrathOfGod}"]`);
    await expect(tile).toBeVisible();
    // No boxes on the tile. Its label names both numbers and opens the card's one panel.
    await expect(tile.getByTestId('editable-card-quantity-regular')).toHaveCount(0);
    await expect(tile.getByTestId('list-entry-tile-label')).toHaveText('Want 1 · Own 0');
    await tile.getByTestId('list-entry-quantity').click();
    await expect(panel(page).getByTestId('list-quantity-half')).toContainText('On this list');
    await expect(popover(page)).toContainText('In my collection');
    await regularBox(page).fill('1');
    await regularBox(page).blur();
    await expect.poll(async () => (await owned(request, list.id, CARDS.wrathOfGod)).reg, { timeout: 10000 }).toBe(1);
    // Owning it finishes the card: it moves to the other tab, and its label says so.
    await expect(page.getByTestId('list-tab-done')).toHaveText(/^Acquired · [12]$/, { timeout: 10000 });
    await expect(page).toHaveURL(new RegExp(`/lists/${list.id}$`));
    await page.keyboard.press('Escape');
    await page.getByTestId('list-tab-done').click();
    await expect(tile.getByTestId('list-entry-tile-label')).toHaveText('Acquired');
    // The other card is on whichever tab the dev collection puts it.
    if ((await page.locator(`[data-testid="list-entry-tile"][data-card-id="${CARDS.terror}"]`).count()) === 0) {
      await page.getByTestId('list-tab-open').click();
    }

    // An any-printing card is every printing added together: its half has a link, no boxes.
    const anyTile = page.locator(`[data-testid="list-entry-tile"][data-card-id="${CARDS.terror}"]`);
    await anyTile.getByTestId('list-entry-quantity').click();
    await expect(popover(page).getByTestId('list-owned-any')).toContainText('across every printing');
    await expect(popover(page).getByTestId('editable-card-quantity-regular')).toHaveCount(0);
    await page.keyboard.press('Escape');

    // A wishlist checked off by hand has both halves too.
    const ticking = await createTestList(request, `${MARKER}Ticking grid`, { tracking: 'ticks' });
    await addTestCard(request, ticking.id, CARDS.wrathOfGod, { quantityReg: 1 });
    await page.goto(`/lists/${ticking.id}`);
    await page.getByTestId('list-entry-tile').first().getByTestId('list-entry-quantity').click();
    await expect(panel(page).getByTestId('list-quantity-half')).toBeVisible();
    await expect(popover(page).getByTestId('editable-card-quantity-regular')).toBeVisible();
    await expect(page.getByTestId('list-owned-line')).toHaveCount(0);
  });

  test('"Quantity and printing" has the same two halves, and its collection boxes save by themselves', async ({ page, request }) => {
    await page.addInitScript(
      ([key]) => window.localStorage.setItem(key, JSON.stringify({ listViewMode: 'grid' })),
      [SETTINGS_KEY],
    );
    await resetCollectionEntry(request, CARDS.wrathOfGod, { quantityReg: 0 });
    const list = await createTestList(request, `${MARKER}Dialog`, { type: 'trade' });
    await addTestCard(request, list.id, CARDS.wrathOfGod, { quantityReg: 2 });
    await page.goto(`/lists/${list.id}`);
    const tile = page.locator(`[data-testid="list-entry-tile"][data-card-id="${CARDS.wrathOfGod}"]`);
    await tile.getByTestId('list-entry-menu').click();
    await page.getByTestId('entry-menu-quantity').click();
    const dialog = page.getByTestId('entry-quantity-dialog');
    await expect(dialog.getByTestId('entry-quantity-half')).toContainText('On this list · Offering');
    const ownedHalf = dialog.getByTestId('entry-quantity-owned');
    await expect(ownedHalf).toContainText('In my collection');

    // The collection's own boxes, saved with no Save button.
    await ownedHalf.getByTestId('editable-card-quantity-regular').fill('3');
    await ownedHalf.getByTestId('editable-card-quantity-regular').blur();
    await expect.poll(async () => (await owned(request, list.id, CARDS.wrathOfGod)).reg, { timeout: 10000 }).toBe(3);
    // And the list's, the same way. The dialog stays open through both.
    const regular = dialog.getByTestId('entry-quantity-boxes').getByRole('spinbutton', { name: 'Regular' });
    await regular.fill('4');
    await regular.blur();
    await expect
      .poll(async () => (await getTestList(request, list.id)).entries[0].quantityReg, { timeout: 10000 })
      .toBe(4);
    await expect(dialog).toBeVisible();
    await expect(dialog.getByRole('button', { name: 'Cancel' })).toHaveCount(0);
    await dialog.getByTestId('entry-quantity-done').click();
    await expect(dialog).toHaveCount(0);
    await expect(tile.getByTestId('list-entry-tile-label')).toContainText('Offering 4');
  });

  test('"Quantity and printing" on an any-printing card has the total and a link, no collection boxes', async ({ page, request }) => {
    const list = await createTestList(request, `${MARKER}Dialog any`, { tracking: 'collection' });
    await addTestCard(request, list.id, CARDS.terror, { quantityReg: 1, printing: 'any' });
    await page.goto(`/lists/${list.id}`);
    await page.getByTestId('list-entry-menu').first().click();
    await page.getByTestId('entry-menu-quantity').click();
    const dialog = page.getByTestId('entry-quantity-dialog');
    await expect(dialog.getByTestId('list-owned-any')).toContainText('across every printing');
    await expect(dialog.getByTestId('editable-card-quantity-regular')).toHaveCount(0);
    await expect(dialog.getByTestId('entry-quantity-boxes').getByRole('spinbutton')).toHaveCount(2);
    await dialog.getByTestId('entry-quantity-done').click();
  });
});
