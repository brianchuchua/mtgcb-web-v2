import { Browser, Page, expect, test } from '@playwright/test';
import { authenticateAsLocalTestUser, getLocalTestJwt } from '../utils/auth';
import { TEST_CARDS, addTestCard, createTestList, deleteTestLists, getTestList, setTestCard } from '../utils/lists';

// What Brian's walk through every kind of list turned up on 2026-12-17, one test per fix. Runs
// as local user 1337 against the real local API.
const MARKER = 'walk ';
const API = 'http://local.mtgcb.com:5000';

// Real cards in the local database, beyond the Revised ones in TEST_CARDS.
const CARDS = {
  // Foundations: comes in regular and foil.
  serraAngelFoundations: 84731,
  llanowarElvesFoundations: 84811,
  // Final Fantasy: Through the Ages. Printed as "Zidane Tribal".
  ragavanZidane: 90767,
  // Two printings that share a set and a collector number (The Last of Us Part II #2202).
  abby: 95762,
  abbyRainbowFoil: 95763,
};

const row = (page: Page, cardId: number) => page.locator(`[data-testid="list-entry-row"][data-card-id="${cardId}"]`);
const authHeaders = () => ({ Cookie: `MTGCB_AuthToken=${getLocalTestJwt()}` });

const RECAPTCHA_STUB = `
  window.grecaptcha = {
    ready: (callback) => callback(),
    execute: () => Promise.resolve('e2e-recaptcha-token'),
    render: () => 0,
  };
  window.___grecaptcha_cfg = { clients: {} };
`;

// Someone with the link and no account. reCAPTCHA is stood in for; the local API does not check it.
async function newVisitor(browser: Browser) {
  const context = await browser.newContext();
  await context.route(/google\.com\/recaptcha\/|gstatic\.com\/recaptcha\//, (route) =>
    route.fulfill({ status: 200, contentType: 'application/javascript', body: RECAPTCHA_STUB }),
  );
  return { context, page: await context.newPage() };
}

const stubPrint = (page: Page) =>
  page.addInitScript(() => {
    window.print = () => undefined;
  });

test.describe('Fixes from the walk-through', () => {
  test.describe.configure({ mode: 'serial' });
  test.use({ viewport: { width: 1280, height: 900 } });

  test.beforeEach(async ({ context, request }) => {
    test.skip(!getLocalTestJwt(), 'E2E_TEST_JWT_1337 not set');
    await authenticateAsLocalTestUser(context);
    await deleteTestLists(request, MARKER);
  });

  test.afterEach(async ({ request }) => {
    if (getLocalTestJwt()) await deleteTestLists(request, MARKER);
  });

  test('with a set chosen and nothing typed, a second card can be added after the first', async ({ page, request }) => {
    const list = await createTestList(request, `${MARKER}Set twice`);
    await page.goto(`/lists/${list.id}`);
    await page.getByTestId('list-add-set-input').fill('Revised Edition');
    await page.getByRole('option').filter({ hasText: 'Revised Edition (' }).first().click();

    const input = page.getByTestId('list-add-input');
    const options = page.getByTestId('list-add-option');
    await input.click();
    await expect(options.first()).toBeVisible({ timeout: 20000 });
    const first = await options.nth(0).innerText();
    await options.nth(0).click();
    await expect(page.getByTestId('list-entry-row')).toHaveCount(1, { timeout: 15000 });

    // Picking a card used to start a search for that card's name behind the emptied box, and the
    // box then said "Searching" for good. Wait past that search's delay before looking.
    await page.waitForTimeout(900);
    await expect(input).toHaveValue('');
    await input.click();
    await expect(options.nth(1)).toBeVisible({ timeout: 20000 });
    await expect(page.getByRole('listbox')).not.toContainText('Searching');
    expect(await options.nth(0).innerText()).toBe(first);
    await options.nth(1).click();
    await expect(page.getByTestId('list-entry-row')).toHaveCount(2, { timeout: 15000 });

    // And a third, by typing, with the set still chosen.
    await page.waitForTimeout(900);
    await input.fill('Sol Ring');
    await expect(options).toHaveCount(1, { timeout: 15000 });
    await options.first().click();
    await expect(row(page, TEST_CARDS.solRing)).toBeVisible();
    expect((await getTestList(request, list.id)).entries).toHaveLength(3);
  });

  test('two printings with the same set and number are both offered, with no key warning', async ({ page, request }) => {
    const keyErrors: string[] = [];
    page.on('console', (message) => {
      if (message.type() === 'error' && message.text().includes('same key')) keyErrors.push(message.text());
    });
    const list = await createTestList(request, `${MARKER}Same number`);
    await addTestCard(request, list.id, CARDS.abby, { quantityReg: 1 });
    await page.goto(`/lists/${list.id}`);
    await row(page, CARDS.abby).getByTestId('list-entry-menu').click();
    await page.getByTestId('entry-menu-quantity').click();
    await page.getByTestId('entry-printing-select').getByRole('combobox').click();
    await expect(page.getByTestId(`entry-printing-option-${CARDS.abby}`)).toBeVisible({ timeout: 15000 });
    await expect(page.getByTestId(`entry-printing-option-${CARDS.abbyRainbowFoil}`)).toBeVisible();
    await page.waitForTimeout(300);
    expect(keyErrors).toEqual([]);
  });

  test('a card printed under another name says both, in the table, the grid and on paper', async ({ page, request }) => {
    await stubPrint(page);
    const list = await createTestList(request, `${MARKER}Flavor`, { type: 'plain' });
    await addTestCard(request, list.id, CARDS.ragavanZidane, { quantityReg: 1 });
    await addTestCard(request, list.id, TEST_CARDS.serraAngel, { quantityReg: 1 });
    const entries = (await getTestList(request, list.id)).entries;
    expect(entries.find((entry: any) => entry.cardId === CARDS.ragavanZidane).flavorName).toBe('Zidane Tribal');
    expect(entries.find((entry: any) => entry.cardId === TEST_CARDS.serraAngel).flavorName).toBeNull();

    await page.goto(`/lists/${list.id}`);
    await expect(row(page, CARDS.ragavanZidane).getByTestId('list-entry-name')).toHaveText(
      'Ragavan, Nimble Pilferer (Zidane Tribal)',
    );
    await expect(row(page, TEST_CARDS.serraAngel).getByTestId('list-entry-name')).toHaveText('Serra Angel');

    await page.getByTestId('list-print-button').click();
    await page.getByTestId('print-list-confirm').click();
    await page.emulateMedia({ media: 'print' });
    await expect(page.getByTestId('print-row').filter({ hasText: 'Ragavan' })).toContainText(
      'Ragavan, Nimble Pilferer (Zidane Tribal)',
    );
    await page.emulateMedia({ media: 'screen' });
    await page.evaluate(() => window.dispatchEvent(new Event('afterprint')));

    await page.getByTestId('list-view-grid').click();
    await expect(
      page.locator(`[data-testid="list-entry-tile"][data-card-id="${CARDS.ragavanZidane}"]`),
    ).toContainText('Ragavan, Nimble Pilferer (Zidane Tribal)');
    await page.getByTestId('list-view-table').click();
  });

  test('the table has a Rarity column, with a dash for a card wanted in any printing', async ({ page, request, browser }) => {
    const list = await createTestList(request, `${MARKER}Rarity`, { visibility: 'link' });
    await addTestCard(request, list.id, TEST_CARDS.serraAngel, { quantityReg: 1 });
    await addTestCard(request, list.id, TEST_CARDS.solRing, { quantityReg: 1, printing: 'any' });
    await page.goto(`/lists/${list.id}`);
    await expect(page.getByTestId('list-rarity-header')).toHaveText('Rarity');
    await expect(row(page, TEST_CARDS.serraAngel).getByTestId('list-entry-rarity')).toHaveText('Uncommon');
    await expect(row(page, TEST_CARDS.solRing).getByTestId('list-entry-rarity')).toHaveText('—');

    // A visitor sees it too.
    const visitor = await newVisitor(browser);
    await visitor.page.goto(`/lists/shared/${list.shareToken}`);
    await expect(visitor.page.getByTestId('list-rarity-header')).toHaveText('Rarity');
    await expect(row(visitor.page, TEST_CARDS.serraAngel).getByTestId('list-entry-rarity')).toHaveText('Uncommon');
    await visitor.context.close();

    // No room for it on a phone.
    await page.setViewportSize({ width: 390, height: 800 });
    await expect(page.getByTestId('list-rarity-header')).toBeHidden();
  });

  test('a visitor is shown the price of the finish still left, not of the one already had', async ({ page, request, browser }) => {
    const list = await createTestList(request, `${MARKER}Each`, {
      visibility: 'link',
      sharePrices: true,
      shareProgress: true,
    });
    // One of each finish wanted, and the foil is already acquired.
    await addTestCard(request, list.id, CARDS.serraAngelFoundations, { quantityReg: 1, quantityFoil: 1 });
    await setTestCard(request, list.id, CARDS.serraAngelFoundations, { doneFoil: 1 });
    // Nothing acquired: both prices stay.
    await addTestCard(request, list.id, CARDS.llanowarElvesFoundations, { quantityReg: 1, quantityFoil: 1 });

    const visitor = await newVisitor(browser);
    await visitor.page.goto(`/lists/shared/${list.shareToken}`);
    const partly = row(visitor.page, CARDS.serraAngelFoundations);
    await expect(partly.getByTestId('list-entry-quantity')).toContainText('1 regular');
    await expect(partly.getByTestId('list-entry-each')).toContainText('$');
    await expect(partly.getByTestId('list-entry-each')).not.toContainText('foil');
    await expect(row(visitor.page, CARDS.llanowarElvesFoundations).getByTestId('list-entry-each')).toContainText('foil');
    await visitor.context.close();

    // The owner still sees the price of everything on the list.
    await page.goto(`/lists/${list.id}`);
    await expect(row(page, CARDS.serraAngelFoundations).getByTestId('list-entry-each')).toContainText('foil');
  });

  test('marking one finish, then clicking again at once, does not ask about the copy just marked', async ({
    request,
    browser,
  }) => {
    const list = await createTestList(request, `${MARKER}Mark twice`, { visibility: 'link', isGift: true });
    await addTestCard(request, list.id, CARDS.serraAngelFoundations, { quantityReg: 1, quantityFoil: 1 });
    const visitor = await newVisitor(browser);
    const { page } = visitor;
    await page.goto(`/lists/shared/${list.shareToken}`);
    const card = row(page, CARDS.serraAngelFoundations);
    await card.getByTestId('list-entry-mark-bought').click();
    const dialog = page.getByTestId('mark-bought-dialog');
    await expect(dialog.getByTestId('mark-bought-regular')).toContainText('1 still wanted');
    await expect(dialog.getByTestId('mark-bought-foil')).toContainText('1 still wanted');
    await page.getByTestId('mark-bought-save').click();

    // The button stays off until the list is read again. Then one copy is left, the foil, and
    // the click marks it without asking about a regular copy that is no longer wanted.
    await card.getByTestId('list-entry-mark-bought').click();
    // A partly bought card is in both tables, so wait for it to leave the one above.
    await expect(page.getByTestId('list-entry-table').getByTestId('list-entry-row')).toHaveCount(0, { timeout: 15000 });
    await expect(page.getByTestId('list-entry-table-bought')).toContainText('Serra Angel');
    await expect(dialog).toHaveCount(0);
    // The owner is not sent the marks on a gift list, so read it as the visitor does.
    const shared = await (await request.get(`${API}/lists/shared/${list.shareToken}`)).json();
    expect(shared.data.entries[0]).toMatchObject({ boughtReg: 1, boughtFoil: 1 });
    await visitor.context.close();
  });

  test('a card can be moved to another list from its own menu', async ({ page, request }) => {
    const list = await createTestList(request, `${MARKER}Move from`);
    const target = await createTestList(request, `${MARKER}Move to`);
    await addTestCard(request, list.id, TEST_CARDS.serraAngel, { quantityReg: 2, note: 'Signed' });
    await addTestCard(request, list.id, TEST_CARDS.solRing, { quantityReg: 1 });
    await page.goto(`/lists/${list.id}`);
    await row(page, TEST_CARDS.serraAngel).getByTestId('list-entry-menu').click();
    await expect(page.getByTestId('entry-menu-move-list')).toHaveText('Move to another list');
    await page.getByTestId('entry-menu-move-list').click();
    const dialog = page.getByTestId('entry-move-dialog');
    await expect(dialog).toContainText('Move Serra Angel');
    await expect(dialog.getByTestId('entry-copy-save')).toHaveText('Move');
    await dialog.getByTestId('entry-copy-select').click();
    await page.getByRole('option', { name: `E2E ${MARKER}Move to` }).click();
    await dialog.getByTestId('entry-copy-save').click();
    await expect(page.getByText(`Moved Serra Angel to E2E ${MARKER}Move to`)).toBeVisible();
    await expect(row(page, TEST_CARDS.serraAngel)).toHaveCount(0);
    await expect(row(page, TEST_CARDS.solRing)).toBeVisible();
    expect((await getTestList(request, list.id)).entries.map((entry: any) => entry.cardId)).toEqual([TEST_CARDS.solRing]);
    expect((await getTestList(request, target.id)).entries[0]).toMatchObject({
      cardId: TEST_CARDS.serraAngel,
      quantityReg: 2,
      note: 'Signed',
    });

    // Copy still copies.
    await row(page, TEST_CARDS.solRing).getByTestId('list-entry-menu').click();
    await page.getByTestId('entry-menu-copy').click();
    await expect(page.getByTestId('entry-copy-dialog')).toContainText('Copy Sol Ring');
  });

  test('removing a card says so', async ({ page, request }) => {
    const list = await createTestList(request, `${MARKER}Remove toast`);
    await addTestCard(request, list.id, TEST_CARDS.serraAngel, { quantityReg: 1 });
    await addTestCard(request, list.id, TEST_CARDS.solRing, { quantityReg: 1 });
    await page.goto(`/lists/${list.id}`);
    await row(page, TEST_CARDS.serraAngel).getByTestId('list-entry-menu').click();
    await page.getByTestId('entry-menu-remove').click();
    await page.getByTestId('entry-remove-confirm').click();
    await expect(page.getByText('Removed Serra Angel', { exact: true })).toBeVisible();
    await expect(row(page, TEST_CARDS.serraAngel)).toHaveCount(0);
  });

  test('the acquired checkboxes are off while selecting, and back on after', async ({ page, request }) => {
    const list = await createTestList(request, `${MARKER}Select boxes`);
    await addTestCard(request, list.id, TEST_CARDS.serraAngel, { quantityReg: 1 });
    await addTestCard(request, list.id, TEST_CARDS.solRing, { quantityReg: 1 });
    await page.goto(`/lists/${list.id}`);
    const tick = row(page, TEST_CARDS.serraAngel).getByTestId('list-entry-tick');
    await expect(tick).toBeEnabled();
    await page.getByTestId('list-select-toggle').click();
    await expect(tick).toBeDisabled();
    await expect(row(page, TEST_CARDS.solRing).getByTestId('list-entry-tick')).toBeDisabled();
    await expect(row(page, TEST_CARDS.serraAngel).getByTestId('list-select-row')).toBeEnabled();
    await page.getByTestId('list-select-toggle').click();
    await expect(tick).toBeEnabled();
    expect((await getTestList(request, list.id)).entries.every((entry: any) => entry.doneReg === 0)).toBe(true);
  });

  test('Buy warns on a gift list while its marks are hidden, and not once they are shown', async ({ page, request }) => {
    const surprise = await createTestList(request, `${MARKER}Surprise`, {
      visibility: 'link',
      isGift: true,
      giftSurprise: true,
    });
    await addTestCard(request, surprise.id, TEST_CARDS.serraAngel, { quantityReg: 1 });
    await page.goto(`/lists/${surprise.id}`);
    await page.getByTestId('list-buy-button').click();
    await expect(page.getByTestId('buy-list-hidden-marks')).toHaveText(
      'People may have marked some of these as bought. Those marks are hidden from you, so you could end up with two of a card.',
    );
    await page.getByRole('button', { name: 'Close' }).click();

    await page.getByTestId('list-gift-reveal').click();
    await expect(page.getByTestId('list-gift-reveal')).toHaveText('Hide again');
    await page.getByTestId('list-buy-button').click();
    await expect(page.getByTestId('buy-list-dialog')).toBeVisible();
    await expect(page.getByTestId('buy-list-hidden-marks')).toHaveCount(0);
    await page.getByRole('button', { name: 'Close' }).click();

    // A wishlist that is not a gift list has nothing hidden.
    const wishlist = await createTestList(request, `${MARKER}Not a gift`);
    await addTestCard(request, wishlist.id, TEST_CARDS.serraAngel, { quantityReg: 1 });
    await page.goto(`/lists/${wishlist.id}`);
    await page.getByTestId('list-buy-button').click();
    await expect(page.getByTestId('buy-list-dialog')).toBeVisible();
    await expect(page.getByTestId('buy-list-hidden-marks')).toHaveCount(0);
  });

  test('a printout heads its amounts with the list\'s own word and prints acquired cards checked', async ({
    page,
    request,
    browser,
  }) => {
    await stubPrint(page);
    const list = await createTestList(request, `${MARKER}Printed`, {
      visibility: 'link',
      shareProgress: true,
    });
    await addTestCard(request, list.id, TEST_CARDS.serraAngel, { quantityReg: 2 });
    await addTestCard(request, list.id, TEST_CARDS.solRing, { quantityReg: 1 });
    await addTestCard(request, list.id, TEST_CARDS.counterspell, { quantityReg: 1 });
    await setTestCard(request, list.id, TEST_CARDS.solRing, { doneReg: 1 });
    await setTestCard(request, list.id, TEST_CARDS.serraAngel, { doneReg: 1 });

    const printRow = (target: Page, name: string) => target.getByTestId('print-row').filter({ hasText: name });
    await page.goto(`/lists/${list.id}`);
    await page.getByTestId('list-print-button').click();
    await page.getByTestId('print-scope-all').click();
    await page.getByTestId('print-list-confirm').click();
    await page.emulateMedia({ media: 'print' });
    await expect(page.getByTestId('print-quantity-header')).toHaveText('Want');
    await expect(page.getByTestId('print-table')).not.toContainText('Qty');
    await expect(printRow(page, 'Sol Ring')).toHaveAttribute('data-done', 'true');
    await expect(printRow(page, 'Sol Ring').locator('.print-box')).toHaveText('✓');
    await expect(printRow(page, 'Sol Ring').getByTestId('print-status')).toHaveText('Acquired');
    // Partly acquired: not checked, and it says how far along.
    await expect(printRow(page, 'Serra Angel').locator('.print-box')).toHaveText('');
    await expect(printRow(page, 'Serra Angel').getByTestId('print-status')).toHaveText('1 of 2 acquired');
    await expect(printRow(page, 'Counterspell').locator('.print-box')).toHaveText('');
    await expect(printRow(page, 'Counterspell').getByTestId('print-status')).toHaveCount(0);
    await page.emulateMedia({ media: 'screen' });
    await page.evaluate(() => window.dispatchEvent(new Event('afterprint')));

    // What is still wanted has nothing checked on it.
    await page.getByTestId('list-print-button').click();
    await page.getByTestId('print-scope-left').click();
    await page.getByTestId('print-list-confirm').click();
    await page.emulateMedia({ media: 'print' });
    await expect(page.getByTestId('print-row')).toHaveCount(2);
    await expect(page.locator('.print-box-checked')).toHaveCount(0);
    await expect(page.getByTestId('print-status')).toHaveCount(0);
    await page.emulateMedia({ media: 'screen' });

    // Someone else's wishlist reads "Wants".
    const visitor = await newVisitor(browser);
    await stubPrint(visitor.page);
    await visitor.page.goto(`/lists/shared/${list.shareToken}`);
    await visitor.page.getByTestId('list-print-button').click();
    await visitor.page.getByTestId('print-list-confirm').click();
    await visitor.page.emulateMedia({ media: 'print' });
    await expect(visitor.page.getByTestId('print-quantity-header')).toHaveText('Wants');
    await visitor.context.close();
  });

  test('a trade list prints "Offering", and a plain list "On list" with nothing checked', async ({ page, request }) => {
    await stubPrint(page);
    const trade = await createTestList(request, `${MARKER}Trade print`, { type: 'trade' });
    await addTestCard(request, trade.id, TEST_CARDS.serraAngel, { quantityReg: 1 });
    await addTestCard(request, trade.id, TEST_CARDS.solRing, { quantityReg: 1 });
    await setTestCard(request, trade.id, TEST_CARDS.solRing, { doneReg: 1 });
    await page.goto(`/lists/${trade.id}`);
    await page.getByTestId('list-print-button').click();
    await page.getByTestId('print-scope-all').click();
    await page.getByTestId('print-list-confirm').click();
    await page.emulateMedia({ media: 'print' });
    await expect(page.getByTestId('print-quantity-header')).toHaveText('Offering');
    await expect(page.getByTestId('print-row').filter({ hasText: 'Sol Ring' }).getByTestId('print-status')).toHaveText('Traded');
    await page.emulateMedia({ media: 'screen' });
    await page.evaluate(() => window.dispatchEvent(new Event('afterprint')));

    const plain = await createTestList(request, `${MARKER}Plain print`, { type: 'plain' });
    await addTestCard(request, plain.id, TEST_CARDS.serraAngel, { quantityReg: 1 });
    await page.goto(`/lists/${plain.id}`);
    await page.getByTestId('list-print-button').click();
    await page.getByTestId('print-list-confirm').click();
    await page.emulateMedia({ media: 'print' });
    await expect(page.getByTestId('print-quantity-header')).toHaveText('On list');
    await expect(page.locator('.print-box-checked')).toHaveCount(0);
  });

  test('"any printing" is priced and pictured as a playable printing, not a gold-bordered one', async ({ page, request }) => {
    const list = await createTestList(request, `${MARKER}Playable`, { type: 'plain', printingDefault: 'any' });
    const added = await request.post(`${API}/lists/${list.id}/cards/by-name`, {
      headers: authHeaders(),
      data: { cards: [{ name: 'Birds of Paradise', quantity: 1 }] },
    });
    expect((await added.json()).success).toBe(true);
    const [entry] = (await getTestList(request, list.id)).entries;
    expect(entry.printing).toBe('any');

    const printings = (
      await (await request.get(`${API}/lists/${list.id}/printings/${entry.cardId}`, { headers: authHeaders() })).json()
    ).data as { cardId: number; setName: string; priceReg: number | null; playable: boolean }[];
    // The World Championship decks are gold-bordered, and cheaper than any playable printing.
    const gold = printings.filter((printing) => !printing.playable);
    expect(gold.some((printing) => /World Championship/.test(printing.setName))).toBe(true);
    const priced = (which: typeof printings) => which.filter((printing) => printing.priceReg !== null);
    const lowest = (which: typeof printings) => Math.min(...priced(which).map((printing) => printing.priceReg as number));
    const playable = printings.filter((printing) => printing.playable);
    expect(lowest(gold)).toBeLessThan(lowest(playable));

    expect(entry.priceReg).toBe(lowest(playable));
    const cheapest = printings.find((printing) => printing.cardId === entry.cheapestCardId);
    expect(cheapest?.playable).toBe(true);
    expect(entry.cheapestSetName).not.toMatch(/World Championship|Collector/);
    // Every printing is still counted and can still be chosen.
    expect(entry.printingCount).toBe(printings.length);

    await page.goto(`/lists/${list.id}`);
    const card = row(page, entry.cardId);
    await expect(card.getByTestId('list-entry-image')).toHaveAttribute('src', new RegExp(`/${entry.cheapestCardId}\\.jpg`));
    await expect(card).toContainText(`cheapest of ${printings.length}: ${entry.cheapestSetName}`);
    await card.getByTestId('list-entry-menu').click();
    await page.getByTestId('entry-menu-quantity').click();
    await page.getByTestId('entry-printing-select').getByRole('combobox').click();
    await expect(page.getByTestId('entry-printing-option-any')).toContainText(`Cheapest: ${entry.cheapestSetName}`);
  });

  test('"Quantity and printing" is drawn like the card\'s panel: the list in blue, the collection in green', async ({ page, request }) => {
    const list = await createTestList(request, `${MARKER}Same look`);
    await addTestCard(request, list.id, TEST_CARDS.serraAngel, { quantityReg: 2 });
    await page.goto(`/lists/${list.id}`);
    const edge = (testId: string) =>
      page.getByTestId(testId).evaluate((element) => {
        const style = getComputedStyle(element);
        return { colour: style.borderLeftColor, width: style.borderLeftWidth };
      });

    // The panel, from the number in the row.
    await row(page, TEST_CARDS.serraAngel).getByTestId('list-entry-quantity').click();
    await expect(page.getByTestId('list-quantity-half')).toContainText('On this list · Want');
    const panelList = await edge('list-quantity-half');
    const panelOwned = await edge('list-owned-popover');
    await page.keyboard.press('Escape');
    await expect(page.getByTestId('list-quantity-popover')).toHaveCount(0);

    // The dialog, from the row menu.
    for (const view of ['table', 'grid'] as const) {
      await page.getByTestId(`list-view-${view}`).click();
      const card =
        view === 'table'
          ? row(page, TEST_CARDS.serraAngel)
          : page.locator(`[data-testid="list-entry-tile"][data-card-id="${TEST_CARDS.serraAngel}"]`);
      await card.getByTestId('list-entry-menu').click();
      await page.getByTestId('entry-menu-quantity').click();
      const dialog = page.getByTestId('entry-quantity-dialog');
      await expect(dialog).toContainText('Serra Angel');
      await expect(dialog.getByTestId('entry-quantity-printing')).toHaveText('Revised Edition');
      await expect(dialog.getByTestId('entry-quantity-half')).toContainText('On this list · Want');
      await expect(dialog.getByTestId('entry-quantity-half').getByTestId('entry-quantity-boxes')).toBeVisible();
      await expect(dialog.getByTestId('entry-quantity-owned')).toContainText('In my collection');
      await expect(dialog.getByTestId('entry-quantity-owned').getByTestId('editable-card-quantity-regular')).toBeVisible();
      expect(await edge('entry-quantity-half'), view).toEqual(panelList);
      expect(await edge('entry-quantity-owned'), view).toEqual(panelOwned);
      expect(panelList.colour).not.toBe(panelOwned.colour);
      // Everything in it saves as it is changed, so the one button is Done.
      await expect(dialog.getByRole('button', { name: 'Cancel' })).toHaveCount(0);
      await expect(dialog.getByTestId('entry-quantity-save')).toHaveCount(0);
      await dialog.getByTestId('entry-quantity-done').click();
      await expect(dialog).toHaveCount(0);
    }
    await page.getByTestId('list-view-table').click();
  });

  test('a private list and a dead link say so without a comma', async ({ request, browser }) => {
    const list = await createTestList(request, `${MARKER}Private`);
    const visitor = await newVisitor(browser);
    await visitor.page.goto(`/lists/${list.id}`);
    await expect(visitor.page.getByTestId('list-not-found')).toContainText('It may have been deleted or it is private.');
    await visitor.page.goto(`/lists/shared/${'0'.repeat(64)}`);
    await expect(visitor.page.getByTestId('list-not-found')).toContainText(
      'The list may have been made private or its owner made a new link.',
    );
    await visitor.context.close();
  });

  test("the owner's preview of a surprise list hides the marks and what they add up to", async ({ page, request, browser }) => {
    const list = await createTestList(request, `${MARKER}Preview`, {
      visibility: 'link',
      isGift: true,
      giftSurprise: true,
      sharePrices: true,
    });
    await addTestCard(request, list.id, TEST_CARDS.serraAngel, { quantityReg: 1 });
    await addTestCard(request, list.id, TEST_CARDS.solRing, { quantityReg: 2 });

    const visitor = await newVisitor(browser);
    await visitor.page.goto(`/lists/shared/${list.shareToken}`);
    await row(visitor.page, TEST_CARDS.serraAngel).getByTestId('list-entry-mark-bought').click();
    await expect(visitor.page.getByTestId('list-tab-done')).toHaveText('Already bought · 1', { timeout: 15000 });
    await expect(visitor.page.getByTestId('visitor-list-summary')).toContainText('already bought');
    await visitor.context.close();

    // The owner, logged in, on their own link: nothing says a card was bought.
    await page.goto(`/lists/shared/${list.shareToken}`);
    await expect(page.getByTestId('visitor-list-owner-preview')).toContainText('hidden from you here too');
    await expect(page.getByTestId('list-entry-row')).toHaveCount(2);
    await expect(page.getByTestId('list-tabs')).toHaveCount(0);
    await expect(page.getByTestId('list-entry-bought-tag')).toHaveCount(0);
    await expect(page.getByTestId('list-entry-mark-bought')).toHaveCount(0);
    await expect(page.getByTestId('visitor-list-summary')).toContainText('3 cards still wanted');
    await expect(page.getByTestId('visitor-list-summary')).not.toContainText(/bought/i);
    for (const cardId of [TEST_CARDS.serraAngel, TEST_CARDS.solRing]) {
      await expect(row(page, cardId)).not.toContainText(/bought/i);
    }
  });

  test('a card wanted in any printing goes by the card name, not the printing it is held under', async ({
    page,
    request,
  }) => {
    // Sol Ring's WPN promo is named "Sol Ring (Retro Frame) (Love Your LGS 2026)". Pinned to that
    // printing and set back to any printing, the row still said so (Brian, 2026-12-20).
    const solRingRetroPromo = 116717;
    const list = await createTestList(request, `${MARKER}Any name`, { type: 'plain' });
    // The promo only comes in foil.
    await addTestCard(request, list.id, solRingRetroPromo, { quantityFoil: 1, printing: 'exact' });

    await page.goto(`/lists/${list.id}`);
    const name = page.getByTestId('list-entry-row').getByTestId('list-entry-name');
    await expect(name).toContainText('Retro Frame');

    await setTestCard(request, list.id, solRingRetroPromo, { printing: 'any' });
    await page.reload();
    await expect(name).toHaveText('Sol Ring');
    await expect(page.getByTestId('list-entry-row')).toContainText('Any printing');
  });

  test('a printed card wanted in both finishes says which finish was acquired', async ({ page, request }) => {
    // "1 of 2 acquired" under "1 regular + 1 foil" did not say which (Brian, 2026-12-20).
    await stubPrint(page);
    const list = await createTestList(request, `${MARKER}Printed finish`);
    await addTestCard(request, list.id, TEST_CARDS.serraAngel, { quantityReg: 1 });
    // This printing has no foil, so the foil copy has to be allowed by name.
    await setTestCard(request, list.id, TEST_CARDS.serraAngel, { quantityFoil: 1, allowAnyFinish: true });
    await setTestCard(request, list.id, TEST_CARDS.serraAngel, { doneFoil: 1 });

    await page.goto(`/lists/${list.id}`);
    await page.getByTestId('list-print-button').click();
    await page.getByTestId('print-scope-all').click();
    await page.getByTestId('print-list-confirm').click();
    await page.emulateMedia({ media: 'print' });
    const row = page.getByTestId('print-row').filter({ hasText: 'Serra Angel' });
    await expect(row).toContainText('1 regular + 1 foil');
    await expect(row.getByTestId('print-status')).toHaveText('1 foil acquired');
  });
});
