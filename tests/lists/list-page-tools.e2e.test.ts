import { APIRequestContext, Page, expect, test } from '@playwright/test';
import { authenticateAsLocalTestUser, getLocalTestJwt } from '../utils/auth';
import { TEST_CARDS, addTestCard, createTestList, deleteTestLists, getTestList } from '../utils/lists';

// Working a list from its own page: adding a card by name, pasting a list, sorting, finding a
// card, and copying, moving or removing several cards at once. Runs as local user 1337 against
// the real local API.
const MARKER = 'tools ';
const SETTINGS_KEY = 'mtgcb-display-settings';

const row = (page: Page, cardId: number) => page.locator(`[data-testid="list-entry-row"][data-card-id="${cardId}"]`);

const rowIds = async (page: Page) =>
  page
    .getByTestId('list-entry-row')
    .evaluateAll((rows) => rows.map((element) => Number(element.getAttribute('data-card-id'))));

const entryIds = async (request: Parameters<typeof getTestList>[0], listId: number, query = '') =>
  (await getTestList(request, listId, query)).entries.map((entry: any) => entry.cardId);

const pickSort = async (page: Page, choice: string) => {
  // "added-asc" is the field and the way it runs: the Sort box, then the Order box.
  const [field, way] = choice.split('-');
  await page.getByTestId('list-sort').click();
  await page.getByTestId(`list-sort-${field}`).click();
  await expect(page.getByTestId(`list-sort-${field}`)).toBeHidden();
  if (!way) return;
  await page.getByTestId('list-sort-order').click();
  await page.getByTestId(`list-sort-order-${way}`).click();
  await expect(page.getByTestId(`list-sort-order-${way}`)).toBeHidden();
};

const chooseSet = async (page: Page, name: string) => {
  await page.getByTestId('list-add-set-input').fill(name);
  await page.getByRole('option').filter({ hasText: `${name} (` }).first().click();
};

const typeAndPick = async (page: Page, text: string, optionText: string | RegExp) => {
  await page.getByTestId('list-add-input').fill(text);
  const option = page.getByTestId('list-add-option').filter({ hasText: optionText }).first();
  await expect(option).toBeVisible({ timeout: 15000 });
  await option.click();
};

// The printings of a card, as the paste dialog reads them.
async function printingsOf(request: APIRequestContext, listId: number, cardId: number) {
  const response = await request.get(`http://local.mtgcb.com:5000/lists/${listId}/printings/${cardId}`, {
    headers: { Cookie: `MTGCB_AuthToken=${getLocalTestJwt()}` },
  });
  return (await response.json()).data as {
    cardId: number;
    setName: string;
    collectorNumber: string;
    canBeNonFoil: boolean;
  }[];
}

test.describe('Working a list from its page', () => {
  test.describe.configure({ mode: 'serial' });

  test.beforeEach(async ({ context, request }) => {
    test.skip(!getLocalTestJwt(), 'E2E_TEST_JWT_1337 not set');
    await authenticateAsLocalTestUser(context);
    await deleteTestLists(request, MARKER);
  });

  test.afterEach(async ({ request }) => {
    if (getLocalTestJwt()) await deleteTestLists(request, MARKER);
  });

  test.describe('adding a card by name', () => {
    test('the two ways to add sit under one heading, with an info button for the third', async ({ page, request }) => {
      const list = await createTestList(request, `${MARKER}Add row`);
      await page.goto(`/lists/${list.id}`);
      await expect(page.getByTestId('list-add-heading')).toHaveText('Add cards');
      await expect(page.getByLabel('Search for a card to add')).toBeEditable();
      const row = page.getByTestId('list-add-row');
      await expect(row.getByTestId('list-paste-button')).toHaveText('Paste a List');
      // There is no button that leaves for the collection. An info button says the other way in words.
      await expect(page.getByTestId('list-add-cards')).toHaveCount(0);
      await expect(row).toContainText('or');
      await page.getByTestId('list-add-info').click();
      await expect(page.getByTestId('list-add-info-text')).toHaveText(
        'You can also add cards while browsing the site. Use "Add to..." under any card.',
      );
      await page.keyboard.press('Escape');
      await expect(page.getByTestId('list-add-info-text')).toHaveCount(0);

      // On a phone the two stack and nothing runs off the side.
      await page.setViewportSize({ width: 390, height: 844 });
      await expect(row.getByTestId('list-paste-button')).toBeVisible();
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      expect(overflow).toBeLessThanOrEqual(0);
    });

    test('adds the printing that was picked, and picking it again adds another copy', async ({ page, request }) => {
      const list = await createTestList(request, `${MARKER}Add box`);
      await page.goto(`/lists/${list.id}`);
      await expect(page.getByTestId('list-add-input')).toBeVisible();

      await typeAndPick(page, 'Serra Angel', /Revised Edition/);
      await expect(row(page, TEST_CARDS.serraAngel)).toBeVisible();
      await expect(page.getByTestId('list-add-input')).toHaveValue('');
      await expect(page.getByTestId('list-add-input')).toBeFocused();

      await typeAndPick(page, 'Serra Angel', /Revised Edition/);
      await expect
        .poll(async () => (await getTestList(request, list.id)).entries[0]?.quantityReg)
        .toBe(2);
      const entries = (await getTestList(request, list.id)).entries;
      expect(entries).toHaveLength(1);
      expect(entries[0]).toMatchObject({ cardId: TEST_CARDS.serraAngel, printing: 'exact' });
    });

    test('a set narrows the search to that set, and stays chosen for the next card', async ({ page, request }) => {
      const list = await createTestList(request, `${MARKER}Set box`);
      await page.goto(`/lists/${list.id}`);
      await chooseSet(page, 'Revised Edition');

      // Serra Angel has many printings. Only the Revised one is offered.
      await page.getByTestId('list-add-input').fill('Serra Angel');
      const options = page.getByTestId('list-add-option');
      await expect(options).toHaveCount(1, { timeout: 15000 });
      await expect(options.first()).toContainText('Revised Edition');
      await options.first().click();
      await expect(row(page, TEST_CARDS.serraAngel)).toBeVisible();

      // Still on the set, with the cursor back in the card box.
      await expect(page.getByTestId('list-add-set-input')).toHaveValue('Revised Edition (3ED)');
      await expect(page.getByTestId('list-add-input')).toBeFocused();
      await typeAndPick(page, 'Sol Ring', /Revised Edition/);
      await expect(row(page, TEST_CARDS.solRing)).toBeVisible();
      expect((await entryIds(request, list.id)).sort()).toEqual([TEST_CARDS.serraAngel, TEST_CARDS.solRing].sort());
    });

    test('with a set chosen and nothing typed, the box lists the set', async ({ page, request }) => {
      const list = await createTestList(request, `${MARKER}Set listing`);
      await page.goto(`/lists/${list.id}`);
      await chooseSet(page, 'Revised Edition');
      await page.getByTestId('list-add-input').click();
      const options = page.getByTestId('list-add-option');
      await expect(options.first()).toBeVisible({ timeout: 15000 });
      // The whole set (306 cards), every one of them from it.
      expect(await options.count()).toBeGreaterThan(250);
      const details = await options.evaluateAll((items) => items.map((item) => item.textContent ?? ''));
      expect(details.every((text) => text.includes('Revised Edition'))).toBe(true);

      // A name that is not in the set says so.
      await page.getByTestId('list-add-input').fill('Zzyzx');
      await expect(page.getByText('No cards with that name in this set')).toBeVisible({ timeout: 15000 });
    });

    test('clearing the set goes back to every set, and nothing is offered until two letters are typed', async ({
      page,
      request,
    }) => {
      const list = await createTestList(request, `${MARKER}Set cleared`);
      await page.goto(`/lists/${list.id}`);
      await chooseSet(page, 'Revised Edition');
      await page.getByTestId('list-add-set').hover();
      await page.getByTestId('list-add-set').getByRole('button', { name: 'Clear' }).click();
      await expect(page.getByTestId('list-add-set-input')).toHaveValue('');

      await page.getByTestId('list-add-input').click();
      await page.waitForTimeout(600);
      await expect(page.getByTestId('list-add-option')).toHaveCount(0);
      await page.getByTestId('list-add-input').fill('Serra Angel');
      await expect.poll(async () => page.getByTestId('list-add-option').count(), { timeout: 15000 }).toBeGreaterThan(1);
    });

    test('the set box opens on main sets only, newest first, and says what is under each', async ({ page, request }) => {
      const list = await createTestList(request, `${MARKER}Set nesting`);
      await page.goto(`/lists/${list.id}`);
      await page.getByTestId('list-add-set-input').click();
      const options = page.getByTestId('list-add-set-option');
      await expect(options.first()).toBeVisible({ timeout: 15000 });
      const rows = await options.evaluateAll((items) =>
        items.map((item) => ({ depth: item.getAttribute('data-depth'), text: item.textContent ?? '' })),
      );
      expect(rows.length).toBeGreaterThan(20);
      expect(rows.length).toBeLessThanOrEqual(100);
      // No promos, tokens or variants until something is typed.
      expect(rows.every((row) => row.depth === '0')).toBe(true);
      expect(rows.some((row) => /Tokens|Variants|Prerelease Promos|Art Series/.test(row.text.replace(/\d+ related sets?$/, '')))).toBe(false);
      expect(rows.some((row) => /\d+ related sets?$/.test(row.text))).toBe(true);

      // Newest first: the release dates of the sets on offer never go up.
      const ids = await options.evaluateAll((items) => items.map((item) => item.getAttribute('data-set-id')));
      const all = await (await request.get('http://local.mtgcb.com:5000/sets/all')).json();
      const dateOf = new Map<string, string>(all.data.sets.map((set: any) => [String(set.id), set.releasedAt ?? '']));
      const dates = ids.map((id) => dateOf.get(id as string) ?? '');
      expect(dates).toEqual([...dates].sort().reverse());
    });

    test('the arrow on a set shows its children without choosing it, and hides them again', async ({ page, request }) => {
      const list = await createTestList(request, `${MARKER}Set expand`);
      await page.goto(`/lists/${list.id}`);
      await page.getByTestId('list-add-set-input').click();
      const options = page.getByTestId('list-add-set-option');
      await expect(options.first()).toBeVisible({ timeout: 15000 });
      const before = await options.count();

      // The first main set that has something under it.
      const parent = options.filter({ has: page.getByTestId('list-add-set-expand') }).first();
      const parentId = await parent.getAttribute('data-set-id');
      const related = Number(/(\d+) related sets?/.exec((await parent.textContent()) ?? '')?.[1]);
      expect(related).toBeGreaterThan(0);
      await parent.getByTestId('list-add-set-expand').click();

      // Still open, nothing chosen, and the children are there, indented, right under it.
      await expect(page.getByTestId('list-add-set-input')).toHaveValue('');
      await expect(page.getByTestId('list-add-set-input')).toBeFocused();
      const opened = page.locator(`[data-testid="list-add-set-option"][data-set-id="${parentId}"]`);
      await expect(opened.getByTestId('list-add-set-expand')).toHaveAttribute('aria-expanded', 'true');
      await expect(opened).not.toContainText('related set');
      const rows = await options.evaluateAll((items) =>
        items.map((item) => ({ id: item.getAttribute('data-set-id'), depth: item.getAttribute('data-depth') })),
      );
      const at = rows.findIndex((row) => row.id === parentId);
      expect(rows[at + 1].depth).toBe('1');
      const children = rows.filter((row) => row.depth === '1').length;
      expect(children).toBeGreaterThan(0);
      expect(children).toBeLessThanOrEqual(related);
      expect(rows.length).toBe(before + children);

      // A child can be picked from there.
      const child = options.nth(at + 1);
      const childLabel = ((await child.locator('div > div').first().textContent()) ?? '').trim();
      // Hide them again first, then open and pick.
      await opened.getByTestId('list-add-set-expand').click();
      await expect(options).toHaveCount(before);
      await opened.getByTestId('list-add-set-expand').click();
      await options.nth(at + 1).click();
      await expect(page.getByTestId('list-add-set-input')).toHaveValue(childLabel);
    });

    test('"Show more sets" adds the next sets under the ones shown, and keeps the place', async ({ page, request }) => {
      const list = await createTestList(request, `${MARKER}Set more`);
      await page.goto(`/lists/${list.id}`);
      await page.getByTestId('list-add-set-input').click();
      const options = page.getByTestId('list-add-set-option');
      await expect(options).toHaveCount(100, { timeout: 15000 });
      const firstHundred = await options.evaluateAll((items) => items.map((item) => item.getAttribute('data-set-id')));

      const more = page.getByTestId('list-add-set-more');
      await more.scrollIntoViewIfNeeded();
      await expect(more).toHaveText('Show more sets');
      await more.click();

      // Still open, nothing chosen, the first hundred unchanged and not back at the top.
      await expect(options).toHaveCount(200);
      await expect(page.getByTestId('list-add-set-input')).toBeFocused();
      await expect(page.getByTestId('list-add-set-input')).toHaveValue('');
      const ids = await options.evaluateAll((items) => items.map((item) => item.getAttribute('data-set-id')));
      expect(ids.slice(0, 100)).toEqual(firstHundred);
      expect(new Set(ids).size).toBe(200);
      const scrolled = await page.getByRole('listbox').evaluate((node) => node.scrollTop);
      expect(scrolled).toBeGreaterThan(1000);

      // Still main sets only.
      const depths = await options.evaluateAll((items) => items.map((item) => item.getAttribute('data-depth')));
      expect(depths.every((depth) => depth === '0')).toBe(true);

      // A set from the second hundred can be picked.
      const picked = options.nth(150);
      const pickedId = await picked.getAttribute('data-set-id');
      await picked.click();
      await expect(page.getByTestId('list-add-set-input')).not.toHaveValue('');

      // Opened again, it is back to the first hundred.
      await page.getByTestId('list-add-set-input').click();
      await expect(options).toHaveCount(100);
      expect(firstHundred).not.toContain(pickedId);
    });

    test('a search with few sets has no "Show more sets", and a wide one does', async ({ page, request }) => {
      const list = await createTestList(request, `${MARKER}Set more search`);
      await page.goto(`/lists/${list.id}`);
      await page.getByTestId('list-add-set-input').fill('Duskmourn: House of Horror');
      const options = page.getByTestId('list-add-set-option');
      await expect(options.first()).toBeVisible({ timeout: 15000 });
      await expect(page.getByTestId('list-add-set-more')).toHaveCount(0);

      await page.getByTestId('list-add-set-input').fill('e');
      await expect(options).toHaveCount(100);
      await page.getByTestId('list-add-set-more').click();
      await expect(options).toHaveCount(200);
      // Typing again starts from a hundred.
      await page.getByTestId('list-add-set-input').fill('en');
      await expect(options).toHaveCount(100);
    });

    test('typing in the set box shows a set with its children indented under it', async ({ page, request }) => {
      const list = await createTestList(request, `${MARKER}Set family`);
      await page.goto(`/lists/${list.id}`);
      await page.getByTestId('list-add-set-input').fill('Duskmourn: House of Horror');
      const options = page.getByTestId('list-add-set-option');
      await expect(options.first()).toHaveText('Duskmourn: House of Horror (DSK)', { timeout: 15000 });
      await expect(options.first()).toHaveAttribute('data-depth', '0');
      const rows = await options.evaluateAll((items) =>
        items.map((item) => ({
          depth: item.getAttribute('data-depth'),
          text: item.textContent ?? '',
          left: parseFloat(getComputedStyle(item).paddingLeft),
        })),
      );
      // Sets that do not have the typed words in their name are there too, because they are its children.
      const variants = rows.find((row) => row.text.startsWith('Duskmourn Variants'));
      expect(variants).toMatchObject({ depth: '1' });
      expect(variants!.left).toBeGreaterThan(rows[0].left);
      expect(rows.filter((row) => row.depth === '0')).toHaveLength(1);
      expect(rows.length).toBeGreaterThan(8);
    });

    test('a Secret Lair drop is found under the series, and picking it searches that drop alone', async ({ page, request }) => {
      const list = await createTestList(request, `${MARKER}Set drop`);
      await page.goto(`/lists/${list.id}`);
      await page.getByTestId('list-add-set-input').fill('Angels Deck');
      const options = page.getByTestId('list-add-set-option');
      await expect(options).toHaveCount(2, { timeout: 15000 });
      await expect(options.nth(0)).toHaveText('Secret Lair Drop Series (SLD)');
      await expect(options.nth(0)).toHaveAttribute('data-depth', '0');
      await expect(options.nth(1)).toContainText('Angels Deck');
      await expect(options.nth(1)).toHaveAttribute('data-depth', '1');
      await options.nth(1).click();
      await expect(page.getByTestId('list-add-set-input')).toHaveValue(/Angels Deck \(SLD\)$/);

      await page.getByTestId('list-add-input').click();
      const cards = page.getByTestId('list-add-option');
      await expect(cards.first()).toBeVisible({ timeout: 15000 });
      const details = await cards.evaluateAll((items) => items.map((item) => item.textContent ?? ''));
      expect(details.length).toBeGreaterThan(0);
      expect(details.every((text) => text.includes('Angels Deck'))).toBe(true);

      // Opened again with a set chosen, the box shows the main sets, not a search for its name.
      await page.getByTestId('list-add-set-input').click();
      await expect.poll(async () => page.getByTestId('list-add-set-option').count()).toBeGreaterThan(20);
    });

    test('a list that takes any printing has no set box', async ({ page, request }) => {
      const list = await createTestList(request, `${MARKER}No set box`, { printingDefault: 'any' });
      await page.goto(`/lists/${list.id}`);
      await expect(page.getByTestId('list-add-input')).toBeVisible();
      await expect(page.getByTestId('list-add-set')).toHaveCount(0);
    });

    test('the card box is no wider than a card name needs, and the row fits a phone', async ({ page, request }) => {
      const list = await createTestList(request, `${MARKER}Box width`);
      await page.goto(`/lists/${list.id}`);
      const card = await page.getByTestId('list-add-box').boundingBox();
      const set = await page.getByTestId('list-add-set').boundingBox();
      expect(Math.round(card!.width)).toBe(260);
      expect(Math.round(set!.width)).toBe(200);
      expect(set!.x).toBeGreaterThan(card!.x + card!.width);
      // At the usual desktop width, with the menu open, the whole row is on one line.
      const paste = await page.getByTestId('list-paste-button').boundingBox();
      expect(Math.abs(paste!.y + paste!.height / 2 - (card!.y + card!.height / 2))).toBeLessThan(8);

      await page.setViewportSize({ width: 390, height: 800 });
      await expect(page.getByTestId('list-add-set')).toBeVisible();
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      expect(overflow).toBeLessThanOrEqual(0);
      const phoneCard = await page.getByTestId('list-add-box').boundingBox();
      const phoneSet = await page.getByTestId('list-add-set').boundingBox();
      expect(phoneSet!.y).toBeGreaterThan(phoneCard!.y);
    });

    test('offers nothing until two letters are typed', async ({ page, request }) => {
      const list = await createTestList(request, `${MARKER}Two letters`);
      await page.goto(`/lists/${list.id}`);
      await page.getByTestId('list-add-input').fill('S');
      await page.waitForTimeout(600);
      await expect(page.getByTestId('list-add-option')).toHaveCount(0);
      await expect(page.getByRole('listbox')).toHaveCount(0);
    });

    test('on a list that takes any printing, offers each name once and adds it as any printing', async ({
      page,
      request,
    }) => {
      const list = await createTestList(request, `${MARKER}Any printing`, { printingDefault: 'any' });
      await page.goto(`/lists/${list.id}`);

      await page.getByTestId('list-add-input').fill('Lightning Bolt');
      const options = page.getByTestId('list-add-option');
      await expect(options.first()).toBeVisible({ timeout: 15000 });
      const names = await options.evaluateAll((items) =>
        items.map((item) => item.querySelector('div > div')?.textContent?.trim() ?? ''),
      );
      expect(names.filter((name) => name === 'Lightning Bolt')).toHaveLength(1);
      await expect(options.filter({ hasText: /^Lightning Bolt/ }).first()).toContainText('Any printing');

      await options.filter({ hasText: /^Lightning Bolt/ }).first().click();
      await expect(page.getByTestId('list-entry-row')).toHaveCount(1);
      const entries = (await getTestList(request, list.id)).entries;
      expect(entries[0]).toMatchObject({ pureName: 'Lightning Bolt', printing: 'any', quantityReg: 1 });

      // The same name again joins that entry.
      await typeAndPick(page, 'Lightning Bolt', /^Lightning Bolt/);
      await expect.poll(async () => (await getTestList(request, list.id)).entries[0]?.quantityReg).toBe(2);
      expect((await getTestList(request, list.id)).entries).toHaveLength(1);
    });
  });

  test.describe('pasting a list', () => {
    test('a foil line joins the any-printing card already there, even when its printing has no foil', async ({
      page,
      request,
    }) => {
      // Counterspell by name is held under a printing that only comes in non-foil. A foil line
      // used to start a second "any printing" row for the same card (Brian, 2026-12-20).
      const list = await createTestList(request, `${MARKER}Paste foil`);
      await page.goto(`/lists/${list.id}`);
      for (const text of ['2 Counterspell', '2 Counterspell *F*']) {
        await page.getByTestId('list-paste-button').click();
        const dialog = page.getByTestId('paste-list-dialog');
        await dialog.getByTestId('paste-list-text').fill(text);
        await dialog.getByTestId('paste-list-submit').click();
        await expect(dialog).toHaveCount(0);
      }
      await expect(page.getByTestId('list-entry-row')).toHaveCount(1);
      await expect(page.getByTestId('list-entry-row')).toContainText('2 + 2 foil');

      const entries = (await getTestList(request, list.id)).entries;
      expect(entries).toHaveLength(1);
      expect(entries[0]).toMatchObject({ printing: 'any', quantityReg: 2, quantityFoil: 2, canBeFoil: true });
    });

    test('mass add gives an any-printing list any finish the name comes in, and an exact list only the card’s own', async ({
      request,
    }) => {
      // Serra Angel from Revised has no foil; other printings of the name do.
      const massAdd = async (listId: number) => {
        const response = await request.post(`http://local.mtgcb.com:5000/lists/${listId}/cards/mass`, {
          headers: { Cookie: `MTGCB_AuthToken=${getLocalTestJwt()}` },
          data: { cardIds: [TEST_CARDS.serraAngel], quantityReg: 1, quantityFoil: 2 },
        });
        return (await response.json()).data;
      };

      const any = await createTestList(request, `${MARKER}Mass any`, { printingDefault: 'any' });
      expect(await massAdd(any.id)).toMatchObject({ added: 1, skipped: { cannotBeFoil: 0, cannotBeNonFoil: 0 } });
      expect((await getTestList(request, any.id)).entries[0]).toMatchObject({
        printing: 'any',
        quantityReg: 1,
        quantityFoil: 2,
      });

      const exact = await createTestList(request, `${MARKER}Mass exact`, { printingDefault: 'exact' });
      expect(await massAdd(exact.id)).toMatchObject({ added: 1, skipped: { cannotBeFoil: 1 } });
      expect((await getTestList(request, exact.id)).entries[0]).toMatchObject({
        printing: 'exact',
        quantityReg: 1,
        quantityFoil: 0,
      });
    });

    test('adds every line, names alone as any printing and a set code as that printing', async ({ page, request }) => {
      const list = await createTestList(request, `${MARKER}Paste`);
      await page.goto(`/lists/${list.id}`);
      await page.getByTestId('list-paste-button').click();
      const dialog = page.getByTestId('paste-list-dialog');
      await expect(dialog).toBeVisible();
      await expect(dialog.getByTestId('paste-list-submit')).toBeDisabled();

      await dialog
        .getByTestId('paste-list-text')
        .fill(['Deck', '4 Lightning Bolt', '2x Counterspell (3ED)', '', '// lands', '1 Sol Ring (3ED)'].join('\n'));
      await expect(dialog.getByTestId('paste-list-count')).toHaveText('3 lines to add');
      await dialog.getByTestId('paste-list-submit').click();
      await expect(dialog).toHaveCount(0);
      await expect(page.getByTestId('list-entry-row')).toHaveCount(3);

      const entries = (await getTestList(request, list.id)).entries;
      expect(entries.find((entry: any) => entry.pureName === 'Lightning Bolt')).toMatchObject({
        quantityReg: 4,
        printing: 'any',
      });
      expect(entries.find((entry: any) => entry.cardId === TEST_CARDS.counterspell)).toMatchObject({
        quantityReg: 2,
        printing: 'exact',
      });
      expect(entries.find((entry: any) => entry.cardId === TEST_CARDS.solRing)).toMatchObject({
        quantityReg: 1,
        printing: 'exact',
      });
    });

    test('leaves what it could not find in the box and adds the rest', async ({ page, request }) => {
      const list = await createTestList(request, `${MARKER}Paste misses`);
      await page.goto(`/lists/${list.id}`);
      await page.getByTestId('list-paste-button').click();
      const dialog = page.getByTestId('paste-list-dialog');

      await dialog.getByTestId('paste-list-text').fill('1 Serra Angel (3ED)\n3 Zzyzx Not A Card\n1 Serra Angel (ZZZZ)');
      await dialog.getByTestId('paste-list-submit').click();

      await expect(dialog.getByTestId('paste-list-leftover')).toContainText('Added 1 card');
      // A card that does not exist stays in the box. A real card under a set code that names no
      // printing of it is not "not found": it is listed with its printings to pick from.
      await expect(dialog.getByTestId('paste-list-text')).toHaveValue('Zzyzx Not A Card');
      const choice = dialog.getByTestId('paste-choice');
      await expect(choice).toHaveCount(1);
      await expect(choice).toHaveAttribute('data-label', 'Serra Angel (ZZZZ)');
      await expect(choice.getByTestId('paste-choice-reason')).toContainText('No printing of this card has the set code ZZZZ.');
      await expect(choice.getByRole('combobox')).toHaveValue('');
      await expect(dialog).toBeVisible();
      await expect(row(page, TEST_CARDS.serraAngel)).toBeVisible();
      expect(await entryIds(request, list.id)).toEqual([TEST_CARDS.serraAngel]);
    });

    test('a set code that names no printing: the picked printing is added as that printing', async ({ page, request }) => {
      const list = await createTestList(request, `${MARKER}Paste pick`);
      const printings = await printingsOf(request, list.id, TEST_CARDS.serraAngel);
      const target = printings.find((printing) => printing.cardId !== TEST_CARDS.serraAngel && printing.canBeNonFoil)!;
      await page.goto(`/lists/${list.id}`);
      await page.getByTestId('list-paste-button').click();
      const dialog = page.getByTestId('paste-list-dialog');
      await dialog.getByTestId('paste-list-text').fill('3 Serra Angel (ZZZZ) 12');
      await dialog.getByTestId('paste-list-submit').click();

      const choice = dialog.getByTestId('paste-choice');
      await expect(choice).toContainText('3 Serra Angel (ZZZZ) 12');
      await expect(dialog.getByTestId('paste-list-leftover')).toContainText('Added 0 cards. Some lines need a printing selected.');
      await expect(dialog.getByTestId('paste-list-text')).toHaveValue('');
      // Nothing picked, nothing to add.
      await expect(dialog.getByTestId('paste-list-submit')).toBeDisabled();
      expect(await entryIds(request, list.id)).toEqual([]);

      await choice.getByRole('combobox').click();
      await expect(page.getByTestId('paste-choice-option-any')).toBeVisible();
      await choice.getByRole('combobox').fill(`${target.setName} #${target.collectorNumber}`);
      await page.getByTestId(`paste-choice-option-${target.cardId}`).click();
      await expect(dialog.getByTestId('paste-list-count')).toHaveText('1 line to add');
      await dialog.getByTestId('paste-list-submit').click();

      await expect(dialog).toHaveCount(0);
      await expect(row(page, target.cardId)).toBeVisible();
      expect((await getTestList(request, list.id)).entries).toEqual([
        expect.objectContaining({ cardId: target.cardId, quantityReg: 3, quantityFoil: 0, printing: 'exact' }),
      ]);
    });

    test('a set code that names no printing: "Any printing" adds the card by name, and a line left alone is not added', async ({
      page,
      request,
    }) => {
      const list = await createTestList(request, `${MARKER}Paste any`);
      await page.goto(`/lists/${list.id}`);
      await page.getByTestId('list-paste-button').click();
      const dialog = page.getByTestId('paste-list-dialog');
      await dialog.getByTestId('paste-list-text').fill('2 Serra Angel (ZZZZ)\n1 Counterspell (QQQQ)');
      await dialog.getByTestId('paste-list-submit').click();
      await expect(dialog.getByTestId('paste-choice')).toHaveCount(2);

      const serra = dialog.locator('[data-testid="paste-choice"][data-label="Serra Angel (ZZZZ)"]');
      await serra.getByRole('combobox').click();
      await page.getByTestId('paste-choice-option-any').click();
      await expect(serra.getByRole('combobox')).toHaveValue('Any printing');
      await dialog.getByTestId('paste-list-submit').click();

      // The line that was picked is gone from the dialog; the other is still there to pick.
      await expect(dialog.getByTestId('paste-choice')).toHaveCount(1);
      await expect(dialog.getByTestId('paste-choice')).toHaveAttribute('data-label', 'Counterspell (QQQQ)');
      await expect(dialog.getByTestId('paste-list-leftover')).toContainText('Added 1 card.');
      const entries = (await getTestList(request, list.id)).entries;
      expect(entries).toEqual([expect.objectContaining({ pureName: 'Serra Angel', quantityReg: 2, printing: 'any' })]);

      await dialog.getByRole('button', { name: 'Done' }).click();
      await expect(dialog).toHaveCount(0);
      expect(await entryIds(request, list.id)).toHaveLength(1);
    });

    test('a set code shared by two sets: both are offered first, the set itself is picked and can be changed', async ({
      page,
      request,
    }) => {
      // Abolish is in Prophecy and in a second set filed under the same code, PCY.
      const [first, second] = [6362, 81740];
      const list = await createTestList(request, `${MARKER}Paste shared code`);
      await page.goto(`/lists/${list.id}`);
      await page.getByTestId('list-paste-button').click();
      const dialog = page.getByTestId('paste-list-dialog');
      await dialog.getByTestId('paste-list-text').fill('1 Abolish (PCY)');
      await dialog.getByTestId('paste-list-submit').click();

      const choice = dialog.getByTestId('paste-choice');
      await expect(choice.getByTestId('paste-choice-reason')).toContainText('More than one printing has the set code PCY.');
      expect(await entryIds(request, list.id)).toEqual([]);
      const box = choice.getByRole('combobox');
      await expect(box).not.toHaveValue('');
      const started = await box.inputValue();
      await expect(dialog.getByTestId('paste-list-count')).toHaveText('1 line to add');

      await box.click();
      await box.fill('');
      const options = page.locator('[data-testid^="paste-choice-option-"]');
      await expect(options.nth(0)).toHaveAttribute('data-testid', 'paste-choice-option-any');
      const offeredFirst = [await options.nth(1).getAttribute('data-testid'), await options.nth(2).getAttribute('data-testid')];
      expect(offeredFirst.sort()).toEqual([`paste-choice-option-${first}`, `paste-choice-option-${second}`].sort());
      await expect(page.getByTestId(`paste-choice-option-${first}`)).toContainText('Set code PCY');
      await page.getByTestId(`paste-choice-option-${second}`).click();
      expect(await box.inputValue()).not.toBe(started);
      await dialog.getByTestId('paste-list-submit').click();

      await expect(dialog).toHaveCount(0);
      expect((await getTestList(request, list.id)).entries).toEqual([
        expect.objectContaining({ cardId: second, quantityReg: 1, printing: 'exact' }),
      ]);
    });

    test('refuses more than 500 lines before sending anything', async ({ page, request }) => {
      const list = await createTestList(request, `${MARKER}Paste too many`);
      await page.goto(`/lists/${list.id}`);
      await page.getByTestId('list-paste-button').click();
      const dialog = page.getByTestId('paste-list-dialog');

      await dialog.getByTestId('paste-list-text').fill(Array(501).fill('1 Forest').join('\n'));
      await expect(dialog.getByTestId('paste-list-count')).toContainText('Paste up to 500 at a time');
      await expect(dialog.getByTestId('paste-list-submit')).toBeDisabled();
      expect(await entryIds(request, list.id)).toEqual([]);
    });
  });

  test.describe('sorting and finding', () => {
    const cards = [
      TEST_CARDS.serraAngel,
      TEST_CARDS.lightningBolt,
      TEST_CARDS.counterspell,
      TEST_CARDS.swordsToPlowshares,
      TEST_CARDS.birdsOfParadise,
      TEST_CARDS.solRing,
    ];

    test('shows the order the API gives for each sort, and remembers the choice', async ({ page, request }) => {
      const list = await createTestList(request, `${MARKER}Sort`);
      for (const cardId of cards) await addTestCard(request, list.id, cardId, { quantityReg: 1 });

      await page.goto(`/lists/${list.id}`);
      await expect(page.getByTestId('list-entry-row')).toHaveCount(cards.length);
      expect(await rowIds(page)).toEqual(await entryIds(request, list.id));

      await pickSort(page, 'price-desc');
      const byPrice = await entryIds(request, list.id, '?sortBy=price&sortDirection=desc');
      await expect.poll(() => rowIds(page)).toEqual(byPrice);

      await pickSort(page, 'collector');
      await expect.poll(() => rowIds(page)).toEqual(await entryIds(request, list.id, '?sortBy=collectorNumber'));
      await pickSort(page, 'rarity');
      await expect.poll(() => rowIds(page)).toEqual(await entryIds(request, list.id, '?sortBy=rarity'));
      // Every sort runs both ways. A way that is not the usual one is kept as "<field>-<way>".
      await pickSort(page, 'rarity-asc');
      await expect.poll(() => rowIds(page)).toEqual(await entryIds(request, list.id, '?sortBy=rarity&sortDirection=asc'));
      await pickSort(page, 'name-desc');
      await expect.poll(() => rowIds(page)).toEqual(await entryIds(request, list.id, '?sortBy=name&sortDirection=desc'));
      await expect(page.getByTestId('list-sort')).toContainText('Name');
      await expect(page.getByTestId('list-sort-order')).toContainText('DESC');
      // The date is in a row only while the list is sorted by it.
      await expect(page.getByTestId('list-entry-added')).toHaveCount(0);

      await pickSort(page, 'added-desc');
      await expect.poll(() => rowIds(page)).toEqual([...cards].reverse());
      await expect(page.getByTestId('list-entry-added')).toHaveCount(cards.length);
      await expect(page.getByTestId('list-entry-added').first()).toHaveText(/^Added \S.*\d{4}/);

      await pickSort(page, 'added-asc');
      await expect.poll(() => rowIds(page)).toEqual(cards);

      const stored = await page.evaluate((key) => JSON.parse(window.localStorage.getItem(key) ?? '{}'), SETTINGS_KEY);
      expect(stored.listSort).toBe('added-asc');
      await page.reload();
      await expect(page.getByTestId('list-entry-row')).toHaveCount(cards.length);
      await expect.poll(() => rowIds(page)).toEqual(cards);

      // The grid follows the same order.
      await page.getByTestId('list-view-grid').click();
      await expect(page.getByTestId('list-entry-tile').first()).toBeVisible();
      const tiles = await page
        .getByTestId('list-entry-tile')
        .evaluateAll((items) => items.map((item) => Number(item.getAttribute('data-card-id'))));
      expect(tiles).toEqual(cards.slice(0, tiles.length));
    });

    test('keeps checked cards on their own tab whatever the sort', async ({ page, request }) => {
      const list = await createTestList(request, `${MARKER}Sort ticks`);
      for (const cardId of cards.slice(0, 3)) await addTestCard(request, list.id, cardId, { quantityReg: 1 });
      await request.put(`http://local.mtgcb.com:5000/lists/${list.id}/cards/${cards[0]}`, {
        headers: { Cookie: `MTGCB_AuthToken=${getLocalTestJwt()}` },
        data: { doneReg: 1 },
      });

      await page.goto(`/lists/${list.id}`);
      await pickSort(page, 'added-desc');
      await expect
        .poll(() =>
          page
            .getByTestId('list-entry-table')
            .getByTestId('list-entry-row')
            .evaluateAll((rows) => rows.map((element) => Number(element.getAttribute('data-card-id')))),
        )
        .toEqual([cards[2], cards[1]]);
      await expect(page.getByTestId('list-tab-done')).toHaveText('Acquired · 1');
      await page.getByTestId('list-tab-done').click();
      await expect(page.getByTestId('list-entry-table-done').getByTestId('list-entry-row')).toHaveCount(1);
    });

    test('has no find box on a short list, and no sort on a list of one', async ({ page, request }) => {
      const list = await createTestList(request, `${MARKER}Short`);
      await addTestCard(request, list.id, cards[0], { quantityReg: 1 });
      await page.goto(`/lists/${list.id}`);
      await expect(page.getByTestId('list-entry-row')).toHaveCount(1);
      await expect(page.getByTestId('list-find')).toHaveCount(0);
      await expect(page.getByTestId('list-sort')).toHaveCount(0);
    });

    test('finds cards by name on a longer list without changing the totals', async ({ page, request }) => {
      const list = await createTestList(request, `${MARKER}Find`);
      // Not Shivan Dragon: the add-to-list tests assert on every list that card is on.
      const many = [...cards];
      const found = await request.post('http://local.mtgcb.com:5000/cards/search', {
        data: { name: 'Elves', limit: 5, offset: 0, select: ['id', 'name', 'canBeNonFoil'] },
      });
      const extra = ((await found.json()).data?.cards ?? [])
        .filter((card: any) => card.canBeNonFoil !== false)
        .slice(0, 3)
        .map((card: any) => Number(card.id));
      for (const cardId of [...many, ...extra]) await addTestCard(request, list.id, cardId, { quantityReg: 1 });
      const total = many.length + extra.length;
      test.skip(total < 9, 'needs nine cards on the list');

      await page.goto(`/lists/${list.id}`);
      await expect(page.getByTestId('list-entry-row')).toHaveCount(total);
      const remaining = await page.getByTestId('list-stat-remaining').textContent();

      await page.getByTestId('list-find').fill('serra');
      await expect(page.getByTestId('list-entry-row')).toHaveCount(1);
      await expect(row(page, TEST_CARDS.serraAngel)).toBeVisible();
      await expect(page.getByTestId('list-stat-remaining')).toHaveText(remaining ?? '');

      await page.getByTestId('list-find').fill('zzzz');
      await expect(page.getByTestId('list-find-empty')).toBeVisible();
      await page.getByTestId('list-find').fill('');
      await expect(page.getByTestId('list-entry-row')).toHaveCount(total);
    });
  });

  test.describe('several cards at once', () => {
    const cards = [TEST_CARDS.serraAngel, TEST_CARDS.lightningBolt, TEST_CARDS.counterspell, TEST_CARDS.solRing];

    const startSelecting = async (page: Page) => {
      await page.getByTestId('list-select-toggle').click();
      await expect(page.getByTestId('list-select-bar')).toBeVisible();
    };

    const selectRow = (page: Page, cardId: number) => row(page, cardId).getByTestId('list-select-row').check();

    test('shows no tick boxes until Select is pressed, and Done puts them away', async ({ page, request }) => {
      const list = await createTestList(request, `${MARKER}Select`);
      for (const cardId of cards) await addTestCard(request, list.id, cardId, { quantityReg: 1 });
      await page.goto(`/lists/${list.id}`);
      await expect(page.getByTestId('list-entry-row')).toHaveCount(cards.length);
      await expect(page.getByTestId('list-select-row')).toHaveCount(0);
      await expect(page.getByTestId('list-select-bar')).toHaveCount(0);

      await startSelecting(page);
      await expect(page.getByTestId('list-select-row')).toHaveCount(cards.length);
      await expect(page.getByTestId('list-select-count')).toHaveText('0 selected');
      await expect(page.getByTestId('list-select-remove')).toBeDisabled();
      await expect(page.getByTestId('list-select-copy')).toBeDisabled();

      await selectRow(page, cards[0]);
      await expect(page.getByTestId('list-select-count')).toHaveText('1 selected');
      await page.getByTestId('list-select-all').check();
      await expect(page.getByTestId('list-select-count')).toHaveText(`${cards.length} selected`);
      await page.getByTestId('list-select-all').uncheck();
      await expect(page.getByTestId('list-select-count')).toHaveText('0 selected');

      await selectRow(page, cards[1]);
      await page.getByTestId('list-select-toggle').click();
      await expect(page.getByTestId('list-select-row')).toHaveCount(0);
      // Starting again starts from nothing.
      await startSelecting(page);
      await expect(page.getByTestId('list-select-count')).toHaveText('0 selected');
    });

    test('removes the chosen cards after asking, and leaves the rest', async ({ page, request }) => {
      const list = await createTestList(request, `${MARKER}Remove several`);
      for (const cardId of cards) await addTestCard(request, list.id, cardId, { quantityReg: 1 });
      await page.goto(`/lists/${list.id}`);
      await startSelecting(page);
      await selectRow(page, cards[0]);
      await selectRow(page, cards[2]);

      await page.getByTestId('list-select-remove').click();
      const dialog = page.getByTestId('bulk-remove-dialog');
      await expect(dialog).toContainText('Remove 2 cards?');

      // Cancel changes nothing and keeps the selection.
      await dialog.getByRole('button', { name: 'Cancel' }).click();
      await expect(page.getByTestId('list-select-count')).toHaveText('2 selected');
      expect((await entryIds(request, list.id)).length).toBe(cards.length);

      await page.getByTestId('list-select-remove').click();
      await page.getByTestId('bulk-remove-confirm').click();
      await expect(page.getByTestId('list-entry-row')).toHaveCount(2);
      await expect(page.getByTestId('list-select-bar')).toHaveCount(0);
      expect((await entryIds(request, list.id)).sort()).toEqual([cards[1], cards[3]].sort());
    });

    test('copies the chosen cards to another list and keeps them here', async ({ page, request }) => {
      const list = await createTestList(request, `${MARKER}Copy from`);
      const target = await createTestList(request, `${MARKER}Copy to`);
      await addTestCard(request, list.id, cards[0], { quantityReg: 3, note: 'Bring along' });
      await addTestCard(request, list.id, cards[1], { quantityReg: 1 });
      await addTestCard(request, list.id, cards[2], { quantityReg: 1 });
      await page.goto(`/lists/${list.id}`);
      await startSelecting(page);
      await selectRow(page, cards[0]);
      await selectRow(page, cards[1]);

      await page.getByTestId('list-select-copy').click();
      const dialog = page.getByTestId('bulk-copy-dialog');
      await expect(dialog).toContainText('Copy 2 cards');
      await expect(dialog.getByTestId('bulk-copy-save')).toBeDisabled();
      await dialog.getByTestId('bulk-copy-select').click();
      await page.getByRole('option', { name: `E2E ${MARKER}Copy to` }).click();
      await dialog.getByTestId('bulk-copy-save').click();
      await expect(dialog).toHaveCount(0);

      await expect(page.getByTestId('list-entry-row')).toHaveCount(3);
      const copied = (await getTestList(request, target.id)).entries;
      expect(copied).toHaveLength(2);
      expect(copied.find((entry: any) => entry.cardId === cards[0])).toMatchObject({ quantityReg: 3, note: 'Bring along' });
    });

    test('moves the chosen cards to another list', async ({ page, request }) => {
      const list = await createTestList(request, `${MARKER}Move from`);
      const target = await createTestList(request, `${MARKER}Move to`);
      for (const cardId of cards) await addTestCard(request, list.id, cardId, { quantityReg: 2 });
      await page.goto(`/lists/${list.id}`);
      await startSelecting(page);
      await selectRow(page, cards[0]);
      await selectRow(page, cards[3]);

      await page.getByTestId('list-select-move').click();
      const dialog = page.getByTestId('bulk-copy-dialog');
      await expect(dialog).toContainText('Move 2 cards');
      await dialog.getByTestId('bulk-copy-select').click();
      await page.getByRole('option', { name: `E2E ${MARKER}Move to` }).click();
      await dialog.getByTestId('bulk-copy-save').click();

      await expect(page.getByTestId('list-entry-row')).toHaveCount(2);
      expect((await entryIds(request, list.id)).sort()).toEqual([cards[1], cards[2]].sort());
      expect((await entryIds(request, target.id)).sort()).toEqual([cards[0], cards[3]].sort());
      expect((await getTestList(request, target.id)).entries[0].quantityReg).toBe(2);
    });

    test('has no Select in the grid view', async ({ page, request }) => {
      const list = await createTestList(request, `${MARKER}Grid select`);
      await addTestCard(request, list.id, cards[0], { quantityReg: 1 });
      await addTestCard(request, list.id, cards[1], { quantityReg: 1 });
      await page.goto(`/lists/${list.id}`);
      await startSelecting(page);
      await page.getByTestId('list-view-grid').click();
      await expect(page.getByTestId('list-select-toggle')).toHaveCount(0);
      await expect(page.getByTestId('list-select-bar')).toHaveCount(0);
      await page.getByTestId('list-view-table').click();
    });
  });

  test.describe('what a new wishlist counts', () => {
    test('a wishlist made in the dialog reads the collection', async ({ page, request }) => {
      await page.goto('/lists');
      await page.getByTestId('create-list-button').click();
      const dialog = page.getByTestId('create-list-dialog');
      await dialog.getByTestId('create-list-name').fill(`E2E ${MARKER}New wishlist`);
      await dialog.getByTestId('create-list-type-wishlist').click();
      await dialog.getByTestId('create-list-submit').click();
      await expect(dialog).toHaveCount(0);

      const lists = await (
        await request.get('http://local.mtgcb.com:5000/lists', {
          headers: { Cookie: `MTGCB_AuthToken=${getLocalTestJwt()}` },
        })
      ).json();
      const made = lists.data.find((list: any) => list.name === `E2E ${MARKER}New wishlist`);
      expect(made).toMatchObject({ type: 'wishlist', tracking: 'collection', shareProgress: false });

      await page.goto(`/lists/${made.id}`);
      // The summary shows the collection's stat, with no sentence about counting and no link.
      await expect(page.getByTestId('list-summary')).toContainText('In your collection');
      await expect(page.getByTestId('list-summary')).not.toContainText('Change');
      await expect(page.getByTestId('list-settings-button')).toHaveText('Settings');
    });

    test('turning on gift marking turns on showing what is already there', async ({ page, request }) => {
      const list = await createTestList(request, `${MARKER}Gift progress`, { tracking: 'collection' });
      expect((await getTestList(request, list.id)).shareProgress).toBe(false);

      await page.goto(`/lists/${list.id}`);
      await page.getByTestId('list-share-button').click();
      const dialog = page.getByTestId('share-list-dialog');
      await expect(dialog.getByTestId('share-list-progress')).not.toBeChecked();
      await dialog.getByTestId('share-list-for-gift').click();
      await expect(dialog.getByTestId('share-list-progress')).toBeChecked();
      // The dialog has no note about what stays private (Brian, 2026-12-20).
      await expect(dialog).not.toContainText('stays private');

      // Still the owner's choice.
      await dialog.getByTestId('share-list-progress').uncheck();
      await expect(dialog.getByTestId('share-list-progress')).not.toBeChecked();
      await dialog.getByTestId('share-list-progress').check();
      await dialog.getByTestId('share-list-save').click();
      await expect.poll(async () => (await getTestList(request, list.id)).shareProgress).toBe(true);
      expect((await getTestList(request, list.id)).isGift).toBe(true);
    });
  });
});
