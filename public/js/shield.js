import { initChrome, APP_CONFIG } from './common.js';
import { createSecureLink } from './api.js';
import { newCode, record } from './ledger.js';

initChrome('Mask');

const $ = id => document.getElementById(id);

const fileInput = $('file-input');
const fileError = $('file-error');
const editorArea = $('editor-area');
const canvas = $('id-canvas');
const ctx = canvas.getContext('2d');
const boxStatus = $('box-status');

const btnUndo = $('btn-undo');
const btnRedo = $('btn-redo');
const btnClear = $('btn-clear');
const btnTip = $('btn-tip');
const maskTip = $('mask-tip');

const wmPreset = $('wm-preset');
const wmCustomWrap = $('wm-custom-wrap');
const wmCustom = $('wm-custom');
const wmDate = $('wm-date');
const wmOpacity = $('wm-opacity');
const wmOpacityVal = $('wm-opacity-val');
const wmWarn = $('wm-warn');
const wmToggle = $('wm-toggle');

const btnDownload = $('btn-download');
const btnShare = $('btn-share');
const btnLinkOpen = $('btn-link-open');
const exportInfo = $('export-info');

const linkPanel = $('link-panel');
const linkTtl = $('link-ttl');
const linkViews = $('link-views');
const linkPw = $('link-pw');
const turnstileBox = $('turnstile-box');
const btnCreateLink = $('btn-create-link');
const linkError = $('link-error');
const linkResult = $('link-result');
const outViewUrl = $('out-view-url');
const outManageUrl = $('out-manage-url');
const btnCopyView = $('btn-copy-view');
const btnWaView = $('btn-wa-view');
const btnCopyManage = $('btn-copy-manage');
const outExpiry = $('out-expiry');

const MAX_FILE_BYTES = 15 * 1024 * 1024;
const MAX_EXPORT_BYTES = 300 * 1024;
const MAX_DIMENSION = 1600;

let sourceImg = null;
let boxes = [];
let redoStack = [];
let dragStart = null;
let draftBox = null;
let turnstileWidgetId = null;
let turnstileToken = '';

wmDate.value = new Date().toLocaleDateString('en-IN', { month: 'short', year: 'numeric' });

try {
  const probe = new File([''], 'id.jpg', { type: 'image/jpeg' });
  if (navigator.share && navigator.canShare && navigator.canShare({ files: [probe] })) {
    btnShare.classList.remove('hidden');
  }
} catch {}

const trailOn = $('trail-on');
const trailTo = $('trail-to');
let code = newCode();
const hex = n => Array.from(crypto.getRandomValues(new Uint8Array(n)), b => b.toString(16).padStart(2, '0')).join('');
let seal = { id: hex(12), key: hex(16) };
const sealOn = () => trailOn.checked && $('seal-on').checked;
$('seal-on').addEventListener('change', () => renderCanvas());
function drawSeal() {
  const qr = window.qrcode(0, 'M');
  qr.addData(`${location.origin}/seal?id=${seal.id}`);
  qr.make();
  const n = qr.getModuleCount();
  const cell = Math.max(3, Math.floor(Math.min(canvas.width, canvas.height) * 0.34 / (n + 8)));
  const size = cell * (n + 8);
  const x0 = canvas.width - size - 8, y0 = canvas.height - size - Math.max(14, Math.round(canvas.width / 40)) * 1.8 - 8;
  ctx.fillStyle = '#fff';
  ctx.fillRect(x0, y0, size, size);
  ctx.fillStyle = '#000';
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (qr.isDark(r, c)) ctx.fillRect(x0 + (c + 4) * cell, y0 + (r + 4) * cell, cell, cell);
}

function trailReady() {
  if (!trailOn.checked || trailTo.value.trim()) return true;
  trailTo.focus();
  trailTo.scrollIntoView({ block: 'center' });
  $('trail-info').textContent = 'Type who this copy is for, or untick the box above.';
  return false;
}
async function logShare() {
  if (!trailOn.checked) return;
  const purpose = (wmPreset.value === 'custom' ? wmCustom.value.trim() : wmPreset.value) || 'Not stated';
  const to = trailTo.value.trim();
  let live;
  if (sealOn()) {
    const res = await fetch('/api/seal', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ ...seal, code, purpose, to }) }).catch(() => null);
    if (res?.ok) { live = { ...seal }; navigator.sendBeacon('/api/t', JSON.stringify({ e: 'seal', p: '/shield' })); }
  }
  const ok = record({ code, to, purpose, seal: live });
  $('trail-info').textContent = ok ? `Saved to ID Trail as ${code}.${sealOn() && !live ? ' The Live Seal did not register, so its QR will not work. Check your internet and share again.' : ''}` : 'This browser blocked saving. Write down the code ' + code + '.';
}
trailOn.addEventListener('change', () => renderCanvas());
trailTo.addEventListener('input', () => { code = newCode(); seal = { id: hex(12), key: hex(16) }; linkResult.classList.add('hidden'); renderCanvas(); });

function updateBoxStatus() {
  const n = boxes.length;
  if (n === 0) {
    boxStatus.textContent = 'Drag on the image to draw solid black redaction boxes.';
  } else {
    boxStatus.textContent = `${n} redaction box${n === 1 ? '' : 'es'} drawn. Drag again to add more.`;
  }
  btnUndo.disabled = n === 0;
  btnRedo.disabled = redoStack.length === 0;
  btnClear.disabled = n === 0;
}

function getWatermarkText() {
  const base = wmPreset.value === 'custom' ? wmCustom.value.trim() : wmPreset.value;
  const date = wmDate.value.trim();
  if (!base && !date) return '';
  return base && date ? `${base} — ${date}` : (base || date);
}

function renderCanvas(includeDraft = true) {
  if (!sourceImg) return;
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(sourceImg, 0, 0, canvas.width, canvas.height);

  ctx.fillStyle = '#000000';
  for (const b of boxes) {
    ctx.fillRect(b.x, b.y, b.w, b.h);
  }

  if (includeDraft && draftBox) {
    ctx.fillStyle = 'rgba(0, 0, 0, 0.85)';
    ctx.fillRect(draftBox.x, draftBox.y, draftBox.w, draftBox.h);
    ctx.save();
    ctx.strokeStyle = '#22D3EE';
    ctx.lineWidth = Math.max(2, Math.round(canvas.width / 450));
    ctx.setLineDash([8, 6]);
    ctx.strokeRect(draftBox.x, draftBox.y, draftBox.w, draftBox.h);
    ctx.restore();
  }

  if (wmToggle.checked) {
    const label = [getWatermarkText(), trailOn.checked ? code : ''].filter(Boolean).join(' · ');
    if (label) {
      const alpha = Math.max(0.1, Math.min(0.6, Number(wmOpacity.value) / 100));
      const fontSize = Math.max(16, Math.round(canvas.width / 34));
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.fillStyle = '#D91E36';
      ctx.font = `700 ${fontSize}px system-ui, -apple-system, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';

      const diag = Math.hypot(canvas.width, canvas.height);
      const textWidth = ctx.measureText(label).width;
      const stepX = Math.max(textWidth + fontSize * 3, canvas.width * 0.45);
      const stepY = fontSize * 4.2;

      ctx.translate(canvas.width / 2, canvas.height / 2);
      ctx.rotate(-Math.PI / 7);

      for (let y = -diag; y <= diag; y += stepY) {
        for (let x = -diag; x <= diag; x += stepX) {
          ctx.fillText(label, x, y);
        }
      }
      ctx.restore();
    }
  }

  if (trailOn.checked) {
    const size = Math.max(14, Math.round(canvas.width / 40));
    ctx.save();
    ctx.fillStyle = 'rgba(0,0,0,.72)';
    ctx.fillRect(0, canvas.height - size * 1.8, canvas.width, size * 1.8);
    ctx.fillStyle = '#fff';
    ctx.font = `700 ${size}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(`${code} · Protected by Suraagh`, canvas.width / 2, canvas.height - size * 0.9);
    ctx.restore();
  }
  if (sealOn()) drawSeal();
}

function getPointerCoords(e) {
  const rect = canvas.getBoundingClientRect();
  return {
    x: ((e.clientX - rect.left) * canvas.width) / rect.width,
    y: ((e.clientY - rect.top) * canvas.height) / rect.height
  };
}

function loadSelectedFile(file) {
  fileError.textContent = '';
  if (!file) return;

  if (!file.type.startsWith('image/')) {
    fileError.textContent = 'Please select a JPG, PNG, or WEBP image.';
    return;
  }
  if (file.size > MAX_FILE_BYTES) {
    fileError.textContent = 'Image is larger than 15 MB. Please pick a smaller file.';
    return;
  }

  const url = URL.createObjectURL(file);
  const img = new Image();
  img.onload = () => {
    URL.revokeObjectURL(url);
    const scale = Math.min(1, MAX_DIMENSION / Math.max(img.naturalWidth, img.naturalHeight));
    canvas.width = Math.max(1, Math.round(img.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(img.naturalHeight * scale));
    sourceImg = img;
    code = newCode();
    seal = { id: hex(12), key: hex(16) };
    boxes = [];
    redoStack = [];
    draftBox = null;
    exportInfo.textContent = '';
    linkError.textContent = '';
    linkResult.classList.add('hidden');
    editorArea.classList.remove('hidden');
    updateBoxStatus();
    renderCanvas();
  };
  img.onerror = () => {
    URL.revokeObjectURL(url);
    fileError.textContent = 'Could not read that image. Try another JPG or PNG.';
  };
  img.src = url;
}

fileInput.addEventListener('change', () => {
  loadSelectedFile(fileInput.files && fileInput.files[0]);
});

canvas.addEventListener('pointerdown', e => {
  if (!sourceImg) return;
  e.preventDefault();
  try { canvas.setPointerCapture(e.pointerId); } catch {}
  dragStart = getPointerCoords(e);
  draftBox = { x: dragStart.x, y: dragStart.y, w: 0, h: 0 };
});

canvas.addEventListener('pointermove', e => {
  if (!dragStart) return;
  const pt = getPointerCoords(e);
  draftBox = {
    x: Math.min(dragStart.x, pt.x),
    y: Math.min(dragStart.y, pt.y),
    w: Math.abs(pt.x - dragStart.x),
    h: Math.abs(pt.y - dragStart.y)
  };
  renderCanvas(true);
});

function finishBox() {
  if (!dragStart) return;
  const finalBox = draftBox;
  dragStart = null;
  draftBox = null;
  if (finalBox && finalBox.w >= 6 && finalBox.h >= 6) {
    boxes.push(finalBox);
    redoStack = [];
    updateBoxStatus();
  }
  renderCanvas(false);
}

canvas.addEventListener('pointerup', finishBox); canvas.addEventListener('pointercancel', finishBox);

btnUndo.addEventListener('click', () => {
  if (!boxes.length) return;
  redoStack.push(boxes.pop());
  updateBoxStatus();
  renderCanvas();
});

btnRedo.addEventListener('click', () => {
  if (!redoStack.length) return;
  boxes.push(redoStack.pop());
  updateBoxStatus();
  renderCanvas();
});

btnClear.addEventListener('click', () => {
  if (!boxes.length) return;
  boxes = [];
  redoStack = [];
  updateBoxStatus();
  renderCanvas();
});

btnTip.addEventListener('click', () => {
  maskTip.classList.toggle('hidden');
});

wmPreset.addEventListener('change', () => {
  wmCustomWrap.classList.toggle('hidden', wmPreset.value !== 'custom');
  renderCanvas();
});

wmCustom.addEventListener('input', () => renderCanvas()); wmDate.addEventListener('input', () => renderCanvas()); wmToggle.addEventListener('change', () => renderCanvas());

wmOpacity.addEventListener('input', () => {
  const val = Number(wmOpacity.value);
  wmOpacityVal.textContent = `${val}%`;
  wmWarn.classList.toggle('hidden', val >= 15);
  renderCanvas();
});

function canvasToBlob(targetCanvas, quality) {
  return new Promise(resolve => targetCanvas.toBlob(resolve, 'image/jpeg', quality));
}

async function exportSafeJpeg() {
  renderCanvas(false);
  let target = canvas;
  let quality = 0.88;
  let blob = await canvasToBlob(target, quality);

  while (blob && blob.size > MAX_EXPORT_BYTES && quality > 0.35) {
    quality = Number((quality - 0.08).toFixed(2));
    blob = await canvasToBlob(target, quality);
  }

  let scale = 0.85;
  while (blob && blob.size > MAX_EXPORT_BYTES && scale >= 0.45) {
    const tmp = document.createElement('canvas');
    tmp.width = Math.max(1, Math.round(canvas.width * scale));
    tmp.height = Math.max(1, Math.round(canvas.height * scale));
    tmp.getContext('2d').drawImage(canvas, 0, 0, tmp.width, tmp.height);
    target = tmp;
    blob = await canvasToBlob(target, 0.72);
    scale -= 0.15;
  }

  if (!blob) throw new Error('Image export failed.');
  return blob;
}

btnDownload.addEventListener('click', async () => {
  if (!sourceImg || !trailReady()) return;
  btnDownload.disabled = true;
  try {
    const blob = await exportSafeJpeg();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'protected-id.jpg';
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    logShare();
    exportInfo.textContent = `Downloaded safe JPEG (${Math.round(blob.size / 1024)} KB) — EXIF metadata stripped.`;
  } catch (err) {
    exportInfo.textContent = err.message || 'Export failed.';
  } finally {
    btnDownload.disabled = false;
  }
});

btnShare.addEventListener('click', async () => {
  if (!sourceImg || !trailReady()) return;
  try {
    const blob = await exportSafeJpeg();
    const file = new File([blob], 'protected-id.jpg', { type: 'image/jpeg' });
    await navigator.share({ files: [file], title: 'Protected ID' });
    logShare();
    exportInfo.textContent = `Shared safe JPEG (${Math.round(blob.size / 1024)} KB) — EXIF metadata stripped.`;
  } catch (err) {
    if (err && err.name !== 'AbortError') {
      exportInfo.textContent = 'Could not open native share sheet. Use Download instead.';
    }
  }
});

function mountTurnstile(attempts = 0) {
  if (turnstileWidgetId !== null) return;
  if (window.turnstile && typeof window.turnstile.render === 'function') {
    turnstileWidgetId = window.turnstile.render(turnstileBox, {
      sitekey: APP_CONFIG.turnstileSiteKey,
      callback: token => {
        turnstileToken = token;
        linkError.textContent = '';
      },
      'expired-callback': () => { turnstileToken = ''; },
      'error-callback': () => {
        turnstileToken = '';
        linkError.textContent = 'Verification check failed. Please refresh and try again.';
      }
    });
    return;
  }
  if (attempts < 25) setTimeout(() => mountTurnstile(attempts + 1), 200);
}

btnLinkOpen.addEventListener('click', () => {
  linkPanel.classList.remove('hidden');
  mountTurnstile();
  linkPanel.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
});
function friendlyLinkError(code) {
  switch (code) {
    case 'daily_limit': return 'Daily link limit reached for this network. Try again tomorrow.';
    case 'bot_check_failed': return 'Please complete the human verification check and try again.';
    case 'uploads_disabled': return 'Expiring links are temporarily paused. Use Download Safe Image instead.';
    case 'payload_too_large': return 'Image is too large even after compression. Try cropping it first.';
    default: return `Could not create link (${code}). Please try again.`;
  }
}

btnCreateLink.addEventListener('click', async () => {
  if (!sourceImg || !trailReady()) return;
  linkError.textContent = '';

  if (!turnstileToken) {
    linkError.textContent = 'Please complete the verification check above first.';
    return;
  }

  btnCreateLink.disabled = true;
  const prevLabel = btnCreateLink.textContent;
  btnCreateLink.textContent = 'Encrypting...';

  try {
    const blob = await exportSafeJpeg();
    const bytes = new Uint8Array(await blob.arrayBuffer());
    const password = linkPw.value.trim();

    const { viewUrl, manageUrl, expiresAt } = await createSecureLink({
      bytes,
      meta: { type: 'image/jpeg' },
      ttl: linkTtl.value,
      maxViews: Number(linkViews.value),
      password,
      turnstileToken
    });

    outViewUrl.value = viewUrl;
    outManageUrl.value = manageUrl;
    const expStr = expiresAt ? new Date(expiresAt * 1000).toLocaleString() : '';
    outExpiry.textContent = expStr ? `Expires: ${expStr}` : '';

    const waMsg = password
      ? `Protected document link (expires automatically): ${viewUrl}\n(I will share the password separately.)`
      : `Protected document link (expires automatically): ${viewUrl}`;
    btnWaView.href = `https://wa.me/?text=${encodeURIComponent(waMsg)}`;

    logShare();
    linkResult.classList.remove('hidden');
    exportInfo.textContent = `Encrypted JPEG (${Math.round(blob.size / 1024)} KB) ready to share.`;
  } catch (err) {
    linkError.textContent = friendlyLinkError(err.message || 'upload_failed');
  } finally {
    btnCreateLink.disabled = false;
    btnCreateLink.textContent = prevLabel;
    turnstileToken = '';
    if (window.turnstile && turnstileWidgetId !== null) {
      try { window.turnstile.reset(turnstileWidgetId); } catch {}
    }
  }
});

async function copyField(inputEl) {
  const text = inputEl.value;
  if (!text) return;
  try {
    await navigator.clipboard.writeText(text);
  } catch {
    inputEl.focus();
    inputEl.select();
    document.execCommand('copy');
  }
}

btnCopyView.addEventListener('click', () => copyField(outViewUrl)); btnCopyManage.addEventListener('click', () => copyField(outManageUrl));

updateBoxStatus();
