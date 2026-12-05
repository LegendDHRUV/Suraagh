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
let fetched = null;
let revealing = false;
let shieldController = null;

async function renderProtectedCanvas(blob) {
  if (shieldController) shieldController.abort();
  shieldController = new AbortController();
  const { signal } = shieldController;

  docImg.classList.add('hidden');
  docImg.removeAttribute('src');

  const oldStage = docCard.querySelector('.shield-stage');
  if (oldStage) oldStage.remove();

  const stage = document.createElement('div');
  stage.className = 'shield-stage is-locked';
  stage.tabIndex = 0;

  const canvas = document.createElement('canvas');
  canvas.className = 'shield-canvas';

  const curtain = document.createElement('div');
  curtain.className = 'shield-curtain';
  const title = document.createElement('strong');
  title.textContent = 'Protected View';
  const hint = document.createElement('span');
  hint.textContent = 'Press and hold here to view';
  curtain.append(title, hint);

  stage.append(canvas, curtain);
  docCard.prepend(stage);

  const ctx = canvas.getContext('2d');
  if (typeof createImageBitmap === 'function') {
    const bitmap = await createImageBitmap(blob);
    canvas.width = bitmap.width;
    canvas.height = bitmap.height;
    ctx.drawImage(bitmap, 0, 0);
    bitmap.close();
  } else {
    const url = URL.createObjectURL(blob);
    await new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => {
        canvas.width = img.naturalWidth;
        canvas.height = img.naturalHeight;
        ctx.drawImage(img, 0, 0);
        URL.revokeObjectURL(url);
        resolve();
      };
      img.onerror = (err) => {
        URL.revokeObjectURL(url);
        reject(err);
      };
      img.src = url;
    });
  }

  const lock = () => stage.classList.add('is-locked');
  const unlock = (e) => {
    if (e) e.preventDefault();
    if (document.visibilityState === 'visible') {
      stage.classList.remove('is-locked');
    }
  };

  stage.addEventListener('pointerdown', unlock, { signal });
  stage.addEventListener('pointerup', lock, { signal });
  stage.addEventListener('pointercancel', lock, { signal });
  stage.addEventListener('pointerleave', lock, { signal });
  stage.addEventListener('contextmenu', (e) => e.preventDefault(), { signal });
  stage.addEventListener('dragstart', (e) => e.preventDefault(), { signal });

  window.addEventListener('pointerup', lock, { signal });
  window.addEventListener('pointercancel', lock, { signal });
  window.addEventListener('blur', lock, { signal });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) lock();
  }, { signal });

  const blockCaptureKey = (e) => {
    const key = (e.key || '').toLowerCase();
    const mod = e.ctrlKey || e.metaKey;
    const blocked =
      e.key === 'PrintScreen' ||
      (mod && ['s', 'p', 'u'].includes(key)) ||
      (mod && e.shiftKey && ['3', '4', '5', 's', 'i'].includes(key));

    if (blocked) {
      e.preventDefault();
      lock();
      if (e.key === 'PrintScreen' && navigator.clipboard?.writeText) {
        navigator.clipboard.writeText('').catch(() => {});
      }
      msgEl.textContent = 'Saving, printing, and screen capture shortcuts are restricted on this view.';
    }
  };

  window.addEventListener('keydown', blockCaptureKey, { signal });
  window.addEventListener('keyup', blockCaptureKey, { signal });
}

async function init() {
  if (!id || (!keyB64 && !saltB64)) {
    msgEl.textContent = 'This link is incomplete or missing its decryption key.';
    return;
  }

  let res;
  try {
    res = await fetch(`/api/links/${encodeURIComponent(id)}/meta`, { cache: 'no-store' });
  } catch {
    msgEl.textContent = 'Network error while checking this link. Please try again.';
    return;
  }

  if (!res.ok) {
    const err = await res.json().catch(() => null);
    if (err?.reason === 'burned') {
      msgEl.textContent = 'This link has already been opened.';
    } else if (err?.reason === 'expired') {
      msgEl.textContent = 'This link has expired.';
    } else if (err?.reason === 'not_found') {
      msgEl.textContent = 'This link was deleted or does not exist.';
    } else if (err?.error === 'gone') {
      msgEl.textContent = 'This link has expired, was deleted, or has already been opened.';
    } else {
      msgEl.textContent = `Could not verify link (HTTP ${res.status}${err?.error ? `: ${err.error}` : ''}).`;
    }
    return;
  }

  metaInfo = await res.json();
  const expText = new Date(metaInfo.expiresAt * 1000).toLocaleString();
  msgEl.textContent =
    `Someone shared a protected document with you. Views remaining: ${metaInfo.viewsLeft}. Expires: ${expText}.`;
  if (metaInfo.pw) pwWrap.classList.remove('hidden');
  controls.classList.remove('hidden');
}

btnReveal.addEventListener('click', async () => {
  if (revealing || !metaInfo) return;
  if (metaInfo.pw && !pwInput.value.trim()) {
    msgEl.textContent = 'Please enter the password first.';
    return;
  }

  revealing = true;
  btnReveal.disabled = true;
  btnReveal.textContent = 'Decrypting...';

  try {
    if (!fetched) {
      const res = await fetch(`/api/links/${encodeURIComponent(id)}/reveal`, {
        method: 'POST',
        cache: 'no-store'
      });
      if (!res.ok) {
        msgEl.textContent = 'This link is no longer available.';
        controls.classList.add('hidden');
        return;
      }
      fetched = await res.json();
    }

    const { ct, viewsLeft } = fetched;
    const decrypted = metaInfo.pw
      ? await decryptWithPassword(ct, saltB64, pwInput.value.trim())
      : await decryptRandomKey(ct, keyB64);

    const blob = new Blob([decrypted.bytes], { type: decrypted.meta.type || 'image/jpeg' });
    await renderProtectedCanvas(blob);

    docCard.classList.remove('hidden');
    controls.classList.add('hidden');
    pwWrap.classList.add('hidden');
    msgEl.textContent = viewsLeft === 0
      ? 'Press and hold the card to view. Permanently deleted from the server; saving and printing are disabled.'
      : `Press and hold the card to view. Views remaining: ${viewsLeft}. Saving and printing are disabled.`;

    if (viewsLeft === 0) {
      history.replaceState(null, '', location.pathname + location.search);
    }
  } catch {
    msgEl.textContent = metaInfo.pw
      ? 'Decryption failed — wrong password or corrupted link.'
      : 'Decryption failed — invalid link key.';
    btnReveal.disabled = false;
    btnReveal.textContent = 'Reveal Document';
  } finally {
    revealing = false;
  }
});

btnReport.addEventListener('click', async () => {
  if (!window.confirm('Report and immediately delete this link?')) return;
  await fetch(`/api/links/${encodeURIComponent(id)}/report`, {
    method: 'POST',
    cache: 'no-store'
  });
  controls.classList.add('hidden');
  msgEl.textContent = 'Thank you. This link has been removed.';
});

init();