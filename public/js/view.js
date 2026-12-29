import { initChrome } from './common.js';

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
  if (params.get('id')) return params.get('id');
  const parts = window.location.pathname.split('/').filter(Boolean);
  const last = parts[parts.length - 1] || '';
  return last === 'view' || last === 'view.html' ? '' : last;
}

async function fetchMeta() {
  const id = getLinkId();
  if (!id) {
    statusEl.textContent = 'Missing link ID in URL.';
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
    statusEl.textContent = `Available (${meta.viewsLeft} view${meta.viewsLeft === 1 ? '' : 's'} left · Expires ${expText}).`;
    if (meta.pw) pwWrap.classList.remove('hidden');
    revealBtn.disabled = false;
  } catch {
    statusEl.textContent = 'Unable to check link status.';
  }
}

async function reveal() {
  if (busy || revealed) return;
  const id = getLinkId();
  if (!id) return;

  busy = true;
  errorEl.textContent = '';
  revealBtn.disabled = true;
  revealBtn.textContent = 'Opening...';

  try {
    const res = await fetch(`/api/links/${encodeURIComponent(id)}/reveal`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ password: pwInput.value })
    });

    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.ct) {
      errorEl.textContent = data.error === 'gone'
        ? 'This link was already used or expired.'
        : `Could not open link (${data.error || res.status}).`;
      statusEl.textContent = 'Link unavailable.';
      return;
    }

    revealed = true;
    imgEl.src = data.ct.startsWith('data:') ? data.ct : `data:image/jpeg;base64,${data.ct}`;
    outputWrap.classList.remove('hidden');
    statusEl.textContent = 'Opened once.';
    viewsLeftEl.textContent = `Remaining views after this open: ${data.viewsLeft}`;
    revealBtn.textContent = 'Opened';
  } catch {
    errorEl.textContent = 'Network error while opening link.';
    revealBtn.disabled = false;
    revealBtn.textContent = 'Reveal Image';
  } finally {
    busy = false;
  }
}

revealBtn.addEventListener('click', reveal);
fetchMeta()
