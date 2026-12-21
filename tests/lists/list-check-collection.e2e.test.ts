import { APIRequestContext, Page, expect, test } from '@playwright/test';
import { authenticateAsLocalTestUser, getLocalTestJwt, resetCollectionEntry } from '../utils/auth';
import { addTestCard, createTestList, deleteTestLists, getTestList, setTestCard } from '../utils/lists';

// Checking a card off offers to change the collection: acquired adds, traded takes out.
// Runs as local user 1337 against the real local API. These tests change that user's collection,
// so they use two Revised cards no other list test touches and put the old numbers back.
const MARKER = 'checkoffer ';
const CARDS = { first: 1160, second: 1161 };

const row = (page: Page, cardId: number) => page.locator(`[data-testid="list-entry-row"][data-card-id="${cardId}"]`);
const offer = (page: Page) => page.getByTestId('list-collection-offer');

const owned = async (request: APIRequestContext, listId: number, cardId: number) => {
  const entry = (await getTestList(request, listId)).entries.find((candidate: any) => candidate.cardId === cardId);
  return { reg: entry.ownedReg as number, foil: entry.ownedFoil as number, done: entry.doneReg as number };
};

const open = async (page: Page, listId: number) => {
  await page.goto(`/lists/${listId}`);
  await expect(page.getByTestId('list-entry-row').first()).toBeVisible({ timeout: 20000 });
};

test.describe('Checking a card off offers to change the collection', () => {
  test.describe.configure({ mode: 'serial' });
  test.use({ viewport: { width: 1280, height: 900 } });

  const before = new Map<number, { reg: number; foil: number }>();

  test.beforeAll(async ({ request }) => {
    if (!getLocalTestJwt()) return;
    const probe = await createTestList(request, `${MARKER}Probe`);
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

  test('acquired on a wishlist: the offer adds the copies wanted', async ({ page, request }) => {
    await resetCollectionEntry(request, CARDS.first, { quantityReg: 1 });
    const list = await createTestList(request, `${MARKER}Wish`);
    await addTestCard(request, list.id, CARDS.first, { quantityReg: 2 });
    await open(page, list.id);

    await row(page, CARDS.first).getByTestId('list-entry-tick').click();
    await expect(offer(page)).toHaveText('Add 2 to my collection');
    await expect(page.getByText('checked as acquired.')).toBeVisible();
    // Nothing has changed yet: it is only an offer.
    expect(await owned(request, list.id, CARDS.first)).toMatchObject({ reg: 1, done: 2 });

    await offer(page).click();
    await expect(page.getByText(/^Added 2 .* to your collection\.$/)).toBeVisible();
    await expect(offer(page)).toHaveCount(0);
    expect(await owned(request, list.id, CARDS.first)).toMatchObject({ reg: 3, foil: 0, done: 2 });
  });

  test('a card checked, raised and checked again offers only the new copy', async ({ page, request }) => {
    await resetCollectionEntry(request, CARDS.first, { quantityReg: 0 });
    const list = await createTestList(request, `${MARKER}Raised`);
    await addTestCard(request, list.id, CARDS.first, { quantityReg: 2 });
    await setTestCard(request, list.id, CARDS.first, { doneReg: 2 });
    await setTestCard(request, list.id, CARDS.first, { quantityReg: 3 });
    expect((await owned(request, list.id, CARDS.first)).done).toBe(2);
    await open(page, list.id);

    await row(page, CARDS.first).getByTestId('list-entry-tick').click();
    await expect(offer(page)).toHaveText('Add 1 to my collection');
    await offer(page).click();
    await expect.poll(async () => (await owned(request, list.id, CARDS.first)).reg).toBe(1);
  });

  test('ignoring the offer changes nothing, and unchecking makes no offer', async ({ page, request }) => {
    await resetCollectionEntry(request, CARDS.first, { quantityReg: 1 });
    const list = await createTestList(request, `${MARKER}Ignore`);
    await addTestCard(request, list.id, CARDS.first, { quantityReg: 1 });
    await open(page, list.id);

    await row(page, CARDS.first).getByTestId('list-entry-tick').click();
    await expect(offer(page)).toBeVisible();
    await expect(offer(page)).toHaveCount(0, { timeout: 15000 });

    await row(page, CARDS.first).getByTestId('list-entry-tick').click();
    await expect.poll(async () => (await owned(request, list.id, CARDS.first)).done).toBe(0);
    await expect(offer(page)).toHaveCount(0);
    expect((await owned(request, list.id, CARDS.first)).reg).toBe(1);
  });

  test('the offer can be dismissed, and dismissing changes nothing', async ({ page, request }) => {
    await resetCollectionEntry(request, CARDS.first, { quantityReg: 1 });
    const list = await createTestList(request, `${MARKER}Dismiss`);
    await addTestCard(request, list.id, CARDS.first, { quantityReg: 1 });
    await open(page, list.id);

    await row(page, CARDS.first).getByTestId('list-entry-tick').click();
    await expect(offer(page)).toBeVisible();
    await page.getByTestId('list-collection-offer-dismiss').click();
    await expect(offer(page)).toHaveCount(0, { timeout: 3000 });
    expect((await owned(request, list.id, CARDS.first)).reg).toBe(1);
  });

  test('traded on a trade list: the offer takes the copies out, never more than are there', async ({ page, request }) => {
    await resetCollectionEntry(request, CARDS.first, { quantityReg: 5 });
    await resetCollectionEntry(request, CARDS.second, { quantityReg: 1 });
    const list = await createTestList(request, `${MARKER}Trade`, { type: 'trade' });
    await addTestCard(request, list.id, CARDS.first, { quantityReg: 2 });
    await addTestCard(request, list.id, CARDS.second, { quantityReg: 3 });
    await open(page, list.id);

    await row(page, CARDS.first).getByTestId('list-entry-tick').click();
    await expect(offer(page)).toHaveText('Take 2 out of my collection');
    await expect(page.getByText('checked as traded.')).toBeVisible();
    await offer(page).click();
    await expect(page.getByText(/^Took 2 .* out of your collection\.$/)).toBeVisible();
    expect((await owned(request, list.id, CARDS.first)).reg).toBe(3);

    // Three offered, one owned: only the one can go.
    await row(page, CARDS.second).getByTestId('list-entry-tick').click();
    await expect(offer(page)).toHaveText('Take 1 out of my collection');
    await offer(page).click();
    await expect.poll(async () => (await owned(request, list.id, CARDS.second)).reg).toBe(0);
  });

  test('no offer when a traded card is not in the collection, or the card is any printing', async ({ page, request }) => {
    await resetCollectionEntry(request, CARDS.first, { quantityReg: 0 });
    const trade = await createTestList(request, `${MARKER}Trade none`, { type: 'trade' });
    await addTestCard(request, trade.id, CARDS.first, { quantityReg: 1 });
    await open(page, trade.id);
    await row(page, CARDS.first).getByTestId('list-entry-tick').click();
    await expect.poll(async () => (await owned(request, trade.id, CARDS.first)).done).toBe(1);
    await expect(offer(page)).toHaveCount(0);

    const wish = await createTestList(request, `${MARKER}Any`);
    await addTestCard(request, wish.id, CARDS.second, { quantityReg: 1, printing: 'any' });
    await open(page, wish.id);
    await page.getByTestId('list-entry-tick').first().click();
    await expect.poll(async () => (await getTestList(request, wish.id)).entries[0].doneReg).toBe(1);
    await expect(offer(page)).toHaveCount(0);
  });

  test.describe('several at once, from the Select bar', () => {
    const select = async (page: Page, cardIds: number[]) => {
      await page.getByTestId('list-select-toggle').click();
      await expect(page.getByTestId('list-select-bar')).toBeVisible();
      for (const cardId of cardIds) await row(page, cardId).getByTestId('list-select-row').check();
    };

    test('marks the chosen cards as acquired, offers the collection all of them, and marks them back', async ({ page, request }) => {
      await resetCollectionEntry(request, CARDS.first, { quantityReg: 0 });
      await resetCollectionEntry(request, CARDS.second, { quantityReg: 0 });
      const list = await createTestList(request, `${MARKER}Bulk wish`);
      await addTestCard(request, list.id, CARDS.first, { quantityReg: 2 });
      await addTestCard(request, list.id, CARDS.second, { quantityReg: 1 });
      await open(page, list.id);

      await select(page, []);
      await expect(page.getByTestId('list-select-check')).toHaveText('Mark as Acquired');
      await expect(page.getByTestId('list-select-uncheck')).toHaveText('Mark as Not Acquired');
      await expect(page.getByTestId('list-select-check')).toBeDisabled();
      await row(page, CARDS.first).getByTestId('list-select-row').check();
      await row(page, CARDS.second).getByTestId('list-select-row').check();

      await page.getByTestId('list-select-check').click();
      await expect(page.getByText('2 cards marked as acquired.')).toBeVisible();
      await expect(page.getByTestId('list-select-count')).toHaveText('0 selected');
      expect((await owned(request, list.id, CARDS.first)).done).toBe(2);
      expect((await owned(request, list.id, CARDS.second)).done).toBe(1);
      await expect(row(page, CARDS.first).getByTestId('list-entry-tick')).toBeChecked();

      await expect(offer(page)).toHaveText('Add 3 cards to my collection');
      await offer(page).click();
      await expect(page.getByText('Added 3 cards to your collection.')).toBeVisible();
      expect((await owned(request, list.id, CARDS.first)).reg).toBe(2);
      expect((await owned(request, list.id, CARDS.second)).reg).toBe(1);

      // Back again: no offer, and the collection keeps what was added.
      await row(page, CARDS.first).getByTestId('list-select-row').check();
      await page.getByTestId('list-select-uncheck').click();
      await expect(page.getByText('1 card marked as not acquired.')).toBeVisible();
      await expect(row(page, CARDS.first).getByTestId('list-entry-tick')).not.toBeChecked();
      await expect(offer(page)).toHaveCount(0);
      expect(await owned(request, list.id, CARDS.first)).toMatchObject({ done: 0, reg: 2 });

      // Marking a card that is already done says so and offers nothing. It is on the other tab now.
      await page.getByTestId('list-tab-done').click();
      await row(page, CARDS.second).getByTestId('list-select-row').check();
      await page.getByTestId('list-select-check').click();
      await expect(page.getByText('Those cards were already acquired.')).toBeVisible();
      await expect(offer(page)).toHaveCount(0);
    });

    test('a trade list says Traded, and offers to take out only what is owned', async ({ page, request }) => {
      await resetCollectionEntry(request, CARDS.first, { quantityReg: 5 });
      await resetCollectionEntry(request, CARDS.second, { quantityReg: 0 });
      const list = await createTestList(request, `${MARKER}Bulk trade`, { type: 'trade' });
      await addTestCard(request, list.id, CARDS.first, { quantityReg: 2 });
      await addTestCard(request, list.id, CARDS.second, { quantityReg: 1 });
      await open(page, list.id);

      await select(page, [CARDS.first, CARDS.second]);
      await expect(page.getByTestId('list-select-check')).toHaveText('Mark as Traded');
      await page.getByTestId('list-select-check').click();
      await expect(page.getByText('2 cards marked as traded.')).toBeVisible();
      await expect(offer(page)).toHaveText('Take 2 cards out of my collection');
      await offer(page).click();
      await expect.poll(async () => (await owned(request, list.id, CARDS.first)).reg).toBe(3);
    });

    test('a list that reads the collection has nothing to mark', async ({ page, request }) => {
      const list = await createTestList(request, `${MARKER}Bulk reads`, { tracking: 'collection' });
      await addTestCard(request, list.id, CARDS.first, { quantityReg: 1 });
      await open(page, list.id);
      await select(page, [CARDS.first]);
      await expect(page.getByTestId('list-select-copy')).toBeEnabled();
      await expect(page.getByTestId('list-select-check')).toHaveCount(0);
      await expect(page.getByTestId('list-select-uncheck')).toHaveCount(0);
    });
  });
});
