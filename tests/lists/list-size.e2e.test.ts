import { APIRequestContext, Page, expect, test } from '@playwright/test';
import { authenticateAsLocalTestUser, getLocalTestJwt } from '../utils/auth';
import { TEST_CARDS, createTestList, deleteTestLists, getTestList, setTestCard } from '../utils/lists';

// A list holds up to 500 different cards. The API refuses more; the page says when the limit is
// close and when the list is full. Runs as local user 1337 against the real local API.
const MARKER = 'size ';
const API = 'http://local.mtgcb.com:5000';
const LIMIT = 500;
const auth = () => ({ Cookie: `MTGCB_AuthToken=${getLocalTestJwt()}` });

// Fills a list to exactly `size` cards, none of them the Revised cards the tests add by hand.
async function fill(request: APIRequestContext, listId: number, size: number) {
  const mine = new Set<number>(Object.values(TEST_CARDS));
  let held = 0;
  for (let offset = 0; held < size; offset += 500) {
    const found = await (
      await request.post(`${API}/cards/search`, { data: { limit: 500, offset, sortBy: 'name', select: ['id'] } })
    ).json();
    const ids: number[] = found.data.cards.map((card: any) => Number(card.id)).filter((id: number) => !mine.has(id));
    expect(ids.length).toBeGreaterThan(0);
    // One request at a time, never more than the room left, so the size comes out exact.
    for (let at = 0; at < ids.length && held < size; ) {
      const batch = ids.slice(at, at + (size - held));
      at += batch.length;
      const added = await (
        await request.post(`${API}/lists/${listId}/cards/mass`, {
          headers: auth(),
          data: { cardIds: batch, quantityReg: 1, quantityFoil: 0 },
        })
      ).json();
      expect(added.success).toBe(true);
      held += added.data.added;
    }
  }
  expect((await getTestList(request, listId)).entries).toHaveLength(size);
}

const typeAndPick = async (page: Page, text: string, optionText: string | RegExp) => {
  await page.getByTestId('list-add-input').fill(text);
  const option = page.getByTestId('list-add-option').filter({ hasText: optionText }).first();
  await expect(option).toBeVisible({ timeout: 15000 });
  await option.click();
};

test.describe('The size limit of a list', () => {
  // One worker: afterAll deletes this file's lists, and a second worker's would go with them.
  test.describe.configure({ mode: 'serial' });
  test.beforeEach(async ({ context }) => {
    test.skip(!getLocalTestJwt(), 'E2E_TEST_JWT_1337 not set');
    await authenticateAsLocalTestUser(context);
  });
  test.afterAll(async ({ request }) => {
    if (getLocalTestJwt()) await deleteTestLists(request, MARKER);
  });

  test('a short list says nothing about a limit', async ({ page, request }) => {
    const list = await createTestList(request, `${MARKER}Short`, { type: 'plain' });
    await fill(request, list.id, 20);
    await page.goto(`/lists/${list.id}`);
    await expect(page.getByTestId('list-add-heading')).toHaveText('Add cards');
    await expect(page.getByTestId('list-size-full')).toHaveCount(0);
  });

  test('close to the limit it counts, at the limit it says full, and nothing more can be added', async ({
    page,
    request,
  }) => {
    test.setTimeout(120000);
    const list = await createTestList(request, `${MARKER}Nearly full`, { type: 'plain' });
    await fill(request, list.id, LIMIT - 1);

    await page.goto(`/lists/${list.id}`);
    await expect(page.getByTestId('list-add-heading')).toHaveText(`Add cards · ${LIMIT - 1} of ${LIMIT}`, {
      timeout: 30000,
    });
    await expect(page.getByTestId('list-size-full')).toHaveCount(0);

    // The last card that fits.
    await typeAndPick(page, 'Serra Angel', /Revised Edition/);
    // The page is slow with this many rows on a dev server, so wait for the save itself first.
    await expect.poll(async () => (await getTestList(request, list.id)).entries.length, { timeout: 30000 }).toBe(LIMIT);
    await expect(page.getByTestId('list-size-full')).toHaveText(
      `This list is full. A list holds up to ${LIMIT} cards.`,
      { timeout: 30000 },
    );
    await expect(page.getByTestId('list-add-heading')).toHaveText('Add cards');

    // One more is refused, in the API's words, and is not added.
    await typeAndPick(page, 'Shivan Dragon', /Revised Edition/);
    await expect(page.getByText(`A list holds up to ${LIMIT} cards. This list is full.`)).toBeVisible();
    // So is a pasted name, said in the dialog.
    await page.getByTestId('list-paste-button').click();
    const dialog = page.getByTestId('paste-list-dialog');
    await dialog.getByTestId('paste-list-text').fill('1 Counterspell');
    await dialog.getByTestId('paste-list-submit').click();
    await expect(dialog).toContainText(`A list holds up to ${LIMIT} cards. This list is full.`);

    const entries = (await getTestList(request, list.id)).entries;
    expect(entries).toHaveLength(LIMIT);
    expect(entries.some((entry: any) => entry.cardId === TEST_CARDS.shivanDragon)).toBe(false);

    // A card that is on the list can still be changed.
    await setTestCard(request, list.id, TEST_CARDS.serraAngel, { quantityReg: 3 });
    expect(
      (await getTestList(request, list.id)).entries.find((entry: any) => entry.cardId === TEST_CARDS.serraAngel),
    ).toMatchObject({ quantityReg: 3 });
  });
});
