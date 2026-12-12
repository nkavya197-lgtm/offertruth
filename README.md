# OfferTruth — offer letter decoder for freshers

**Your CTC is lying to you.**

Freshers compare job offers by headline CTC — the one number designed to
mislead. OfferTruth decodes any offer into the money that actually matters:
guaranteed year-1 cash vs at-risk pay, estimated monthly in-hand, CTC
inflation %, a transparency score, and the red-flag clauses (bonds,
clawbacks, retention lock-ins, long notice periods) hiding in the fine print —
each explained in plain language. Two offers can be compared side by side,
with a winner per metric and a recommendation based on guaranteed money,
not headline CTC.

Built by **Nalla Kavya** (B.Tech Computer Science – Cybersecurity, GITAM).

## Features

- **Paste-to-decode**: paste an offer letter / CTC breakup. Parsing is
  Gemini-first (`gemini-3.8-flash`, structured JSON, validated) with a
  deterministic regex/rule fallback that handles ₹4,50,000, `4.5 LPA`,
  `4.5 lakhs per annum`, monthly figures, bonds, notice periods, probation,
  "up to" variable language and clawback clauses. The source (AI/rule) is
  always shown.
- **Manual form**: company, role, location, CTC, fixed, basic, variable
  (amount or %), joining/retention bonuses, employer PF, gratuity, bond,
  notice, probation.
- **Analysis dashboard**: headline CTC vs guaranteed year-1 cash vs at-risk
  pay with bars, CTC inflation %, estimated monthly in-hand, transparency
  score 0–100 with every deduction explained, severity-ranked red flags,
  year-2 reality check (joining bonus disappears), plain-English verdict.
- **Compare mode**: two offers side by side, ★ winner per metric, overall
  recommendation with reasoning — including calling out the trap when the
  bigger CTC loses on guaranteed money.
- **Demo offers**: anonymized structures freshers actually receive
  (IT Services GET ₹4.5 LPA + bond; AgriTech GET ₹6.69L CTC / ₹5.25L fixed +
  3-year retention; Product SDE ₹12 LPA, 20% variable + ₹1L joining bonus).
- **History** in `localStorage` only — no accounts, no database, delete anytime.

## Calculation methodology & assumptions

All amounts annual INR. Estimates only — **not financial or tax advice**.

| Item | Method |
|---|---|
| Guaranteed year-1 cash | Fixed pay + joining bonus |
| At-risk pay | Variable pay + retention bonus |
| Non-cash in CTC | Employer PF + gratuity |
| CTC inflation % | (CTC − guaranteed year-1 cash) / CTC |
| Basic pay | As stated, else assumed 40% of fixed pay |
| Employee PF | 12% of basic (uncapped) |
| Professional tax | ₹200/month |
| Income tax | New regime FY 2025-26 slabs (0–4L nil, 4–8L 5%, 8–12L 10%, 12–16L 15%, 16–20L 20%, 20–24L 25%, >24L 30%), standard deduction ₹75,000, Section 87A rebate (no tax up to ₹12L taxable), 4% cess. Marginal relief ignored. |
| Monthly in-hand | (Fixed − employee PF − professional tax − income tax) / 12 |
| Year-2 guaranteed | Fixed pay (one-time joining bonus removed) |
| Transparency score | 100 minus explained deductions: variable share, "up to" language, bond, retention lock-in, clawback, notice >60/90 days, probation >6 months, PF/gratuity in CTC, CTC inflation |

Fixed pay is derived as CTC minus variable/joining/retention/PF/gratuity/other
when unstated; variable % is converted against CTC.

## API

| Route | Method | Body | Returns |
|---|---|---|---|
| `/api/health` | GET | — | `{status:"UP", app:"offertruth"}` |
| `/api/decode` | POST | `{text}` or `{offer}` | `{source, offer, analysis}` (422 + error if no CTC/fixed found) |
| `/api/compare` | POST | `{a, b}` each `{offer}` or `{text}` | per-metric rows, winner, recommendation |

## Run locally

```bash
npm install
npm test          # 18 node:test unit tests
npm run build
npm start         # http://localhost:3000
```

Optional: `GEMINI_API_KEY=... npm start` enables AI parsing of pasted text.
Without it, the rule parser handles decoding standalone.

## Deploy on Vercel (free)

1. Push this folder to a GitHub repo.
2. [vercel.com](https://vercel.com) → Add New Project → import the repo
   (free Hobby plan, no card). Framework preset: Next.js. If the app lives in
   a subfolder of the repo, set **Root Directory** to that subfolder.
3. Optional: Settings → Environment Variables → add `GEMINI_API_KEY`
   (Production), then redeploy. Without it the rule parser is used.
4. Deploy. No database or other services required.

## Environment variables

| Variable | Required | Purpose |
|---|---|---|
| `GEMINI_API_KEY` | No | Enables Gemini-first offer-text parsing; rule fallback otherwise |

## Limitations

- In-hand and tax figures are estimates: actual payslips vary with PF wage
  caps, HRA exemption (old regime), state professional tax, arrears and
  one-time payouts. Joining-bonus tax is not spread into monthly in-hand.
- The rule parser targets common Indian offer formats; unusual layouts may
  need the manual form (or the Gemini path).
- Bond/notice/clawback flags summarise clauses — they are not legal advice;
  read the signed agreement.

## Future work

- PDF/image offer-letter upload with OCR
- Old vs new tax regime comparison and HRA exemption modelling
- City-wise cost-of-living adjustment for in-hand comparisons
- Negotiation email generator based on the flags found
- Crowd-sourced anonymized offer benchmarks by role/company tier

## Tech

Next.js 15 (App Router) + React 19, plain CSS, JavaScript, zero runtime
dependencies beyond Next/React. Calculation engine, rule parser and Gemini
client are pure modules under `lib/`, unit-tested with `node:test` (18 tests:
calculator, tax slabs incl. zero-tax rebate case, red-flag rules, rule parser
on sample offer text, Gemini fallback with mocked fetch, compare logic).
