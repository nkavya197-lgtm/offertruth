/**
 * Decode orchestration: Gemini-first parsing with rule fallback,
 * then the shared calculation engine.
 */
import { parseWithGemini } from './gemini.js';
import { parseOfferText, parseLooksUsable } from './parser.js';
import { analyseOffer, compareOffers } from './calculator.js';

export async function decodeOfferText(text, fetchImpl) {
  const clean = String(text || '').slice(0, 20000);
  const aiOffer = await parseWithGemini(clean, fetchImpl);
  if (aiOffer) {
    return { source: 'GEMINI', offer: aiOffer, analysis: analyseOffer(aiOffer) };
  }
  const ruleOffer = parseOfferText(clean);
  if (!parseLooksUsable(ruleOffer)) {
    return {
      source: 'RULE',
      offer: ruleOffer,
      analysis: null,
      error: 'Could not find a CTC or fixed pay figure in that text. '
        + 'Try pasting the full CTC breakup, or use the manual form.',
    };
  }
  return { source: 'RULE', offer: ruleOffer, analysis: analyseOffer(ruleOffer) };
}

export function analyseManual(offer) {
  return { source: 'MANUAL', offer, analysis: analyseOffer(offer) };
}

export { compareOffers };
