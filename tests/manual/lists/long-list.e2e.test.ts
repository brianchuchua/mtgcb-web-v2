import { APIRequestContext, test } from '@playwright/test';
import path from 'path';
import { authenticateAsLocalTestUser, getLocalTestJwt } from '../../utils/auth';
import { createTestList, deleteTestLists } from '../../utils/lists';

// Pictures of a long list, which draws only the rows near the screen: each kind of table on a
// desktop and on a phone, at the top and after scrolling. Seeds its own lists and deletes them.
const MARKER = 'longshots ';
const API = 'http://local.mtgcb.com:5000';
const SHOTS_DIR = path.join(process.cwd(), 'test-results', 'manual-screenshots', 'long');
const shot = (name: string) => path.join(SHOTS_DIR, `${name}.png`);

async function seed(request: APIRequestContext, name: string, settings: Record<string, unknown>) {
  const list = await createTestList(request, `${MARKER}${name}`, settings);
  const found = await request.post(`${API}/cards/search`, {
    data: { limit: 500, offset: 2000, select: ['id'], sortBy: 'releasedAt', sortDirection: 'asc' },
  });
  const ids = ((await found.json()).data?.cards ?? []).map((card: any) => Number(card.id)).slice(0, 160);
  await request.post(`${API}/lists/${list.id}/cards/mass`, {
    headers: { Cookie: `MTGCB_AuthToken=${getLocalTestJwt()}` },
    data: { cardIds: ids, quantityReg: 1, quantityFoil: 0 },
  });
  return list;
}

test.describe('User story: a long list looks like a short one', () => {
  test.beforeEach(async ({ context, request }) => {
    test.skip(!getLocalTestJwt(), 'E2E_TEST_JWT_1337 not set');
    await authenticateAsLocalTestUser(context);
    await deleteTestLists(request, MARKER);
  });
  test.afterEach(async ({ request }) => {
    if (getLocalTestJwt()) await deleteTestLists(request, MARKER);
  });

  test('each kind of table, desktop and phone', async ({ page, request, browser }) => {
    test.setTimeout(240000);
    const lists = {
      byhand: await seed(request, 'By hand', { tracking: 'ticks' }),
      reads: await seed(request, 'Reads', { tracking: 'collection' }),
      trade: await seed(request, 'Trade', { type: 'trade' }),
      gift: await seed(request, 'Gift', { visibility: 'link', isGift: true, sharePrices: true }),
    };
    const errors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') errors.push(msg.text().slice(0, 200));
    });
    for (const [size, viewport] of [
      ['desktop', { width: 1280, height: 900 }],
      ['phone', { width: 390, height: 844 }],
    ] as const) {
      await page.setViewportSize(viewport);
      for (const [name, list] of Object.entries(lists)) {
        await page.goto(`/lists/${list.id}`);
        await page.getByTestId('list-entry-row').nth(5).waitFor();
        await page.waitForLoadState('networkidle');
        await page.screenshot({ path: shot(`${size}-${name}-top`) });
        await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight / 2));
        await page.waitForTimeout(700);
        await page.screenshot({ path: shot(`${size}-${name}-middle`) });
        const state = await page.evaluate(() => ({
          rows: document.querySelectorAll('[data-testid="list-entry-row"]').length,
          nodes: document.querySelectorAll('*').length,
          sideways: document.documentElement.scrollWidth > window.innerWidth,
        }));
        console.log(JSON.stringify({ label: 'long', size, name, ...state }));
      }
      await page.goto(`/lists/${lists.byhand.id}`);
      await page.getByTestId('list-entry-row').nth(5).waitFor();
      await page.getByTestId('list-select-toggle').click();
      await page.getByTestId('list-select-all').click();
      await page.waitForTimeout(400);
      await page.screenshot({ path: shot(`${size}-select`) });
      await page.getByTestId('list-select-toggle').click();
    }
    const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
    const visitor = await context.newPage();
    await visitor.goto(`http://local.mtgcb.com:3000/lists/shared/${lists.gift.shareToken}`);
    await visitor.getByTestId('list-entry-row').nth(5).waitFor();
    await visitor.waitForLoadState('networkidle');
    await visitor.screenshot({ path: shot('desktop-visitor-gift') });
    await visitor.setViewportSize({ width: 390, height: 844 });
    await visitor.waitForTimeout(800);
    await visitor.evaluate(() => window.scrollTo(0, 3000));
    await visitor.waitForTimeout(700);
    await visitor.screenshot({ path: shot('phone-visitor-gift-middle') });
    await context.close();
    console.log(JSON.stringify({ label: 'long-errors', errors }));
  });
});
