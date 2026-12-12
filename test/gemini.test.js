import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseGeminiResponse, parseWithGemini } from '../lib/gemini.js';
import { decodeOfferText } from '../lib/decodeService.js';
import { SAMPLE_OFFER_TEXT } from '../lib/demos.js';

const geminiBody = (obj) => ({
  candidates: [{ content: { parts: [{ text: JSON.stringify(obj) }] } }],
});

test('parses and validates a Gemini offer response', () => {
  const offer = parseGeminiResponse(geminiBody({
    company: 'Acme', role: 'SDE', ctc: 1200000, fixedPay: 860000,
    variablePay: 240000, joiningBonus: 100000, joiningClawback: true,
    bondAmount: 'not-a-number', noticeDays: 60,
  }));
  assert.equal(offer.company, 'Acme');
  assert.equal(offer.ctc, 1200000);
  assert.equal(offer.joiningClawback, true);
  assert.equal(offer.bondAmount, undefined);
});

test('rejects invalid Gemini output', () => {
  assert.equal(parseGeminiResponse(null), null);
  assert.equal(parseGeminiResponse(geminiBody({ company: 'NoNumbers' })), null);
  assert.equal(parseGeminiResponse({ candidates: [{ content: { parts: [{ text: 'not json' }] } }] }), null);
});

test('no API key means rule fallback', async () => {
  delete process.env.GEMINI_API_KEY;
  assert.equal(await parseWithGemini(SAMPLE_OFFER_TEXT), null);
  const decoded = await decodeOfferText(SAMPLE_OFFER_TEXT);
  assert.equal(decoded.source, 'RULE');
  assert.equal(decoded.analysis.ctc, 668750);
  assert.equal(decoded.analysis.guaranteedYear1, 525000);
});

test('Gemini success is used; Gemini failure falls back to rules', async () => {
  process.env.GEMINI_API_KEY = 'test-key-not-real';
  try {
    const okFetch = async () => ({
      ok: true,
      json: async () => geminiBody({ company: 'AI Co', ctc: 900000, fixedPay: 900000 }),
    });
    const ai = await decodeOfferText('whatever text', okFetch);
    assert.equal(ai.source, 'GEMINI');
    assert.equal(ai.analysis.guaranteedYear1, 900000);

    const failFetch = async () => ({ ok: false, status: 500, json: async () => ({}) });
    const fallback = await decodeOfferText(SAMPLE_OFFER_TEXT, failFetch);
    assert.equal(fallback.source, 'RULE');
    assert.equal(fallback.analysis.ctc, 668750);

    const throwFetch = async () => { throw new Error('network down'); };
    const fallback2 = await decodeOfferText(SAMPLE_OFFER_TEXT, throwFetch);
    assert.equal(fallback2.source, 'RULE');
  } finally {
    delete process.env.GEMINI_API_KEY;
  }
});

test('unusable text returns an error, not a fake analysis', async () => {
  delete process.env.GEMINI_API_KEY;
  const decoded = await decodeOfferText('Welcome aboard, details to follow.');
  assert.equal(decoded.analysis, null);
  assert.match(decoded.error, /manual form/);
});
