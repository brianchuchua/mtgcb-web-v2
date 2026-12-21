import { Browser, test } from '@playwright/test';
import path from 'path';
import { getLocalTestJwt, resetCollectionEntry } from '../../utils/auth';
import { addTestCard, createTestList, deleteTestLists, getTestList, setTestCard } from '../../utils/lists';

// What happens to gift marks on a card wanted more than once when the numbers around them move:
// the gift arrives and is added to the collection, or the owner lowers how many are wanted.
// Changes user 1337's count of card 1160 and puts it back to none.
const WEB = 'http://local.mtgcb.com:3000';
const API = 'http://local.mtgcb.com:5000';
const SHOTS_DIR = path.join(process.cwd(), 'test-results', 'manual-screenshots');
const MARKER = 'giftqty ';
const CARD = 1160;
const RECAPTCHA_STUB = `
  window.grecaptcha = { ready: (cb) => cb(), execute: () => Promise.resolve('e2e-recaptcha-token'), render: () => 0 };
  window.___grecaptcha_cfg = { clients: {} };
`;

const visitor = async (browser: Browser) => {
  const context = await browser.newContext({ viewport: { width: 1280, height: 700 } });
  await context.route(/google\.com\/recaptcha|gstatic\.com\/recaptcha/, (route) =>
    route.fulfill({ status: 200, contentType: 'application/javascript', body: RECAPTCHA_STUB }),
  );
  return { context, page: await context.newPage() };
};

test.describe('User story: gift marks on a card wanted more than once', () => {
  test.describe.configure({ mode: 'serial' });
  test.beforeEach(() => {
    test.skip(!getLocalTestJwt(), 'E2E_TEST_JWT_1337 not set');
  });
  test.afterAll(async ({ request }) => {
    if (!getLocalTestJwt()) return;
    await resetCollectionEntry(request, CARD, { quantityReg: 0 });
    await deleteTestLists(request, MARKER);
  });

  test('one of three is bought, then it arrives; then the owner wants fewer', async ({ request, browser }) => {
    await resetCollectionEntry(request, CARD, { quantityReg: 0 });
    const list = await createTestList(request, `${MARKER}Arrives`, { isGift: true, tracking: 'collection' });
    await addTestCard(request, list.id, CARD, { quantityReg: 3 });
    const token = (await getTestList(request, list.id)).shareToken;

    const { context, page } = await visitor(browser);
    const see = async (label: string) => {
      await page.goto(`${WEB}/lists/shared/${token}`);
      await page.locator(`[data-card-id="${CARD}"]`).first().waitFor({ timeout: 20000 });
      await page.screenshot({ path: path.join(SHOTS_DIR, `gift-qty-${label}.png`) });
      const shared = (await (await request.get(`${API}/lists/shared/${token}`)).json()).data;
      const owner = await getTestList(request, list.id, '?revealBought=true');
      console.log(
        JSON.stringify({
          label: `gift-qty ${label}`,
          visitor: { entry: (({ quantityReg, haveReg, boughtReg }) => ({ quantityReg, haveReg, boughtReg }))(shared.entries[0]), summary: shared.summary },
          ownerBought: owner.summary.boughtQuantity,
          rowText: (await page.locator(`[data-card-id="${CARD}"]`).first().innerText()).replace(/\s+/g, ' '),
        }),
      );
    };

    await page.goto(`${WEB}/lists/shared/${token}`);
    await page.locator(`[data-card-id="${CARD}"]`).getByTestId('list-entry-mark-bought').click();
    await page.getByTestId('mark-bought-save').click();
    await page.getByTestId('mark-bought-dialog').waitFor({ state: 'detached' });
    await see('01-one-of-three-bought');

    // The gift arrives and the owner adds it to their collection.
    await resetCollectionEntry(request, CARD, { quantityReg: 1 });
    await see('02-gift-arrived');

    // A second arrives.
    await resetCollectionEntry(request, CARD, { quantityReg: 2 });
    await see('03-second-arrived');

    // Back to none owned; the owner now wants only one, then three again.
    await resetCollectionEntry(request, CARD, { quantityReg: 0 });
    await setTestCard(request, list.id, CARD, { quantityReg: 1 });
    await see('04-wants-one');
    await setTestCard(request, list.id, CARD, { quantityReg: 3 });
    await see('05-wants-three-again');
    await context.close();
  });
});
