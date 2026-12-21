/**
 * @jest-environment node
 *
 * The gift-mark proxy is the only way a visitor without an account can write to the API. It has
 * to add the private key, pass the reCAPTCHA token on, refuse anything that is not exactly a
 * share token and a card id (both end up in the API path), and survive a Cloudflare challenge
 * page the same way the auth proxies do.
 */
import { NextRequest } from 'next/server';
import { POST } from '../gift-mark/route';

jest.mock('@sentry/nextjs', () => ({
  captureMessage: jest.fn(),
  captureException: jest.fn(),
}));

const TOKEN = 'a1b2c3d4'.repeat(8);
const MARKER = { markerId: '0f'.repeat(16), markerSecret: 'e1'.repeat(32) };
const valid = { shareToken: TOKEN, cardId: 1153, deltaReg: 1, recaptchaToken: 'recaptcha-token', ...MARKER };

const request = (body: unknown) =>
  new NextRequest('http://localhost:3000/api/lists/gift-mark', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: typeof body === 'string' ? body : JSON.stringify(body),
  });

const jsonResponse = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json; charset=utf-8' } });

describe('POST /api/lists/gift-mark', () => {
  const originalFetch = global.fetch;
  const originalEnv = { ...process.env };
  let fetchMock: jest.Mock;

  beforeEach(() => {
    process.env.MTGCB_API_PRIVATE_KEY = 'server-private-key';
    process.env.MTGCB_API_SERVER_URL = 'http://api.internal';
    fetchMock = jest.fn().mockResolvedValue(
      jsonResponse(200, {
        success: true,
        data: { cardId: 1153, quantityReg: 2, quantityFoil: 0, boughtReg: 1, boughtFoil: 0 },
        error: null,
      }),
    );
    global.fetch = fetchMock as unknown as typeof fetch;
  });

  afterEach(() => {
    global.fetch = originalFetch;
    process.env = { ...originalEnv };
  });

  it('forwards the mark to the API with the private key and the reCAPTCHA token', async () => {
    const response = await POST(request(valid));

    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ success: true, data: { boughtReg: 1 } });

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe(`http://api.internal/lists/shared/${TOKEN}/cards/1153/bought`);
    expect(init.method).toBe('POST');
    expect(JSON.parse(init.body)).toEqual({
      deltaReg: 1,
      deltaFoil: 0,
      ...MARKER,
      privateKey: 'server-private-key',
      recaptchaToken: 'recaptcha-token',
    });
  });

  it('sends a foil mark and an undo', async () => {
    await POST(request({ ...valid, deltaReg: undefined, deltaFoil: -2 }));
    expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toMatchObject({ deltaReg: 0, deltaFoil: -2 });
  });

  it('never sends the private key back to the browser', async () => {
    const response = await POST(request(valid));
    expect(JSON.stringify(await response.json())).not.toContain('server-private-key');
  });

  it('ignores a private key supplied by the browser', async () => {
    await POST(request({ ...valid, privateKey: 'attacker-key' }));
    expect(JSON.parse(fetchMock.mock.calls[0][1].body).privateKey).toBe('server-private-key');
  });

  it.each([
    ['a missing share token', { ...valid, shareToken: undefined }],
    ['a short share token', { ...valid, shareToken: 'abc123' }],
    ['a share token with a path in it', { ...valid, shareToken: `${'a'.repeat(60)}/../x` }],
    ['an upper-case share token', { ...valid, shareToken: TOKEN.toUpperCase() }],
    ['a share token that is not a string', { ...valid, shareToken: 12345 }],
    ['a share token with a query string', { ...valid, shareToken: `${'a'.repeat(63)}?` }],
    ['a card id of zero', { ...valid, cardId: 0 }],
    ['a card id that is a string', { ...valid, cardId: '1153' }],
    ['a card id with a path in it', { ...valid, cardId: '1/bought/../../admin' }],
    ['a fractional card id', { ...valid, cardId: 1.5 }],
    ['a card id past the integer limit', { ...valid, cardId: 2147483648 }],
    ['no quantity at all', { ...valid, deltaReg: 0, deltaFoil: 0 }],
    ['a quantity over the limit', { ...valid, deltaReg: 10000 }],
    ['a quantity under the limit', { ...valid, deltaFoil: -10000 }],
    ['an overflowing quantity', { ...valid, deltaReg: 1e49 }],
    ['a fractional quantity', { ...valid, deltaReg: 0.5 }],
    ['a quantity that is a string', { ...valid, deltaReg: '1' }],
    ['a missing marker id', { ...valid, markerId: undefined }],
    ['a missing marker secret', { ...valid, markerSecret: undefined }],
    ['a short marker id', { ...valid, markerId: 'a'.repeat(31) }],
    ['an upper-case marker id', { ...valid, markerId: 'A'.repeat(32) }],
    ['a marker id that is not a string', { ...valid, markerId: 12345 }],
    ['a marker id that is not hex', { ...valid, markerId: `${'a'.repeat(31)}'` }],
    ['a short marker secret', { ...valid, markerSecret: 'b'.repeat(63) }],
    ['a marker secret that is an object', { ...valid, markerSecret: { $ne: '' } }],
    ['a missing reCAPTCHA token', { ...valid, recaptchaToken: undefined }],
    ['an empty reCAPTCHA token', { ...valid, recaptchaToken: '' }],
    ['an oversized reCAPTCHA token', { ...valid, recaptchaToken: 'x'.repeat(5001) }],
  ])('refuses %s without calling the API', async (_label, body) => {
    const response = await POST(request(body));

    expect(response.status).toBe(400);
    expect((await response.json()).error.code).toBe('BAD_REQUEST');
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('refuses a body that is not JSON', async () => {
    const response = await POST(request('{not json'));
    expect(response.status).toBe(400);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('refuses a JSON body that is not an object', async () => {
    const response = await POST(request('null'));
    expect(response.status).toBe(400);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it.each([
    [400, 'Cards on this list cannot be marked as bought'],
    [401, 'Automated access suspected'],
    [404, 'List not found'],
  ])('passes on the API’s %i with its message', async (status, message) => {
    fetchMock.mockResolvedValue(jsonResponse(status, { success: false, data: null, error: { message, code: 'X' } }));

    const response = await POST(request(valid));

    expect(response.status).toBe(status);
    expect(await response.json()).toEqual({ success: false, error: { message, code: 'X' } });
  });

  it('answers 502 with a readable error when Cloudflare serves a challenge page instead of JSON', async () => {
    fetchMock.mockResolvedValue(
      new Response('<!DOCTYPE html><html><head><title>Just a moment...</title></head></html>', {
        status: 403,
        headers: { 'content-type': 'text/html; charset=UTF-8', 'cf-mitigated': 'challenge' },
      }),
    );

    const response = await POST(request(valid));

    expect(response.status).toBe(502);
    expect((await response.json()).error.code).toBe('UPSTREAM_UNAVAILABLE');
  });

  it('answers 502 when the API cannot be reached', async () => {
    fetchMock.mockRejectedValue(new TypeError('fetch failed'));

    const response = await POST(request(valid));

    expect(response.status).toBe(502);
    expect((await response.json()).success).toBe(false);
  });
});
