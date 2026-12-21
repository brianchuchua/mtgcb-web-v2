import type { APIRequestContext } from '@playwright/test';
import { getLocalTestJwt } from './auth';

// Helpers that set up and tear down lists for local test user 1337 through the real local API,
// so list tests start from a known state and leave nothing behind.
const API = 'http://local.mtgcb.com:5000';

// Every list a test makes starts with this, which is how the cleanup finds them.
export const TEST_LIST_PREFIX = 'E2E ';

// Real cards in the local database. All Revised Edition, non-foil only.
export const TEST_CARDS = {
  // Used by the add-to-list tests, which assert on every pill a Shivan Dragon shows. The list
  // page tests use Serra Angel instead so the files can run at the same time.
  shivanDragon: 1331,
  serraAngel: 1327,
  lightningBolt: 1244,
  counterspell: 1138,
  swordsToPlowshares: 1349,
  birdsOfParadise: 1109,
  solRing: 1336,
};

const headers = () => {
  const jwt = getLocalTestJwt();
  if (!jwt) throw new Error('E2E_TEST_JWT_1337 is required for list test helpers');
  return { Cookie: `MTGCB_AuthToken=${jwt}` };
};

export interface TestList {
  id: number;
  name: string;
  shareToken: string | null;
}

export async function createTestList(
  request: APIRequestContext,
  name: string,
  settings: Record<string, unknown> = {},
): Promise<TestList> {
  // A new wishlist reads the collection. Most of these tests tick cards off by hand, so a test
  // list counts ticks unless the test asks for something else.
  const type = (settings.type as string | undefined) ?? 'wishlist';
  const tracking = type === 'plain' ? {} : { tracking: 'ticks' };
  const response = await request.post(`${API}/lists`, {
    headers: headers(),
    data: { name: `${TEST_LIST_PREFIX}${name}`, type: 'wishlist', ...tracking, ...settings },
  });
  const body = await response.json();
  if (!body.success) throw new Error(`Could not create test list: ${JSON.stringify(body.error)}`);
  return body.data;
}

export async function addTestCard(
  request: APIRequestContext,
  listId: number,
  cardId: number,
  entry: Record<string, unknown> = { quantityReg: 1 },
): Promise<void> {
  const response = await request.post(`${API}/lists/${listId}/cards`, {
    headers: headers(),
    data: { cardId, ...entry },
  });
  const body = await response.json();
  if (!body.success) throw new Error(`Could not add test card: ${JSON.stringify(body.error)}`);
}

export async function setTestCard(
  request: APIRequestContext,
  listId: number,
  cardId: number,
  entry: Record<string, unknown>,
): Promise<void> {
  const response = await request.put(`${API}/lists/${listId}/cards/${cardId}`, { headers: headers(), data: entry });
  const body = await response.json();
  if (!body.success) throw new Error(`Could not set test card: ${JSON.stringify(body.error)}`);
}

export async function getTestList(request: APIRequestContext, listId: number, query = ''): Promise<any> {
  const response = await request.get(`${API}/lists/${listId}${query}`, { headers: headers() });
  return (await response.json()).data;
}

// Names and settings only: no totals, so the API reads no cards for it.
export async function getTestLists(request: APIRequestContext): Promise<any[]> {
  const response = await request.get(`${API}/lists?summary=false`, { headers: headers() });
  return (await response.json()).data ?? [];
}

// Removes every list this suite made, including ones a failed run left behind. Pass a marker to
// keep parallel test files from deleting each other's lists.
export async function deleteTestLists(request: APIRequestContext, marker = ''): Promise<void> {
  const lists = await getTestLists(request);
  for (const list of lists) {
    if (typeof list.name === 'string' && list.name.startsWith(`${TEST_LIST_PREFIX}${marker}`)) {
      await request.delete(`${API}/lists/${list.id}`, { headers: headers() });
    }
  }
}
