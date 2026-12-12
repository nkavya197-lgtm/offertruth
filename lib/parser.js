/**
 * Rule-based offer-letter parser (fallback when Gemini is unavailable).
 * Extracts structured pay fields from typical Indian offer / CTC-breakup text.
 * Handles ₹4,50,000, Rs. 4.5 LPA, 4.5 lakhs per annum, INR 1,00,000,
 * monthly figures, bonds, notice periods, probation and clawback language.
 */

const AMOUNT = String.raw`(?:₹|rs\.?|inr)?\s*(\d[\d,]*(?:\.\d+)?)\s*(lpa|lakhs?|lacs?|crores?|cr|k)?\b`;

function toAnnualRupees(valueStr, unit, context) {
  let v = parseFloat(String(valueStr).replace(/,/g, ''));
  if (!Number.isFinite(v) || v <= 0) return 0;
  const u = (unit || '').toLowerCase();
  if (u.startsWith('l')) v *= 100000;
  else if (u.startsWith('cr')) v *= 10000000;
  else if (u === 'k') v *= 1000;
  else if (v <= 50) v *= 100000; // bare "CTC: 4.5" means 4.5 LPA in offer letters
  if (/per month|\/month|monthly|p\.m\./i.test(context || '') && v < 300000) v *= 12;
  return Math.round(v);
}

/** Find an amount after (or just before) any of the label patterns. */
function findAmount(text, labels) {
  for (const label of labels) {
    // Label first: "Joining Bonus: ₹1,00,000"
    let m = text.match(new RegExp(`${label}[^0-9₹]{0,30}?${AMOUNT}(\\s*%)?`, 'i'));
    if (m && !m[3]) {
      const ctx = text.slice(Math.max(0, m.index - 20), m.index + m[0].length + 30);
      const v = toAnnualRupees(m[1], m[2], ctx);
      if (v) return v;
    }
    // Amount first: "₹4.5 LPA CTC"
    m = text.match(new RegExp(`${AMOUNT}\\s*(?:per annum|p\\.a\\.|annually)?\\s*(?:as\\s+|of\\s+)?${label}`, 'i'));
    if (m) {
      const ctx = text.slice(Math.max(0, m.index - 20), m.index + m[0].length + 30);
      const v = toAnnualRupees(m[1], m[2], ctx);
      if (v) return v;
    }
  }
  return 0;
}

function windowAround(text, keyword, radius = 120) {
  const m = text.match(keyword);
  if (!m) return '';
  return text.slice(Math.max(0, m.index - radius), m.index + m[0].length + radius);
}

export function parseOfferText(rawText) {
  const text = String(rawText || '').replace(/\s+/g, ' ').trim();
  const offer = {};

  offer.joiningBonus = findAmount(text, ['joining bonus', 'sign[- ]?on bonus', 'signing bonus']);
  offer.retentionBonus = findAmount(text, ['retention bonus', 'retention amount', 'loyalty bonus']);
  offer.variablePay = findAmount(text, [
    'variable pay', 'variable component', 'performance[- ]linked (?:pay|bonus|incentive)',
    'performance bonus', 'annual (?:performance )?bonus', 'variable',
  ]);
  offer.employerPF = findAmount(text, [
    'employer(?:\'s)? (?:pf|provident fund) contribution', 'employer (?:pf|provident fund|epf)',
    'provident fund \\(employer\\)', 'pf \\(employer\\)',
  ]);
  offer.gratuity = findAmount(text, ['gratuity']);
  offer.basicPay = findAmount(text, ['basic salary', 'basic pay', 'basic']);
  offer.hra = findAmount(text, ['house rent allowance', 'hra']);
  offer.otherAllowances = findAmount(text, ['special allowance', 'other allowances', 'flexible (?:benefits|allowance)']);
  offer.fixedPay = findAmount(text, [
    'fixed pay', 'fixed salary', 'fixed compensation', 'fixed component', 'guaranteed (?:pay|salary|compensation)',
  ]);
  offer.ctc = findAmount(text, [
    'total ctc', 'cost to company', 'total compensation', 'annual compensation(?: package)?',
    'compensation package', 'ctc',
  ]);

  // Variable as a percentage: "variable pay of 20% of CTC" / "20% variable".
  const pctMatch = text.match(/variable[^.%]{0,50}?(\d+(?:\.\d+)?)\s*%/i)
    || text.match(/(\d+(?:\.\d+)?)\s*%\s*(?:of (?:the )?ctc )?(?:as )?variable/i);
  if (pctMatch) offer.variablePct = parseFloat(pctMatch[1]);

  offer.upToVariable = /up to[^.]{0,80}variable|variable[^.]{0,80}up to/i.test(text);
  offer.joiningClawback = /(clawback|repay|refund|recover(?:ed|y)?)[^.]{0,100}(joining|signing|sign[- ]on)/i.test(text)
    || /(joining|signing|sign[- ]on)[^.]{0,100}(clawback|repay|refund|recover)/i.test(text)
    || /leave[^.]{0,60}within[^.]{0,60}(repay|refund|return)[^.]{0,60}bonus/i.test(text);

  // Bond / service agreement.
  const bondWin = windowAround(text, /service (?:bond|agreement)|bond|liquidated damages/i, 140);
  if (bondWin) {
    offer.bondAmount = findAmount(bondWin, ['bond(?: amount)?', 'service agreement', 'liquidated damages', 'damages', 'pay', 'amount']);
    const yrs = bondWin.match(/(\d+(?:\.\d+)?)\s*(?:years?|yrs?)/i);
    if (yrs) offer.bondYears = parseFloat(yrs[1]);
    const months = bondWin.match(/(\d+)\s*months?/i);
    if (!offer.bondYears && months) offer.bondYears = Math.round((parseInt(months[1], 10) / 12) * 10) / 10;
  }

  // Retention lock-in years.
  if (offer.retentionBonus) {
    const win = windowAround(text, /retention/i, 140);
    const yrs = win.match(/(?:after|completion of|end of)\s*(\d+(?:\.\d+)?)\s*(?:years?|yrs?)/i)
      || win.match(/(\d+(?:\.\d+)?)\s*(?:years?|yrs?)/i);
    if (yrs) offer.retentionYears = parseFloat(yrs[1]);
  }

  // Notice period and probation.
  const notice = text.match(/notice period[^0-9]{0,25}(\d+)\s*(days?|months?)/i);
  if (notice) offer.noticeDays = /month/i.test(notice[2]) ? parseInt(notice[1], 10) * 30 : parseInt(notice[1], 10);
  const probation = text.match(/probation(?: period)?[^0-9]{0,25}(\d+)\s*(months?|days?)/i);
  if (probation) {
    offer.probationMonths = /day/i.test(probation[2])
      ? Math.round(parseInt(probation[1], 10) / 30) : parseInt(probation[1], 10);
  }

  // Best-effort identity fields.
  const role = text.match(/(?:position|role|designation) of ([A-Z][A-Za-z &/-]{2,50}?)(?: at | in |,|\.| with )/);
  if (role) offer.role = role[1].trim();
  const loc = text.match(/(?:work location|location|based in|posted at)[:\s]+([A-Z][A-Za-z ]{2,30}?)(?:,|\.| and | office)/i);
  if (loc) offer.location = loc[1].trim();

  // Drop zeros so normalizeOffer can derive cleanly.
  for (const k of Object.keys(offer)) if (offer[k] === 0) delete offer[k];
  return offer;
}

/** True if the parse found enough to analyse. */
export function parseLooksUsable(offer) {
  return Boolean(offer && (offer.ctc || offer.fixedPay));
}
