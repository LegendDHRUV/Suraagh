import { initChrome } from './common.js';
import { decryptRandomKey, decryptWithPassword } from './crypto.js';

initChrome('Protected Document');

const msgEl = document.getElementById('v-msg');
const pwWrap = document.getElementById('pw-wrap');
const pwInput = document.getElementById('v-pw');
const controls = document.getElementById('reveal-controls');
const btnReveal = document.getElementById('btn-reveal');
const btnReport = document.getElementById('btn-report');
const docCard = document.getElementById('doc-card');
const docImg = document.getElementById('doc-img');

const id = new URLSearchParams(location.search).get('i') || '';
const hashParams = new URLSearchParams(location.hash.replace(/^#/, ''));
const keyB64 = hashParams.get('k');
const saltB64 = hashParams.get('s');

let metaInfo = null;
let revealing = false;
let revealed = false;

function fetchWithTimeout(url, options = {}, ms = 8000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), ms);
  return fetch(url, { ...options, signal: controller.signal }).finally(() => clearTimeout(timer));
}

async function init() {
  if (!id || (!keyB64 && !saltB64)) {
    if (msgEl) msgEl.textContent = 'This link is incomplete or missing its decryption key.';
    return;
  }

  try {
    const res = await fetchWithTimeout(`/api/links/${encodeURIComponent(id)}`);
    if (!res.ok) {
      if (msgEl) {
        msgEl.textContent = res.status === 404
          ? 'This link has expired, was deleted, or has already been opened.'
          : `Could not check link status (${res.status}).`;
      }
      return;
    }

    metaInfo = await res.json();
    const expText = new Date(metaInfo.expiresAt * 1000).toLocaleString();
    if (msgEl) {
      msgEl.textContent =
        `Someone shared a protected document with you. Views remaining: ${metaInfo.viewsLeft}. Expires: ${expText}.`;
    }
    if (metaInfo.pw && pwWrap) pwWrap.classList.remove('hidden');
    if (controls) controls.classList.remove('hidden');
  } catch (err) {
    if (msgEl) {
      msgEl.textContent = err?.name === 'AbortError'
        ? 'Checking link status timed out. Refresh to try again.'
        : 'Network error while checking link status.';
    }
  }
}

btnReveal?.addEventListener('click', async () => {
  if (revealing || revealed || !metaInfo) return;
  if (metaInfo.pw && !pwInput?.value.trim()) {
    if (msgEl) msgEl.textContent = 'Please enter the password first.';
    return;
  }

  revealing = true;
  btnReveal.disabled = true;
  btnReveal.textContent = 'Decrypting...';

  try {
    const res = await fetchWithTimeout(`/api/links/${encodeURIComponent(id)}/reveal`, {
      method: 'POST'
    }, 10000);

    if (!res.ok) {
      if (msgEl) msgEl.textContent = 'This link is no longer available.';
      controls?.classList.add('hidden');
      return;
    }

    const { ct, viewsLeft } = await res.json();
    const decrypted = metaInfo.pw
      ? await decryptWithPassword(ct, saltB64, pwInput.value.trim())
      : await decryptRandomKey(ct, keyB64);

    const blob = new Blob([decrypted.bytes], { type: decrypted.meta?.type || 'image/jpeg' });
    if (docImg) docImg.src = URL.createObjectURL(blob);
    docCard?.classList.remove('hidden');
    controls?.classList.add('hidden');
    pwWrap?.classList.add('hidden');
    revealed = true;

    if (msgEl) {
      msgEl.textContent = viewsLeft === 0
        ? 'Document revealed and permanently deleted from the server.'
        : `Document revealed. Views remaining: ${viewsLeft}.`;
    }

    if (viewsLeft === 0) {
      history.replaceState(null, '', location.pathname + location.search);
    }
  } catch (err) {
    if (msgEl) {
      msgEl.textContent = err?.name === 'AbortError'
        ? 'Timed out while revealing document. Try again.'
        : metaInfo.pw
          ? 'Decryption failed — wrong password or corrupted link.'
          : 'Decryption failed — invalid link key.';
    }
    btnReveal.disabled = false;
    btnReveal.textContent = 'Reveal Document';
  } finally {
    revealing = false;
  }
});

btnReport?.addEventListener('click', async () => {
  if (!window.confirm('Report and immediately delete this link?')) return;
  await fetchWithTimeout(`/api/links/${encodeURIComponent(id)}/report`, { method: 'POST' });
  controls?.classList.add('hidden');
  if (msgEl) msgEl.textContent = 'Thank you. This link has been removed.';
});

init();