import { test } from '@playwright/test';
import path from 'path';
import { authenticateAsLocalTestUser, getLocalTestJwt } from '../../utils/auth';

// Times the list page on big lists. The lists are local only, seeded by hand on 2026-12-13
// (names start "E2E Scale"); set SCALE_LISTS="name:id,name:id" to point at others.
const SHOTS_DIR = path.join(process.cwd(), 'test-results', 'manual-screenshots');
const shot = (name: string) => path.join(SHOTS_DIR, `${name}.png`);
const LISTS = (process.env.SCALE_LISTS ?? 'exact2000:21190,exact5000:21191,any5000:21192,ticks5000:21193')
  .split(',')
  .map((pair) => pair.split(':'));

test.describe('User story: I open a very large list', () => {
  test.beforeEach(async ({ context }) => {
    test.skip(!getLocalTestJwt(), 'E2E_TEST_JWT_1337 not set');
    await authenticateAsLocalTestUser(context);
  });

  for (const [name, id] of LISTS) {
    test(`table and grid: ${name}`, async ({ page }) => {
      test.setTimeout(300000);
      const started = Date.now();
      await page.goto(`/lists/${id}`);
      await page.getByTestId('list-entry-row').first().waitFor({ timeout: 240000 });
      const firstRow = Date.now() - started;
      await page.waitForTimeout(1500);
      const dom = await page.evaluate(() => ({
        rows: document.querySelectorAll('[data-testid="list-entry-row"]').length,
        nodes: document.querySelectorAll('*').length,
        height: document.documentElement.scrollHeight,
      }));
      await page.screenshot({ path: shot(`scale-${name}-table`) });

      // How long a click takes to show something.
      const timed = async (act: () => Promise<void>, until: () => Promise<void>) => {
        const from = Date.now();
        await act();
        await until();
        return Date.now() - from;
      };
      const row = page.getByTestId('list-entry-row').first();
      const openPanel = await timed(
        () => row.getByTestId('list-entry-quantity').click(),
        () => page.getByTestId('list-quantity-popover').waitFor(),
      );
      await page.keyboard.press('Escape');
      await page.getByTestId('list-quantity-popover').waitFor({ state: 'detached' });
      const find = page.getByTestId('list-find');
      const typeFind = await timed(
        () => find.fill('dragon'),
        () =>
          page.waitForFunction(
            () => [...document.querySelectorAll('[data-testid="list-entry-row"]')].every((r) => /dragon/i.test(r.textContent ?? '')),
            undefined,
            { timeout: 120000 },
          ).then(() => undefined),
      );
      const found = await page.getByTestId('list-entry-row').count();
      const clearFind = await timed(
        () => find.fill(''),
        () => page.waitForFunction((n) => document.querySelectorAll('[data-testid="list-entry-row"]').length > n, found, { timeout: 120000 }).then(() => undefined),
      );
      const sort = await timed(
        async () => {
          await page.getByTestId('list-sort').click();
          await page.getByTestId('list-sort-price').click();
        },
        () => page.waitForLoadState('networkidle'),
      );
      const scroll = await page.evaluate(async () => {
        const frames: number[] = [];
        let last = performance.now();
        const total = document.documentElement.scrollHeight;
        for (let y = 0; y < Math.min(total, 40000); y += 800) {
          window.scrollTo(0, y);
          await new Promise((resolve) => requestAnimationFrame(() => resolve(null)));
          const now = performance.now();
          frames.push(now - last);
          last = now;
        }
        frames.sort((a, b) => b - a);
        return { worstFrameMs: Math.round(frames[0]), medianFrameMs: Math.round(frames[Math.floor(frames.length / 2)]) };
      });
      await page.evaluate(() => window.scrollTo(0, 0));

      const toGrid = await timed(
        () => page.getByTestId('list-view-grid').click(),
        () => page.getByTestId('list-entry-tile').first().waitFor({ timeout: 120000 }),
      );
      const tiles = await page.getByTestId('list-entry-tile').count();
      await page.screenshot({ path: shot(`scale-${name}-grid`) });
      await page.getByTestId('list-view-table').click();
      await page.getByTestId('list-sort').click();
      await page.getByTestId('list-sort-name').click();

      console.log(
        JSON.stringify({ label: 'scale', name, firstRowMs: firstRow, ...dom, openPanelMs: openPanel, typeFindMs: typeFind, found, clearFindMs: clearFind, sortMs: sort, ...scroll, toGridMs: toGrid, tiles }),
      );
    });
  }
});
