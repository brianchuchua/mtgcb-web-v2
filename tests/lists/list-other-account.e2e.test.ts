import { APIRequestContext, Browser, expect, test } from '@playwright/test';
import {
  LOCAL_TEST_USER_ID,
  SECOND_LOCAL_USER_ID,
  authenticateAsLocalTestUser,
  authenticateAsSecondLocalUser,
  getLocalTestJwt,
  getSecondLocalJwt,
} from '../utils/auth';
import { TEST_CARDS, addTestCard, createTestList, deleteTestLists } from '../utils/lists';

// What one logged-in account sees of another account's lists and collection. The lists belong to
// local user 1337; the one looking is the second local user, really logged in (not a faked
// /auth/me), so the API sees their cookie too.
const MARKER = 'otheracct ';
const WEB = 'http://local.mtgcb.com:3000';
const API = 'http://local.mtgcb.com:5000';
const OWNER_ONLY = [
  'visitor-list-owner-preview',
  'list-settings-button',
  'list-share-button',
  'list-buy-button',
  'list-entry-menu',
  'list-add-input',
  'list-select-toggle',
  'list-entry-tick',
  'list-entry-tick-status',
  'list-add-toggle',
  'list-paste-button',
];

const asSecondUser = async (browser: Browser) => {
  const context = await browser.newContext();
  await authenticateAsSecondLocalUser(context);
  return { context, page: await context.newPage() };
};

const secondHeaders = () => ({ Cookie: `MTGCB_AuthToken=${getSecondLocalJwt()}` });

// A list of the second user's own, made and removed through the API.
const makeSecondUsersList = async (request: APIRequestContext, name: string): Promise<number> => {
  const made = await (
    await request.post(`${API}/lists`, { headers: secondHeaders(), data: { name: `E2E ${MARKER}${name}`, type: 'plain' } })
  ).json();
  if (!made.success) throw new Error(`Could not make the second user's list: ${JSON.stringify(made.error)}`);
  const added = await (
    await request.post(`${API}/lists/${made.data.id}/cards`, {
      headers: secondHeaders(),
      data: { cardId: TEST_CARDS.serraAngel, quantityReg: 1 },
    })
  ).json();
  if (!added.success) throw new Error(`Could not add to the second user's list: ${JSON.stringify(added.error)}`);
  return made.data.id;
};

test.describe('Another logged-in account', () => {
  const secondLists: number[] = [];

  test.beforeEach(async ({ context }) => {
    test.skip(!getLocalTestJwt(), 'E2E_TEST_JWT_1337 not set');
    test.skip(!getSecondLocalJwt(), 'no token for the second local user');
    await authenticateAsLocalTestUser(context);
  });

  test.afterAll(async ({ request }) => {
    if (!getLocalTestJwt()) return;
    await deleteTestLists(request, MARKER);
    for (const id of secondLists) await request.delete(`${API}/lists/${id}`, { headers: secondHeaders() });
  });

  test('really is logged in as someone else', async ({ browser }) => {
    const { context, page } = await asSecondUser(browser);
    await page.goto(`${WEB}/`);
    const me = await page.evaluate(
      async (api) => (await (await fetch(`${api}/auth/me`, { credentials: 'include' })).json())?.data?.userId,
      API,
    );
    expect(Number(me)).toBe(SECOND_LOCAL_USER_ID);
    expect(SECOND_LOCAL_USER_ID).not.toBe(LOCAL_TEST_USER_ID);
    await context.close();
  });

  for (const kind of ['gift', 'trade', 'plain'] as const) {
    test(`gets the visitor’s page on a shared ${kind} list, with nothing of the owner’s`, async ({ request, browser }) => {
      const settings =
        kind === 'gift'
          ? { visibility: 'link', isGift: true }
          : kind === 'trade'
            ? { visibility: 'link', type: 'trade' }
            : { visibility: 'link', type: 'plain' };
      const list = await createTestList(request, `${MARKER}${kind} ${Date.now()}`, settings);
      await addTestCard(request, list.id, TEST_CARDS.serraAngel, { quantityReg: 2 });
      await addTestCard(request, list.id, TEST_CARDS.counterspell, { quantityReg: 1 });

      const { context, page } = await asSecondUser(browser);
      await page.goto(`${WEB}/lists/shared/${list.shareToken}`);
      await expect(page.getByTestId('visitor-list')).toBeVisible({ timeout: 30000 });
      await expect(page.getByTestId('list-entry-row')).toHaveCount(2);
      await expect(page.getByTestId('visitor-list-intro')).toContainText('shared this');
      for (const id of OWNER_ONLY) await expect(page.getByTestId(id), id).toHaveCount(0);
      await expect(page.getByTestId('list-print-button')).toBeVisible();
      // Only a gift list can be marked.
      await expect(page.getByTestId('list-entry-mark-bought')).toHaveCount(kind === 'gift' ? 2 : 0);

      // The owner's own page for it is not theirs to open.
      await page.goto(`${WEB}/lists/${list.id}`);
      await expect(page.getByTestId('list-not-found')).toBeVisible({ timeout: 30000 });
      await context.close();
    });
  }

  test('is told a private list’s old link does not work', async ({ request, browser }) => {
    const list = await createTestList(request, `${MARKER}private ${Date.now()}`, { visibility: 'link' });
    await addTestCard(request, list.id, TEST_CARDS.serraAngel, { quantityReg: 1 });
    await request.put(`${API}/lists/${list.id}`, {
      headers: { Cookie: `MTGCB_AuthToken=${getLocalTestJwt()}` },
      data: { visibility: 'private' },
    });

    const { context, page } = await asSecondUser(browser);
    await page.goto(`${WEB}/lists/shared/${list.shareToken}`);
    await expect(page.getByTestId('list-not-found')).toBeVisible({ timeout: 30000 });
    await expect(page.getByTestId('list-entry-row')).toHaveCount(0);
    await context.close();
  });

  test('has no list filter on someone else’s collection, and a list id in the link filters nothing', async ({
    request,
    browser,
  }) => {
    const listId = await makeSecondUsersList(request, `Filter ${Date.now()}`);
    secondLists.push(listId);
    const { context, page } = await asSecondUser(browser);

    // On their own collection the filter is there, with their list in it.
    await page.goto(`${WEB}/collections/${SECOND_LOCAL_USER_ID}?contentType=cards`);
    await expect(page.getByTestId('list-filter-selector')).toBeVisible({ timeout: 30000 });

    // On the other account's collection it is not, even with their own list's id in the link.
    await page.goto(`${WEB}/collections/${LOCAL_TEST_USER_ID}?contentType=cards&listId=${listId}`);
    await page.waitForLoadState('networkidle');
    const shown = await page
      .waitForFunction(() => document.querySelectorAll('[data-testid="card-name"]').length > 1, { timeout: 20000 })
      .then(() => true)
      .catch(() => false);
    test.skip(!shown, 'local user 1337’s collection is not open to other accounts in this database');
    await expect(page.getByTestId('list-filter-selector')).toHaveCount(0);
    await expect(page.getByText(/Searching.* on list/)).toHaveCount(0);
    await context.close();
  });
});
