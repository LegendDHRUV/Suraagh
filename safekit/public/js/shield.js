import { initChrome, APP_CONFIG } from './common.js';
import { createSecureLink } from './api.js';

initChrome('ID Shield');

const TURNSTILE_SITE_KEY = APP_CONFIG?.turnstileSiteKey || '0x4AAAAAAGd4dhW34_DKm9uN';

const canvas = document.getElementById('id-canvas');
const ctx = canvas.getContext('2d');
const fileInput = document.getElementById('file-input');
const fileError = document.getElementById('file-error');
const editorArea = document.getElementById('editor-area');
const boxStatus = document.getElementById('box-status');
const exportInfo = document.getElementById('export-info');

const wmPreset = document.getElementById('wm-preset');
const wmCustomWrap = document.getElementById('wm-custom-wrap');
const wmCustom = document.getElementById('wm-custom');
const wmDate = document.getElementById('wm-date');
const wmOpacity = document.getElementById('wm-opacity');
const wmOpacityVal = document.getElementById('wm-opacity-val');
const wmWarn = document.getElementById('wm-warn');
const wmToggle = document.getElementById('wm-toggle');

const errEl = document.getElementById('link-error');
const resEl = document.getElementById('link-result');

const now = new Date();
wmDate.value = now.toLocaleDateString('en-IN', { month: 'short', year: 'numeric' });

const state = {
  img: null,
  w: 0,
  h: 0,
  boxes: [],
  redo: [],
  drawing: null
};

let turnstileWidgetId = null;
let turnstileToken = '';

function getWatermarkText() {
  const base = wmPreset.value === 'custom' ? wmCustom.value.trim() : wmPreset.value;
  const dt = wmDate.value.trim();
  return [base, dt].filter(Boolean).join(' — ');
}

function render(targetCtx = ctx, w = state.w, h = state.h) {
  if (!state.img) return;
  targetCtx.clearRect(0, 0, w, h);
  targetCtx.drawImage(state.img, 0, 0, w, h);

  targetCtx.fillStyle = '#000000';
  for (const b of state.boxes) {
    targetCtx.fillRect(b.x * w, b.y * h, b.w * w, b.h * h);
  }

  if (targetCtx === ctx && state.drawing) {
    const a = state.drawing.start;
    const b = state.drawing.cur;
    targetCtx.fillStyle = 'rgba(0, 0, 0, 0.55)';
    targetCtx.strokeStyle = '#3B82F6';
    targetCtx.lineWidth = Math.max(2, Math.round(w * 0.003));
    const rx = Math.min(a.x, b.x) * w;
    const ry = Math.min(a.y, b.y) * h;
    const rw = Math.abs(a.x - b.x) * w;
    const rh = Math.abs(a.y - b.y) * h;
    targetCtx.fillRect(rx, ry, rw, rh);
    targetCtx.strokeRect(rx, ry, rw, rh);
  }

  const wmText = getWatermarkText();
  if (wmToggle.checked && wmText) {
    drawWatermark(targetCtx, w, h, wmText, Number(wmOpacity.value) / 100);
  }
}

function drawWatermark(targetCtx, w, h, text, opacity) {
  const size = Math.max(18, Math.round(Math.min(w, h) * 0.042));
  targetCtx.save();
  targetCtx.globalAlpha = opacity;
  targetCtx.fillStyle = '#C62828';
  targetCtx.font = `700 ${size}px system-ui, Arial, sans-serif`;
  targetCtx.textAlign = 'center';
  targetCtx.textBaseline = 'middle';
  targetCtx.translate(w / 2, h / 2);
  targetCtx.rotate(-Math.PI / 6);

  const stepY = size * 3.4;
  const stepX = Math.max(size * 12, targetCtx.measureText(text).width + size * 3);
  const span = Math.hypot(w, h);
  let rowIdx = 0;
  for (let y = -span; y < span; y += stepY) {
    const offset = (rowIdx % 2) * (stepX / 2);
    for (let x = -span; x < span; x += stepX) {
      targetCtx.fillText(text, x + offset, y);
    }
    rowIdx++;
  }
  targetCtx.restore();
}

function updateBoxStatus() {
  const n = state.boxes.length;
  boxStatus.textContent = n === 0
    ? 'No redaction boxes drawn yet. Drag over digits to cover them.'
    : `${n} redaction box${n === 1 ? '' : 'es'} applied.`;
}

async function loadImage(file) {
  fileError.textContent = '';
  exportInfo.textContent = '';
  if (!file) return;
  if (file.size > 15 * 1024 * 1024) {
    fileError.textContent = 'File too large. Please pick an image under 15 MB.';
    return;
  }
  try {
    const bmp = await createImageBitmap(file, { imageOrientation: 'from-image' });
    if (state.img && typeof state.img.close === 'function') state.img.close();

    const maxSide = 2000;
    const scale = Math.min(1, maxSide / Math.max(bmp.width, bmp.height));
    state.w = Math.round(bmp.width * scale);
    state.h = Math.round(bmp.height * scale);
    state.img = bmp;
    state.boxes = [];
    state.redo = [];

    canvas.width = state.w;
    canvas.height = state.h;
    editorArea.classList.remove('hidden');
    updateBoxStatus();
    render();
  } catch {
    fileError.textContent = 'Could not decode this image. If it is HEIC on non-Safari, take a JPG/PNG screenshot instead.';
  }
}

function pointerPos(e) {
  const r = canvas.getBoundingClientRect();
  return {
    x: Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)),
    y: Math.max(0, Math.min(1, (e.clientY - r.top) / r.height))
  };
}

canvas.addEventListener('pointerdown', e => {
  if (!state.img) return;
  canvas.setPointerCapture(e.pointerId);
  const p = pointerPos(e);
  state.drawing = { start: p, cur: p };
  render();
});

canvas.addEventListener('pointermove', e => {
  if (!state.drawing) return;
  state.drawing.cur = pointerPos(e);
  render();
});

canvas.addEventListener('pointerup', e => {
  if (!state.drawing) return;
  const a = state.drawing.start;
  const b = pointerPos(e);
  const box = {
    x: Math.min(a.x, b.x),
    y: Math.min(a.y, b.y),
    w: Math.abs(a.x - b.x),
    h: Math.abs(a.y - b.y)
  };
  state.drawing = null;
  if (box.w > 0.01 && box.h > 0.005) {
    state.boxes.push(box);
    state.redo = [];
  }
  updateBoxStatus();
  render();
});

canvas.addEventListener('pointercancel', () => {
  state.drawing = null;
  render();
});

const toBlob = (c, type, q) => new Promise(res => c.toBlob(res, type, q));

async function exportCleanBlob() {
  const out = document.createElement('canvas');
  out.width = state.w;
  out.height = state.h;
  render(out.getContext('2d'), out.width, out.height);

  let q = 0.85;
  let blob = await toBlob(out, 'image/jpeg', q);
  while (blob.size > 300 * 1024 && q > 0.45) {
    q -= 0.1;
    blob = await toBlob(out, 'image/jpeg', q);
  }
  if (blob.size > 300 * 1024) {
    const shrunk = document.createElement('canvas');
    shrunk.width = Math.round(out.width * 0.78);
    shrunk.height = Math.round(out.height * 0.78);
    shrunk.getContext('2d').drawImage(out, 0, 0, shrunk.width, shrunk.height);
    blob = await toBlob(shrunk, 'image/jpeg', 0.72);
  }
  return blob;
}

function confirmIfNoBoxes() {
  if (state.boxes.length === 0) {
    return window.confirm('No areas are covered yet. Continue exporting anyway?');
  }
  return true;
}

fileInput.addEventListener('change', e => loadImage(e.target.files[0]));

document.getElementById('btn-undo').addEventListener('click', () => {
  if (!state.boxes.length) return;
  state.redo.push(state.boxes.pop());
  updateBoxStatus();
  render();
});

document.getElementById('btn-redo').addEventListener('click', () => {
  if (!state.redo.length) return;
  state.boxes.push(state.redo.pop());
  updateBoxStatus();
  render();
});

document.getElementById('btn-clear').addEventListener('click', () => {
  if (!state.boxes.length) return;
  state.boxes = [];
  state.redo = [];
  updateBoxStatus();
  render();
});

document.getElementById('btn-tip').addEventListener('click', () => {
  document.getElementById('mask-tip').classList.toggle('hidden');
});

wmPreset.addEventListener('change', () => {
  wmCustomWrap.classList.toggle('hidden', wmPreset.value !== 'custom');
  render();
});
wmCustom.addEventListener('input', () => render());
wmDate.addEventListener('input', () => render());
wmToggle.addEventListener('change', () => render());
wmOpacity.addEventListener('input', () => {
  wmOpacityVal.textContent = `${wmOpacity.value}%`;
  wmWarn.classList.toggle('hidden', Number(wmOpacity.value) >= 15);
  render();
});

document.getElementById('btn-download').addEventListener('click', async () => {
  if (!state.img || !confirmIfNoBoxes()) return;
  const blob = await exportCleanBlob();
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = 'protected-id.jpg';
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 10000);
  exportInfo.textContent = `Exported clean JPEG (${Math.round(blob.size / 1024)} KB, EXIF/GPS stripped).`;
});

const btnShare = document.getElementById('btn-share');
if (navigator.share) btnShare.classList.remove('hidden');
btnShare.addEventListener('click', async () => {
  if (!state.img || !confirmIfNoBoxes()) return;
  const blob = await exportCleanBlob();
  const file = new File([blob], 'protected-id.jpg', { type: 'image/jpeg' });
  if (navigator.canShare?.({ files: [file] })) {
    await navigator.share({ files: [file], title: 'Protected ID' }).catch(() => {});
  }
});

document.getElementById('btn-link-open').addEventListener('click', () => {
  const panel = document.getElementById('link-panel');
  panel.classList.toggle('hidden');
  if (!panel.classList.contains('hidden') && turnstileWidgetId === null && window.turnstile) {
    turnstileWidgetId = window.turnstile.render('#turnstile-box', {
      sitekey: TURNSTILE_SITE_KEY,
      callback: tok => {
        turnstileToken = tok;
        errEl.textContent = '';
      },
      'expired-callback': () => {
        turnstileToken = '';
      },
      'error-callback': () => {
        turnstileToken = '';
      }
    });
  }
});

document.getElementById('btn-create-link').addEventListener('click', async () => {
  errEl.textContent = '';
  if (!state.img || !confirmIfNoBoxes()) return;
  if (!turnstileToken) {
    errEl.textContent = 'Please complete the quick human verification check above.';
    return;
  }
  const btn = document.getElementById('btn-create-link');
  btn.disabled = true;
  btn.textContent = 'Encrypting & Uploading...';
  try {
    const blob = await exportCleanBlob();
    const bytes = new Uint8Array(await blob.arrayBuffer());
    const out = await createSecureLink({
      bytes,
      meta: { type: 'image/jpeg', name: 'protected-id.jpg' },
      ttl: document.getElementById('link-ttl').value,
      maxViews: Number(document.getElementById('link-views').value),
      password: document.getElementById('link-pw').value.trim(),
      turnstileToken
    });
    document.getElementById('out-view-url').value = out.viewUrl;
    document.getElementById('out-manage-url').value = out.manageUrl;
    document.getElementById('btn-wa-view').href =
      'https://wa.me/?text=' + encodeURIComponent(`Protected document link (expires soon): ${out.viewUrl}`);
    document.getElementById('out-expiry').textContent =
      `Expires: ${new Date(out.expiresAt * 1000).toLocaleString()}`;
    resEl.classList.remove('hidden');
  } catch (err) {
    errEl.textContent = `Could not create link: ${err.message}`;
  } finally {
    btn.disabled = false;
    btn.textContent = 'Encrypt & Generate Link';
    if (window.turnstile && turnstileWidgetId !== null) {
      window.turnstile.reset(turnstileWidgetId);
      turnstileToken = '';
    }
  }
});

document.getElementById('btn-copy-view').addEventListener('click', () => {
  navigator.clipboard.writeText(document.getElementById('out-view-url').value);
});
document.getElementById('btn-copy-manage').addEventListener('click', () => {
  navigator.clipboard.writeText(document.getElementById('out-manage-url').value);
});