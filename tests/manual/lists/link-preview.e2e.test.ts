import { test } from '@playwright/test';
import fs from 'fs';
import path from 'path';
import { getLocalTestJwt } from '../../utils/auth';
import { TEST_CARDS, addTestCard, createTestList, deleteTestLists, getTestList } from '../../utils/lists';

// Saves the link preview picture of each kind of list, to be looked at.
const SHOTS_DIR = path.join(process.cwd(), 'test-results', 'manual-screenshots');
const MARKER = 'linkpreview ';

test.describe('User story: a list link pasted into a chat shows a preview', () => {
  test.describe.configure({ mode: 'serial' });
  test.beforeEach(() => {
    test.skip(!getLocalTestJwt(), 'E2E_TEST_JWT_1337 not set');
  });
  test.afterAll(async ({ request }) => {
    if (getLocalTestJwt()) await deleteTestLists(request, MARKER);
  });

  test('a picture for each kind of list', async ({ request }) => {
    fs.mkdirSync(SHOTS_DIR, { recursive: true });
    const cards = Object.values(TEST_CARDS);
    const kinds = [
      { name: 'wishlist', settings: { visibility: 'link', sharePrices: true }, count: cards.length },
      { name: 'gift', settings: { visibility: 'link', isGift: true }, count: 3 },
      { name: 'trade', settings: { type: 'trade', visibility: 'link' }, count: 2 },
      { name: 'plain', settings: { type: 'plain', visibility: 'link' }, count: 1 },
      { name: 'empty', settings: { visibility: 'link' }, count: 0 },
      { name: 'private', settings: { visibility: 'private' }, count: 1 },
    ];
    for (const kind of kinds) {
      const list = await createTestList(request, `${MARKER}${kind.name}`, kind.settings as never);
      for (const cardId of cards.slice(0, kind.count)) await addTestCard(request, list.id, cardId, { quantityReg: 1 });
      const token = (await getTestList(request, list.id)).shareToken;
      // A private list has no link. A well formed token that names nothing draws the same picture.
      const query = `token=${token ?? '0'.repeat(64)}`;
      const picture = await request.get(`/api/og/list?${query}`);
      fs.writeFileSync(path.join(SHOTS_DIR, `list-preview-${kind.name}.png`), await picture.body());
      console.log(JSON.stringify({ label: 'list-preview', kind: kind.name, status: picture.status(), bytes: (await picture.body()).length }));
    }
  });
});
