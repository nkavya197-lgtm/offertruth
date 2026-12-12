import { NextResponse } from 'next/server';
import { compareOffers } from '../../../lib/calculator.js';
import { decodeOfferText } from '../../../lib/decodeService.js';

async function toOffer(side) {
  if (!side) return null;
  if (side.offer) return side.offer;
  if (side.text) {
    const decoded = await decodeOfferText(side.text);
    return decoded.error ? null : decoded.offer;
  }
  return side; // bare offer object
}

export async function POST(req) {
  let body;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body.' }, { status: 400 });
  }
  const [a, b] = await Promise.all([toOffer(body?.a), toOffer(body?.b)]);
  if (!a || !b) {
    return NextResponse.json(
      { error: 'Send { a, b } — each side an { offer } object or { text } to decode.' },
      { status: 400 },
    );
  }
  return NextResponse.json(compareOffers(a, b));
}
