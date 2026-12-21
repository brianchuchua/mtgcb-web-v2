import { expect, test, type Page } from '@playwright/test';
import { LOCAL_TEST_USER_ID, authenticateAsLocalTestUser, getLocalTestJwt } from '../utils/auth';
import { TEST_CARDS, addTestCard, createTestList, deleteTestLists } from '../utils/lists';

// The search options' list filter (Brian, 2026-12-20): only cards on one of your own lists.
// It is built like the location filter: in the URL as listId, kept by a goal or location
// change, cleared by Reset Search.
const MARKER = 'listfilter ';
// It shows on your own collection only: not on Browse, not on someone else's collection.
const MINE = `/collections/${LOCAL_TEST_USER_ID}?contentType=cards`;

const cardNames = async (page: Page): Promise<string[]> => {
  await page.waitForFunction(() => document.querySelectorAll('[data-testid="card-name"]').length > 0, {
    timeout: 15000,
  });
  return (await page.getByTestId('card-name').allTextContents()).map((name) => name.trim()).sort();
};

// Waits for the search that carries the list filter, so a count is not read off the page before it.
const pickList = async (page: Page, listId: number | 'none') => {
  const searched = page.waitForResponse(
    (response) => response.url().includes('/cards/search') && response.request().method() === 'POST',
  );
  await page.getByTestId('list-filter-select').click();
  await page.getByTestId(`list-filter-option-${listId}`).click();
  await searched;
};

test.describe('Filtering cards by a list', () => {
  test.beforeEach(async ({ context }) => {
    test.skip(!getLocalTestJwt(), 'E2E_TEST_JWT_1337 not set');
    await authenticateAsLocalTestUser(context);
  });

  test.afterAll(async ({ request }) => {
    if (getLocalTestJwt()) await deleteTestLists(request, MARKER);
  });

  test('your collection shows only the cards on the list picked, and the link carries it', async ({ page, request }) => {
    const list = await createTestList(request, `${MARKER}Two cards`, { type: 'plain' });
    await addTestCard(request, list.id, TEST_CARDS.serraAngel);
    await addTestCard(request, list.id, TEST_CARDS.solRing);

    await page.goto(MINE);
    await expect(page.getByTestId('list-filter-selector')).toBeVisible();
    await expect(page.getByTestId('list-filter-select')).toHaveText('No list selected');

    await pickList(page, list.id);
    await expect(page.getByTestId('list-filter-select')).toHaveText(list.name);
    await expect(page.getByTestId('card-name')).toHaveCount(2);
    expect(await cardNames(page)).toEqual(['Serra Angel', 'Sol Ring']);
    await expect(page).toHaveURL(new RegExp(`listId=${list.id}`));
    await expect(page.getByText(/Searching.* on list/).first()).toBeVisible();

    // The link alone brings the filter back.
    await page.goto(`${MINE}&listId=${list.id}`);
    await expect(page.getByTestId('list-filter-select')).toHaveText(list.name);
    await expect(page.getByTestId('card-name')).toHaveCount(2);

    // Another filter narrows inside the list.
    await page.goto(`${MINE}&listId=${list.id}&name=Sol`);
    await expect(page.getByTestId('card-name')).toHaveCount(1);
    expect(await cardNames(page)).toEqual(['Sol Ring']);

    // "No list selected" takes the filter off, and out of the link.
    await page.goto(`${MINE}&listId=${list.id}`);
    await expect(page.getByTestId('card-name')).toHaveCount(2);
    await pickList(page, 'none');
    await expect(page.getByTestId('list-filter-select')).toHaveText('No list selected');
    await expect(page).not.toHaveURL(/listId=/);
    await expect.poll(async () => page.getByTestId('card-name').count()).toBeGreaterThan(2);
  });

  test('"Create new list" opens the lists page with Create List already open', async ({ page, request }) => {
    await createTestList(request, `${MARKER}Any`, { type: 'plain' });

    await page.goto(MINE);
    await page.getByTestId('list-filter-select').click();
    await page.getByTestId('list-filter-create').click();
    await expect(page).toHaveURL(/\/lists$/);
    await expect(page.getByTestId('create-list-dialog')).toBeVisible();
    await expect(page.getByTestId('create-list-name')).toBeFocused();

    // A reload does not ask again.
    await page.reload();
    await expect(page.getByTestId('lists-toolbar')).toBeVisible();
    await expect(page.getByTestId('create-list-dialog')).toHaveCount(0);
  });

  test('Reset Search clears the list filter', async ({ page, request }) => {
    const list = await createTestList(request, `${MARKER}Reset`, { type: 'plain' });
    await addTestCard(request, list.id, TEST_CARDS.serraAngel);

    await page.goto(`${MINE}&listId=${list.id}`);
    await expect(page.getByTestId('card-name')).toHaveCount(1);
    await page.getByRole('button', { name: 'Reset Search' }).click();
    await expect(page.getByTestId('list-filter-select')).toHaveText('No list selected');
    await expect(page).not.toHaveURL(/listId=/);
    await expect.poll(async () => page.getByTestId('card-name').count()).toBeGreaterThan(1);
  });

  test('a collection page has it under the location filter, and it filters there too', async ({ page, request }) => {
    const list = await createTestList(request, `${MARKER}Collection`, { type: 'wishlist' });
    await addTestCard(request, list.id, TEST_CARDS.lightningBolt);

    await page.goto(MINE);
    await expect(page.getByTestId('list-filter-selector')).toBeVisible();
    const location = page.getByTestId('location-selector');
    if ((await location.count()) > 0) {
      const locationBox = await location.boundingBox();
      const listBox = await page.getByTestId('list-filter-selector').boundingBox();
      expect(listBox!.y).toBeGreaterThan(locationBox!.y);
    }

    await pickList(page, list.id);
    await expect(page.getByTestId('card-name')).toHaveCount(1);
    expect(await cardNames(page)).toEqual(['Lightning Bolt']);
    await expect(page).toHaveURL(new RegExp(`listId=${list.id}`));

    // The sets view has no list filter.
    await page.goto(`/collections/${LOCAL_TEST_USER_ID}?contentType=sets`);
    await expect(page.getByTestId('list-filter-selector')).toHaveCount(0);
  });

  test('a list id that is not yours is dropped, and Browse has no list filter', async ({ page, request, browser }) => {
    const list = await createTestList(request, `${MARKER}Mine`, { type: 'plain' });
    await addTestCard(request, list.id, TEST_CARDS.serraAngel);

    // A link someone else sent, or a list since deleted: the filter comes off by itself.
    await page.goto(`${MINE}&listId=2147483000`);
    await expect(page.getByTestId('list-filter-select')).toHaveText('No list selected');
    await expect(page).not.toHaveURL(/listId=/);
    await expect.poll(async () => page.getByTestId('card-name').count()).toBeGreaterThan(1);

    // Browse has no list filter, and an id in its link filters nothing.
    await page.goto(`/browse?contentType=cards&listId=${list.id}`);
    await page.waitForFunction(() => document.querySelectorAll('[data-testid="card-name"]').length > 1, {
      timeout: 15000,
    });
    await expect(page.getByTestId('list-filter-selector')).toHaveCount(0);
    await expect(page.getByText(/Searching.* on list/)).toHaveCount(0);

    // Logged out on Browse it is the same.
    const context = await browser.newContext();
    const visitor = await context.newPage();
    await visitor.goto(`/browse?contentType=cards&listId=${list.id}`);
    await visitor.waitForFunction(() => document.querySelectorAll('[data-testid="card-name"]').length > 1, {
      timeout: 15000,
    });
    await expect(visitor.getByTestId('list-filter-selector')).toHaveCount(0);
    await context.close();
  });
});
