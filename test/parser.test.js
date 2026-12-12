import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseOfferText, parseLooksUsable } from '../lib/parser.js';
import { SAMPLE_OFFER_TEXT } from '../lib/demos.js';
import { normalizeOffer } from '../lib/calculator.js';

test('parses the sample CTC breakup text', () => {
  const o = parseOfferText(SAMPLE_OFFER_TEXT);
  assert.equal(o.ctc, 668750);
  assert.equal(o.fixedPay, 525000);
  assert.equal(o.basicPay, 210000);
  assert.equal(o.hra, 105000);
  assert.equal(o.retentionBonus, 100000);
  assert.equal(o.retentionYears, 3);
  assert.equal(o.employerPF, 25200);
  assert.equal(o.gratuity, 18550);
  assert.equal(o.noticeDays, 60);
  assert.equal(o.probationMonths, 6);
  assert.equal(o.role, 'Graduate Engineer Trainee');
  assert.ok(parseLooksUsable(o));
});

test('parses LPA, variable %, joining bonus and bond', () => {
  const o = parseOfferText(
    'Your total CTC of 12 LPA includes variable pay of 20% of CTC and a joining bonus '
    + 'of Rs. 1,00,000. The notice period is 90 days. You will sign a service bond of '
    + '₹2,00,000 for 2 years.',
  );
  assert.equal(o.ctc, 1200000);
  assert.equal(o.variablePct, 20);
  assert.equal(o.joiningBonus, 100000);
  assert.equal(o.noticeDays, 90);
  assert.equal(o.bondAmount, 200000);
  assert.equal(o.bondYears, 2);
  const n = normalizeOffer(o);
  assert.equal(n.variablePay, 240000);
  assert.equal(n.fixedPay, 860000);
});

test('detects "up to" variable and clawback language', () => {
  const o = parseOfferText(
    'CTC: ₹10,00,000 per annum with variable pay of up to ₹3,00,000 based on performance. '
    + 'A joining bonus of ₹50,000 will be paid with the first salary; if you leave within '
    + '1 year you must repay the joining bonus in full.',
  );
  assert.equal(o.ctc, 1000000);
  assert.equal(o.variablePay, 300000);
  assert.equal(o.upToVariable, true);
  assert.equal(o.joiningBonus, 50000);
  assert.equal(o.joiningClawback, true);
});

test('handles monthly figures and lakh wording', () => {
  const o = parseOfferText(
    'Fixed salary of 4.5 lakhs per annum. Basic salary ₹15,000 per month. '
    + 'Probation period of 6 months. Notice period of 2 months.',
  );
  assert.equal(o.fixedPay, 450000);
  assert.equal(o.basicPay, 180000);
  assert.equal(o.probationMonths, 6);
  assert.equal(o.noticeDays, 60);
});

test('unusable text is rejected', () => {
  const o = parseOfferText('Congratulations! We are delighted to welcome you aboard.');
  assert.equal(parseLooksUsable(o), false);
});
