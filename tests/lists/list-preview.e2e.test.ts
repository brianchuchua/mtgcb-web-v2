import { expect, test } from '@playwright/test';
import { getLocalTestJwt } from '../utils/auth';
import { TEST_CARDS, addTestCard, createTestList, deleteTestLists, getTestList } from '../utils/lists';

// The link preview of a list: the tags on the page and the picture at /api/og/list. Read without
// a login, as a preview crawler reads them. Runs against the real local API as user 1337's lists.
const MARKER = 'preview ';
const PNG = [0x89, 0x50, 0x4e, 0x47];

const meta = (html: string, key: string): string | null => {
  const tag = new RegExp(`<meta (?:name|property)="${key}" content="([^"]*)"`).exec(html);
  return tag ? tag[1].replace(/&amp;/g, '&').replace(/&#x27;/g, "'") : null;
};

// A production build writes a picture's address as https, which the local site does not serve.
// This is the same path, fetched from the site under test.
const samePath = (address: string): string => {
  const url = new URL(address);
  return `${url.pathname}${url.search}`;
};

test.describe('The link preview of a list', () => {
  test.describe.configure({ mode: 'serial' });
  test.beforeEach(() => {
    test.skip(!getLocalTestJwt(), 'E2E_TEST_JWT_1337 not set');
  });
  test.afterAll(async ({ request }) => {
    if (getLocalTestJwt()) await deleteTestLists(request, MARKER);
  });

  test('a shared list has its name, owner, count and picture in its tags', async ({ request }) => {
    const list = await createTestList(request, `${MARKER}Shared`, { visibility: 'link' });
    await addTestCard(request, list.id, TEST_CARDS.serraAngel, { quantityReg: 2 });
    await addTestCard(request, list.id, TEST_CARDS.counterspell, { quantityReg: 1 });

    const html = await (await request.get(`/lists/shared/${list.shareToken}`, { headers: { Cookie: '' } })).text();
    expect(html).toContain(`<title>E2E ${MARKER}Shared - Manath&#x27;s Wishlist - MTG Collection Builder</title>`);
    expect(meta(html, 'description')).toBe("Manath's wishlist on MTG Collection Builder. 3 cards still wanted.");
    expect(meta(html, 'og:title')).toBe(`E2E ${MARKER}Shared - Manath's Wishlist - MTG Collection Builder`);
    expect(meta(html, 'twitter:card')).toBe('summary_large_image');
    expect(meta(html, 'robots')).toBe('noindex, nofollow');

    const image = meta(html, 'og:image');
    expect(image).toContain(`/api/og/list?token=${list.shareToken}`);
    expect(meta(html, 'twitter:image')).toBe(image);
    // A production build writes the picture's address as https, which the local site does not
    // serve. Fetch the same path from the site under test.
    const picture = await request.get(samePath(image as string));
    expect(picture.status()).toBe(200);
    expect(picture.headers()['content-type']).toBe('image/png');
    expect(picture.headers()['cache-control']).toContain('s-maxage=86400');
    expect([...(await picture.body()).subarray(0, 4)]).toEqual(PNG);
  });

  test('a shared list is previewed by its link, and its token is the only way in', async ({ request }) => {
    const list = await createTestList(request, `${MARKER}Gift`, { visibility: 'link', isGift: true });
    await addTestCard(request, list.id, TEST_CARDS.serraAngel, { quantityReg: 1 });
    const token = (await getTestList(request, list.id)).shareToken as string;

    const html = await (await request.get(`/lists/shared/${token}`, { headers: { Cookie: '' } })).text();
    expect(html).toContain(`<title>E2E ${MARKER}Gift - Manath&#x27;s Gift list - MTG Collection Builder</title>`);
    expect(meta(html, 'description')).toBe(
      "Manath's gift list on MTG Collection Builder. 1 card still wanted.",
    );
    expect(meta(html, 'og:image')).toContain(`/api/og/list?token=${token}`);
    expect((await request.get(samePath(meta(html, 'og:image') as string))).status()).toBe(200);

    // By its id nothing about it is said: that page is the owner's, and its tags are the same for every list.
    const byId = await (await request.get(`/lists/${list.id}`, { headers: { Cookie: '' } })).text();
    expect(byId).not.toContain(`${MARKER}Gift`);
    expect(byId).toContain('<title>Lists - MTG Collection Builder</title>');
    expect(byId).not.toContain('/api/og/list');
    expect(meta(byId, 'robots')).toBe('noindex, nofollow');
  });

  test('a private list says nothing, logged in or not, and still answers with a picture', async ({ request }) => {
    const list = await createTestList(request, `${MARKER}Secret plans`, { visibility: 'private' });
    await addTestCard(request, list.id, TEST_CARDS.serraAngel, { quantityReg: 1 });

    for (const cookie of ['', `MTGCB_AuthToken=${getLocalTestJwt()}`]) {
      const html = await (await request.get(`/lists/${list.id}`, { headers: { Cookie: cookie } })).text();
      expect(html).not.toContain('Secret plans');
      expect(html).not.toContain('/api/og/list');
    }
    // Its old link, once it is private again, gets the "Private List" picture.
    const shared = await request.put(`http://local.mtgcb.com:5000/lists/${list.id}`, {
      headers: { Cookie: `MTGCB_AuthToken=${getLocalTestJwt()}` },
      data: { visibility: 'link' },
    });
    const token = (await shared.json()).data.shareToken as string;
    await request.put(`http://local.mtgcb.com:5000/lists/${list.id}`, {
      headers: { Cookie: `MTGCB_AuthToken=${getLocalTestJwt()}` },
      data: { visibility: 'private' },
    });
    const html = await (await request.get(`/lists/shared/${token}`, { headers: { Cookie: '' } })).text();
    expect(html).not.toContain('Secret plans');
    const picture = await request.get(`/api/og/list?token=${token}`);
    expect(picture.status()).toBe(200);
    expect(picture.headers()['content-type']).toBe('image/png');
  });

  test('the picture refuses anything that is not a share token, a list id included', async ({ request }) => {
    for (const query of ['', '?listId=abc', '?listId=12', '?token=abc', `?token=${'g'.repeat(64)}`, '?token=..%2F..%2Fusers']) {
      expect((await request.get(`/api/og/list${query}`)).status(), query).toBe(400);
    }
    // A token that is well formed but names nothing gets the private picture, not an error.
    const unknown = await request.get(`/api/og/list?token=${'0'.repeat(64)}`);
    expect(unknown.status()).toBe(200);
    expect(unknown.headers()['content-type']).toBe('image/png');
  });
});
