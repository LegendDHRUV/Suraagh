import { initChrome, APP_CONFIG } from './common.js';
import { scrub, extractUrls } from './scrub.js';
import { analyze, SHORTENERS } from './scam-rules.js';
import { makeWarningCard, shareWarningCard } from './card.js';
 
initChrome('Scam Guard');
 
const inputEl = document.getElementById('scam-input');
const resSection = document.getElementById('scam-result');
const scoreEl = document.getElementById('res-score');
const badgeEl = document.getElementById('res-badge');
const summaryEl = document.getElementById('res-summary');
const unshEl = document.getElementById('res-unshortened');
const reasonsEl = document.getElementById('res-reasons');
const explainNote = document.getElementById('res-explain-note');
const explainBody = document.getElementById('res-explain-body');
const scrubbedEl = document.getElementById('res-scrubbed');
 
let latestAnalysis = null;
let currentLang = 'en';
let explanation = { en: '', hi: '' };
let tsWidget = null;
let tsToken = '';
 
window.addEventListener('load', () => {
  if (window.turnstile) {
    tsWidget = window.turnstile.render('#scam-turnstile', {
      sitekey: APP_CONFIG.turnstileSiteKey,
      callback: tok => { tsToken = tok; }
    });
  }
});
 
function renderAnalysis(result) {
  latestAnalysis = result;
  scoreEl.textContent = String(result.score);
  badgeEl.className = 'pill ' + (result.level === 'high' ? 'pill-bad' : result.level === 'suspicious' ? 'pill-warn' : 'pill-good');
  badgeEl.textContent = result.level === 'high' ? 'HIGH RISK' : result.level === 'suspicious' ? 'SUSPICIOUS' : 'LOW WARNING SIGNS';
 
  summaryEl.textContent =
    result.level === 'high'
      ? 'This message has multiple scam warning signs. Do not click, reply, or pay.'
      : result.level === 'suspicious'
      ? 'This has warning signs. Verify directly using the official app or website.'
      : 'Few automated warning signs matched, but stay cautious. Never share OTP or UPI PIN.';
 
  reasonsEl.replaceChildren();
  if (!result.reasons.length) {
    const li = document.createElement('li');
    li.textContent = 'No specific rule triggers matched.';
    reasonsEl.appendChild(li);
  } else {
    for (const r of result.reasons) {
      const li = document.createElement('li');
      const strong = document.createElement('strong');
      strong.textContent = r.label;
      li.append(strong, ` (+${r.weight}) — "${r.evidence}"`);
      reasonsEl.appendChild(li);
    }
  }
 
  explanation = {
    en: result.reasons.length
      ? result.reasons.map(r => `• ${r.en}`).join('\n')
      : '• No known scam patterns triggered. Still verify through official channels before paying or clicking.',
    hi: result.reasons.length
      ? result.reasons.map(r => `• ${r.hi}`).join('\n')
      : '• Koi aam scam pattern nahi mila, phir bhi savdhan rahein. OTP ya UPI PIN kabhi mat batayein.'
  };
  explainBody.textContent = explanation[currentLang];
  resSection.classList.remove('hidden');
}
 
document.getElementById('btn-lang-en').addEventListener('click', () => {
  currentLang = 'en';
  explainBody.textContent = explanation.en;
});
document.getElementById('btn-lang-hi').addEventListener('click', () => {
  currentLang = 'hi';
  explainBody.textContent = explanation.hi;
});
 
document.getElementById('btn-paste').addEventListener('click', async () => {
  try { inputEl.value = await navigator.clipboard.readText(); } catch {}
});
document.getElementById('btn-clear-scam').addEventListener('click', () => {
  inputEl.value = '';
  resSection.classList.add('hidden');
});
 
document.getElementById('btn-check').addEventListener('click', async () => {
  const raw = inputEl.value.trim();
  if (!raw) return;
 
  const urls = extractUrls(raw);
  const scrubbed = scrub(raw);
  scrubbedEl.textContent = scrubbed;
  unshEl.classList.add('hidden');
 
  let result = analyze(raw, urls);
  renderAnalysis(result);
  explainNote.textContent = 'Instant local security rule check complete.';
 
  const expandedUrls = [...urls];
  const expandedNotes = [];
  for (const u of urls) {
    try {
      const host = new URL(u.startsWith('http') ? u : 'https://' + u).hostname.replace(/^www\./, '');
      if (SHORTENERS.includes(host)) {
        const res = await fetch('/api/unshorten', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ url: u })
        });
        if (res.ok) {
          const data = await res.json();
          if (data.final && data.final !== u) {
            expandedUrls.push(data.final);
            expandedNotes.push(`${u} -> ${data.final}`);
          }
        }
      }
    } catch {}
  }
  if (expandedNotes.length) {
    unshEl.textContent = 'Expanded short link(s): ' + expandedNotes.join(' | ');
    unshEl.classList.remove('hidden');
    result = analyze(raw, expandedUrls);
    renderAnalysis(result);
  }
 
  if (tsToken) {
    explainNote.textContent = 'Fetching optional plain-language AI breakdown...';
    try {
      const res = await fetch('/api/explain', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ text: scrubbed, reasons: result.reasons, turnstile: tsToken })
      });
      const data = await res.json();
      if (data.ai && data.en) {
        explanation = { en: data.en, hi: data.hi || explanation.hi };
        explainBody.textContent = explanation[currentLang];
        explainNote.textContent = data.cached ? 'AI explanation (cached).' : 'AI explanation loaded.';
      } else {
        explainNote.textContent = data.note || 'Showing instant rule-based explanation.';
      }
    } catch {
      explainNote.textContent = 'Offline / AI unavailable — showing instant rule-based explanation.';
    } finally {
      if (window.turnstile && tsWidget !== null) {
        window.turnstile.reset(tsWidget);
        tsToken = '';
      }
    }
  }
});
 
document.getElementById('btn-card').addEventListener('click', async () => {
  if (!latestAnalysis) return;
  const blob = await makeWarningCard(latestAnalysis);
  await shareWarningCard(blob);
});
