import { initChrome, APP_CONFIG, toast } from './common.js';
import { analyze, SHORTENERS } from './scam-rules.js';

initChrome('X-Ray');

const $ = id => document.getElementById(id);

const dropzone = $('xray-dropzone');
const fileInput = $('xray-file');
const fileNameEl = $('xray-file-name');
const textInput = $('xray-input');
const turnstileBox = $('xray-turnstile');
const btnRun = $('btn-xray-run');
const btnPaste = $('btn-xray-paste');
const btnClear = $('btn-xray-clear');
const statusEl = $('xray-status');

const resultCard = $('scam-result');
const scoreEl = $('res-score');
const badgeEl = $('res-badge');
const summaryEl = $('res-summary');
const unshortenedEl = $('xray-unshortened');
const reasonsEl = $('res-reasons');

const qrBody = $('xray-qr-body');
const domainBody = $('xray-domain-body');
const forensicsBody = $('xray-forensics-body');
const explainNote = $('xray-explain-note');
const explainBody = $('xray-explain-body');
const scrubbedEl = $('xray-scrubbed');
const btnEn = $('btn-xray-en');
const btnHi = $('btn-xray-hi');
const btnCard = $('btn-xray-card');

let selectedFile = null;
let lastReport = null;
let explainLang = 'en';
let turnstileWidgetId = null;
let turnstileToken = '';
const aiCache = new Map();

function mountTurnstile(attempts = 0) {
  if (turnstileWidgetId !== null || !turnstileBox) return;
  if (window.turnstile && typeof window.turnstile.render === 'function') {
    turnstileWidgetId = window.turnstile.render(turnstileBox, {
      sitekey: APP_CONFIG.turnstileSiteKey,
      callback: token => { turnstileToken = token; },
      'expired-callback': () => { turnstileToken = ''; },
      'error-callback': () => { turnstileToken = ''; }
    });
    return;
  }
  if (attempts < 25) setTimeout(() => mountTurnstile(attempts + 1), 200);
}

mountTurnstile();

function addLines(host, rows) {
  host.replaceChildren();
  for (const [label, value, tone] of rows) {
    const p = document.createElement('p');
    p.style.margin = '0';
    p.style.fontSize = '0.88rem';
    if (label) {
      const b = document.createElement('strong');
      b.style.color = 'var(--ink)';
      b.textContent = label + ': ';
      p.appendChild(b);
    }
    const span = document.createElement('span');
    span.textContent = value;
    if (tone === 'bad') span.style.color = 'var(--bad)';
    if (tone === 'warn') span.style.color = 'var(--warn)';
    if (tone === 'good') span.style.color = 'var(--good)';
    p.appendChild(span);
    host.appendChild(p);
  }
}

function scrubPii(raw) {
  return String(raw || '')
    .replace(/\b[A-Z]{5}\d{4}[A-Z]\b/gi, '[PAN_REDACTED]')
    .replace(/\b\d{4}[\s-]?\d{4}[\s-]?\d{4}\b/g, '[ID_NUMBER_REDACTED]')
    .replace(/(?:\+91[\s-]?)?[6-9]\d{9}\b/g, '[PHONE_REDACTED]')
    .replace(/\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi, '[EMAIL_REDACTED]')
    .replace(/\b\d{13,18}\b/g, '[ACCOUNT_REDACTED]');
}

function extractUrls(text) {
  const matches = String(text || '').match(/\b(?:https?:\/\/|www\.)[^\s<>"')]+/gi) || [];
  return [...new Set(matches.map(u => u.replace(/[.,;!?]+$/, '')))];
}

function detectHomoglyphs(urls) {
  const signals = [];
  for (const raw of urls) {
    try {
      const u = new URL(raw.startsWith('http') ? raw : 'https://' + raw);
      if (/[^\x00-\x7F]/.test(u.hostname)) {
        signals.push({
          id: 'unicode_homoglyph',
          label: 'Domain uses disguised non-English lookalike characters',
          evidence: u.hostname,
          weight: 35,
          en: 'Attackers swap standard letters with foreign lookalike characters to spoof trusted brands.',
          hi: 'Scammers asli brand jaisa dikhne ke liye nakli lookalike aksharon ka istemaal kar rahe hain.'
        });
      }
    } catch {}
  }
  return signals;
}

async function decodeQrFromImage(file) {
  if (!file || !('BarcodeDetector' in window)) {
    return { supported: Boolean('BarcodeDetector' in window), raw: '' };
  }
  try {
    const detector = new window.BarcodeDetector({ formats: ['qr_code'] });
    const bitmap = await createImageBitmap(file);
    const codes = await detector.detect(bitmap);
    bitmap.close();
    const raw = codes && codes[0] && codes[0].rawValue ? String(codes[0].rawValue).trim() : '';
    return { supported: true, raw };
  } catch {
    return { supported: false, raw: '' };
  }
}

function inspectUpiPayload(raw) {
  const match = String(raw || '').match(/upi:\/\/(?:pay|collect|mandate)\?[^\s"'<>]+/i);
  if (!match) return null;

  let u;
  try {
    u = new URL(match[0]);
  } catch {
    return null;
  }

  const pa = u.searchParams.get('pa') || '';
  const pn = u.searchParams.get('pn') || 'Not specified';
  const am = u.searchParams.get('am') || '';
  const mc = u.searchParams.get('mc') || '';
  const tn = u.searchParams.get('tn') || '';

  const signals = [
    {
      id: 'upi_outgoing_qr',
      label: 'Outgoing UPI Payment QR (Scanning debits your account)',
      evidence: pa || match[0].slice(0, 50),
      weight: 25,
      en: 'Scanning a UPI QR code always sends money OUT of your account. Never scan a QR to receive money.',
      hi: 'UPI QR scan karne se paise aapke account se katte hain, aate nahi. Refund ke liye kabhi QR scan na karein.'
    }
  ];

  if (am && Number(am) > 0) {
    signals.push({
      id: 'upi_locked_amount',
      label: `Pre-filled payment amount locked in QR: ₹${am}`,
      evidence: `am=${am} to ${pa}`,
      weight: 30,
      en: `This QR auto-fills ₹${am} to be deducted as soon as you enter your UPI PIN.`,
      hi: `Is QR me ₹${am} pehle se set hai — UPI PIN daalte hi itne paise kat jayenge.`
    });
  }

  if (!mc || mc === '0000') {
    signals.push({
      id: 'upi_unverified_merchant',
      label: 'Personal / unverified UPI ID (No merchant category code)',
      evidence: `pa=${pa} (mc=${mc || 'none'})`,
      weight: 15,
      en: 'This QR points to a personal account rather than a verified business merchant.',
      hi: 'Yeh QR kisi verified company ka nahi balki ek personal account ka hai.'
    });
  }

  if (/(refund|cashback|support|helpline|kyc|customs|police|sbi|hdfc|icici|amazon|flipk art)/i.test(pa)) {
    signals.push({
      id: 'upi_impersonation_vpa',
      label: 'UPI handle uses deceptive support/refund/brand keywords',
      evidence: pa,
      weight: 35,
      en: 'Official banks and companies never process refunds or KYC via personal @okaxis / @ybl / @paytm handles.',
      hi: 'Asli banks ya companies refund ya KYC ke naam par personal UPI ID par paise nahi maangti.'
    });
  }

  return { pa, pn, am, mc, tn, signals };
}

async function inspectImageForensics(file) {
  if (!file) return null;
  const slice = file.slice(0, 131072);
  const buf = await slice.arrayBuffer();
  const u8 = new Uint8Array(buf);

  let format = 'Unknown';
  if (u8[0] === 0xff && u8[1] === 0xd8 && u8[2] === 0xff) format = 'JPEG';
  else if (u8[0] === 0x89 && u8[1] === 0x50 && u8[2] === 0x4e && u8[3] === 0x47) format = 'PNG';
  else if (u8[0] === 0x52 && u8[1] === 0x49 && u8[2] === 0x46 && u8[3] === 0x46) format = 'WEBP';

  const ascii = new TextDecoder('latin1').decode(u8);
  const editors = [
    'Adobe Photoshop', 'Photoshop', 'Canva', 'PicsArt', 'GIMP',
    'Snapseed', 'PixelLab', 'Lightroom', 'Fotor', 'InShot', 'Illustrator'
  ];
  const foundEditor = editors.find(ed => ascii.toLowerCase().includes(ed.toLowerCase())) || '';
  const hasExif = ascii.includes('Exif\0\0') || ascii.includes('GPSInfo');
  const urlsInMeta = extractUrls(ascii).filter(u => !/ns\.adobe\.com|w3\.org|purl\.org|iptc\.org/i.test(u));

  const signals = [];
  if (foundEditor) {
    signals.push({
      id: 'edited_image_header',
      label: `Image modified with editing software (${foundEditor})`,
      evidence: `Header signature: ${foundEditor}`,
      weight: 25,
      en: 'Editing software signatures inside a payment receipt, bank screenshot, or offer letter indicate possible forgery.',
      hi: `Is image ko ${foundEditor} se edit kiya gaya hai. Payment receipt ya offer letter ho to yeh nakli ho sakta hai.`
    });
  }

  return {
    format,
    sizeKb: Math.round(file.size / 1024),
    foundEditor,
    hasExif,
    urlsInMeta,
    signals
  };
}

async function expandAndCheckDomain(urls) {
  if (!urls.length) return { unshortened: null, domainInfo: null, expandedUrls: [] };

  const expandedUrls = [...urls];
  let unshortened = null;
  let targetUrl = urls[0];

  try {
    const firstHost = new URL(targetUrl.startsWith('http') ? targetUrl : 'https://' + targetUrl)
      .hostname.toLowerCase().replace(/^www\./, '');
    if (SHORTENERS.includes(firstHost)) {
      const res = await fetch('/api/unshorten', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ url: targetUrl })
      });
      if (res.ok) {
        const data = await res.json();
        if (data.final && data.final !== targetUrl) {
          unshortened = { from: targetUrl, to: data.final, hops: data.hops || 1 };
          targetUrl = data.final;
          expandedUrls.push(data.final);
        }
      }
    }
  } catch {}

  try {
    const res = await fetch('/api/domain-check', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ url: targetUrl })
    });
    if (!res.ok) return { unshortened, domainInfo: { targetUrl, error: true }, expandedUrls };
    const data = await res.json();
    return { unshortened, domainInfo: { targetUrl, ...data }, expandedUrls };
  } catch {
    return { unshortened, domainInfo: { targetUrl, error: true }, expandedUrls };
  }
}

function buildLocalExplanation(report, lang) {
  const { reasons, score } = report;
  if (!reasons.length) {
    return lang === 'hi'
      ? 'Is message, QR ya link me koi bada technical scam signal nahi mila. Phir bhi kisi anjaan vyakti ko OTP, UPI PIN ya advance fee na dein.'
      : 'No known scam patterns, malicious QR traps, or newly registered domains were detected. Still never share an OTP, UPI PIN, or advance fee with strangers.';
  }
  const header = lang === 'hi'
    ? `X-Ray Risk Score ${score}/100 hai. Yeh mukhya khatre mile hain:\n\n`
    : `X-Ray Risk Score is ${score}/100. Key warnings detected:\n\n`;
  const bullets = reasons
    .slice(0, 5)
    .map(r => `• ${lang === 'hi' ? (r.hi || r.en) : r.en}`)
    .join('\n');
  return header + bullets;
}

async function updateExplanation(lang) {
  explainLang = lang;
  if (!lastReport) return;

  const cacheKey = `${lastReport.key}:${lang}`;
  if (aiCache.has(cacheKey)) {
    const cached = aiCache.get(cacheKey);
    explainNote.textContent = cached.note;
    explainBody.textContent = cached.text;
    return;
  }

  const localFallback = buildLocalExplanation(lastReport, lang);
  explainBody.textContent = localFallback;
  explainNote.textContent = turnstileToken
    ? 'Generating AI plain-language breakdown...'
    : 'Instant on-device signal breakdown (complete verification check above for optional AI summary).';

  if (!turnstileToken) return;

  const token = turnstileToken;
  turnstileToken = '';
  if (window.turnstile && turnstileWidgetId !== null) {
    try { window.turnstile.reset(turnstileWidgetId); } catch {}
  }

  try {
    const res = await fetch('/api/explain', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        text: lastReport.scrubbed,
        reasons: lastReport.reasons.map(r => r.label),
        score: lastReport.score,
        lang,
        turnstile: token
      })
    });
    if (res.ok) {
      const data = await res.json();
      const aiText = data.explanation || data.text || '';
      if (aiText) {
        const entry = {
          note: 'AI-assisted explanation generated from privacy-scrubbed text.',
          text: aiText
        };
        aiCache.set(cacheKey, entry);
        if (explainLang === lang) {
          explainNote.textContent = entry.note;
          explainBody.textContent = entry.text;
        }
        return;
      }
    }
  } catch {}
  if (explainLang === lang) explainNote.textContent = 'AI summary unavailable. Showing the on-device breakdown.';
}

function setSelectedFile(file) {
  selectedFile = file || null;
  if (dropzone) dropzone.classList.toggle('has-file', Boolean(selectedFile));
  fileNameEl.textContent = selectedFile ? `${selectedFile.name} (${Math.round(selectedFile.size / 1024)} KB)` : '';
}

async function executeXray() {
  const userText = textInput.value.trim();
  if (!selectedFile && !userText) {
    statusEl.textContent = 'Upload/paste a QR or receipt image, or enter a link/message first.';
    return;
  }
  btnRun.disabled = true;
  btnRun.textContent = 'Scanning...';
  statusEl.textContent = 'Running local QR & binary forensics + live domain radar...';

  try {
    const [qrInfo, forensics] = await Promise.all([
      decodeQrFromImage(selectedFile),
      inspectImageForensics(selectedFile)
    ]);

    let combinedText = userText;
    if (qrInfo.raw && !combinedText.includes(qrInfo.raw)) {
      combinedText = combinedText ? `${combinedText}\n${qrInfo.raw}` : qrInfo.raw;
      textInput.value = combinedText;
    }

    const initialUrls = [...new Set([
      ...extractUrls(combinedText),
      ...(forensics?.urlsInMeta || [])
    ])];

    const { unshortened, domainInfo, expandedUrls } = await expandAndCheckDomain(initialUrls);
    const upiInfo = inspectUpiPayload(combinedText);
    const baseAnalysis = analyze(combinedText, expandedUrls);
    const homoglyphSignals = detectHomoglyphs(expandedUrls);

    const mergedMap = new Map();
    for (const r of baseAnalysis.reasons) mergedMap.set(r.id, r);
    for (const r of homoglyphSignals) mergedMap.set(r.id, r);
    for (const r of (upiInfo?.signals || [])) mergedMap.set(r.id, r);
    for (const r of (forensics?.signals || [])) mergedMap.set(r.id, r);
    for (const r of (domainInfo?.signals || [])) mergedMap.set(r.id, r);

    const reasons = [...mergedMap.values()].sort((a, b) => b.weight - a.weight);
    const score = Math.min(100, reasons.reduce((sum, r) => sum + (r.weight || 0), 0));
    const level = score >= 60 ? 'high' : score >= 30 ? 'suspicious' : 'low';

    scoreEl.textContent = String(score);
    const some = level === 'low' && reasons.length > 0;
    badgeEl.className = 'pill ' + (level === 'high' ? 'pill-bad' : level === 'suspicious' || some ? 'pill-warn' : 'pill-good');
    badgeEl.textContent =
      level === 'high' ? 'HIGH THREAT DETECTED' :
      level === 'suspicious' ? 'SUSPICIOUS SIGNALS' : some ? 'CHECK BEFORE ACTING' : 'NO WARNING SIGNS FOUND';

    summaryEl.textContent =
      level === 'high' ? 'Multiple high-risk signals found. Do not pay, scan, or click.' :
      level === 'suspicious' ? 'Proceed with caution — verify through an official app or helpline.' :
      some ? 'We found a warning sign. Verify with the real company before you reply or pay.' :
      'No known warning signs found. That does not prove it is safe.';

    if (unshortened) {
      unshortenedEl.classList.remove('hidden');
      unshortenedEl.textContent = `Expanded short link (${unshortened.hops} hop${unshortened.hops === 1 ? '' : 's'}): ${unshortened.to}`;
    } else {
      unshortenedEl.classList.add('hidden');
    }

    if (upiInfo) {
      addLines(qrBody, [
        ['Type', 'UPI Payment QR (Sends Money Out)', 'bad'],
        ['Payee VPA', upiInfo.pa, 'warn'],
        ['Name written in QR (not verified)', upiInfo.pn, ''],
        ['Locked Amount', upiInfo.am ? `₹${upiInfo.am} (Auto-debited)` : 'None', upiInfo.am ? 'bad' : ''],
        ['Merchant Code', upiInfo.mc && upiInfo.mc !== '0000' ? `Verified (${upiInfo.mc})` : 'Personal Account (Unverified)', upiInfo.mc && upiInfo.mc !== '0000' ? 'good' : 'warn']
      ]);
    } else if (qrInfo.raw) {
      addLines(qrBody, [
        ['Decoded QR', qrInfo.raw.slice(0, 140), 'warn'],
        ['Format', 'URL / Text QR Payload', '']
      ]);
    } else if (selectedFile) {
      addLines(qrBody, [
        ['QR Status', qrInfo.supported ? 'No QR code detected in image' : 'Auto-QR unavailable in this browser (paste QR text above)', '']
      ]);
    } else {
      addLines(qrBody, [['QR Status', 'Text/URL mode (no image uploaded)', '']]);
    }

    if (domainInfo && !domainInfo.error) {
      const ageLabel = typeof domainInfo.ageDays === 'number'
        ? `${domainInfo.ageDays} days old (${domainInfo.createdAt.slice(0, 10)})`
        : 'Unavailable';
      const ageTone = typeof domainInfo.ageDays === 'number'
        ? (domainInfo.ageDays <= 14 ? 'bad' : domainInfo.ageDays <= 60 ? 'warn' : 'good')
        : '';
      addLines(domainBody, [
        ['Host', domainInfo.host, ''],
        ['Domain Age', ageLabel, ageTone],
        ['Registrar', domainInfo.registrar || 'Unknown', ''],
        ['DNS / Mail', `${domainInfo.hasA ? 'Live IP' : 'No A record'} · ${domainInfo.hasMx ? 'MX verified' : 'No MX'}`, domainInfo.hasMx ? 'good' : 'warn']
      ]);
    } else if (expandedUrls.length) {
      addLines(domainBody, [['Target', expandedUrls[0], 'warn'], ['Radar', 'Could not query RDAP for this host', '']]);
    } else {
      addLines(domainBody, [['Domain Radar', 'No web link detected', '']]);
    }

    if (forensics) {
      addLines(forensicsBody, [
        ['File', `${forensics.format} (${forensics.sizeKb} KB)`, ''],
        ['Tampering Check', forensics.foundEditor ? `Edited with ${forensics.foundEditor}` : 'No editing software tags found', forensics.foundEditor ? 'bad' : 'good'],
        ['EXIF / GPS', forensics.hasExif ? 'Camera metadata present' : 'Clean / stripped', forensics.hasExif ? 'warn' : 'good']
      ]);
    } else {
      addLines(forensicsBody, [['File Forensics', 'Upload or paste a screenshot to inspect headers', '']]);
    }

    reasonsEl.replaceChildren();
    if (!reasons.length) {
      const li = document.createElement('li');
      li.textContent = 'No technical red flags triggered across text, QR, domain age, or file header checks.';
      reasonsEl.appendChild(li);
    } else {
      for (const r of reasons) {
        const li = document.createElement('li');
        li.textContent = `${r.label} (+${r.weight}) — ${r.evidence}`;
        reasonsEl.appendChild(li);
      }
    }

    const scrubbed = scrubPii(combinedText);
    scrubbedEl.textContent = scrubbed || '(Image-only scan — no text transmitted)';

    lastReport = {
      key: `${score}:${reasons.map(r => r.id).join(',')}`,
      score,
      level,
      reasons,
      scrubbed
    };
    await updateExplanation(explainLang);

    resultCard.classList.remove('hidden');
    resultCard.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    statusEl.textContent = 'X-Ray scan complete.';
  } finally {
    btnRun.disabled = false;
    btnRun.textContent = 'Run X-Ray';
  }
}
fileInput.addEventListener('change', () => {
  const file = fileInput.files && fileInput.files[0];
  setSelectedFile(file);
  if (file) executeXray();
});

document.addEventListener('paste', e => {
  const items = e.clipboardData && e.clipboardData.items;
  if (!items) return;
  for (const item of items) {
    if (item.type && item.type.startsWith('image/')) {
      const blob = item.getAsFile();
      if (blob) {
        const file = new File([blob], 'pasted-screenshot.png', { type: blob.type });
        setSelectedFile(file);
        toast('Screenshot pasted from clipboard');
        executeXray();
        break;
      }
    }
  }
});

btnRun.addEventListener('click', executeXray);

btnPaste.addEventListener('click', async () => {
  try {
    const clip = await navigator.clipboard.readText();
    if (clip) {
      textInput.value = clip;
      toast('Pasted from clipboard');
    }
  } catch {
    textInput.focus();
    statusEl.textContent = 'Clipboard permission blocked — press Ctrl+V directly.';
  }
});

btnClear.addEventListener('click', () => {
  setSelectedFile(null);
  fileInput.value = '';
  textInput.value = '';
  statusEl.textContent = '';
  unshortenedEl.classList.add('hidden');
  resultCard.classList.add('hidden');
});

document.querySelectorAll('[data-xray-sample]').forEach(chip => {
  chip.addEventListener('click', () => {
    textInput.value = chip.dataset.xraySample;
    executeXray();
  });
});

btnEn.addEventListener('click', () => updateExplanation('en')); btnHi.addEventListener('click', () => updateExplanation('hi'));

btnCard.addEventListener('click', () => {
  if (!lastReport) return;
  const c = document.createElement('canvas');
  c.width = 900;
  c.height = 520;
  const g = c.getContext('2d');

  g.fillStyle = '#F7F3EC';
  g.fillRect(0, 0, c.width, c.height);

  const accent = lastReport.level === 'high' ? '#FF4D6D' : lastReport.level === 'suspicious' ? '#FFB020' : '#2EE6A6';
  g.strokeStyle = accent;
  g.lineWidth = 6;
  g.strokeRect(24, 24, c.width - 48, c.height - 48);

  g.fillStyle = '#E8404C';
  g.font = 'bold 20px monospace';
  g.fillText('SURAAGH · THREAT X-RAY ALERT', 54, 78);

  g.fillStyle = accent;
  g.font = 'bold 54px system-ui, sans-serif';
  g.fillText(`RISK SCORE: ${lastReport.score} / 100`, 54, 152);

  g.fillStyle = '#F5F5FB';
  g.font = '600 24px system-ui, sans-serif';
  const lines = lastReport.reasons.slice(0, 3).map(r => `• ${r.label}`);
  if (!lines.length) lines.push('• No high-risk signals detected');
  lines.forEach((line, i) => g.fillText(line.slice(0, 58), 54, 225 + i * 52));

  g.fillStyle = '#A1A1BC';
  g.font = '20px monospace';
  g.fillText('Never share OTP/UPI PIN or scan a QR to receive money · Helpline 1930', 54, 455);

  c.toBlob(async blob => {
    if (!blob) return;
    const file = new File([blob], 'suraagh-xray-alert.png', { type: 'image/png' });
    try {
      if (navigator.share && navigator.canShare && navigator.canShare({ files: [file] })) {
        await navigator.share({ files: [file], title: 'Suraagh X-Ray Alert' });
        return;
      }
    } catch (err) {
      if (err && err.name === 'AbortError') return;
    }
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'suraagh-xray-alert.png';
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    toast('Warning card downloaded');
  }, 'image/png');
});

async function checkIncomingShare() {
  const params = new URLSearchParams(location.search);
  const sharedText = [params.get('title'), params.get('text'), params.get('url')].filter(Boolean).join('\n').trim();
  if (sharedText) textInput.value = sharedText;

  if (params.get('shared') === '1' && 'caches' in window) {
    try {
      const cache = await caches.open('share-target');
      const imgRes = await cache.match('/shared-image');
      if (imgRes) {
        const blob = await imgRes.blob();
        setSelectedFile(new File([blob], 'shared-screenshot.jpg', { type: blob.type || 'image/jpeg' }));
        await cache.delete('/shared-image');
      }
      const metaRes = await cache.match('/shared-meta');
      if (metaRes) {
        const meta = await metaRes.json();
        const extra = [meta.title, meta.text, meta.url].filter(Boolean).join('\n').trim();
        if (extra && !textInput.value) textInput.value = extra;
        await cache.delete('/shared-meta');
      }
    } catch {}
  }

  if (selectedFile || textInput.value.trim()) {
    executeXray();
  }
}

checkIncomingShare();
