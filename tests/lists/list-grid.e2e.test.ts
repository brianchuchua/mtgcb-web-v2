import { APIRequestContext, Page, expect, test } from '@playwright/test';
import { LOCAL_TEST_USER_ID, authenticateAsLocalTestUser, getLocalTestJwt } from '../utils/auth';
import { TEST_CARDS, addTestCard, createTestList, deleteTestLists, getTestList, setTestCard } from '../utils/lists';

// A list's grid view. Its tiles are the card tiles Browse draws, in the same gallery, sized and
// filled by the same display settings. Runs as local user 1337 against the real local API.
const MARKER = 'grid ';
const SETTINGS_KEY = 'mtgcb-display-settings';

const openGrid = async (page: Page, listId: number) => {
  await page.goto(`/lists/${listId}`);
  await page.getByTestId('list-view-grid').click();
  await expect(page.getByTestId('list-entry-grid')).toBeVisible();
};

const tile = (page: Page, cardId: number) => page.locator(`[data-testid="list-entry-tile"][data-card-id="${cardId}"]`);

const storedSettings = (page: Page) =>
  page.evaluate((key) => JSON.parse(window.localStorage.getItem(key) ?? '{}'), SETTINGS_KEY);

const openSettings = async (page: Page) => {
  await page.getByTestId('list-display-settings').getByRole('button').click();
  const panel = page.locator('#listCardGallerySettings, #listCardTableSettings');
  await expect(panel).toBeVisible();
  return panel;
};

const closeSettings = async (page: Page) => {
  await page.keyboard.press('Escape');
  await expect(page.locator('#listCardGallerySettings, #listCardTableSettings')).toHaveCount(0);
};

const findCard = async (request: APIRequestContext, name: string, wanted: (card: any) => boolean) => {
  const response = await request.post('http://local.mtgcb.com:5000/cards/search', {
    data: { name, limit: 100, offset: 0, select: ['id', 'name', 'backScryfallId', 'canBeFoil', 'canBeNonFoil', 'foil', 'market'] },
  });
  const cards: any[] = (await response.json()).data?.cards ?? [];
  const card = cards.find(wanted);
  return card ? { ...card, id: Number(card.id) } : null;
};

test.describe('A list as a grid', () => {
  test.describe.configure({ mode: 'serial' });

  test.beforeEach(async ({ context, request }) => {
    test.skip(!getLocalTestJwt(), 'E2E_TEST_JWT_1337 not set');
    await authenticateAsLocalTestUser(context);
    await deleteTestLists(request, MARKER);
  });

  test.afterEach(async ({ request }) => {
    if (getLocalTestJwt()) await deleteTestLists(request, MARKER);
  });

  test('draws each card as the tile Browse uses, with its name, set and price', async ({ page, request }) => {
    const list = await createTestList(request, `${MARKER}Tiles`);
    await addTestCard(request, list.id, TEST_CARDS.serraAngel, { quantityReg: 1 });
    await addTestCard(request, list.id, TEST_CARDS.lightningBolt, { quantityReg: 4 });
    const entry = (await getTestList(request, list.id)).entries.find((item: any) => item.cardId === TEST_CARDS.serraAngel);

    await openGrid(page, list.id);
    await expect(page.getByTestId('list-entry-tile')).toHaveCount(2);
    await expect(page.getByTestId('list-entry-table')).toHaveCount(0);

    const serra = tile(page, TEST_CARDS.serraAngel);
    await expect(serra.getByTestId('card-item')).toHaveCount(1);
    await expect(serra.getByTestId('card-name')).toHaveText('Serra Angel');
    await expect(serra.getByRole('link', { name: entry.setName })).toHaveAttribute('href', `/browse/sets/${entry.setSlug}`);
    await expect(serra).toContainText(`#${entry.collectorNumber}`);
    await expect(serra).toContainText(`$${entry.priceReg.toFixed(2)}`);
    // The owner's own list: the card opens in their collection.
    await expect(
      serra.locator(`a[href="/collections/${LOCAL_TEST_USER_ID}/cards/serra-angel/${TEST_CARDS.serraAngel}"]`).first(),
    ).toBeVisible();
    await expect(serra.locator('img')).toHaveAttribute('src', new RegExp(`/${TEST_CARDS.serraAngel}\\.jpg`));
  });

  test('a tile carries the list’s own numbers, never the collection’s boxes or the add-to chips', async ({ page, request }) => {
    const list = await createTestList(request, `${MARKER}Own numbers`);
    await addTestCard(request, list.id, TEST_CARDS.lightningBolt, { quantityReg: 4 });

    await openGrid(page, list.id);
    const bolt = tile(page, TEST_CARDS.lightningBolt);
    await expect(bolt.getByTestId('list-entry-tile-label')).toHaveText('Want 4');
    await expect(bolt.locator('input')).toHaveCount(0);
    await expect(bolt.getByTestId('card-add-to-row')).toHaveCount(0);
    await expect(bolt.getByTestId('add-to-chip')).toHaveCount(0);
  });

  test('the label is a button that opens the same Regular and Foils boxes as the table', async ({ page, request }) => {
    const list = await createTestList(request, `${MARKER}Label button`);
    await addTestCard(request, list.id, TEST_CARDS.serraAngel, { quantityReg: 2 });
    await openGrid(page, list.id);
    const serra = tile(page, TEST_CARDS.serraAngel);
    const label = serra.getByTestId('list-entry-tile-label');
    await expect(label).toHaveText('Want 2');

    await serra.getByTestId('list-entry-quantity').click();
    const boxes = page.getByTestId('list-quantity-popover');
    await expect(boxes).toBeVisible();
    // Still on the list page: the click did not open the card.
    await expect(page).toHaveURL(new RegExp(`/lists/${list.id}$`));
    await expect(boxes.getByTestId('list-quantity-boxes').getByRole('spinbutton', { name: 'Regular' })).toHaveValue('2');
    await boxes.getByLabel('Increase quantity').first().click();
    await expect(label).toHaveText('Want 3');
    await expect
      .poll(async () => (await getTestList(request, list.id)).entries[0].quantityReg, { timeout: 10000 })
      .toBe(3);

    // A foil shows on the label, as it does in the table.
    await setTestCard(request, list.id, TEST_CARDS.serraAngel, { quantityFoil: 1, allowAnyFinish: true });
    await page.reload();
    await expect(tile(page, TEST_CARDS.serraAngel).getByTestId('list-entry-tile-label')).toHaveText('Want 3 + 1 foil');

    // The last copy asks before the card comes off.
    await setTestCard(request, list.id, TEST_CARDS.serraAngel, { quantityReg: 1, quantityFoil: 0 });
    await page.reload();
    await tile(page, TEST_CARDS.serraAngel).getByTestId('list-entry-quantity').click();
    await page.waitForTimeout(350);
    await page.getByTestId('list-quantity-popover').getByLabel('Decrease quantity').first().click();
    await expect(page.getByTestId('entry-remove-dialog')).toContainText('Remove Serra Angel?');
    await page.getByTestId('entry-remove-dialog').getByRole('button', { name: 'Cancel' }).click();
  });

  test('says where each card stands: wanted, ticked off, or read from the collection', async ({ page, request }) => {
    const ticking = await createTestList(request, `${MARKER}Ticking`, { tracking: 'ticks' });
    await addTestCard(request, ticking.id, TEST_CARDS.serraAngel, { quantityReg: 1 });
    await addTestCard(request, ticking.id, TEST_CARDS.counterspell, { quantityReg: 4 });
    // Ticks are set afterwards: adding a card never ticks it.
    await setTestCard(request, ticking.id, TEST_CARDS.serraAngel, { doneReg: 1 });
    await setTestCard(request, ticking.id, TEST_CARDS.counterspell, { doneReg: 1 });

    await openGrid(page, ticking.id);
    await expect(tile(page, TEST_CARDS.counterspell).getByTestId('list-entry-tile-label')).toHaveText('Want 4 · have 1');
    // A finished card is on the other tab, not in this grid.
    await expect(tile(page, TEST_CARDS.serraAngel)).toHaveCount(0);
    await page.getByTestId('list-tab-done').click();
    // On a list checked off by hand the pill is the amount and the button under it is the status.
    await expect(tile(page, TEST_CARDS.serraAngel).getByTestId('list-entry-tile-label')).toHaveText('Want 1');
    await expect(tile(page, TEST_CARDS.serraAngel).getByTestId('list-entry-tile-status')).toHaveText('Acquired');
    // Hovering "Acquired" says what a click does.
    await tile(page, TEST_CARDS.serraAngel).getByTestId('list-entry-tile-status').hover();
    await expect(page.getByTestId('list-entry-tile-status-hint')).toHaveText('Click to set back to still wanted');
    await page.mouse.move(0, 0);
    await page.getByTestId('list-tab-open').click();
    await expect(tile(page, TEST_CARDS.counterspell).getByTestId('list-entry-tile-status')).toHaveText('Mark as acquired');

    // "Mark as acquired" needs no hint.
    await tile(page, TEST_CARDS.counterspell).getByTestId('list-entry-tile-status').hover();
    await expect(page.getByTestId('list-entry-tile-status-hint')).toHaveCount(0);
    // A finished card is not faded: the green button says it is done.
    const opacity = (cardId: number) =>
      tile(page, cardId)
        .locator('img')
        .evaluate((image) => {
          let lowest = 1;
          for (let node: HTMLElement | null = image as HTMLElement; node && node.dataset.testid !== 'card-item'; node = node.parentElement) {
            lowest = Math.min(lowest, Number(getComputedStyle(node).opacity));
          }
          return lowest;
        });
    await expect.poll(() => opacity(TEST_CARDS.counterspell)).toBe(1);
    await page.getByTestId('list-tab-done').click();
    await expect.poll(() => opacity(TEST_CARDS.serraAngel)).toBe(1);

    const reading = await createTestList(request, `${MARKER}Reading`, { tracking: 'collection' });
    await addTestCard(request, reading.id, TEST_CARDS.solRing, { quantityReg: 2 });
    const read = (await getTestList(request, reading.id)).entries[0];
    const ownedText = read.ownedFoil > 0 ? (read.ownedReg > 0 ? `${read.ownedReg} + ${read.ownedFoil} foil` : `${read.ownedFoil} foil`) : `${read.ownedReg}`;
    await page.goto(`/lists/${reading.id}`);
    // Each number carries its noun. Nothing reads "1 of 2".
    await expect(tile(page, TEST_CARDS.solRing).getByTestId('list-entry-tile-label')).toHaveText(
      read.haveReg >= 2 ? 'Acquired' : `Want 2 · Own ${ownedText}`,
    );

    const plain = await createTestList(request, `${MARKER}Plain`, { type: 'plain', tracking: 'off' });
    await addTestCard(request, plain.id, TEST_CARDS.solRing, { quantityReg: 3 });
    await page.goto(`/lists/${plain.id}`);
    // "On list", not a bare number or "Qty": it is not how many are owned.
    await expect(tile(page, TEST_CARDS.solRing).getByTestId('list-entry-tile-label')).toHaveText('3 on list');
    await page.getByTestId('list-view-table').click();
    const headers = page.getByTestId('list-entry-table').locator('thead th');
    await expect(headers.filter({ hasText: 'On list' })).toHaveCount(1);
    await expect(headers.filter({ hasText: 'Qty' })).toHaveCount(0);
    await page.getByTestId('list-view-grid').click();
    await expect(page.getByTestId('list-entry-tile').first()).toBeVisible();
  });

  test('a card that stands for any printing says so, and names no set', async ({ page, request }) => {
    const list = await createTestList(request, `${MARKER}Any printing`);
    await addTestCard(request, list.id, TEST_CARDS.solRing, { quantityReg: 1, printing: 'any' });
    await addTestCard(request, list.id, TEST_CARDS.serraAngel, { quantityReg: 1, printing: 'exact' });
    const entries = (await getTestList(request, list.id)).entries;
    const solRing = entries.find((item: any) => item.cardId === TEST_CARDS.solRing);
    const serra = entries.find((item: any) => item.cardId === TEST_CARDS.serraAngel);
    expect(solRing.printing).toBe('any');

    await openGrid(page, list.id);
    const anyTile = tile(page, TEST_CARDS.solRing);
    await expect(anyTile).toContainText('Any printing');
    await expect(anyTile.locator('a[href^="/browse/sets/"]')).toHaveCount(0);
    await expect(anyTile).not.toContainText(`#${solRing.collectorNumber}`);
    // Priced as the cheapest printing, the same number the table shows.
    await expect(anyTile).toContainText(`$${solRing.priceReg.toFixed(2)}`);
    await expect(tile(page, TEST_CARDS.serraAngel).locator(`a[href="/browse/sets/${serra.setSlug}"]`)).toHaveCount(1);
  });

  test('prices only the finishes on the list', async ({ page, request }) => {
    const card = await findCard(
      request,
      'Serra Angel',
      (option) => option.canBeFoil && option.canBeNonFoil && Number(option.foil) > 0 && Number(option.market) > 0,
    );
    test.skip(!card, 'No Serra Angel with both a regular and a foil price in the local database');
    const list = await createTestList(request, `${MARKER}Finishes`);
    await addTestCard(request, list.id, card.id, { quantityReg: 0, quantityFoil: 1 });
    const entry = (await getTestList(request, list.id)).entries[0];

    await openGrid(page, list.id);
    await expect(tile(page, card.id)).toContainText(`$${entry.priceFoil.toFixed(2)} foil`);
    await expect(tile(page, card.id)).not.toContainText('(');

    // Both finishes: Browse's own "regular (foil)" line.
    await page.request.put(`http://local.mtgcb.com:5000/lists/${list.id}/cards/${card.id}`, {
      headers: { Cookie: `MTGCB_AuthToken=${getLocalTestJwt()}` },
      data: { quantityReg: 2 },
    });
    await page.reload();
    await expect(tile(page, card.id)).toContainText(`$${entry.priceReg.toFixed(2)} ($${entry.priceFoil.toFixed(2)} foil)`);
  });

  test('the price opens the buy menu Browse has', async ({ page, request }) => {
    const list = await createTestList(request, `${MARKER}Buy menu`);
    await addTestCard(request, list.id, TEST_CARDS.serraAngel, { quantityReg: 1 });
    const entry = (await getTestList(request, list.id)).entries[0];

    await openGrid(page, list.id);
    await tile(page, TEST_CARDS.serraAngel).getByText(`$${entry.priceReg.toFixed(2)}`).click();
    await expect(page.getByRole('menuitem', { name: /Buy on TCGPlayer/ }).first()).toBeVisible();
    await expect(page.getByRole('menuitem', { name: 'View Card Page' })).toBeVisible();
  });

  test('a double-faced card can be flipped', async ({ page, request }) => {
    const card = await findCard(request, 'Delver of Secrets', (option) => Boolean(option.backScryfallId) && option.canBeNonFoil);
    test.skip(!card, 'No double-faced Delver of Secrets in the local database');
    const list = await createTestList(request, `${MARKER}Flip`);
    await addTestCard(request, list.id, card.id, { quantityReg: 1 });
    await addTestCard(request, list.id, TEST_CARDS.serraAngel, { quantityReg: 1 });

    await openGrid(page, list.id);
    const flip = tile(page, card.id).getByTestId('card-flip-button');
    await expect(flip).toBeVisible();
    await expect(tile(page, TEST_CARDS.serraAngel).getByTestId('card-flip-button')).toHaveCount(0);
    await flip.click();
    await expect(tile(page, card.id).locator(`img[src*="/${card.id}b.jpg"]`)).toHaveCount(1);
    await expect(flip).toHaveAttribute('aria-label', /Show front of/);
  });

  test('the tile’s menu is the row’s menu: a card can be removed from the grid', async ({ page, request }) => {
    const list = await createTestList(request, `${MARKER}Menu`);
    await addTestCard(request, list.id, TEST_CARDS.serraAngel, { quantityReg: 1 });
    await addTestCard(request, list.id, TEST_CARDS.lightningBolt, { quantityReg: 2 });

    await openGrid(page, list.id);
    await tile(page, TEST_CARDS.lightningBolt).getByTestId('list-entry-menu').click();
    await expect(page.getByTestId('entry-menu-note')).toBeVisible();
    await expect(page.getByTestId('entry-menu-copy')).toBeVisible();
    await page.getByTestId('entry-menu-quantity').click();
    await expect(page.getByTestId('entry-quantity-dialog')).toContainText('Lightning Bolt');
    await page.keyboard.press('Escape');

    await tile(page, TEST_CARDS.serraAngel).getByTestId('list-entry-menu').click();
    await page.getByTestId('entry-menu-remove').click();
    await page.getByTestId('entry-remove-confirm').click();
    await expect(page.getByTestId('list-entry-tile')).toHaveCount(1);
    await expect(tile(page, TEST_CARDS.serraAngel)).toHaveCount(0);
    expect((await getTestList(request, list.id)).entries).toHaveLength(1);
  });

  test('a card’s note shows on its tile, cut short when long and opened in full by a click', async ({ page, request }) => {
    const list = await createTestList(request, `${MARKER}Notes`);
    const long = `${'Only the white-bordered one, near mint. '.repeat(12)}<b id="e2e-note-injected">x</b>`;
    await addTestCard(request, list.id, TEST_CARDS.serraAngel, { quantityReg: 1, note: 'For the cube' });
    await addTestCard(request, list.id, TEST_CARDS.lightningBolt, { quantityReg: 1, note: long });
    await addTestCard(request, list.id, TEST_CARDS.counterspell, { quantityReg: 1 });

    await openGrid(page, list.id);
    await expect(tile(page, TEST_CARDS.serraAngel).getByTestId('list-entry-tile-note')).toHaveText('“For the cube”');
    await expect(tile(page, TEST_CARDS.counterspell).getByTestId('list-entry-tile-note')).toHaveCount(0);

    // The long one keeps to two lines, so one note cannot stretch a whole row of tiles.
    const short = await tile(page, TEST_CARDS.serraAngel).getByTestId('list-entry-tile-note').boundingBox();
    const cut = await tile(page, TEST_CARDS.lightningBolt).getByTestId('list-entry-tile-note').boundingBox();
    expect(cut?.height ?? 999).toBeLessThanOrEqual((short?.height ?? 0) * 2 + 4);

    // A cut note still ends in its quote mark, and a whole one does not get a second.
    await expect(tile(page, TEST_CARDS.lightningBolt).getByTestId('list-entry-tile-note-close')).toHaveText('”');
    await expect(tile(page, TEST_CARDS.lightningBolt).getByTestId('list-entry-tile-note-close')).toBeVisible();
    await expect(tile(page, TEST_CARDS.serraAngel).getByTestId('list-entry-tile-note-close')).toHaveCount(0);

    await tile(page, TEST_CARDS.lightningBolt).getByTestId('list-entry-tile-note').click();
    await expect(page.getByTestId('list-entry-tile-note-full')).toHaveText(`\u201c${long.trim()}\u201d`);
    // Drawn as the tile draws it: italic, in the note colour, not the popup's white.
    const fullNote = page.getByTestId('list-entry-tile-note-full');
    const cutNote = tile(page, TEST_CARDS.lightningBolt).getByTestId('list-entry-tile-note').locator('span').first();
    const styleOf = (locator: typeof fullNote) =>
      locator.evaluate((element) => {
        const style = getComputedStyle(element);
        return { color: style.color, fontStyle: style.fontStyle };
      });
    expect(await styleOf(fullNote)).toEqual(await styleOf(cutNote));
    expect((await styleOf(fullNote)).fontStyle).toBe('italic');
    // Shown as text, and the click did not open the card page.
    await expect(page.locator('#e2e-note-injected')).toHaveCount(0);
    await expect(page).toHaveURL(new RegExp(`/lists/${list.id}`));
    await page.keyboard.press('Escape');
    await expect(page.getByTestId('list-entry-tile-note-full')).toHaveCount(0);

    // A note added from the tile's menu shows without a reload.
    await tile(page, TEST_CARDS.counterspell).getByTestId('list-entry-menu').click();
    await page.getByTestId('entry-menu-note').click();
    await page.getByRole('dialog').getByRole('textbox').fill('Foil if I can');
    await page.getByRole('dialog').getByRole('button', { name: /save/i }).click();
    await expect(tile(page, TEST_CARDS.counterspell).getByTestId('list-entry-tile-note')).toHaveText('“Foil if I can”');
  });

  test('remembers the view, and keeps it apart from Browse’s', async ({ page, request }) => {
    const list = await createTestList(request, `${MARKER}Remembered`);
    await addTestCard(request, list.id, TEST_CARDS.serraAngel, { quantityReg: 1 });

    // A list opens as a table, whatever Browse is set to.
    await page.goto(`/lists/${list.id}`);
    await expect(page.getByTestId('list-entry-table')).toBeVisible();
    await page.getByTestId('list-view-grid').click();
    await expect(page.getByTestId('list-entry-tile')).toHaveCount(1);

    await page.reload();
    await expect(page.getByTestId('list-entry-tile')).toHaveCount(1);
    await expect(page.getByTestId('list-entry-table')).toHaveCount(0);
    const stored = await storedSettings(page);
    expect(stored.listViewMode).toBe('grid');
    expect(stored.preferredViewMode ?? 'grid').toBe('grid');
    expect(stored.preferredCardViewMode ?? 'grid').toBe('grid');

    await page.getByTestId('list-view-table').click();
    await page.reload();
    await expect(page.getByTestId('list-entry-row')).toHaveCount(1);
    expect((await storedSettings(page)).preferredCardViewMode ?? 'grid').toBe('grid');
  });

  test('cards per row and card size are Browse’s settings, and change the grid', async ({ page, request }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    const list = await createTestList(request, `${MARKER}Layout`);
    for (const cardId of [TEST_CARDS.serraAngel, TEST_CARDS.lightningBolt, TEST_CARDS.counterspell, TEST_CARDS.solRing]) {
      await addTestCard(request, list.id, cardId, { quantityReg: 1 });
    }

    await openGrid(page, list.id);
    await expect(page.getByTestId('list-entry-tile')).toHaveCount(4);
    const firstRow = async () => {
      const boxes = await page.getByTestId('list-entry-tile').evaluateAll((tiles) =>
        tiles.map((item) => {
          const box = item.getBoundingClientRect();
          return { top: Math.round(box.top), width: Math.round(box.width) };
        }),
      );
      return { count: boxes.filter((box) => box.top === boxes[0].top).length, width: boxes[0].width };
    };

    const panel = await openSettings(page);
    await expect(panel).toContainText('Card Fields');
    await expect(panel).toContainText('Layout Settings');
    await expect(panel).toContainText('Card Size');
    // Locations and Lists are Browse's and the collection's. A list tile shows neither.
    await expect(panel.getByText('Locations', { exact: true })).toHaveCount(0);
    await expect(panel.getByText('Lists', { exact: true })).toHaveCount(0);

    await panel.getByText('2', { exact: true }).click();
    await closeSettings(page);
    await expect.poll(async () => (await firstRow()).count).toBe(2);
    const two = await firstRow();
    expect((await storedSettings(page)).cardsPerRow).toBe(2);

    await (await openSettings(page)).getByText('4', { exact: true }).click();
    await closeSettings(page);
    await expect.poll(async () => (await firstRow()).count).toBe(4);
    const four = await firstRow();
    expect(four.width).toBeLessThan(two.width);

    // The size slider is the same "Shrink cards" one.
    const slider = (await openSettings(page)).getByRole('slider');
    await slider.focus();
    for (let step = 0; step < 15; step++) await page.keyboard.press('ArrowRight');
    await closeSettings(page);
    await expect.poll(async () => (await firstRow()).width).toBeLessThan(four.width);
    expect((await storedSettings(page)).cardSizeMargin).toBeGreaterThan(10);

    // Browse reads the same setting: its grid is four across too.
    await page.goto('/browse?contentType=cards');
    await page.waitForFunction(() => document.querySelectorAll('[data-testid="card-item"]').length >= 4);
    const browseRow = await page.getByTestId('card-item').evaluateAll((cards) => {
      const tops = cards.map((card) => Math.round(card.getBoundingClientRect().top));
      return tops.filter((top) => top === tops[0]).length;
    });
    expect(browseRow).toBe(4);
  });

  test('name, set and price can each be turned off', async ({ page, request }) => {
    const list = await createTestList(request, `${MARKER}Fields`);
    await addTestCard(request, list.id, TEST_CARDS.serraAngel, { quantityReg: 2 });
    const entry = (await getTestList(request, list.id)).entries[0];

    await openGrid(page, list.id);
    const serra = tile(page, TEST_CARDS.serraAngel);
    await expect(serra.getByTestId('card-name')).toHaveCount(1);

    const panel = await openSettings(page);
    await panel.getByLabel('Name').click();
    await expect(serra.getByTestId('card-name')).toHaveCount(0);
    await panel.getByLabel('Set').click();
    await expect(serra.locator('a[href^="/browse/sets/"]')).toHaveCount(0);
    await panel.getByLabel('Price').click();
    await expect(serra).not.toContainText(`$${entry.priceReg.toFixed(2)}`);
    await closeSettings(page);

    // With every field off, the card's place on the list and its menu are still there.
    await expect(serra.getByTestId('list-entry-tile-label')).toHaveText('Want 2');
    await expect(serra.getByTestId('list-entry-menu')).toBeVisible();
    const stored = await storedSettings(page);
    expect(stored).toMatchObject({ cardNameIsVisible: false, cardSetIconIsVisible: false, cardPriceIsVisible: false });
  });

  test('the price type is set from the list page, in either view', async ({ page, request }) => {
    const list = await createTestList(request, `${MARKER}Price type`);
    await addTestCard(request, list.id, TEST_CARDS.serraAngel, { quantityReg: 1 });
    const low = (await getTestList(request, list.id, '?priceType=low')).entries[0].priceReg;

    await page.goto(`/lists/${list.id}`);
    await expect(page.getByTestId('list-entry-row')).toHaveCount(1);
    // The total names the price it is in.
    await expect(page.getByTestId('list-price-type')).toHaveText(' · Market price');
    const panel = await openSettings(page);
    // The table has its own columns, so Browse's table columns are not offered here.
    await expect(panel).not.toContainText('Table Columns');
    await expect(panel).not.toContainText('Card Fields');

    const reread = page.waitForRequest((sent) => sent.url().includes(`/lists/${list.id}`) && sent.url().includes('priceType=low'));
    await panel.getByText('Low', { exact: true }).click();
    await reread;
    await closeSettings(page);
    await expect(page.getByTestId('list-entry-row')).toContainText(`$${low.toFixed(2)}`);
    expect((await storedSettings(page)).priceType).toBe('low');
    await expect(page.getByTestId('list-price-type')).toHaveText(' · Low price');

    await page.getByTestId('list-view-grid').click();
    await expect(tile(page, TEST_CARDS.serraAngel)).toContainText(`$${low.toFixed(2)}`);
  });

  test('a visitor sees which price a shared list is in and can change it from the table', async ({ request, browser }) => {
    const list = await createTestList(request, `${MARKER}Visitor price`, { visibility: 'link', sharePrices: true });
    await addTestCard(request, list.id, TEST_CARDS.serraAngel, { quantityReg: 1 });
    const { shareToken } = await getTestList(request, list.id);
    const low = (await getTestList(request, list.id, '?priceType=low')).entries[0].priceReg;

    const context = await browser.newContext();
    const visitor = await context.newPage();
    await visitor.goto(`http://local.mtgcb.com:3000/lists/shared/${shareToken}`);
    await expect(visitor.getByTestId('list-entry-row')).toHaveCount(1);
    await expect(visitor.getByTestId('list-price-type')).toHaveText('(Market price)');

    const panel = await openSettings(visitor);
    await expect(panel).not.toContainText('Table Columns');
    await panel.getByText('Low', { exact: true }).click();
    await closeSettings(visitor);
    await expect(visitor.getByTestId('list-price-type')).toHaveText('(Low price)');
    await expect(visitor.getByTestId('list-entry-row')).toContainText(`$${low.toFixed(2)}`);
    await context.close();

    // Where the owner shares no prices there is no price to name and nothing for the gear to set.
    const hidden = await createTestList(request, `${MARKER}Visitor no price`, { visibility: 'link', sharePrices: false });
    await addTestCard(request, hidden.id, TEST_CARDS.serraAngel, { quantityReg: 1 });
    const second = await browser.newContext();
    const other = await second.newPage();
    await other.goto(`http://local.mtgcb.com:3000/lists/shared/${(await getTestList(request, hidden.id)).shareToken}`);
    await expect(other.getByTestId('list-entry-row')).toHaveCount(1);
    await expect(other.getByTestId('list-price-type')).toHaveCount(0);
    await expect(other.getByTestId('list-display-settings')).toHaveCount(0);
    await other.getByTestId('list-view-grid').click();
    await expect(other.getByTestId('list-display-settings')).toBeVisible();
    await second.close();
  });

  test('a ticking list’s grid and table both keep the finished cards on their own tab', async ({ page, request }) => {
    const list = await createTestList(request, `${MARKER}Both sections`, { tracking: 'ticks' });
    await addTestCard(request, list.id, TEST_CARDS.serraAngel, { quantityReg: 1 });
    await addTestCard(request, list.id, TEST_CARDS.lightningBolt, { quantityReg: 1 });
    await setTestCard(request, list.id, TEST_CARDS.serraAngel, { doneReg: 1 });

    await openGrid(page, list.id);
    await expect(page.getByTestId('list-entry-tile')).toHaveCount(1);
    await page.getByTestId('list-tab-done').click();
    await expect(page.getByTestId('list-entry-tile')).toHaveCount(1);
    await page.getByTestId('list-view-table').click();
    await expect(page.getByTestId('list-entry-table-done').getByTestId('list-entry-row')).toHaveCount(1);
    await page.getByTestId('list-tab-open').click();
    await expect(page.getByTestId('list-entry-table').getByTestId('list-entry-row')).toHaveCount(1);
  });

  test('an empty list says so in the grid', async ({ page, request }) => {
    const list = await createTestList(request, `${MARKER}Empty`);
    await page.goto(`/lists/${list.id}`);
    await page.getByTestId('list-view-grid').click();
    await expect(page.getByTestId('list-empty')).toContainText('No cards on this list yet');
    await expect(page.getByTestId('list-entry-tile')).toHaveCount(0);
  });

  test('on a phone the grid is one card across, or two when set to', async ({ page, request }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    const list = await createTestList(request, `${MARKER}Phone`);
    await addTestCard(request, list.id, TEST_CARDS.serraAngel, { quantityReg: 1 });
    await addTestCard(request, list.id, TEST_CARDS.lightningBolt, { quantityReg: 1 });

    await openGrid(page, list.id);
    const perRow = () =>
      page.getByTestId('list-entry-tile').evaluateAll((tiles) => {
        const tops = tiles.map((item) => Math.round(item.getBoundingClientRect().top));
        return tops.filter((top) => top === tops[0]).length;
      });
    // One across, a tile is taller than the screen, and the grid only draws what is near it. So
    // the second tile is scrolled to before the two are compared.
    await expect(page.getByTestId('list-entry-tile').first()).toBeVisible();
    await page.mouse.wheel(0, 600);
    await expect(page.getByTestId('list-entry-tile')).toHaveCount(2);
    expect(await perRow()).toBe(1);
    await page.mouse.wheel(0, -600);
    // Nothing spills past the screen.
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);

    await (await openSettings(page)).getByText('2', { exact: true }).click();
    await closeSettings(page);
    await expect.poll(perRow).toBe(2);
    expect((await storedSettings(page)).mobileCardsPerRow).toBe(2);
  });

  test('an any-printing card shows the picture of its cheapest printing, in the table and the grid', async ({ page, request }) => {
    const list = await createTestList(request, `${MARKER}Cheapest picture`);
    await addTestCard(request, list.id, TEST_CARDS.solRing, { quantityReg: 1, printing: 'any' });
    await addTestCard(request, list.id, TEST_CARDS.serraAngel, { quantityReg: 1 });
    const any = (await getTestList(request, list.id)).entries.find((e: any) => e.cardId === TEST_CARDS.solRing);
    // Sol Ring has many printings, and the Revised one it was added as is not the cheapest.
    expect(any.cheapestCardId).toBeTruthy();
    expect(any.cheapestCardId).not.toBe(TEST_CARDS.solRing);

    await page.addInitScript(([key]) => window.localStorage.setItem(key, JSON.stringify({ listViewMode: 'table' })), [SETTINGS_KEY]);
    await page.goto(`/lists/${list.id}`);
    const rowImage = (cardId: number) =>
      page.locator(`[data-testid="list-entry-row"][data-card-id="${cardId}"]`).getByTestId('list-entry-image');
    await expect(rowImage(TEST_CARDS.solRing)).toHaveAttribute('src', new RegExp(`/${any.cheapestCardId}\.jpg`));
    // An exact printing is still its own picture.
    await expect(rowImage(TEST_CARDS.serraAngel)).toHaveAttribute('src', new RegExp(`/${TEST_CARDS.serraAngel}\.jpg`));

    await page.getByTestId('list-view-grid').click();
    await expect(tile(page, TEST_CARDS.solRing).locator('img').first()).toHaveAttribute(
      'src',
      new RegExp(`/${any.cheapestCardId}\.jpg`),
    );
    await expect(tile(page, TEST_CARDS.serraAngel).locator('img').first()).toHaveAttribute(
      'src',
      new RegExp(`/${TEST_CARDS.serraAngel}\.jpg`),
    );
  });
});
