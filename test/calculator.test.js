import { test } from 'node:test';
import assert from 'node:assert/strict';
import { analyseOffer, compareOffers, estimateIncomeTax, normalizeOffer } from '../lib/calculator.js';
import { DEMO_OFFERS } from '../lib/demos.js';

const demo = (id) => DEMO_OFFERS.find((d) => d.id === id).offer;

test('IT Services GET: clean CTC, bond + notice flags', () => {
  const a = analyseOffer(demo('it-services-get'));
  assert.equal(a.ctc, 450000);
  assert.equal(a.guaranteedYear1, 450000);
  assert.equal(a.atRisk, 0);
  assert.equal(a.inflationPct, 0);
  assert.equal(a.monthlyInHand, 35500); // (450000 - 21600 PF - 2400 PT) / 12, no tax
  assert.equal(a.incomeTaxAnnual, 0);
  assert.equal(a.transparencyScore, 78); // -15 bond, -7 notice 90d
  assert.ok(a.redFlags.some((f) => /bond/i.test(f.title)));
  assert.ok(a.redFlags.some((f) => /notice/i.test(f.title)));
});

test('AgriTech GET: retention + PF/gratuity inflate CTC', () => {
  const a = analyseOffer(demo('agritech-get'));
  assert.equal(a.guaranteedYear1, 525000);
  assert.equal(a.atRisk, 100000);
  assert.equal(a.nonCash, 43750);
  assert.equal(a.inflationPct, 21.5);
  assert.equal(a.monthlyInHand, 41450);
  assert.equal(a.transparencyScore, 72); // -10 retention, -8 PF/gratuity, -10 inflation
  assert.ok(a.redFlags.some((f) => f.severity === 'high' && /retention/i.test(f.title)));
});

test('Product SDE: joining bonus is year-1 only', () => {
  const a = analyseOffer(demo('product-sde'));
  assert.equal(a.guaranteedYear1, 960000);
  assert.equal(a.atRisk, 240000);
  assert.equal(a.inflationPct, 20);
  assert.equal(a.variableSharePct, 20);
  assert.equal(a.monthlyInHand, 68027);
  assert.equal(a.guaranteedYear2, 860000);
  assert.equal(a.year2Drop, 100000);
  assert.equal(a.transparencyScore, 81); // -6 variable, -8 clawback, -5 inflation
  assert.ok(a.redFlags.some((f) => /clawback/i.test(f.title)));
  assert.match(a.verdict, /Year 2 drops/);
});

test('income tax: new regime FY 2025-26 with 87A rebate', () => {
  assert.equal(estimateIncomeTax(450000), 0);
  assert.equal(estimateIncomeTax(1200000), 0); // taxable 11.25L, rebate
  assert.equal(estimateIncomeTax(1300000), 66300); // taxable 12.25L, above rebate
  assert.equal(estimateIncomeTax(2000000), 192400); // taxable 19.25L + cess
});

test('normalize derives fixed pay and variable from percentage', () => {
  const o = normalizeOffer({ ctc: 1200000, variablePct: 20, joiningBonus: 100000 });
  assert.equal(o.variablePay, 240000);
  assert.equal(o.fixedPay, 860000);
  const o2 = normalizeOffer({ fixedPay: 600000, variablePay: 100000 });
  assert.equal(o2.ctc, 700000);
});

test('heavy variable + up-to language flagged hard', () => {
  const a = analyseOffer({
    company: 'SalesCo', ctc: 1000000, fixedPay: 600000, variablePay: 400000,
    upToVariable: true, noticeDays: 120, probationMonths: 12,
  });
  assert.equal(a.variableSharePct, 40);
  assert.ok(a.redFlags.some((f) => f.severity === 'high' && /variable/i.test(f.title)));
  assert.ok(a.redFlags.some((f) => /up to/i.test(f.title)));
  assert.ok(a.redFlags.some((f) => f.severity === 'high' && /notice/i.test(f.title)));
  assert.ok(a.transparencyScore < 50);
});

test('compare: Product SDE beats AgriTech GET on guaranteed money', () => {
  const c = compareOffers(demo('agritech-get'), demo('product-sde'));
  assert.equal(c.winner, 'b');
  const guaranteed = c.rows.find((r) => /Guaranteed year-1/.test(r.metric));
  assert.equal(guaranteed.winner, 'b');
  const inflation = c.rows.find((r) => /inflation/i.test(r.metric));
  assert.equal(inflation.winner, 'b'); // 20% < 21.5%
  assert.match(c.recommendation, /Product SDE/);
});

test('compare: bigger CTC can lose (the trap)', () => {
  const inflated = { company: 'InflatedCo', ctc: 900000, fixedPay: 500000, variablePay: 400000 };
  const honest = { company: 'HonestCo', ctc: 700000, fixedPay: 700000 };
  const c = compareOffers(inflated, honest);
  assert.equal(c.winner, 'b');
  assert.match(c.recommendation, /trap/i);
});
