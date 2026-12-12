'use client';

import { useEffect, useMemo, useState } from 'react';
import { analyseOffer, compareOffers, fmtINR, fmtLakh } from '../lib/calculator.js';
import { DEMO_OFFERS, SAMPLE_OFFER_TEXT } from '../lib/demos.js';

const FORM_FIELDS = [
  ['company', 'Company (optional)', 'text'],
  ['role', 'Role', 'text'],
  ['location', 'Location', 'text'],
  ['ctc', 'Total CTC (₹ / year)', 'number'],
  ['fixedPay', 'Fixed pay (₹ / year)', 'number'],
  ['basicPay', 'Basic pay (₹ / year, if known)', 'number'],
  ['variablePay', 'Variable pay (₹ / year)', 'number'],
  ['variablePct', '…or variable % of CTC', 'number'],
  ['joiningBonus', 'Joining bonus (₹, one-time)', 'number'],
  ['retentionBonus', 'Retention bonus (₹)', 'number'],
  ['retentionYears', 'Retention lock-in (years)', 'number'],
  ['employerPF', 'Employer PF in CTC (₹ / year)', 'number'],
  ['gratuity', 'Gratuity in CTC (₹ / year)', 'number'],
  ['otherAllowances', 'Other allowances in CTC (₹ / year)', 'number'],
  ['bondAmount', 'Bond amount (₹)', 'number'],
  ['bondYears', 'Bond duration (years)', 'number'],
  ['noticeDays', 'Notice period (days)', 'number'],
  ['probationMonths', 'Probation (months)', 'number'],
];

function AnalysisView({ analysis, source }) {
  if (!analysis) return null;
  const a = analysis;
  const pct = (v) => (a.ctc ? Math.min(100, (v / a.ctc) * 100) : 0);
  return (
    <div>
      <h3 style={{ marginTop: 8 }}>
        {a.offer.company || 'Your offer'}
        {a.offer.role ? ` — ${a.offer.role}` : ''}
        {source ? <> <span className="source-tag">{source === 'GEMINI' ? 'AI-decoded' : source === 'RULE' ? 'Rule-decoded' : source}</span></> : null}
      </h3>
      <div className="verdict">{a.verdict}</div>

      <div className="stats">
        <div className="stat">
          <div className="num">{fmtLakh(a.ctc)}</div>
          <div className="lbl">Headline CTC</div>
          <div className="sub2">The number in the offer headline</div>
        </div>
        <div className="stat">
          <div className="num green">{fmtLakh(a.guaranteedYear1)}</div>
          <div className="lbl">Guaranteed year-1 cash</div>
          <div className="sub2">Fixed pay{a.offer.joiningBonus ? ' + joining bonus' : ''} — money you can count on</div>
        </div>
        <div className="stat">
          <div className="num gold">{fmtLakh(a.atRisk)}</div>
          <div className="lbl">At-risk pay</div>
          <div className="sub2">Variable + retention — may shrink or vanish</div>
        </div>
        <div className="stat">
          <div className="num red">{a.inflationPct}%</div>
          <div className="lbl">CTC inflation</div>
          <div className="sub2">Gap between headline and guaranteed cash</div>
        </div>
        <div className="stat">
          <div className="num">{fmtINR(a.monthlyInHand)}</div>
          <div className="lbl">Est. monthly in-hand</div>
          <div className="sub2">
            After employee PF {fmtINR(a.employeePFAnnual / 12)}/mo, professional tax ₹200/mo
            {a.incomeTaxAnnual ? `, income tax ~${fmtINR(a.incomeTaxAnnual / 12)}/mo` : ', no income tax at this level'}
          </div>
        </div>
        <div className="stat">
          <div className="num">{a.transparencyScore}/100</div>
          <div className="lbl">Transparency score</div>
          <div className="sub2">
            {a.scoreDeductions.length
              ? a.scoreDeductions.map((d) => `−${d.points} ${d.reason}`).join(' · ')
              : 'No deductions — clean structure'}
          </div>
        </div>
      </div>

      <div className="bars">
        <div className="bar-row"><span>Headline CTC</span>
          <div className="bar"><i className="ctc" style={{ width: '100%' }} /></div><span>{fmtLakh(a.ctc)}</span></div>
        <div className="bar-row"><span>Guaranteed year-1 cash</span>
          <div className="bar"><i className="guaranteed" style={{ width: `${pct(a.guaranteedYear1)}%` }} /></div><span>{fmtLakh(a.guaranteedYear1)}</span></div>
        <div className="bar-row"><span>At-risk (variable/retention)</span>
          <div className="bar"><i className="atrisk" style={{ width: `${pct(a.atRisk)}%` }} /></div><span>{fmtLakh(a.atRisk)}</span></div>
        {a.nonCash > 0 && (
          <div className="bar-row"><span>Non-cash (PF/gratuity)</span>
            <div className="bar"><i className="noncash" style={{ width: `${pct(a.nonCash)}%` }} /></div><span>{fmtLakh(a.nonCash)}</span></div>
        )}
      </div>

      <div className="note">
        <strong>Year-2 reality check:</strong> guaranteed cash becomes {fmtLakh(a.guaranteedYear2)}
        {a.year2Drop ? <> — a drop of {fmtLakh(a.year2Drop)} when the one-time joining bonus disappears</> : ' (no one-time bonus to lose)'}.
        {' '}Monthly in-hand stays about {fmtINR(a.monthlyInHand)} before any appraisal.
        {a.basicAssumed ? ' Basic pay assumed at 40% of fixed for the PF estimate.' : ''}
      </div>

      <h3 style={{ margin: '22px 0 6px' }}>Red flags ({a.redFlags.length})</h3>
      {a.redFlags.length === 0 && <p className="sub">None detected. Still read the full offer letter before signing.</p>}
      {a.redFlags.map((f, i) => (
        <div key={i} className={`flag ${f.severity}`}>
          <span className="sev">{f.severity}</span>
          <h4>{f.title}</h4>
          <p>{f.detail}</p>
        </div>
      ))}
    </div>
  );
}

export default function Home() {
  const [tab, setTab] = useState('paste');
  const [pasteText, setPasteText] = useState('');
  const [form, setForm] = useState({});
  const [result, setResult] = useState(null); // {analysis, source}
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [history, setHistory] = useState([]);
  const [compareA, setCompareA] = useState('demo:agritech-get');
  const [compareB, setCompareB] = useState('demo:product-sde');
  const [comparison, setComparison] = useState(null);

  useEffect(() => {
    try {
      setHistory(JSON.parse(localStorage.getItem('offertruth-history') || '[]'));
    } catch { setHistory([]); }
  }, []);

  const saveHistory = (offer) => {
    if (!offer || (!offer.ctc && !offer.fixedPay)) return;
    const entry = { id: `h-${Date.now()}`, savedAt: new Date().toISOString(), offer };
    setHistory((prev) => {
      const next = [entry, ...prev].slice(0, 20);
      localStorage.setItem('offertruth-history', JSON.stringify(next));
      return next;
    });
  };

  const showAnalysis = (offer, source, save = true) => {
    setError('');
    setResult({ analysis: analyseOffer(offer), source });
    if (save) saveHistory(offer);
    document.getElementById('result')?.scrollIntoView({ behavior: 'smooth' });
  };

  const decodePaste = async () => {
    setBusy(true); setError('');
    try {
      const res = await fetch('/api/decode', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: pasteText }),
      });
      const data = await res.json();
      if (!res.ok || data.error) {
        setError(data.error || 'Decoding failed. Try the manual form.');
      } else {
        setResult({ analysis: data.analysis, source: data.source });
        saveHistory(data.offer);
        document.getElementById('result')?.scrollIntoView({ behavior: 'smooth' });
      }
    } catch {
      setError('Network error while decoding. Try again or use the manual form.');
    } finally { setBusy(false); }
  };

  const decodeManual = () => {
    const offer = { ...form };
    for (const [key, , type] of FORM_FIELDS) {
      if (type === 'number') offer[key] = Number(form[key]) || 0;
    }
    offer.joiningClawback = Boolean(form.joiningClawback);
    offer.upToVariable = Boolean(form.upToVariable);
    if (!offer.ctc && !offer.fixedPay) {
      setError('Enter at least the total CTC or the fixed pay.');
      return;
    }
    showAnalysis(offer, 'MANUAL');
  };

  const compareOptions = useMemo(() => [
    ...DEMO_OFFERS.map((d) => ({ id: `demo:${d.id}`, label: `Demo — ${d.label}`, offer: d.offer })),
    ...history.map((h) => ({
      id: h.id,
      label: `${h.offer.company || 'Saved offer'} (${fmtLakh(h.offer.ctc || h.offer.fixedPay)} CTC)`,
      offer: h.offer,
    })),
  ], [history]);

  const runCompare = () => {
    const a = compareOptions.find((o) => o.id === compareA);
    const b = compareOptions.find((o) => o.id === compareB);
    if (!a || !b) return;
    setComparison(compareOffers(a.offer, b.offer));
  };

  const deleteHistory = (id) => {
    setHistory((prev) => {
      const next = prev.filter((h) => h.id !== id);
      localStorage.setItem('offertruth-history', JSON.stringify(next));
      return next;
    });
  };

  return (
    <>
      <section className="hero">
        <h1>Your CTC is <em>lying</em> to you.</h1>
        <p>
          Freshers compare offers by headline CTC — the one number designed to mislead.
          OfferTruth decodes any offer into guaranteed cash, real monthly in-hand,
          CTC inflation and the red-flag clauses hiding in the fine print.
        </p>
      </section>

      <section className="steps">
        <div className="step"><b>1</b><h3>Paste or enter</h3>
          <p>Paste your offer letter / CTC breakup, fill the form, or try a demo offer instantly.</p></div>
        <div className="step"><b>2</b><h3>See the real money</h3>
          <p>Guaranteed year-1 cash vs at-risk pay, estimated in-hand salary and CTC inflation %.</p></div>
        <div className="step"><b>3</b><h3>Spot the traps</h3>
          <p>Bonds, clawbacks, retention lock-ins, long notice — each flag explained in plain language.</p></div>
        <div className="step"><b>4</b><h3>Compare honestly</h3>
          <p>Two offers side by side, winner per metric, and a recommendation based on guaranteed money.</p></div>
      </section>

      <section className="card">
        <h2>Try a demo offer</h2>
        <p className="sub">Anonymized structures freshers actually receive. One click, full decode.</p>
        <div className="demo-grid">
          {DEMO_OFFERS.map((d) => (
            <div key={d.id} className="demo">
              <h3>{d.label}</h3>
              <p>{d.blurb}</p>
              <button className="btn small accent" onClick={() => showAnalysis(d.offer, 'DEMO', false)}>
                Decode this offer
              </button>
            </div>
          ))}
        </div>
      </section>

      <section className="card" id="decode">
        <h2>Decode your offer</h2>
        <p className="sub">Paste the offer text (AI-decoded when available, rule parser otherwise) or enter the numbers yourself.</p>
        <div className="tabs">
          <button className={tab === 'paste' ? 'active' : ''} onClick={() => setTab('paste')}>Paste offer text</button>
          <button className={tab === 'manual' ? 'active' : ''} onClick={() => setTab('manual')}>Manual form</button>
        </div>

        {tab === 'paste' && (
          <>
            <label htmlFor="paste">Offer letter / CTC breakup text</label>
            <textarea id="paste" value={pasteText} onChange={(e) => setPasteText(e.target.value)}
              placeholder="Paste the compensation section of your offer letter here…" />
            <button className="btn" disabled={busy || !pasteText.trim()} onClick={decodePaste}>
              {busy ? 'Decoding…' : 'Decode this offer'}
            </button>
            <button className="btn secondary" style={{ marginLeft: 10 }}
              onClick={() => setPasteText(SAMPLE_OFFER_TEXT)}>
              Load sample text
            </button>
          </>
        )}

        {tab === 'manual' && (
          <>
            <div className="form-grid">
              {FORM_FIELDS.map(([key, label, type]) => (
                <div key={key}>
                  <label htmlFor={key}>{label}
                    {(key === 'ctc' || key === 'fixedPay') && Number(form[key]) > 0
                      ? <span className="hint"> = {fmtLakh(Number(form[key]))}</span> : null}
                  </label>
                  <input id={key} type={type} min={type === 'number' ? 0 : undefined}
                    value={form[key] || ''}
                    onChange={(e) => setForm({ ...form, [key]: e.target.value })} />
                </div>
              ))}
            </div>
            <label className="check">
              <input type="checkbox" checked={Boolean(form.joiningClawback)}
                onChange={(e) => setForm({ ...form, joiningClawback: e.target.checked })} />
              Joining bonus must be repaid if I leave early (clawback)
            </label>
            <label className="check">
              <input type="checkbox" checked={Boolean(form.upToVariable)}
                onChange={(e) => setForm({ ...form, upToVariable: e.target.checked })} />
              Variable pay is quoted as “up to”
            </label>
            <button className="btn" onClick={decodeManual}>Decode this offer</button>
          </>
        )}
        {error && <div className="error">{error}</div>}
      </section>

      {result && (
        <section className="card" id="result">
          <h2>Decoded</h2>
          <AnalysisView analysis={result.analysis} source={result.source} />
        </section>
      )}

      <section className="card" id="compare">
        <h2>Compare two offers</h2>
        <p className="sub">The demo moment: a bigger CTC often loses on guaranteed money.</p>
        <div className="form-grid">
          <div>
            <label htmlFor="cmpA">Offer A</label>
            <select id="cmpA" value={compareA} onChange={(e) => setCompareA(e.target.value)}>
              {compareOptions.map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}
            </select>
          </div>
          <div>
            <label htmlFor="cmpB">Offer B</label>
            <select id="cmpB" value={compareB} onChange={(e) => setCompareB(e.target.value)}>
              {compareOptions.map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}
            </select>
          </div>
        </div>
        <button className="btn accent" onClick={runCompare}>Compare</button>

        {comparison && (
          <>
            <table>
              <thead>
                <tr>
                  <th>Metric</th>
                  <th>{comparison.a.offer.company || 'Offer A'}</th>
                  <th>{comparison.b.offer.company || 'Offer B'}</th>
                </tr>
              </thead>
              <tbody>
                {comparison.rows.map((r) => (
                  <tr key={r.metric}>
                    <td>{r.metric}</td>
                    <td className={r.winner === 'a' ? 'win' : ''}>
                      {r.aText}{r.winner === 'a' ? <span className="crown"> ★</span> : ''}
                    </td>
                    <td className={r.winner === 'b' ? 'win' : ''}>
                      {r.bText}{r.winner === 'b' ? <span className="crown"> ★</span> : ''}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            <div className="verdict"><strong>Recommendation:</strong> {comparison.recommendation}</div>
          </>
        )}
      </section>

      <section className="card" id="history">
        <h2>Your decoded offers</h2>
        <p className="sub">Saved only in this browser (localStorage). Nothing is uploaded.</p>
        {history.length === 0 && <p className="sub">No saved offers yet — decode one above and it will appear here for comparison.</p>}
        {history.map((h) => {
          const a = analyseOffer(h.offer);
          return (
            <div key={h.id} className="history-item">
              <div>
                <strong>{h.offer.company || 'Saved offer'}</strong>
                <p>
                  CTC {fmtLakh(a.ctc)} · Guaranteed {fmtLakh(a.guaranteedYear1)} ·
                  In-hand ~{fmtINR(a.monthlyInHand)}/mo · Score {a.transparencyScore}/100 ·
                  {' '}{new Date(h.savedAt).toLocaleDateString('en-IN')}
                </p>
              </div>
              <div>
                <button className="btn small secondary" onClick={() => showAnalysis(h.offer, 'SAVED', false)}>View</button>
                <button className="btn small danger" style={{ marginLeft: 8 }} onClick={() => deleteHistory(h.id)}>Delete</button>
              </div>
            </div>
          );
        })}
      </section>
    </>
  );
}
