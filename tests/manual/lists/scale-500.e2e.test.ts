import { APIRequestContext, test } from '@playwright/test';
import { authenticateAsLocalTestUser, getLocalTestJwt } from '../../utils/auth';
import { createTestList, deleteTestLists } from '../../utils/lists';

// Times the owner's table in the browser at the 500-card limit against a 50-card list, for the
// talk about speed. Seeds its own lists and deletes them. Against `pnpm dev` the numbers are
// slower than a production build, so compare the two sizes, not the absolute times.
const MARKER = 'scale500 ';
const API = 'http://local.mtgcb.com:5000';

async function seed(request: APIRequestContext, name: string, count: number) {
  const list = await createTestList(request, `${MARKER}${name}`, { tracking: 'ticks' });
  const found = await request.post(`${API}/cards/search`, {
    data: { limit: 500, offset: 2000, select: ['id', 'canBeNonFoil'], sortBy: 'releasedAt', sortDirection: 'asc' },
  });
  const ids = ((await found.json()).data?.cards ?? []).map((card: any) => Number(card.id)).slice(0, count);
  const added = await request.post(`${API}/lists/${list.id}/cards/mass`, {
    headers: { Cookie: `MTGCB_AuthToken=${getLocalTestJwt()}` },
    data: { cardIds: ids, quantityReg: 1, quantityFoil: 0 },
  });
  const result = (await added.json()).data;
  return { list, added: result?.added ?? 0 };
}

test.describe('User story: how fast is a full list in the browser', () => {
  test.beforeEach(async ({ context, request }) => {
    test.skip(!getLocalTestJwt(), 'E2E_TEST_JWT_1337 not set');
    await authenticateAsLocalTestUser(context);
    await deleteTestLists(request, MARKER);
  });
  test.afterEach(async ({ request }) => {
    if (getLocalTestJwt()) await deleteTestLists(request, MARKER);
  });

  for (const count of [50, 500]) {
    test(`a list of ${count}`, async ({ page, request }) => {
      test.setTimeout(300000);
      const { list, added } = await seed(request, `n${count}`, count);
      const timed = async (act: () => Promise<unknown>, until: () => Promise<unknown>) => {
        const from = Date.now();
        await act();
        await until();
        return Date.now() - from;
      };
      // Second load, so the dev server's compile is not in the number.
      await page.goto(`/lists/${list.id}`);
      await page.getByTestId('list-entry-row').first().waitFor({ timeout: 120000 });
      const load = await timed(
        () => page.reload(),
        () => page.getByTestId('list-entry-row').first().waitFor({ timeout: 120000 }),
      );
      await page.waitForLoadState('networkidle');
      const dom = await page.evaluate(() => ({
        rows: document.querySelectorAll('[data-testid="list-entry-row"]').length,
        nodes: document.querySelectorAll('*').length,
        pageHeight: document.documentElement.scrollHeight,
      }));
      // Walk the whole list: do the columns or the page's height move as rows come and go?
      const seen = new Set<string>();
      const heights = new Set<number>();
      let blank = 0;
      for (let y = 0; y < dom.pageHeight; y += 900) {
        await page.evaluate((to) => window.scrollTo(0, to), y);
        await page.waitForTimeout(60);
        const at = await page.evaluate(() => {
          const boxes = [...document.querySelectorAll('[data-testid="list-entry-table"] [data-testid="list-entry-row"]')].map((el) => el.getBoundingClientRect());
          const tableBox = document.querySelector('[data-testid="list-entry-table"]')!.getBoundingClientRect();
          const from = Math.max(0, tableBox.top + 60);
          const to = Math.min(window.innerHeight, tableBox.bottom - 4);
          return {
            widths: [...document.querySelectorAll('[data-testid="list-entry-table"] thead th')].map((cell) => Math.round(cell.getBoundingClientRect().width)).join(','),
            height: document.documentElement.scrollHeight,
            covered: to <= from || (boxes.length > 0 && Math.min(...boxes.map((b) => b.top)) <= from && Math.max(...boxes.map((b) => b.bottom)) >= to),
          };
        });
        seen.add(at.widths);
        heights.add(at.height);
        if (!at.covered) blank += 1;
      }
      await page.evaluate(() => window.scrollTo(0, 0));
      await page.waitForTimeout(300);
      const walk = { columnLayouts: seen.size, pageHeights: [...heights].length, minHeight: Math.min(...heights), maxHeight: Math.max(...heights), blankStops: blank };
      const reads: number[] = [];
      page.on('requestfinished', (req) => {
        if (req.url().includes(`/lists/${list.id}`) && req.method() === 'GET') reads.push(Date.now());
      });
      const first = page.getByTestId('list-entry-row').first();
      const cardId = await first.getAttribute('data-card-id');
      const tick = await timed(
        () => first.getByTestId('list-entry-tick').click(),
        () => page.locator(`[data-testid="list-entry-table-done"] [data-card-id="${cardId}"]`).waitFor({ timeout: 60000 }),
      );
      const readsForTick = reads.length;
      const row = page.getByTestId('list-entry-row').first();
      const panel = await timed(
        () => row.getByTestId('list-entry-quantity').click(),
        () => page.getByTestId('list-quantity-popover').waitFor(),
      );
      await page.keyboard.press('Escape');
      await page.getByTestId('list-quantity-popover').waitFor({ state: 'detached' });
      const select = await timed(
        () => page.getByTestId('list-select-toggle').click(),
        () => page.getByTestId('list-select-bar').waitFor(),
      );
      await page.getByTestId('list-select-toggle').click();
      const find = await timed(
        () => page.getByTestId('list-find').fill('zzzz'),
        () => page.getByTestId('list-find-empty').waitFor({ timeout: 60000 }),
      );
      const longTasks = await page.evaluate(
        () =>
          new Promise<number>((resolve) => {
            let total = 0;
            const observer = new PerformanceObserver((entries) => entries.getEntries().forEach((entry) => (total += entry.duration)));
            observer.observe({ type: 'longtask', buffered: true });
            setTimeout(() => resolve(Math.round(total)), 300);
          }),
      );
      console.log(
        JSON.stringify({ label: 'scale500', count, added, ...walk, reloadToFirstRowMs: load, ...dom, tickMs: tick, readsForTick, panelMs: panel, selectModeMs: select, findMs: find, longTaskMsTotal: longTasks }),
      );
    });
  }
});
