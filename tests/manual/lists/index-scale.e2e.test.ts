import { APIRequestContext, test } from '@playwright/test';
import { getLocalTestJwt } from '../../utils/auth';
import { createTestList, deleteTestLists } from '../../utils/lists';

// Times the API behind the lists page: every list with its totals (how the page was read until
// 2026-12-18), one page of 24, and the names alone (what the dropdowns ask for). Seeds 60
// lists of 200 cards and deletes them. The numbers are from a local database, so compare them
// with each other.
const MARKER = 'indexscale ';
const API = 'http://local.mtgcb.com:5000';
const LISTS = 60;
const CARDS = 200;

const headers = () => ({ Cookie: `MTGCB_AuthToken=${getLocalTestJwt()}` });

async function timed(request: APIRequestContext, url: string) {
  const runs: number[] = [];
  let count = 0;
  for (let run = 0; run < 5; run += 1) {
    const from = Date.now();
    const response = await request.get(`${API}${url}`, { headers: headers() });
    const body = await response.json();
    runs.push(Date.now() - from);
    count = Array.isArray(body.data) ? body.data.length : (body.data?.lists?.length ?? 0);
  }
  runs.sort((a, b) => a - b);
  return { url, lists: count, medianMs: runs[2], runs };
}

test.describe('User story: how fast is the lists page with many big lists', () => {
  test.beforeEach(async ({ request }) => {
    test.skip(!getLocalTestJwt(), 'E2E_TEST_JWT_1337 not set');
    await deleteTestLists(request, MARKER);
  });
  test.afterEach(async ({ request }) => {
    if (getLocalTestJwt()) await deleteTestLists(request, MARKER);
  });

  test('all lists with totals, one page, and names alone', async ({ request }) => {
    test.setTimeout(600000);
    const found = await request.post(`${API}/cards/search`, {
      data: { limit: 500, offset: 2000, select: ['id'], sortBy: 'releasedAt', sortDirection: 'asc' },
    });
    const ids = ((await found.json()).data?.cards ?? []).map((card: any) => Number(card.id));
    for (let index = 0; index < LISTS; index += 1) {
      const list = await createTestList(request, `${MARKER}${String(index).padStart(2, '0')}`, {
        tracking: index % 2 ? 'collection' : 'ticks',
        printingDefault: index % 3 ? 'exact' : 'any',
      });
      const start = (index * 5) % (ids.length - CARDS);
      await request.post(`${API}/lists/${list.id}/cards/mass`, {
        headers: headers(),
        data: { cardIds: ids.slice(start, start + CARDS), quantityReg: 1, quantityFoil: 0 },
      });
    }

    const results = [
      await timed(request, '/lists'),
      await timed(request, '/lists/page?limit=24'),
      await timed(request, '/lists/page?limit=100'),
      await timed(request, '/lists?summary=false'),
    ];
    console.log(JSON.stringify({ label: 'index-scale', seeded: { lists: LISTS, cardsEach: CARDS }, results }));
  });
});
