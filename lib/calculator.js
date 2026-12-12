/**
 * OfferTruth calculation engine.
 *
 * Turns a structured offer into the numbers a fresher actually needs:
 * guaranteed year-1 cash vs at-risk pay, CTC inflation, estimated monthly
 * in-hand, a transparency score with explained deductions, red-flag clauses,
 * a year-2 reality check and a plain-English verdict.
 *
 * All amounts are annual INR unless stated. Estimates only — see README for
 * assumptions (basic = 40% of fixed when unknown, employee PF 12% of basic,
 * professional tax ₹200/month, new-regime tax slabs FY 2025-26).
 */

export const NUMERIC_FIELDS = [
  'ctc', 'fixedPay', 'basicPay', 'hra', 'variablePay', 'variablePct',
  'joiningBonus', 'retentionBonus', 'retentionYears', 'employerPF',
  'gratuity', 'otherAllowances', 'bondAmount', 'bondYears', 'noticeDays',
  'probationMonths',
];

const num = (v) => {
  const n = Number(v);
  return Number.isFinite(n) && n > 0 ? n : 0;
};

/** Coerce arbitrary input into a clean offer object. */
export function normalizeOffer(input = {}) {
  const offer = {
    company: String(input.company || '').trim(),
    role: String(input.role || '').trim(),
    location: String(input.location || '').trim(),
    joiningClawback: Boolean(input.joiningClawback),
    upToVariable: Boolean(input.upToVariable),
  };
  for (const f of NUMERIC_FIELDS) offer[f] = num(input[f]);

  // Variable given as a percentage of CTC.
  if (!offer.variablePay && offer.variablePct && offer.ctc) {
    offer.variablePay = Math.round((offer.ctc * offer.variablePct) / 100);
  }
  if (offer.ctc && offer.variablePay && !offer.variablePct) {
    offer.variablePct = Math.round((offer.variablePay / offer.ctc) * 1000) / 10;
  }
  // Fixed pay is often unstated: CTC minus everything that is not fixed.
  if (!offer.fixedPay && offer.ctc) {
    offer.fixedPay = Math.max(0, offer.ctc - offer.variablePay - offer.joiningBonus
      - offer.retentionBonus - offer.employerPF - offer.gratuity - offer.otherAllowances);
    offer.fixedDerived = true;
  }
  // CTC unstated: build it from the parts.
  if (!offer.ctc) {
    offer.ctc = offer.fixedPay + offer.variablePay + offer.joiningBonus
      + offer.retentionBonus + offer.employerPF + offer.gratuity + offer.otherAllowances;
    offer.ctcDerived = true;
  }
  return offer;
}

/**
 * Income tax estimate, new regime FY 2025-26.
 * Slabs: 0–4L nil, 4–8L 5%, 8–12L 10%, 12–16L 15%, 16–20L 20%,
 * 20–24L 25%, above 24L 30%. Standard deduction ₹75,000.
 * Section 87A rebate: taxable income up to ₹12L pays no tax.
 * 4% health & education cess on top. Marginal relief ignored (estimate).
 */
export function estimateIncomeTax(grossAnnual) {
  const taxable = Math.max(0, grossAnnual - 75000);
  if (taxable <= 1200000) return 0; // 87A rebate covers the full tax
  const slabs = [
    [400000, 0], [800000, 0.05], [1200000, 0.10], [1600000, 0.15],
    [2000000, 0.20], [2400000, 0.25], [Infinity, 0.30],
  ];
  let tax = 0;
  let prev = 0;
  for (const [limit, rate] of slabs) {
    if (taxable <= prev) break;
    tax += (Math.min(taxable, limit) - prev) * rate;
    prev = limit;
  }
  return Math.round(tax * 1.04); // cess
}

export function fmtINR(n) {
  if (!Number.isFinite(n)) return '₹0';
  return '₹' + Math.round(n).toLocaleString('en-IN');
}

export function fmtLakh(n) {
  if (!Number.isFinite(n) || n === 0) return '₹0';
  const l = n / 100000;
  return '₹' + (Math.round(l * 100) / 100).toString() + ' L';
}

/** Full analysis of one offer. */
export function analyseOffer(input) {
  const offer = normalizeOffer(input);
  const {
    ctc, fixedPay, variablePay, joiningBonus, retentionBonus, employerPF,
    gratuity, otherAllowances,
  } = offer;

  const guaranteedYear1 = fixedPay + joiningBonus;
  const atRisk = variablePay + retentionBonus;
  const nonCash = employerPF + gratuity;
  const inflationPct = ctc ? Math.round(((ctc - guaranteedYear1) / ctc) * 1000) / 10 : 0;
  const variableSharePct = ctc ? Math.round((variablePay / ctc) * 1000) / 10 : 0;

  // Monthly in-hand estimate from fixed pay.
  const basicAnnual = offer.basicPay || Math.round(fixedPay * 0.4);
  const basicAssumed = !offer.basicPay;
  const employeePFAnnual = Math.round(basicAnnual * 0.12);
  const professionalTaxAnnual = 200 * 12;
  const incomeTaxAnnual = estimateIncomeTax(fixedPay);
  const monthlyInHand = Math.max(0, Math.round(
    (fixedPay - employeePFAnnual - professionalTaxAnnual - incomeTaxAnnual) / 12,
  ));

  // Year-2 reality: the one-time joining bonus disappears.
  const guaranteedYear2 = fixedPay;
  const year2Drop = joiningBonus;

  const flags = buildRedFlags(offer, { variableSharePct, inflationPct });
  const { score, deductions } = transparencyScore(offer, { variableSharePct, inflationPct });
  const verdict = buildVerdict(offer, {
    guaranteedYear1, atRisk, inflationPct, monthlyInHand, score, flags,
  });

  return {
    offer,
    ctc,
    fixedPay,
    guaranteedYear1,
    atRisk,
    nonCash,
    otherAllowances,
    inflationPct,
    variableSharePct,
    basicAnnual,
    basicAssumed,
    employeePFAnnual,
    professionalTaxAnnual,
    incomeTaxAnnual,
    monthlyInHand,
    guaranteedYear2,
    year2Drop,
    transparencyScore: score,
    scoreDeductions: deductions,
    redFlags: flags,
    verdict,
  };
}

function buildRedFlags(offer, { variableSharePct, inflationPct }) {
  const flags = [];
  const add = (severity, title, detail) => flags.push({ severity, title, detail });

  if (offer.bondYears > 0 || offer.bondAmount > 0) {
    const perYear = offer.bondYears ? Math.round(offer.bondAmount / offer.bondYears) : offer.bondAmount;
    add(offer.bondAmount >= 100000 || offer.bondYears >= 2 ? 'high' : 'medium',
      `Service bond: ${fmtINR(offer.bondAmount)} for ${offer.bondYears || '?'} year(s)`,
      `If you leave early you may have to pay up to ${fmtINR(offer.bondAmount)}`
      + (offer.bondYears ? ` (about ${fmtINR(perYear)} per year of the bond).` : '.')
      + ' A bond locks you in even if the role or location turns out wrong — ask exactly how the amount reduces over time and what happens if the company ends your employment.');
  }
  if (variableSharePct > 30) {
    add('high', `${variableSharePct}% of your CTC is variable`,
      `Only ${fmtLakh(offer.fixedPay)} is fixed. Variable pay depends on company and individual performance and can be cut to zero in a bad year — budget your life on the fixed part only.`);
  } else if (variableSharePct > 20) {
    add('medium', `${variableSharePct}% of your CTC is variable`,
      'More than a fifth of the headline number is not guaranteed. Ask what percentage of the variable was actually paid out to freshers last year.');
  } else if (variableSharePct > 0 && offer.upToVariable) {
    add('medium', 'Variable pay is quoted as "up to"',
      '"Up to" means the maximum, not the typical payout. Ask for the average payout percentage for your level last year.');
  }
  if (offer.upToVariable && variableSharePct > 20) {
    add('medium', 'Variable pay is quoted as "up to"',
      '"Up to" means the maximum, not the typical payout. Ask for the average payout percentage for your level last year.');
  }
  if (offer.retentionBonus > 0) {
    add(offer.retentionYears >= 3 ? 'high' : 'medium',
      `Retention bonus ${fmtLakh(offer.retentionBonus)} locked for ${offer.retentionYears || '?'} year(s)`,
      `This money is counted in your CTC today but you only receive it after ${offer.retentionYears || 'the lock-in'} year(s) — and lose it entirely if you leave before that. It is a lock-in, not salary.`);
  }
  if (offer.joiningBonus > 0 && offer.joiningClawback) {
    add('medium', 'Joining bonus has a clawback',
      `The ${fmtLakh(offer.joiningBonus)} joining bonus must be repaid if you leave within the clawback period. Do not spend it until that period ends.`);
  }
  if (offer.noticeDays > 90) {
    add('high', `Notice period of ${offer.noticeDays} days`,
      'A notice period above 90 days makes switching jobs hard — most companies will not wait that long. Ask about buyout options.');
  } else if (offer.noticeDays > 60) {
    add('medium', `Notice period of ${offer.noticeDays} days`,
      'Longer than the common 30–60 days. It can delay your next switch, so note it before signing.');
  }
  if (offer.probationMonths > 6) {
    add('medium', `Probation of ${offer.probationMonths} months`,
      'Long probation often means delayed confirmation, benefits or appraisal eligibility. Ask what changes after confirmation and whether probation can be extended.');
  }
  if (offer.employerPF > 0 || offer.gratuity > 0) {
    const parts = [];
    if (offer.employerPF) parts.push(`employer PF ${fmtLakh(offer.employerPF)}`);
    if (offer.gratuity) parts.push(`gratuity ${fmtLakh(offer.gratuity)}`);
    add('low', 'PF/gratuity counted inside CTC',
      `${parts.join(' and ')} inflate the headline CTC but never reach your bank account monthly. Gratuity is only payable after 5 years of service.`);
  }
  if (inflationPct > 30) {
    add('high', `Headline CTC is ${inflationPct}% above guaranteed year-1 cash`,
      `The offer advertises ${fmtLakh(offer.ctc)} but only ${fmtLakh(offer.fixedPay + offer.joiningBonus)} is guaranteed cash in year 1. Compare offers on guaranteed cash, not CTC.`);
  }
  return flags;
}

function transparencyScore(offer, { variableSharePct, inflationPct }) {
  let score = 100;
  const deductions = [];
  const deduct = (points, reason) => { score -= points; deductions.push({ points, reason }); };

  if (variableSharePct > 30) deduct(20, `Variable pay is ${variableSharePct}% of CTC`);
  else if (variableSharePct > 20) deduct(12, `Variable pay is ${variableSharePct}% of CTC`);
  else if (variableSharePct > 10) deduct(6, `Variable pay is ${variableSharePct}% of CTC`);
  if (offer.upToVariable && offer.variablePay) deduct(10, 'Variable quoted as "up to" (maximum, not typical)');
  if (offer.bondYears > 0 || offer.bondAmount > 0) {
    deduct(15, `Service bond ${fmtINR(offer.bondAmount)} / ${offer.bondYears || '?'} yr`);
    if (offer.bondAmount > 100000) deduct(5, 'Bond amount above ₹1 lakh');
  }
  if (offer.retentionBonus > 0) deduct(10, `Retention bonus locked ${offer.retentionYears || '?'} year(s)`);
  if (offer.joiningBonus > 0 && offer.joiningClawback) deduct(8, 'Joining bonus clawback');
  if (offer.noticeDays > 90) deduct(12, `Notice period ${offer.noticeDays} days`);
  else if (offer.noticeDays > 60) deduct(7, `Notice period ${offer.noticeDays} days`);
  if (offer.probationMonths > 6) deduct(8, `Probation ${offer.probationMonths} months`);
  if (offer.employerPF > 0 || offer.gratuity > 0) deduct(8, 'Employer PF/gratuity inside CTC (not cash)');
  if (inflationPct > 30) deduct(15, `CTC inflation ${inflationPct}%`);
  else if (inflationPct > 20) deduct(10, `CTC inflation ${inflationPct}%`);
  else if (inflationPct > 10) deduct(5, `CTC inflation ${inflationPct}%`);

  return { score: Math.max(0, Math.min(100, score)), deductions };
}

function buildVerdict(offer, { guaranteedYear1, atRisk, inflationPct, monthlyInHand, score, flags }) {
  const name = offer.company || 'This offer';
  const parts = [];
  parts.push(`${name} advertises ${fmtLakh(offer.ctc)} CTC, but the money you are actually guaranteed in year 1 is ${fmtLakh(guaranteedYear1)}`
    + (atRisk ? `, with ${fmtLakh(atRisk)} at risk (variable/retention).` : '.'));
  parts.push(`That is ${inflationPct}% CTC inflation. Your estimated monthly in-hand is about ${fmtINR(monthlyInHand)} — plan rent and EMIs around that number, not the CTC.`);
  if (offer.joiningBonus) {
    parts.push(`Year 2 drops by ${fmtLakh(offer.joiningBonus)} when the one-time joining bonus disappears, so judge the offer on ${fmtLakh(offer.fixedPay)} fixed.`);
  }
  const high = flags.filter((f) => f.severity === 'high').length;
  if (high) parts.push(`There ${high === 1 ? 'is 1 serious red flag' : `are ${high} serious red flags`} to clarify before signing — see the list below.`);
  else if (flags.length) parts.push('No deal-breakers, but read the flags below before signing.');
  else parts.push('No red-flag clauses detected — a clean, transparent structure.');
  parts.push(`Transparency score: ${score}/100.`);
  return parts.join(' ');
}

/** Compare two offers metric-by-metric with an overall recommendation. */
export function compareOffers(inputA, inputB) {
  const a = analyseOffer(inputA);
  const b = analyseOffer(inputB);
  const label = (x, fallback) => x.offer.company || fallback;
  const rows = [
    { metric: 'Headline CTC', a: a.ctc, b: b.ctc, format: fmtLakh, higherWins: true },
    { metric: 'Guaranteed year-1 cash', a: a.guaranteedYear1, b: b.guaranteedYear1, format: fmtLakh, higherWins: true },
    { metric: 'Estimated monthly in-hand', a: a.monthlyInHand, b: b.monthlyInHand, format: fmtINR, higherWins: true },
    { metric: 'At-risk pay (variable + retention)', a: a.atRisk, b: b.atRisk, format: fmtLakh, higherWins: false },
    { metric: 'CTC inflation', a: a.inflationPct, b: b.inflationPct, format: (v) => `${v}%`, higherWins: false },
    { metric: 'Transparency score', a: a.transparencyScore, b: b.transparencyScore, format: (v) => `${v}/100`, higherWins: true },
    { metric: 'Red flags', a: a.redFlags.length, b: b.redFlags.length, format: (v) => `${v}`, higherWins: false },
    { metric: 'Guaranteed year-2 cash', a: a.guaranteedYear2, b: b.guaranteedYear2, format: fmtLakh, higherWins: true },
  ].map((r) => ({
    ...r,
    aText: r.format(r.a),
    bText: r.format(r.b),
    winner: r.a === r.b ? 'tie' : ((r.a > r.b) === r.higherWins ? 'a' : 'b'),
  }));

  // Weighted decision: guaranteed cash and in-hand dominate; score breaks ties.
  const points = (x) => x.guaranteedYear1 / 100000 * 3 + x.monthlyInHand / 10000 * 2
    + x.transparencyScore / 10 - x.redFlags.filter((f) => f.severity === 'high').length * 2;
  const pa = points(a);
  const pb = points(b);
  const winner = Math.abs(pa - pb) < 0.5 ? 'tie' : (pa > pb ? 'a' : 'b');
  const win = winner === 'a' ? a : b;
  const lose = winner === 'a' ? b : a;
  const recommendation = winner === 'tie'
    ? 'These offers are financially very close. Decide on role, learning, location and growth — and clarify the red flags on both before signing.'
    : `Pick ${label(win, winner === 'a' ? 'Offer A' : 'Offer B')}: it guarantees ${fmtLakh(win.guaranteedYear1)} in year 1 vs ${fmtLakh(lose.guaranteedYear1)}, pays about ${fmtINR(win.monthlyInHand)}/month in hand vs ${fmtINR(lose.monthlyInHand)}, `
      + `and scores ${win.transparencyScore}/100 on transparency vs ${lose.transparencyScore}/100. `
      + (lose.ctc > win.ctc
        ? `Note the trap: the other offer's CTC (${fmtLakh(lose.ctc)}) looks bigger, but ${fmtLakh(lose.atRisk)} of it is at risk.`
        : 'It wins on both headline and guaranteed money.');

  return { a, b, rows, winner, recommendation };
}
