import { Browser, Page, expect, test } from '@playwright/test';
import { authenticateAsLocalTestUser, getLocalTestJwt } from '../utils/auth';
import { TEST_CARDS, addTestCard, createTestList, deleteTestLists, getTestList, getTestLists } from '../utils/lists';

// What Brian chose from the two decks of 2026-12-18: a partly bought gift card split across the
// two sections, a status button on a grid tile, the tracking question on Create List, and the
// two empty states of a list. Runs as local user 1337 against the real local API.
const MARKER = 'builds ';
const WEB = 'http://local.mtgcb.com:3000';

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

const tile = (page: Page, cardId: number) => page.locator(`[data-testid="list-entry-tile"][data-card-id="${cardId}"]`);
const row = (page: Page, cardId: number) => page.locator(`[data-testid="list-entry-row"][data-card-id="${cardId}"]`);

test.describe('Builds from the triage decks', () => {
  // One at a time: every test clears this file's lists before it starts. Not 'serial', so one
  // failure does not skip the rest.
  test.describe.configure({ mode: 'default' });

  test.beforeEach(async ({ context, request }) => {
    test.skip(!getLocalTestJwt(), 'E2E_TEST_JWT_1337 not set');
    await authenticateAsLocalTestUser(context);
    await deleteTestLists(request, MARKER);
  });

  test.afterAll(async ({ request }) => {
    if (getLocalTestJwt()) await deleteTestLists(request, MARKER);
  });

  test.describe('A partly bought gift card', () => {
    test('is on both tabs: what is left on one and what is bought on the other', async ({ request, browser }) => {
      const list = await createTestList(request, `${MARKER}Split`, { visibility: 'link', isGift: true });
      await addTestCard(request, list.id, TEST_CARDS.serraAngel, { quantityReg: 3 });
      await addTestCard(request, list.id, TEST_CARDS.counterspell, { quantityReg: 1 });

      const { context, page } = await newVisitor(browser);
      await page.goto(`${WEB}/lists/shared/${list.shareToken}`);
      const wanted = page.getByTestId('list-entry-table');
      const boughtTable = page.getByTestId('list-entry-table-bought');
      const angelWanted = wanted.locator(`[data-card-id="${TEST_CARDS.serraAngel}"]`);
      const angelBought = boughtTable.locator(`[data-card-id="${TEST_CARDS.serraAngel}"]`);

      await expect(angelWanted.getByTestId('list-entry-quantity')).toContainText('3 regular');
      await expect(page.getByTestId('list-tabs')).toHaveCount(0);

      // Mark two of the three.
      await angelWanted.getByTestId('list-entry-mark-bought').click();
      const dialog = page.getByTestId('mark-bought-dialog');
      await expect(dialog).toBeVisible();
      await dialog.getByRole('spinbutton').first().fill('2');
      await page.getByTestId('mark-bought-save').click();

      // Above: one left, one full-size button, and no Undo beside it.
      await expect(angelWanted.getByTestId('list-entry-quantity')).toContainText('1 regular');
      await expect(angelWanted.getByTestId('list-entry-mark-bought')).toBeVisible();
      await expect(angelWanted.getByTestId('list-entry-unbought')).toHaveCount(0);
      await expect(wanted.getByRole('columnheader', { name: 'Wants' })).toBeVisible();
      // The card that nobody touched is only here.
      await expect(wanted.locator(`[data-card-id="${TEST_CARDS.counterspell}"]`)).toHaveCount(1);
      // The other tab: the two that are bought, with the way back and no way to mark.
      await expect(page.getByTestId('list-tab-open')).toHaveText('Still wanted · 2');
      await expect(page.getByTestId('list-tab-done')).toHaveText('Already bought · 1');
      await page.getByTestId('list-tab-done').click();
      await expect(wanted).toHaveCount(0);
      await expect(boughtTable.getByRole('columnheader', { name: 'Bought' })).toBeVisible();
      await expect(angelBought.getByTestId('list-entry-quantity')).toHaveText('2 regular');
      await expect(angelBought.getByTestId('list-entry-bought-tag')).toHaveText('Bought by you');
      await expect(angelBought.getByTestId('list-entry-unbought')).toBeVisible();
      await expect(angelBought.getByTestId('list-entry-mark-bought')).toHaveCount(0);
      await expect(angelBought.getByTestId('list-entry-buy')).toHaveCount(0);
      await expect(boughtTable.locator(`[data-card-id="${TEST_CARDS.counterspell}"]`)).toHaveCount(0);

      // Mark the last one: the card leaves the first tab.
      await page.getByTestId('list-tab-open').click();
      await angelWanted.getByTestId('list-entry-mark-bought').click();
      await expect(angelWanted).toHaveCount(0);
      await page.getByTestId('list-tab-done').click();
      await expect(angelBought.getByTestId('list-entry-quantity')).toHaveText('3 regular');

      // Undo takes the visitor's marks back, the tabs go, and the card is whole again.
      await angelBought.getByTestId('list-entry-unbought').click();
      await expect(page.getByTestId('list-tabs')).toHaveCount(0);
      await expect(angelWanted.getByTestId('list-entry-quantity')).toContainText('3 regular');
      await context.close();
    });

    test('someone else sees the bought copies on their tab with no Undo', async ({ request, browser }) => {
      const list = await createTestList(request, `${MARKER}Other visitor`, { visibility: 'link', isGift: true });
      await addTestCard(request, list.id, TEST_CARDS.serraAngel, { quantityReg: 2 });

      const first = await newVisitor(browser);
      await first.page.goto(`${WEB}/lists/shared/${list.shareToken}`);
      await first.page.getByTestId('list-entry-mark-bought').click();
      await first.page.getByTestId('mark-bought-save').click();
      await expect(first.page.getByTestId('list-tab-done')).toBeVisible();
      await first.context.close();

      const second = await newVisitor(browser);
      await second.page.goto(`${WEB}/lists/shared/${list.shareToken}`);
      await second.page.getByTestId('list-tab-done').click();
      const boughtRow = second.page.getByTestId('list-entry-table-bought').locator(`[data-card-id="${TEST_CARDS.serraAngel}"]`);
      await expect(boughtRow.getByTestId('list-entry-quantity')).toHaveText('1 regular');
      await expect(boughtRow.getByTestId('list-entry-bought-tag')).toHaveText('Bought');
      await expect(boughtRow.getByTestId('list-entry-unbought')).toHaveCount(0);
      await second.page.getByTestId('list-tab-open').click();
      await expect(
        second.page.getByTestId('list-entry-table').locator(`[data-card-id="${TEST_CARDS.serraAngel}"]`).getByTestId('list-entry-mark-bought'),
      ).toBeVisible();
      await second.context.close();
    });
  });

  test.describe('The status button on a grid tile', () => {
    test('checks a card off and back on, on a wishlist checked off by hand', async ({ page, request }) => {
      const list = await createTestList(request, `${MARKER}Grid status`, { tracking: 'ticks' });
      await addTestCard(request, list.id, TEST_CARDS.serraAngel, { quantityReg: 2 });
      await page.goto(`/lists/${list.id}`);
      await page.getByTestId('list-view-grid').click();

      const status = tile(page, TEST_CARDS.serraAngel).getByTestId('list-entry-tile-status');
      await expect(status).toHaveText('Mark as acquired');
      await expect(status).toHaveAttribute('aria-pressed', 'false');
      await status.click();
      await expect(status).toHaveText('Acquired');
      await expect(status).toHaveAttribute('aria-pressed', 'true');
      // The pill stays the amount, so the tile says "Acquired" once.
      const label = tile(page, TEST_CARDS.serraAngel).getByTestId('list-entry-tile-label');
      await expect(label).toHaveText('Want 2');
      await expect(tile(page, TEST_CARDS.serraAngel).getByText('Acquired', { exact: true })).toHaveCount(1);
      const saved = (await getTestList(request, list.id)).entries[0];
      expect([saved.doneReg, saved.doneFoil]).toEqual([2, 0]);
      // The same offer as the table's checkbox makes.
      await expect(page.getByTestId('list-collection-offer')).toBeVisible();

      await status.click();
      await expect(status).toHaveText('Mark as acquired');
      expect((await getTestList(request, list.id)).entries[0].doneReg).toBe(0);

      // The table shows the same thing.
      await status.click();
      await expect(status).toHaveText('Acquired');
      await page.getByTestId('list-view-table').click();
      await expect(row(page, TEST_CARDS.serraAngel).getByTestId('list-entry-tick')).toBeChecked();
    });

    test('says Traded on a trade list', async ({ page, request }) => {
      const list = await createTestList(request, `${MARKER}Grid trade`, { type: 'trade' });
      await addTestCard(request, list.id, TEST_CARDS.counterspell, { quantityReg: 1 });
      await page.goto(`/lists/${list.id}`);
      await page.getByTestId('list-view-grid').click();
      const status = tile(page, TEST_CARDS.counterspell).getByTestId('list-entry-tile-status');
      await expect(status).toHaveText('Mark as traded');
      await status.click();
      await expect(status).toHaveText('Traded');
      await page.getByTestId('list-view-table').click();
    });

    test('is not on a list that reads the collection, a plain list, or a visitor’s tiles', async ({ page, request }) => {
      const reads = await createTestList(request, `${MARKER}Grid reads`, { tracking: 'collection' });
      await addTestCard(request, reads.id, TEST_CARDS.serraAngel, { quantityReg: 1 });
      const plain = await createTestList(request, `${MARKER}Grid plain`, { type: 'plain' });
      await addTestCard(request, plain.id, TEST_CARDS.serraAngel, { quantityReg: 1 });

      await page.goto(`/lists/${reads.id}`);
      await page.getByTestId('list-view-grid').click();
      await expect(tile(page, TEST_CARDS.serraAngel)).toBeVisible();
      await expect(page.getByTestId('list-entry-tile-status')).toHaveCount(0);

      await page.goto(`/lists/${plain.id}`);
      await expect(tile(page, TEST_CARDS.serraAngel)).toBeVisible();
      await expect(page.getByTestId('list-entry-tile-status')).toHaveCount(0);
      await page.getByTestId('list-view-table').click();
    });
  });

  test.describe('Create List', () => {
    test('asks a wishlist how it keeps track, and only a wishlist', async ({ page, request }) => {
      await page.goto('/lists');
      await page.getByTestId('create-list-button').click();
      const dialog = page.getByTestId('create-list-dialog');

      await dialog.getByTestId('create-list-type-plain').click();
      await expect(dialog.getByTestId('create-list-tracking')).toHaveCount(0);
      await dialog.getByTestId('create-list-type-trade').click();
      await expect(dialog.getByTestId('create-list-tracking')).toHaveCount(0);

      await dialog.getByTestId('create-list-type-wishlist').click();
      await expect(dialog.getByTestId('create-list-tracking-question')).toHaveText('When does a card count as acquired?');
      await expect(dialog.getByTestId('create-list-tracking-collection')).toHaveAttribute('aria-checked', 'true');
      await expect(dialog.getByTestId('create-list-tracking-ticks')).toHaveAttribute('aria-checked', 'false');

      await dialog.getByTestId('create-list-tracking-ticks').click();
      await dialog.getByTestId('create-list-name').fill(`E2E ${MARKER}By hand`);
      await dialog.getByTestId('create-list-submit').click();
      await expect(dialog).toHaveCount(0);
      const made = (await getTestLists(request)).find((list) => list.name === `E2E ${MARKER}By hand`);
      expect(made).toMatchObject({ type: 'wishlist', tracking: 'ticks' });
    });

    test('a wishlist made with a name and Enter reads the collection', async ({ page, request }) => {
      await page.goto('/lists');
      await page.getByTestId('create-list-button').click();
      const dialog = page.getByTestId('create-list-dialog');
      await dialog.getByTestId('create-list-type-wishlist').click();
      await dialog.getByTestId('create-list-tracking-ticks').click();
      // Leaving the kind and coming back keeps the answer; a plain list never sends one.
      await dialog.getByTestId('create-list-type-plain').click();
      await dialog.getByTestId('create-list-name').fill(`E2E ${MARKER}Plain one`);
      await dialog.getByTestId('create-list-name').press('Enter');
      await expect(dialog).toHaveCount(0);

      await page.goto('/lists');
      await page.getByTestId('create-list-button').click();
      await page.getByTestId('create-list-type-wishlist').click();
      await expect(page.getByTestId('create-list-tracking-collection')).toHaveAttribute('aria-checked', 'true');
      await page.getByTestId('create-list-name').fill(`E2E ${MARKER}Default`);
      await page.getByTestId('create-list-name').press('Enter');
      await expect(page.getByTestId('create-list-dialog')).toHaveCount(0);

      const lists = await getTestLists(request);
      expect(lists.find((list) => list.name === `E2E ${MARKER}Plain one`)).toMatchObject({ type: 'plain', tracking: 'off' });
      expect(lists.find((list) => list.name === `E2E ${MARKER}Default`)).toMatchObject({ type: 'wishlist', tracking: 'collection' });
    });
  });

  test.describe('Empty states', () => {
    test('a new list says how to add cards, in the table and the grid, with no button', async ({ page, request }) => {
      const list = await createTestList(request, `${MARKER}Empty`);
      await page.goto(`/lists/${list.id}`);
      for (const view of ['table', 'grid'] as const) {
        await page.getByTestId(`list-view-${view}`).click();
        const empty = page.getByTestId('list-empty');
        await expect(empty.getByRole('heading')).toHaveText('No cards on this list yet');
        await expect(empty).toContainText('Add cards with the search box above or by pasting a list.');
        await expect(empty.getByRole('button')).toHaveCount(0);
        await expect(empty.getByRole('link')).toHaveCount(0);
      }
      await page.getByTestId('list-view-table').click();
      // The ways to add are still above it.
      await expect(page.getByTestId('list-paste-button')).toBeVisible();

      await addTestCard(request, list.id, TEST_CARDS.serraAngel, { quantityReg: 1 });
      await page.reload();
      await expect(row(page, TEST_CARDS.serraAngel)).toBeVisible();
      await expect(page.getByTestId('list-empty')).toHaveCount(0);
    });

    test('a find with no match names what was typed and Clear brings the list back', async ({ page, request }) => {
      const list = await createTestList(request, `${MARKER}Find`);
      // The find box shows from nine cards up. Not Shivan Dragon: the add-to-list tests assert on it.
      const found = await request.post('http://local.mtgcb.com:5000/cards/search', {
        data: { name: 'Elves', limit: 5, offset: 0, select: ['id', 'name', 'canBeNonFoil'] },
      });
      const extra = ((await found.json()).data?.cards ?? [])
        .filter((card: any) => card.canBeNonFoil !== false)
        .slice(0, 3)
        .map((card: any) => Number(card.id));
      const own = Object.values(TEST_CARDS).filter((cardId) => cardId !== TEST_CARDS.shivanDragon);
      for (const cardId of [...own, ...extra]) await addTestCard(request, list.id, cardId, { quantityReg: 1 });
      await page.goto(`/lists/${list.id}`);
      await expect(page.getByTestId('list-entry-row')).toHaveCount(9);

      await page.getByTestId('list-find').fill('thoughtsieze');
      const empty = page.getByTestId('list-find-empty');
      await expect(empty.getByRole('heading')).toHaveText('No cards on this list match “thoughtsieze”');
      await expect(empty).toContainText('Check the spelling, or clear the box to see the whole list.');
      await expect(page.getByTestId('list-empty')).toHaveCount(0);

      await empty.getByTestId('list-find-clear').click();
      await expect(page.getByTestId('list-find')).toHaveValue('');
      await expect(page.getByTestId('list-entry-row')).toHaveCount(9);
    });
  });
});
