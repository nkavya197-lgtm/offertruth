import { NextResponse } from 'next/server';
import { decodeOfferText, analyseManual } from '../../../lib/decodeService.js';

export async function POST(req) {
  let body;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body.' }, { status: 400 });
  }
  if (body?.text && String(body.text).trim()) {
    const result = await decodeOfferText(body.text);
    return NextResponse.json(result, { status: result.error ? 422 : 200 });
  }
  if (body?.offer && typeof body.offer === 'object') {
    return NextResponse.json(analyseManual(body.offer));
  }
  return NextResponse.json(
    { error: 'Send { text } with offer-letter text or { offer } with structured fields.' },
    { status: 400 },
  );
}
