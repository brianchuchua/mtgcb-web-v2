import { NextRequest, NextResponse } from 'next/server';
import { proxyPostToMtgcbApi } from '@/utils/server/mtgcbApiServer';
import { LIST_QUANTITY_MAX } from '@/utils/validationLimits';

// A visitor marks a gift list card as bought. No account is involved, so the browser cannot call
// the API directly: this route adds the private key, and the API checks the reCAPTCHA token.
const SHARE_TOKEN_PATTERN = /^[0-9a-f]{64}$/;
// Who is marking: made up by the visitor's browser, checked by the API on an undo.
const MARKER_ID_PATTERN = /^[0-9a-f]{32}$/;
const MARKER_SECRET_PATTERN = /^[0-9a-f]{64}$/;
const MAX_CARD_ID = 2147483647;
const MAX_RECAPTCHA_TOKEN_LENGTH = 5000;

interface GiftMarkBody {
  shareToken?: unknown;
  cardId?: unknown;
  deltaReg?: unknown;
  deltaFoil?: unknown;
  markerId?: unknown;
  markerSecret?: unknown;
  recaptchaToken?: unknown;
}

export async function POST(request: NextRequest) {
  let body: GiftMarkBody;
  try {
    body = await request.json();
  } catch {
    return badRequest('Invalid request body');
  }

  const { shareToken, cardId, recaptchaToken, markerId, markerSecret } = body ?? {};
  const deltaReg = body?.deltaReg ?? 0;
  const deltaFoil = body?.deltaFoil ?? 0;

  // The token and card id become part of the API path, so nothing but their exact shape gets through.
  if (typeof shareToken !== 'string' || !SHARE_TOKEN_PATTERN.test(shareToken)) {
    return badRequest('Invalid list link');
  }
  if (!isIntegerBetween(cardId, 1, MAX_CARD_ID)) {
    return badRequest('Invalid card');
  }
  if (!isDelta(deltaReg) || !isDelta(deltaFoil) || (deltaReg === 0 && deltaFoil === 0)) {
    return badRequest('Invalid quantity');
  }
  if (
    typeof markerId !== 'string' ||
    !MARKER_ID_PATTERN.test(markerId) ||
    typeof markerSecret !== 'string' ||
    !MARKER_SECRET_PATTERN.test(markerSecret)
  ) {
    return badRequest('Invalid marker');
  }
  if (typeof recaptchaToken !== 'string' || !recaptchaToken || recaptchaToken.length > MAX_RECAPTCHA_TOKEN_LENGTH) {
    return badRequest('ReCAPTCHA is required');
  }

  return proxyPostToMtgcbApi(`/lists/shared/${shareToken}/cards/${cardId}/bought`, {
    deltaReg,
    deltaFoil,
    markerId,
    markerSecret,
    privateKey: process.env.MTGCB_API_PRIVATE_KEY,
    recaptchaToken,
  });
}

const isIntegerBetween = (value: unknown, min: number, max: number): value is number =>
  typeof value === 'number' && Number.isInteger(value) && value >= min && value <= max;

const isDelta = (value: unknown): value is number => isIntegerBetween(value, -LIST_QUANTITY_MAX, LIST_QUANTITY_MAX);

const badRequest = (message: string) =>
  NextResponse.json({ success: false, error: { message, code: 'BAD_REQUEST' } }, { status: 400 });
