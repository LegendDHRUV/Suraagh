import { initChrome, APP_CONFIG, toast as showToast } from './common.js';
import { createSecureLink } from './api.js';

initChrome('ID Shield');

const dropzone = document.getElementById('dropzone');
const fileInput = document.getElementById('file-input');
const dzName = dropzone?.querySelector('.dz-name');
const fileError = document.getElementById('file-error');
const editorArea = document.getElementById('editor-area');
const canvas = document.getElementById('id-canvas');
const ctx = canvas.getContext('2d');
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
const linkTtl = document.getElementById('link-ttl');
const linkViews = document.getElementById('link-views');

wmDate.value = new Date().toLocaleDateString('en-IN', { month: 'short', year: 'numeric' });

const state = {
  img: null,
  w: 0,
  h: 0,
  boxes: [],
  redo: [],
  drawing: null,
  wmPreset: wmPreset ? wmPreset.value : 'For PG verification only',
  ttl: linkTtl ? linkTtl.value : '24h',
  maxViews: linkViews ? Number(linkViews.value) : 1
};

let turnstileWidgetId = null;
let turnstileToken = '';

function getWatermarkText() {
  const base = state.wmPreset === 'custom' ? wmCustom.value.trim() : state.wmPreset;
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
    targetCtx.strokeStyle = '#6366F1';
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
  targetCtx.fillStyle = '#DC2626';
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
    ? 'Drag across sensitive digits to black them out'
    : `${n} redaction box${n === 1 ? '' : 'es'} locked (solid pixel wipe)`;
}

async function loadImage(file) {
  fileError.classList.add('hidden');
  exportInfo.textContent = '';
  if (!file) return;
  if (file.size > 15 * 1024 * 1024) {
    fileError.textContent = 'File exceeds 15 MB limit.';
    fileError.classList.remove('hidden');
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

    if (dzName) dzName.textContent = file.name;
    dropzone?.classList.add('has-file');
    canvas.width = state.w;
    canvas.height = state.h;
    dropzone?.classList.add('hidden');
    editorArea.classList.remove('hidden');
    updateBoxStatus();
    render();
    showToast('Photo loaded locally in browser');
  } catch {
    fileError.textContent = 'Could not decode image. For HEIC outside Safari, use a JPG/PNG screenshot.';
    fileError.classList.remove('hidden');
  }
}

if (dropzone) {
  ['dragenter', 'dragover'].forEach(ev => {
    dropzone.addEventListener(ev, e => {
      e.preventDefault();
      dropzone.classList.add('drag');
      dropzone.classList.add('dragover');
    });
  });
  ['dragleave', 'drop'].forEach(ev => {
    dropzone.addEventListener(ev, e => {
      e.preventDefault();
      dropzone.classList.remove('drag');
      dropzone.classList.remove('dragover');
    });
  });
  dropzone.addEventListener('drop', e => {
    const file = e.dataTransfer?.files?.[0];
    if (file) loadImage(file);
  });
}

fileInput.addEventListener('change', e => loadImage(e.target.files?.[0]));
document.getElementById('btn-replace')?.addEventListener('click', () => {
  fileInput.value = '';
  fileInput.click();
});
document.getElementById('btn-tip')?.addEventListener('click', () => {
  document.getElementById('mask-tip')?.classList.toggle('hidden');
});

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

wmPreset?.addEventListener('change', () => {
  state.wmPreset = wmPreset.value;
  wmCustomWrap.classList.toggle('hidden', state.wmPreset !== 'custom');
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

linkTtl?.addEventListener('change', () => {
  state.ttl = linkTtl.value;
});
linkViews?.addEventListener('change', () => {
  state.maxViews = Number(linkViews.value);
});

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
    return window.confirm('No digits are blacked out yet. Export anyway?');
  }
  return true;
}

document.getElementById('btn-download').addEventListener('click', async () => {
  if (!state.img || !confirmIfNoBoxes()) return;
  const blob = await exportCleanBlob();
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = 'protected-id.jpg';
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 10000);
  const kb = Math.round(blob.size / 1024);
  exportInfo.textContent = `Exported clean JPEG (${kb} KB) with EXIF/GPS removed.`;
  showToast(`Saved protected-id.jpg (${kb} KB)`);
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

function setStep(activeStep) {
  const wrap = document.getElementById('encrypt-steps');
  if (!wrap) return;
  wrap.classList.remove('hidden');
  [1, 2, 3].forEach(n => {
    const el = document.getElementById(`st-${n}`);
    if (el) el.className = 'step-item' + (n < activeStep ? ' done' : n === activeStep ? ' active' : '');
  });
}

document.getElementById('btn-link-open').addEventListener('click', () => {
  const panel = document.getElementById('link-panel');
  panel.classList.toggle('hidden');
  if (!panel.classList.contains('hidden')) {
    panel.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    if (turnstileWidgetId === null && window.turnstile) {
      turnstileWidgetId = window.turnstile.render('#turnstile-box', {
        sitekey: APP_CONFIG.turnstileSiteKey,
        callback: tok => { turnstileToken = tok; }
      });
    }
  }
});

document.getElementById('btn-create-link').addEventListener('click', async () => {
  const errEl = document.getElementById('link-error');
  const resEl = document.getElementById('link-result');
  errEl.classList.add('hidden');
  if (!state.img || !confirmIfNoBoxes()) return;
  if (!turnstileToken) {
    errEl.textContent = 'Complete the human verification check above first.';
    errEl.classList.remove('hidden');
    return;
  }

  const btn = document.getElementById('btn-create-link');
  btn.disabled = true;
  btn.textContent = 'Securing...';

  try {
    setStep(1);
    const blob = await exportCleanBlob();
    const bytes = new Uint8Array(await blob.arrayBuffer());

    setStep(2);
    const out = await createSecureLink({
      bytes,
      meta: { type: 'image/jpeg', name: 'protected-id.jpg' },
      ttl: state.ttl,
      maxViews: state.maxViews,
      password: document.getElementById('link-pw').value.trim(),
      turnstileToken
    });

    setStep(4);
    document.getElementById('out-view-url').value = out.viewUrl;
    document.getElementById('out-manage-url').value = out.manageUrl;
    document.getElementById('btn-wa-view').href =
      'https://wa.me/?text=' + encodeURIComponent(`Protected document link (expires automatically): ${out.viewUrl}`);
    document.getElementById('out-expiry').textContent =
      `Auto-deletes on: ${new Date(out.expiresAt * 1000).toLocaleString()}`;
    resEl.classList.remove('hidden');
    showToast('Encrypted link created');
  } catch (err) {
    errEl.textContent = `Could not create link: ${err.message}`;
    errEl.classList.remove('hidden');
  } finally {
    btn.disabled = false;
    btn.textContent = 'Encrypt & Generate Link';
    if (window.turnstile && turnstileWidgetId !== null) {
      window.turnstile.reset(turnstileWidgetId);
      turnstileToken = '';
    }
  }
});

document.getElementById('btn-copy-view').addEventListener('click', async () => {
  await navigator.clipboard.writeText(document.getElementById('out-view-url').value);
  showToast('Share link copied to clipboard');
});
document.getElementById('btn-copy-manage').addEventListener('click', async () => {
  await navigator.clipboard.writeText(document.getElementById('out-manage-url').value);
  showToast('Private revoke link copied');
});