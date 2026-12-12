/**
 * Gemini-first offer parsing via REST. Returns a validated structured offer
 * or null on any failure (no key, network error, invalid output) so the
 * caller falls back to the deterministic rule parser. The API key travels in
 * a header, never in the URL, and is never logged.
 */
import { NUMERIC_FIELDS } from './calculator.js';

const MODEL = 'gemini-3.8-flash';
const ENDPOINT = `https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent`;

function buildPrompt(text) {
  return `Extract the compensation structure from this Indian job offer text.
Reply with ONLY a JSON object, no markdown. Keys (use null when not stated;
all money values are annual INR as plain numbers, convert LPA/lakhs/monthly):
company, role, location (strings),
ctc, fixedPay, basicPay, hra, variablePay, variablePct, joiningBonus,
retentionBonus, retentionYears, employerPF, gratuity, otherAllowances,
bondAmount, bondYears, noticeDays, probationMonths (numbers),
joiningClawback (boolean: joining bonus repayable on early exit),
upToVariable (boolean: variable quoted as "up to").

Offer text:
${text}`;
}

/** Parse + validate a Gemini generateContent response body. Null if invalid. */
export function parseGeminiResponse(body) {
  try {
    let text = body?.candidates?.[0]?.content?.parts?.[0]?.text || '';
    text = text.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '').trim();
    const json = JSON.parse(text);
    if (!json || typeof json !== 'object' || Array.isArray(json)) return null;
    const offer = {
      company: String(json.company || '').slice(0, 80),
      role: String(json.role || '').slice(0, 80),
      location: String(json.location || '').slice(0, 60),
      joiningClawback: Boolean(json.joiningClawback),
      upToVariable: Boolean(json.upToVariable),
    };
    for (const f of NUMERIC_FIELDS) {
      const v = Number(json[f]);
      if (Number.isFinite(v) && v > 0 && v < 100000000) offer[f] = v;
    }
    if (!offer.ctc && !offer.fixedPay) return null;
    return offer;
  } catch {
    return null;
  }
}

/**
 * Attempt AI parsing. `fetchImpl` is injectable for tests.
 * Returns the offer or null (caller falls back to rules).
 */
export async function parseWithGemini(text, fetchImpl = fetch) {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) return null;
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 15000);
    let res;
    try {
      res = await fetchImpl(ENDPOINT, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
        body: JSON.stringify({
          contents: [{ parts: [{ text: buildPrompt(text) }] }],
        }),
        signal: controller.signal,
      });
    } finally {
      clearTimeout(timer);
    }
    if (!res.ok) return null;
    return parseGeminiResponse(await res.json());
  } catch {
    return null;
  }
}
