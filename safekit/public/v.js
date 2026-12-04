import { initChrome } from './common.js';
import { decryptRandomKey, decryptWithPassword } from './crypto.js';

initChrome('View Protected Link');

const statusEl = document.getElementById('status');
const pwWrap = document.getElementById('pw-wrap');
const pwInput = document.getElementById('view-pw');
const revealBtn = document.getElementById('btn-reveal');
const errorEl = document.getElementById('view-error');
const outputWrap = document.getElementById('output-wrap');
const imgEl = document.getElementById('revealed-img');
const viewsLeftEl = document.getElementById('views-left');

let busy = false;
let revealed = false;

function getLinkId() {
  const params = new URLSearchParams(window.location.search);
  return params.get('i') || params.get('id') || '';
}

function parseFragment() {
  const raw = window.location.hash.startsWith('#') ? window.location.hash.slice(1) : '';
  const params = new URLSearchParams(raw);
  return {
    keyB64: params.get('k') || '',
    saltB64: params.get('s') || ''
  };
}

async function fetchMeta() {
  const id = getLinkId();
  if (!id) {
    statusEl.textContent = 'Missing link ID (?i=...).';
    return;
  }

  try {
    const res = await fetch(`/api/links/${encodeURIComponent(id)}`);
    if (!res.ok) {
      statusEl.textContent = 'This link has expired or already reached its view limit.';
      return;
    }

    const meta = await res.json();
    const expText = meta.expiresAt ? new Date(meta.expiresAt * 1000).toLocaleString() : 'soon';
    statusEl.textContent = `Ready — ${meta.viewsLeft} view${meta.viewsLeft === 1 ? '' : 's'} remaining · Expires ${expText}.`;

    const frag = parseFragment();
    if (meta.pw || frag.saltB64) {
      pwWrap.classList.remove('hidden');
    }
    revealBtn.disabled = false;
  } catch {
    statusEl.textContent = 'Unable to check link status.';
  }
}

async function decodeCiphertext(ct, password) {
  const frag = parseFragment();
  let plain;

  if (frag.saltB64) {
    plain = await decryptWithPassword(ct, frag.saltB64, password);
  } else if (frag.keyB64) {
    plain = await decryptRandomKey(ct, frag.keyB64);
  } else {
    throw new Error('missing_key_fragment');
  }

  if (typeof plain === 'string') {
    return plain.startsWith('data:') ? plain : `data:image/jpeg;base64,${plain}`;
  }

  const bytes = plain?.bytes instanceof Uint8Array
    ? plain.bytes
    : plain instanceof Uint8Array
      ? plain
      : new Uint8Array(plain);
  const mime = plain?.meta?.type || 'image/jpeg';
  const blob = new Blob([bytes], { type: mime });
  return URL.createObjectURL(blob);
}

async function handleReveal() {
  if (busy || revealed) return;
  const id = getLinkId();
  if (!id) return;

  const frag = parseFragment();
  const password = pwInput.value;
  if (frag.saltB64 && !password) {
    errorEl.textContent = 'Please enter the password for this link.';
    return;
  }

  busy = true;
  errorEl.textContent = '';
  revealBtn.disabled = true;
  revealBtn.textContent = 'Decrypting...';

  try {
    const res = await fetch(`/api/links/${encodeURIComponent(id)}/reveal`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ password })
    });

    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.ct) {
      errorEl.textContent = data.error === 'gone'
        ? 'This link was already used or expired.'
        : `Could not open link (${data.error || res.status}).`;
      statusEl.textContent = 'Link unavailable.';
      return;
    }

    imgEl.src = await decodeCiphertext(data.ct, password);
    revealed = true;
    outputWrap.classList.remove('hidden');
    statusEl.textContent = 'Opened once.';
    viewsLeftEl.textContent = `Views remaining after this open: ${data.viewsLeft}`;
    revealBtn.textContent = 'Opened';
  } catch (err) {
    errorEl.textContent = `Could not decrypt link (${err?.message || 'decrypt_error'}).`;
    revealBtn.disabled = false;
    revealBtn.textContent = 'Reveal Image';
  } finally {
    busy = false;
  }
}

revealBtn.addEventListener('click', handleReveal);
fetchMeta();