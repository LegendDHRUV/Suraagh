import('./common.js')
  .then(m => m.initChrome('Beam'))
  .catch(() => {});

const $ = id => document.getElementById(id);

function showToast(msg, bad = false) {
  let host = document.querySelector('.toasts');
  if (!host) {
    host = document.createElement('div');
    host.className = 'toasts';
    document.body.appendChild(host);
  }
  const el = document.createElement('div');
  el.className = bad ? 'toast bad' : 'toast';
  el.textContent = msg;
  host.appendChild(el);
  setTimeout(() => {
    el.classList.add('out');
    setTimeout(() => el.remove(), 320);
  }, 2400);
}

function bytesToB64u(bytes) {
  let bin = '';
  const step = 0x8000;
  for (let i = 0; i < bytes.length; i += step) {
    bin += String.fromCharCode.apply(null, bytes.subarray(i, i + step));
  }
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function b64uToBytes(str) {
  const b64 = String(str).replace(/-/g, '+').replace(/_/g, '/');
  const pad = b64.length % 4 ? '='.repeat(4 - (b64.length % 4)) : '';
  const bin = atob(b64 + pad);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

const pinInput = $('beam-pin-input');
const btnConnect = $('btn-beam-connect');
const peerLabel = $('beam-peer-label');
const sendConnPill = $('send-conn-pill');
const savedWrap = $('saved-devices-wrap');
const savedList = $('saved-devices-list');

const dropzone = $('beam-dropzone');
const fileInput = $('beam-file');
const fileNameEl = $('beam-file-name');
const smartPill = $('beam-smart-pill');
const textInput = $('beam-text');
const printSafeChk = $('beam-print-safe');
const sendProgWrap = $('send-progress-wrap');
const sendProgBar = $('send-progress-bar');
const sendProgText = $('send-progress-text');
const btnSend = $('btn-beam-send');
const btnMirror = $('btn-beam-mirror');
const mobileCastBox = $('mobile-cast-box');
const mobileScreenRecInput = $('mobile-screenrec-input');
const sendStatus = $('beam-send-status');
const recvPinEl = $('recv-pin');
const recvTimerEl = $('recv-timer');
const btnCopyPinLink = $('btn-copy-pin-link');
const btnNewPin = $('btn-new-pin');
const btnWipeRoom = $('btn-wipe-room');
const recvProgWrap = $('recv-progress-wrap');
const recvProgBar = $('recv-progress-bar');
const recvProgText = $('recv-progress-text');

const mirrorStage = $('mirror-stage');
const mirrorModePill = $('mirror-mode-pill');
const mirrorCodecNote = $('mirror-codec-note');
const mirrorVideo = $('mirror-video');
const mirrorFallbackImg = $('mirror-fallback-img');
const btnMirrorDownload = $('btn-mirror-download');
const btnMirrorUnmute = $('btn-mirror-unmute');
const btnMirrorFull = $('btn-mirror-full');
const btnMirrorClose = $('btn-mirror-close');

const recvInbox = $('recv-inbox');
const recvKindPill = $('recv-kind-pill');
const btnRecvWipe = $('btn-recv-wipe');
const recvContextPill = $('recv-context-pill');
const recvTextBox = $('recv-text-box');
const recvTextOut = $('recv-text-out');
const btnRecvCopy = $('btn-recv-copy');
const btnRecvOpen = $('btn-recv-open');
const recvFileBox = $('recv-file-box');
const recvFileMeta = $('recv-file-meta');
const printSafeCurtain = $('printsafe-curtain');
const printSafeCanvas = $('printsafe-canvas');
const printSafeFrame = $('printsafe-frame');
const printSafeShield = $('printsafe-shield');
const btnRecvDownload = $('btn-recv-download');
const btnRecvPrint = $('btn-recv-print');
const recvStatus = $('recv-status');

window.__ghostBeamBooted = true;

const MAX_RELAY_BYTES = 450 * 1024;
const P2P_LANES = 4;
const READ_BLOCK_SIZE = 4 * 1024 * 1024;
const LANE_HIGH_WATER = 4 * 1024 * 1024;
const LANE_LOW_WATER = 1 * 1024 * 1024;
const SAVED_KEY = 'ghostbeam_recent_pins';
const ICE_SERVERS = [
  { urls: 'stun:stun.cloudflare.com:3478' },
  { urls: 'stun:stun.l.google.com:19302' },
  { urls: 'stun:stun1.l.google.com:19302' }
];

const hasDisplayMedia = Boolean(navigator.mediaDevices && typeof navigator.mediaDevices.getDisplayMedia === 'function');
if (hasDisplayMedia) {
  if (btnMirror) btnMirror.classList.remove('hidden');
} else {
  if (mobileCastBox) mobileCastBox.classList.remove('hidden');
}

function detectDeviceLabel() {
  const ua = navigator.userAgent || '';
  if (/Android/i.test(ua)) return 'Android Phone';
  if (/iPhone|iPad/i.test(ua)) return 'iPhone / iPad';
  if (/Windows/i.test(ua)) return 'Windows PC';
  if (/Mac/i.test(ua)) return 'MacBook / Mac';
  if (/Linux/i.test(ua)) return 'Linux PC';
  return 'Browser Screen';
}

function cleanTrackingLinks(raw) {
  const TRACK_PARAMS = /^(utm_|fbclid|gclid|igshid|igsh|si|mc_cid|mc_eid|ref_src|ref_url|spm)$/i;
  return String(raw || '').replace(/https?:\/\/[^\s<>"')]+/gi, match => {
    try {
      const u = new URL(match);
      let changed = false;
      for (const k of [...u.searchParams.keys()]) {
        if (TRACK_PARAMS.test(k)) {
          u.searchParams.delete(k);
          changed = true;
        }
      }
      return changed ? u.toString() : match;
    } catch {
      return match;
    }
  });
}

async function generateEcdh() {
  if (!window.crypto || !window.crypto.subtle) {
    throw new Error('HTTPS required for browser encryption');
  }
  const kp = await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveKey']);
  const pubJwk = await crypto.subtle.exportKey('jwk', kp.publicKey);
  return { privateKey: kp.privateKey, pubJwk };
}

async function deriveSharedAes(privateKey, peerPubJwk) {
  const peerPub = await crypto.subtle.importKey(
    'jwk',
    peerPubJwk,
    { name: 'ECDH', namedCurve: 'P-256' },
    false,
    []
  );
  return crypto.subtle.deriveKey(
    { name: 'ECDH', public: peerPub },
    privateKey,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt']
  );
}

async function encryptBytes(aesKey, bytes) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, aesKey, bytes));
  return { iv: bytesToB64u(iv), ct: bytesToB64u(ct) };
}

async function decryptBytes(aesKey, ivB64, ctB64) {
  const iv = b64uToBytes(ivB64);
  const ct = b64uToBytes(ctB64);
  const pt = await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, aesKey, ct);
  return new Uint8Array(pt);
}

function loadSavedPins() {
  try {
    const list = JSON.parse(localStorage.getItem(SAVED_KEY) || '[]');
    return Array.isArray(list) ? list.slice(0, 4) : [];
  } catch {
    return [];
  }
}

function rememberPin(pin, name) {
  const next = [{ pin, name }, ...loadSavedPins().filter(x => x.pin !== pin)].slice(0, 4);
  try { localStorage.setItem(SAVED_KEY, JSON.stringify(next)); } catch {}
  renderSavedPins();
}

function renderSavedPins() {
  if (!savedList || !savedWrap) return;
  const items = loadSavedPins();
  savedList.replaceChildren();
  if (!items.length) {
    savedWrap.classList.add('hidden');
    return;
  }
  savedWrap.classList.remove('hidden');
  for (const item of items) {
    const chip = document.createElement('button');
    chip.type = 'button';
    chip.className = 'chip';
    chip.textContent = `${item.name} (${item.pin})`;
    chip.addEventListener('click', () => {
      pinInput.value = item.pin;
      connectToTargetRoom(item.pin);
    });
    savedList.appendChild(chip);
  }
}

let hostState = {
  pin: '',
  hostToken: '',
  expiresAt: 0,
  ecdh: null,
  pollTimer: null,
  countdownTimer: null,
  retryTimer: null,
  seenSignals: new Set(),
  pc: null,
  activeSessionId: '',
  senderPubJwk: null,
  pendingIce: [],
  incomingSlots: [],
  incomingMeta: null,
  receivedCount: 0,
  receivedBytes: 0,
  endReceived: false,
  lastUiPaint: 0,
  currentObjectUrl: null,
  fallbackFrameUrl: null,
  mirrorVideoUrl: null,
  idleTimer: null,
  printSafeActive: false
};

function clearCurrentObjectUrl() {
  if (hostState.currentObjectUrl) {
    URL.revokeObjectURL(hostState.currentObjectUrl);
    hostState.currentObjectUrl = null;
  }
}

function closeMirrorTheater() {
  if (mirrorVideo) {
    mirrorVideo.pause();
    mirrorVideo.srcObject = null;
    mirrorVideo.removeAttribute('src');
    mirrorVideo.load();
    mirrorVideo.loop = false;
    mirrorVideo.onloadedmetadata = null;
    mirrorVideo.onerror = null;
    mirrorVideo.classList.remove('hidden');
  }
  if (btnMirrorDownload) btnMirrorDownload.classList.add('hidden');
  if (mirrorCodecNote) mirrorCodecNote.classList.add('hidden');
  if (hostState.mirrorVideoUrl) {
    URL.revokeObjectURL(hostState.mirrorVideoUrl);
    hostState.mirrorVideoUrl = null;
  }
  if (hostState.fallbackFrameUrl) {
    URL.revokeObjectURL(hostState.fallbackFrameUrl);
    hostState.fallbackFrameUrl = null;
  }
  if (mirrorFallbackImg) {
    mirrorFallbackImg.removeAttribute('src');
    mirrorFallbackImg.classList.add('hidden');
  }
  if (mirrorStage) mirrorStage.classList.add('hidden');
}

function closeReceiverPeer() {
  if (hostState.pc) {
    try { hostState.pc.close(); } catch {}
    hostState.pc = null;
  }
  hostState.activeSessionId = '';
  hostState.senderPubJwk = null;
  hostState.pendingIce = [];
}

function wipeInboxUi() {
  clearCurrentObjectUrl();
  hostState.printSafeActive = false;
  recvInbox.classList.add('hidden');
  recvTextBox.classList.add('hidden');
  recvFileBox.classList.add('hidden');
  recvContextPill.classList.add('hidden');
  printSafeCurtain.classList.add('hidden');
  printSafeShield.classList.add('hidden');
  recvTextOut.value = '';
  recvStatus.textContent = 'Inbox wiped. Waiting for incoming beam...';
}

function setupPrintSafeBlur() {
  const triggerBlur = () => {
    if (!hostState.printSafeActive) return;
    printSafeShield.classList.remove('hidden');
  };
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) triggerBlur();
  });
  const resetIdle = () => {
    if (!hostState.printSafeActive) return;
    clearTimeout(hostState.idleTimer);
    hostState.idleTimer = setTimeout(triggerBlur, 60000);
  };
  ['pointermove', 'keydown', 'scroll'].forEach(ev => document.addEventListener(ev, resetIdle, { passive: true }));
  printSafeShield.addEventListener('click', () => {
    printSafeShield.classList.add('hidden');
    resetIdle();
  });
}
setupPrintSafeBlur();

function renderFallbackMirrorFrame(bytes) {
  const blob = new Blob([bytes], { type: 'image/jpeg' });
  const url = URL.createObjectURL(blob);
  if (hostState.fallbackFrameUrl) URL.revokeObjectURL(hostState.fallbackFrameUrl);
  hostState.fallbackFrameUrl = url;

  mirrorVideo.classList.add('hidden');
  mirrorFallbackImg.classList.remove('hidden');
  mirrorFallbackImg.src = url;
  if (mirrorModePill) mirrorModePill.textContent = 'LIVE MIRROR · RELAY STREAM';
  mirrorStage.classList.remove('hidden');
  recvStatus.textContent = 'Receiving encrypted live screen stream.';
}

function renderCastScreenRecording(blobParts, fileType, fileName) {
  closeMirrorTheater();
  const safeMime = (fileType && fileType.startsWith('video/')) ? fileType : 'video/mp4';
  const blob = new Blob(blobParts, { type: safeMime });
  const url = URL.createObjectURL(blob);
  hostState.mirrorVideoUrl = url;

  if (btnMirrorDownload) {
    btnMirrorDownload.classList.remove('hidden');
    btnMirrorDownload.onclick = () => {
      const a = document.createElement('a');
      a.href = url;
      a.download = fileName || 'screen-recording.mp4';
      document.body.appendChild(a);
      a.click();
      a.remove();
    };
  }

  mirrorFallbackImg.classList.add('hidden');
  mirrorVideo.classList.remove('hidden');
  if (mirrorModePill) {
    mirrorModePill.textContent = `SCREEN RECORDING (${Math.max(1, Math.round(blob.size / (1024 * 1024)))} MB)`;
  }

  mirrorStage.classList.remove('hidden');
  mirrorVideo.srcObject = null;
  mirrorVideo.muted = true;
  mirrorVideo.loop = true;
  mirrorVideo.src = url;
  mirrorVideo.load();

  mirrorVideo.onloadedmetadata = () => {
    if (mirrorVideo.videoWidth === 0 && mirrorCodecNote) {
      mirrorCodecNote.textContent = 'This phone recorded in HEVC (H.265), which Windows Chrome cannot render inline. Click "Download Video" above to open it in Windows Media Player or VLC.';
      mirrorCodecNote.classList.remove('hidden');
      return;
    }
    try { mirrorVideo.currentTime = 0.05; } catch {}
    mirrorVideo.play().catch(() => {});
  };

  mirrorVideo.onerror = () => {
    if (mirrorCodecNote) {
      mirrorCodecNote.textContent = 'Browser could not decode this video format inline. Click "Download Video" above to play it locally.';
      mirrorCodecNote.classList.remove('hidden');
    }
  };

  recvStatus.textContent = 'Screen recording arrived — ready to play or download.';
  showToast('Screen recording ready');
}

async function renderArrivedContent({ kind, text, bytes, chunks, fileName, fileType, printSafe }) {
  const blobParts = chunks || (bytes ? [bytes] : []);

  if (kind === 'mirror-frame') {
    renderFallbackMirrorFrame(bytes);
    return;
  }
  if (kind === 'mirror-video') {
    renderCastScreenRecording(blobParts, fileType, fileName);
    return;
  }
  if (kind === 'mirror-stop') {
    closeMirrorTheater();
    closeReceiverPeer();
    recvStatus.textContent = 'Screen mirror ended.';
    return;
  }

  clearCurrentObjectUrl();
  recvInbox.classList.remove('hidden');
  recvTextBox.classList.add('hidden');
  recvFileBox.classList.add('hidden');
  recvContextPill.classList.add('hidden');
  printSafeCurtain.classList.add('hidden');
  printSafeShield.classList.add('hidden');
  hostState.printSafeActive = false;

  if (kind === 'text') {
    const cleaned = cleanTrackingLinks(text);
    recvKindPill.textContent = 'ENCRYPTED TEXT / LINK ARRIVED';
    recvTextBox.classList.remove('hidden');
    recvTextOut.value = cleaned;

    const urlMatch = cleaned.match(/https?:\/\/[^\s<>"')]+/i);
    if (urlMatch) {
      btnRecvOpen.href = urlMatch[0];
      btnRecvOpen.classList.remove('hidden');
    } else {
      btnRecvOpen.classList.add('hidden');
    }

    if (/upi:\/\/|https?:\/\//i.test(cleaned)) {
      recvContextPill.replaceChildren();
      const b = document.createElement('strong');
      b.textContent = 'Safety check: ';
      const a = document.createElement('a');
      a.href = `/xray?text=${encodeURIComponent(cleaned.slice(0, 800))}`;
      a.textContent = 'Scan this link / UPI payload in X-Ray →';
      recvContextPill.append(b, a);
      recvContextPill.classList.remove('hidden');
    }

    try {
      await navigator.clipboard.writeText(cleaned);
      showToast('Beamed content auto-copied to clipboard');
    } catch {}
    recvStatus.textContent = 'Delivered & wiped from relay.';
    return;
  }

  const blob = new Blob(blobParts, { type: fileType || 'application/octet-stream' });
  const url = URL.createObjectURL(blob);
  hostState.currentObjectUrl = url;

  recvKindPill.textContent = printSafe ? 'PRINT-SHOP SAFE MODE' : 'ENCRYPTED FILE ARRIVED';
  recvFileBox.classList.remove('hidden');
  recvFileMeta.textContent = `${fileName || 'beamed-file'} (${Math.max(1, Math.round(blob.size / 1024))} KB)`;

  if (printSafe) {
    hostState.printSafeActive = true;
    btnRecvDownload.classList.add('hidden');
    printSafeCurtain.classList.remove('hidden');

    if ((fileType || '').startsWith('image/')) {
      printSafeCanvas.classList.remove('hidden');
      printSafeFrame.classList.add('hidden');
      btnRecvPrint.classList.remove('hidden');
      const img = new Image();
      img.onload = () => {
        printSafeCanvas.width = img.naturalWidth;
        printSafeCanvas.height = img.naturalHeight;
        printSafeCanvas.getContext('2d').drawImage(img, 0, 0);
      };
      img.src = url;
    } else if (fileType === 'application/pdf') {
      printSafeCanvas.classList.add('hidden');
      printSafeFrame.classList.remove('hidden');
      btnRecvPrint.classList.add('hidden');
      printSafeFrame.src = url;
    } else {
      btnRecvDownload.classList.remove('hidden');
    }
  } else {
    btnRecvDownload.classList.remove('hidden');
    btnRecvPrint.classList.add('hidden');
  }

  btnRecvDownload.onclick = () => {
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName || 'ghostbeam-file';
    document.body.appendChild(a);
    a.click();
    a.remove();
  };

  recvStatus.textContent = 'File assembled & wiped from relay.';
}

async function tryFinishIncomingFile() {
  const meta = hostState.incomingMeta;
  if (!meta || !hostState.endReceived) return;
  if (typeof meta.totalChunks === 'number' && hostState.receivedCount < meta.totalChunks) return;

  const chunks = hostState.incomingSlots.filter(Boolean);
  hostState.incomingSlots = [];
  hostState.incomingMeta = null;
  hostState.endReceived = false;
  recvProgWrap.classList.add('hidden');

  await renderArrivedContent({
    kind: meta.asMirror ? 'mirror-video' : 'file',
    chunks,
    fileName: meta.name,
    fileType: meta.mime,
    printSafe: Boolean(meta.printSafe)
  });
}

async function createReceiverPeerConnection(senderPubJwk, sessionId) {
  closeReceiverPeer();
  hostState.senderPubJwk = senderPubJwk;
  hostState.activeSessionId = sessionId || '';
  const aesKey = await deriveSharedAes(hostState.ecdh.privateKey, senderPubJwk);
  const pc = new RTCPeerConnection({ iceServers: ICE_SERVERS });
  hostState.pc = pc;

  let iceQueue = [];
  let iceFlushTimer = null;
  const flushOutIce = () => {
    if (!iceQueue.length || !hostState.pin || hostState.pc !== pc) return;
    const batch = iceQueue;
    iceQueue = [];
    const payload = JSON.stringify({ sessionId: hostState.activeSessionId, iceList: batch });
    encryptBytes(aesKey, new TextEncoder().encode(payload)).then(enc => {
      fetch(`/api/beam/room/${hostState.pin}/signal`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ from: 'receiver', kind: 'ice', iv: enc.iv, ct: enc.ct })
      }).catch(() => {});
    }).catch(() => {});
  };

  pc.onicecandidate = e => {
    if (!e.candidate) {
      flushOutIce();
      return;
    }
    iceQueue.push(e.candidate);
    clearTimeout(iceFlushTimer);
    iceFlushTimer = setTimeout(flushOutIce, 160);
  };

  pc.ontrack = e => {
    const stream = (e.streams && e.streams[0]) ? e.streams[0] : new MediaStream([e.track]);
    mirrorFallbackImg.classList.add('hidden');
    mirrorVideo.classList.remove('hidden');
    mirrorVideo.removeAttribute('src');
    mirrorVideo.loop = false;
    mirrorVideo.muted = true;
    mirrorVideo.srcObject = stream;
    if (mirrorModePill) mirrorModePill.textContent = 'LIVE MIRROR · P2P HD';
    mirrorVideo.onloadeddata = () => {
      mirrorStage.classList.remove('hidden');
      mirrorVideo.play().catch(() => {});
    };
    mirrorVideo.play().catch(() => {});
  };

  pc.ondatachannel = e => {
    const dc = e.channel;
    dc.binaryType = 'arraybuffer';
    dc.onmessage = async msgEv => {
      if (typeof msgEv.data === 'string') {
        const ctrl = JSON.parse(msgEv.data);
        if (ctrl.type === 'file-meta') {
          hostState.incomingMeta = ctrl;
          hostState.incomingSlots = ctrl.totalChunks ? new Array(ctrl.totalChunks) : [];
          hostState.receivedCount = 0;
          hostState.receivedBytes = 0;
          hostState.endReceived = false;
          hostState.lastUiPaint = 0;
          recvProgWrap.classList.remove('hidden');
          recvProgBar.style.width = '0%';
          recvProgText.textContent = `Receiving ${ctrl.name}...`;
        } else if (ctrl.type === 'file-end' && hostState.incomingMeta) {
          hostState.endReceived = true;
          await tryFinishIncomingFile();
        } else if (ctrl.type === 'mirror-stop') {
          closeMirrorTheater();
          closeReceiverPeer();
          showToast('Screen mirror ended');
        }
      } else if (msgEv.data instanceof ArrayBuffer) {
        if (!hostState.incomingMeta) return;
        const view = new DataView(msgEv.data);
        const idx = view.getUint32(0, true);
        const payload = msgEv.data.slice(4);
        hostState.incomingSlots[idx] = payload;
        hostState.receivedCount += 1;
        hostState.receivedBytes += payload.byteLength;

        const now = performance.now();
        if (hostState.incomingMeta.size > 0 && now - hostState.lastUiPaint > 160) {
          hostState.lastUiPaint = now;
          const pct = Math.min(100, Math.round((hostState.receivedBytes / hostState.incomingMeta.size) * 100));
          recvProgBar.style.width = `${pct}%`;
          recvProgText.textContent = `Receiving ${hostState.incomingMeta.name} (${pct}%)`;
        }
        await tryFinishIncomingFile();
      }
    };
  };

  return pc;
}

async function flushReceiverIce(pc) {
  while (hostState.pendingIce.length > 0 && pc.remoteDescription) {
    const cand = hostState.pendingIce.shift();
    try {
      await pc.addIceCandidate(new RTCIceCandidate(cand));
    } catch {}
  }
}

async function handleIncomingSignal(sig) {
  if (sig.from !== 'sender' || hostState.seenSignals.has(sig.id)) return;
  hostState.seenSignals.add(sig.id);

  const peerPub = sig.senderPubKey || hostState.senderPubJwk;
  if (!peerPub) return;

  try {
    const aesKey = await deriveSharedAes(hostState.ecdh.privateKey, peerPub);
    const pt = await decryptBytes(aesKey, sig.iv, sig.ct);
    const msg = JSON.parse(new TextDecoder().decode(pt));

    if (msg.sdp && msg.sdp.type === 'offer') {
      recvStatus.textContent = 'Connecting live stream...';
      const pc = await createReceiverPeerConnection(peerPub, msg.sessionId || '');
      await pc.setRemoteDescription(new RTCSessionDescription(msg.sdp));
      await flushReceiverIce(pc);

      const answer = await pc.createAnswer();
      await pc.setLocalDescription(answer);
      const enc = await encryptBytes(
        aesKey,
        new TextEncoder().encode(JSON.stringify({ sessionId: hostState.activeSessionId, sdp: pc.localDescription }))
      );
      await fetch(`/api/beam/room/${hostState.pin}/signal`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ from: 'receiver', kind: 'sdp', iv: enc.iv, ct: enc.ct })
      });
    } else if (msg.iceList || msg.ice) {
      if (msg.sessionId && hostState.activeSessionId && msg.sessionId !== hostState.activeSessionId) {
        return;
      }
      const list = msg.iceList || [msg.ice];
      for (const cand of list) {
        if (hostState.pc && hostState.pc.remoteDescription) {
          try { await hostState.pc.addIceCandidate(new RTCIceCandidate(cand)); } catch {}
        } else {
          hostState.pendingIce.push(cand);
        }
      }
    }
  } catch {}
}

async function startReceiverRoom(attempt = 1) {
  clearInterval(hostState.pollTimer);
  clearInterval(hostState.countdownTimer);
  clearTimeout(hostState.retryTimer);
  closeReceiverPeer();
  hostState.seenSignals.clear();
  recvPinEl.textContent = '····';
  recvStatus.textContent = attempt > 1
    ? `Reconnecting to relay (attempt ${attempt})...`
    : 'Generating ephemeral encryption keys...';

  try {
    hostState.ecdh = await generateEcdh();
    const res = await fetch('/api/beam/room', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ pubKey: hostState.ecdh.pubJwk, deviceName: detectDeviceLabel() })
    });

    const ctype = res.headers.get('content-type') || '';
    if (!ctype.includes('application/json')) {
      throw new Error('Backend API not deployed — run npx wrangler deploy');
    }

    const data = await res.json();
    if (!res.ok || !data.pin) {
      throw new Error(data.message || data.error || `HTTP ${res.status}`);
    }

    hostState.pin = data.pin;
    hostState.hostToken = data.hostToken;
    hostState.expiresAt = data.expiresAt;
    recvPinEl.textContent = data.pin;
    recvStatus.textContent = 'Ready — waiting for incoming beam (end-to-end encrypted)...';

    hostState.countdownTimer = setInterval(() => {
      const left = Math.max(0, hostState.expiresAt - Math.floor(Date.now() / 1000));
      const m = String(Math.floor(left / 60)).padStart(2, '0');
      const s = String(left % 60).padStart(2, '0');
      recvTimerEl.textContent = `${m}:${s}`;
      if (left === 0) startReceiverRoom();
    }, 1000);

    hostState.pollTimer = setInterval(async () => {
      if (!hostState.pin) return;
      try {
        const r = await fetch(`/api/beam/room/${hostState.pin}`, {
          headers: { 'x-host-token': hostState.hostToken }
        });
        if (r.status === 404) {
          startReceiverRoom();
          return;
        }
        if (!r.ok) return;
        const state = await r.json();

        if (state.payload) {
          await fetch(`/api/beam/room/${hostState.pin}/ack`, {
            method: 'POST',
            headers: { 'x-host-token': hostState.hostToken }
          });
          const aesKey = await deriveSharedAes(hostState.ecdh.privateKey, state.payload.senderPubKey);
          const pt = await decryptBytes(aesKey, state.payload.iv, state.payload.ct);

          if (state.payload.kind === 'text') {
            await renderArrivedContent({
              kind: 'text',
              text: new TextDecoder().decode(pt)
            });
          } else {
            await renderArrivedContent({
              kind: state.payload.kind,
              bytes: pt,
              fileName: state.payload.fileName,
              fileType: state.payload.fileType,
              printSafe: state.payload.printSafe
            });
          }
        }

        if (Array.isArray(state.signals)) {
          for (const sig of state.signals) {
            await handleIncomingSignal(sig);
          }
        }
      } catch {}
    }, 850);
  } catch (err) {
    recvStatus.textContent = `Room issue: ${err.message}`;
    if (attempt < 6) {
      hostState.retryTimer = setTimeout(() => startReceiverRoom(attempt + 1), 2200);
    }
  }
}

btnCopyPinLink.addEventListener('click', async () => {
  if (!hostState.pin) return;
  const link = `${location.origin}/beam?pin=${hostState.pin}`;
  try {
    await navigator.clipboard.writeText(link);
    showToast(`Copied pair link for room ${hostState.pin}`);
  } catch {
    showToast(`Room code: ${hostState.pin}`);
  }
});

btnNewPin.addEventListener('click', () => startReceiverRoom());

btnWipeRoom.addEventListener('click', async () => {
  wipeInboxUi();
  closeMirrorTheater();
  if (hostState.pin && hostState.hostToken) {
    await fetch(`/api/beam/room/${hostState.pin}`, {
      method: 'DELETE',
      headers: { 'x-host-token': hostState.hostToken }
    }).catch(() => {});
  }
  showToast('Room wiped');
  startReceiverRoom();
});

btnRecvWipe.addEventListener('click', wipeInboxUi);

btnRecvCopy.addEventListener('click', async () => {
  if (!recvTextOut.value) return;
  try {
    await navigator.clipboard.writeText(recvTextOut.value);
    showToast('Copied to clipboard');
  } catch {}
});

btnRecvPrint.addEventListener('click', () => window.print()); printSafeCanvas.addEventListener('contextmenu', e => e.preventDefault());

if (btnMirrorUnmute) {
  btnMirrorUnmute.addEventListener('click', () => {
    mirrorVideo.muted = !mirrorVideo.muted;
    btnMirrorUnmute.textContent = mirrorVideo.muted ? 'Unmute' : 'Mute';
    mirrorVideo.play().catch(() => {});
  });
}

btnMirrorFull.addEventListener('click', () => {
  const target = mirrorFallbackImg.classList.contains('hidden') ? mirrorVideo : mirrorFallbackImg;
  if (target.requestFullscreen) target.requestFullscreen().catch(() => {});
});
btnMirrorClose.addEventListener('click', () => {
  closeMirrorTheater();
  closeReceiverPeer();
});

let sendState = {
  targetPin: '',
  peerPubKey: null,
  peerName: '',
  selectedFile: null,
  pc: null,
  dcs: [],
  sessionId: '',
  pendingIce: [],
  mirrorStream: null,
  fallbackTimer: null,
  fallbackVideo: null,
  sigPoll: null,
  seenSignals: new Set()
};

function stopFallbackFrameCast() {
  clearInterval(sendState.fallbackTimer);
  sendState.fallbackTimer = null;
  if (sendState.fallbackVideo) {
    sendState.fallbackVideo.srcObject = null;
    sendState.fallbackVideo = null;
  }
}

function closeSenderPeer() {
  stopFallbackFrameCast();
  clearInterval(sendState.sigPoll);
  if (sendState.pc) {
    try { sendState.pc.close(); } catch {}
    sendState.pc = null;
  }
  sendState.dcs = [];
  sendState.sessionId = '';
  sendState.pendingIce = [];
  sendState.seenSignals.clear();
}

function stopActiveBroadcast(notifyPeer = true) {
  if (!sendState.mirrorStream) return;
  sendState.mirrorStream.getTracks().forEach(t => t.stop());
  sendState.mirrorStream = null;

  if (notifyPeer) {
    const primaryDc = sendState.dcs[0];
    if (primaryDc && primaryDc.readyState === 'open') {
      try { primaryDc.send(JSON.stringify({ type: 'mirror-stop' })); } catch {}
    }
    if (sendState.targetPin && sendState.peerPubKey) {
      generateEcdh().then(async s => {
        const k = await deriveSharedAes(s.privateKey, sendState.peerPubKey);
        const enc = await encryptBytes(k, new Uint8Array([0]));
        fetch(`/api/beam/room/${sendState.targetPin}/send`, {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ senderPubKey: s.pubJwk, iv: enc.iv, ct: enc.ct, kind: 'mirror-stop' })
        }).catch(() => {});
      }).catch(() => {});
    }
  }

  closeSenderPeer();
  if (btnMirror) btnMirror.textContent = 'Mirror Screen';
  sendStatus.textContent = 'Screen mirror stopped.';
}

function updateSmartFilePill(file) {
  smartPill.classList.add('hidden');
  smartPill.replaceChildren();
  if (!file) return;

  if (file.type && file.type.startsWith('image/')) {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      const ratio = img.naturalWidth / Math.max(1, img.naturalHeight);
      if ((ratio > 1.45 && ratio < 1.72) || /aadhaar|pan|id|card|passport|license/i.test(file.name)) {
        const b = document.createElement('strong');
        b.textContent = 'Looks like an ID card: ';
        const a = document.createElement('a');
        a.href = '/shield';
        a.textContent = 'Mask digits & strip GPS in Mask first →';
        smartPill.append(b, a);
        smartPill.classList.remove('hidden');
      }
    };
    img.onerror = () => URL.revokeObjectURL(url);
    img.src = url;
  }
}

function setBeamFile(file) {
  sendState.selectedFile = file || null;
  dropzone.classList.toggle('has-file', Boolean(file));
  fileNameEl.textContent = file ? `${file.name} (${Math.max(1, Math.round(file.size / 1024))} KB)` : '';
  updateSmartFilePill(file);
}

fileInput.addEventListener('change', () => {
  setBeamFile(fileInput.files && fileInput.files[0]);
});

['dragenter', 'dragover'].forEach(ev => fileInput.addEventListener(ev, () => dropzone.classList.add('drag')));
['dragleave', 'drop'].forEach(ev => fileInput.addEventListener(ev, () => dropzone.classList.remove('drag')));

document.addEventListener('paste', e => {
  if (document.activeElement === textInput) return;
  const items = e.clipboardData && e.clipboardData.items;
  if (!items) return;
  for (const item of items) {
    if (item.type && item.type.startsWith('image/')) {
      const blob = item.getAsFile();
      if (blob) {
        setBeamFile(new File([blob], 'pasted-screenshot.png', { type: blob.type }));
        showToast('Screenshot ready to beam');
        break;
      }
    }
  }
});

async function connectToTargetRoom(pin) {
  const cleanPin = String(pin || '').trim();
  if (!/^\d{4}$/.test(cleanPin)) {
    sendStatus.textContent = 'Enter a valid 4-digit room code.';
    return false;
  }
  if (cleanPin === hostState.pin) {
    sendStatus.textContent = 'That is this screen’s own code — enter the code from your other device.';
    return false;
  }

  sendStatus.textContent = `Connecting to room ${cleanPin}...`;
  const res = await fetch(`/api/beam/room/${cleanPin}`);
  if (!res.ok) {
    sendConnPill.classList.add('hidden');
    sendState.targetPin = '';
    sendState.peerPubKey = null;
    sendStatus.textContent = `Room ${cleanPin} not found or expired. Check the code on the other screen.`;
    return false;
  }

  const data = await res.json();
  sendState.targetPin = cleanPin;
  sendState.peerPubKey = data.pubKey;
  sendState.peerName = data.deviceName || 'Receiving Screen';
  sendConnPill.classList.remove('hidden');
  sendConnPill.textContent = `LINKED · ${sendState.peerName.toUpperCase()}`;
  peerLabel.textContent = `Connected to ${sendState.peerName} (Room ${cleanPin}) — end-to-end encrypted.`;
  sendStatus.textContent = '';
  rememberPin(cleanPin, sendState.peerName);
  return true;
}

btnConnect.addEventListener('click', () => connectToTargetRoom(pinInput.value)); pinInput.addEventListener('input', () => {
  pinInput.value = pinInput.value.replace(/\D/g, '').slice(0, 4);
  if (pinInput.value.length === 4) connectToTargetRoom(pinInput.value);
});

async function startFreshSenderP2P() {
  closeSenderPeer();

  const sessionId = String(Date.now()) + '-' + Math.random().toString(36).slice(2, 7);
  sendState.sessionId = sessionId;

  const senderEcdh = await generateEcdh();
  const aesKey = await deriveSharedAes(senderEcdh.privateKey, sendState.peerPubKey);
  const pc = new RTCPeerConnection({ iceServers: ICE_SERVERS });

  const dcs = [];
  for (let i = 0; i < P2P_LANES; i++) {
    const ch = pc.createDataChannel(`beam-${i}`, { ordered: true });
    ch.binaryType = 'arraybuffer';
    dcs.push(ch);
  }

  sendState.pc = pc;
  sendState.dcs = dcs;

  let iceQueue = [];
  let iceFlushTimer = null;
  const flushOutIce = () => {
    if (!iceQueue.length || sendState.pc !== pc) return;
    const batch = iceQueue;
    iceQueue = [];
    const payload = JSON.stringify({ sessionId, iceList: batch });
    encryptBytes(aesKey, new TextEncoder().encode(payload)).then(enc => {
      fetch(`/api/beam/room/${sendState.targetPin}/signal`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ from: 'sender', kind: 'ice', senderPubKey: senderEcdh.pubJwk, iv: enc.iv, ct: enc.ct })
      }).catch(() => {});
    }).catch(() => {});
  };

  pc.onicecandidate = e => {
    if (!e.candidate) {
      flushOutIce();
      return;
    }
    iceQueue.push(e.candidate);
    clearTimeout(iceFlushTimer);
    iceFlushTimer = setTimeout(flushOutIce, 160);
  };

  sendState.sigPoll = setInterval(async () => {
    if (sendState.pc !== pc) return;
    try {
      const r = await fetch(`/api/beam/room/${sendState.targetPin}`);
      if (!r.ok) return;
      const room = await r.json();
      for (const sig of (room.signals || [])) {
        if (sig.from !== 'receiver' || sendState.seenSignals.has(sig.id)) continue;
        sendState.seenSignals.add(sig.id);
        const pt = await decryptBytes(aesKey, sig.iv, sig.ct);
        const msg = JSON.parse(new TextDecoder().decode(pt));
        if (msg.sessionId && msg.sessionId !== sessionId) continue;

        if (msg.sdp && msg.sdp.type === 'answer') {
          await pc.setRemoteDescription(new RTCSessionDescription(msg.sdp));
          while (sendState.pendingIce.length > 0 && pc.remoteDescription) {
            const cand = sendState.pendingIce.shift();
            try { await pc.addIceCandidate(new RTCIceCandidate(cand)); } catch {}
          }
        } else if (msg.iceList || msg.ice) {
          const list = msg.iceList || [msg.ice];
          for (const cand of list) {
            if (pc.remoteDescription) {
              try { await pc.addIceCandidate(new RTCIceCandidate(cand)); } catch {}
            } else {
              sendState.pendingIce.push(cand);
            }
          }
        }
      }
    } catch {}
  }, 900);

  return { pc, dcs, senderEcdh, aesKey, sessionId };
}

async function negotiateSenderOffer(pc, senderEcdh, aesKey, sessionId) {
  const offer = await pc.createOffer();
  await pc.setLocalDescription(offer);
  const enc = await encryptBytes(
    aesKey,
    new TextEncoder().encode(JSON.stringify({ sessionId, sdp: pc.localDescription }))
  );
  await fetch(`/api/beam/room/${sendState.targetPin}/signal`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ from: 'sender', kind: 'sdp', senderPubKey: senderEcdh.pubJwk, iv: enc.iv, ct: enc.ct })
  });
}

function startFallbackFrameCast(stream, senderEcdh, aesKey) {
  if (sendState.fallbackTimer) return;
  const video = document.createElement('video');
  video.muted = true;
  video.playsInline = true;
  video.srcObject = stream;
  video.play().catch(() => {});
  sendState.fallbackVideo = video;

  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  let busy = false;

  sendStatus.textContent = `Live mirroring via encrypted relay to ${sendState.peerName} (${sendState.targetPin})...`;

  sendState.fallbackTimer = setInterval(async () => {
    if (busy || !sendState.mirrorStream || !video.videoWidth) return;
    busy = true;
    try {
      const scale = Math.min(1, 960 / video.videoWidth);
      canvas.width = Math.round(video.videoWidth * scale);
      canvas.height = Math.round(video.videoHeight * scale);
      ctx.drawImage(video, 0, 0, canvas.width, canvas.height);

      const blob = await new Promise(r => canvas.toBlob(r, 'image/jpeg', 0.62));
      if (!blob) return;
      const bytes = new Uint8Array(await blob.arrayBuffer());
      const enc = await encryptBytes(aesKey, bytes);

      await fetch(`/api/beam/room/${sendState.targetPin}/send`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          senderPubKey: senderEcdh.pubJwk,
          iv: enc.iv,
          ct: enc.ct,
          kind: 'mirror-frame'
        })
      });
    } catch {} finally {
      busy = false;
    }
  }, 850);
}

function waitAnyLaneDrain(lanes) {
  return new Promise(resolve => {
    let settled = false;
    const done = () => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      for (const ch of lanes) ch.removeEventListener('bufferedamountlow', done);
      resolve();
    };
    const timer = setTimeout(done, 40);
    for (const ch of lanes) {
      ch.addEventListener('bufferedamountlow', done, { once: true });
    }
  });
}

async function sendFileOverP2P(file, printSafe, asMirror = false) {
  sendStatus.textContent = 'Opening 4-lane parallel P2P tunnel...';
  const { pc, dcs, senderEcdh, aesKey, sessionId } = await startFreshSenderP2P();

  await negotiateSenderOffer(pc, senderEcdh, aesKey, sessionId);
  await new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(new Error('P2P tunnel timed out. Connect both devices to the same Wi-Fi or hotspot.')), 18000);
    dcs[0].onopen = () => { clearTimeout(t); resolve(); };
  });

  await new Promise(r => setTimeout(r, 120));
  const openLanes = dcs.filter(ch => ch.readyState === 'open');
  if (!openLanes.length) throw new Error('No open P2P channels.');

  for (const ch of openLanes) {
    ch.bufferedAmountLowThreshold = LANE_LOW_WATER;
  }

  const maxMsg = (pc.sctp && pc.sctp.maxMessageSize) ? pc.sctp.maxMessageSize : 65536;
  const payloadSize = Math.min(240 * 1024, Math.max(60 * 1024, maxMsg - 32));
  const totalChunks = Math.max(1, Math.ceil(file.size / payloadSize));

  sendProgWrap.classList.remove('hidden');
  sendProgBar.style.width = '0%';

  openLanes[0].send(JSON.stringify({
    type: 'file-meta',
    totalChunks,
    name: file.name,
    mime: file.type || 'video/mp4',
    size: file.size,
    printSafe,
    asMirror
  }));

  const startedAt = performance.now();
  let lastUiUpdate = 0;
  let offset = 0;
  let chunkIndex = 0;

  while (offset < file.size) {
    const blockEnd = Math.min(file.size, offset + READ_BLOCK_SIZE);
    const blockBuf = await file.slice(offset, blockEnd).arrayBuffer();
    const blockView = new Uint8Array(blockBuf);

    for (let pos = 0; pos < blockView.byteLength; pos += payloadSize) {
      const slice = blockView.subarray(pos, Math.min(blockView.byteLength, pos + payloadSize));
      const packet = new Uint8Array(4 + slice.byteLength);
      new DataView(packet.buffer).setUint32(0, chunkIndex, true);
      packet.set(slice, 4);

      let lane = openLanes[chunkIndex % openLanes.length];
      if (lane.bufferedAmount > LANE_HIGH_WATER) {
        const freeLane = openLanes.find(ch => ch.readyState === 'open' && ch.bufferedAmount <= LANE_HIGH_WATER);
        if (freeLane) {
          lane = freeLane;
        } else {
          await waitAnyLaneDrain(openLanes);
          lane = openLanes.find(ch => ch.readyState === 'open' && ch.bufferedAmount <= LANE_HIGH_WATER) || openLanes[0];
        }
      }

      if (lane.readyState !== 'open') {
        throw new Error('P2P connection dropped during transfer.');
      }

      lane.send(packet);
      offset += slice.byteLength;
      chunkIndex += 1;

      const now = performance.now();
      if (now - lastUiUpdate >= 150 || offset >= file.size) {
        lastUiUpdate = now;
        const elapsedSec = Math.max(0.25, (now - startedAt) / 1000);
        const mbSent = offset / (1024 * 1024);
        const speedMbps = mbSent / elapsedSec;
        const remainBytes = Math.max(0, file.size - offset);
        const etaSec = speedMbps > 0.05 ? Math.ceil((remainBytes / (1024 * 1024)) / speedMbps) : 0;
        const pct = Math.min(100, Math.round((offset / file.size) * 100));

        sendProgBar.style.width = `${pct}%`;
        sendProgText.textContent = `${pct}% · ${speedMbps.toFixed(1)} MB/s (${openLanes.length} lanes) · ~${etaSec}s left`;

        if (elapsedSec > 4 && speedMbps < 1.5) {
          sendStatus.textContent = `Slow cellular path (${speedMbps.toFixed(1)} MB/s) — turn on Phone Wi-Fi Hotspot and connect PC to it for 10x faster transfer.`;
        }
      }
    }
  }

  openLanes[0].send(JSON.stringify({ type: 'file-end', totalChunks }));
  setTimeout(() => sendProgWrap.classList.add('hidden'), 1200);
}
if (mobileScreenRecInput) {
  mobileScreenRecInput.addEventListener('change', async () => {
    const file = mobileScreenRecInput.files && mobileScreenRecInput.files[0];
    if (!file) return;

    if (!sendState.peerPubKey || sendState.targetPin !== pinInput.value.trim()) {
      const ok = await connectToTargetRoom(pinInput.value);
      if (!ok) {
        mobileScreenRecInput.value = '';
        return;
      }
    }

    try {
      if (file.size > MAX_RELAY_BYTES) {
        await sendFileOverP2P(file, false, true);
      } else {
        const senderEcdh = await generateEcdh();
        const aesKey = await deriveSharedAes(senderEcdh.privateKey, sendState.peerPubKey);
        const bytes = new Uint8Array(await file.arrayBuffer());
        const enc = await encryptBytes(aesKey, bytes);
        const res = await fetch(`/api/beam/room/${sendState.targetPin}/send`, {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({
            senderPubKey: senderEcdh.pubJwk,
            iv: enc.iv,
            ct: enc.ct,
            kind: 'mirror-video',
            fileName: file.name,
            fileType: file.type || 'video/mp4'
          })
        });
        if (!res.ok) throw new Error('Could not send screen recording.');
      }
      sendStatus.textContent = `Cast screen recording to ${sendState.peerName} (${sendState.targetPin}).`;
      showToast('Screen recording cast to PC');
    } catch (err) {
      sendStatus.textContent = err.message || 'Cast failed.';
    } finally {
      mobileScreenRecInput.value = '';
    }
  });
}

btnSend.addEventListener('click', async () => {
  const file = sendState.selectedFile;
  const rawText = textInput.value.trim();
  if (!file && !rawText) {
    sendStatus.textContent = 'Select a file or enter a link/note to beam.';
    return;
  }

  if (!sendState.peerPubKey || sendState.targetPin !== pinInput.value.trim()) {
    const ok = await connectToTargetRoom(pinInput.value);
    if (!ok) return;
  }

  btnSend.disabled = true;
  btnSend.textContent = 'Encrypting...';

  try {
    const printSafe = printSafeChk.checked;

    if (file && file.size > MAX_RELAY_BYTES) {
      await sendFileOverP2P(file, printSafe, false);
      sendStatus.textContent = `Beamed ${file.name} directly via encrypted P2P tunnel.`;
      showToast('Large file beamed');
      setBeamFile(null);
      fileInput.value = '';
      return;
    }

    const senderEcdh = await generateEcdh();
    const aesKey = await deriveSharedAes(senderEcdh.privateKey, sendState.peerPubKey);

    let payloadBody;
    if (file) {
      const bytes = new Uint8Array(await file.arrayBuffer());
      const enc = await encryptBytes(aesKey, bytes);
      payloadBody = {
        senderPubKey: senderEcdh.pubJwk,
        iv: enc.iv,
        ct: enc.ct,
        kind: 'file',
        fileName: file.name,
        fileType: file.type || 'application/octet-stream',
        printSafe
      };
    } else {
      const cleaned = cleanTrackingLinks(rawText);
      const enc = await encryptBytes(aesKey, new TextEncoder().encode(cleaned));
      payloadBody = {
        senderPubKey: senderEcdh.pubJwk,
        iv: enc.iv,
        ct: enc.ct,
        kind: 'text',
        printSafe: false
      };
    }

    const res = await fetch(`/api/beam/room/${sendState.targetPin}/send`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(payloadBody)
    });
    if (!res.ok) throw new Error('Could not deliver beam. Check that the receiving room is still open.');

    sendStatus.textContent = `Beamed securely to ${sendState.peerName} (${sendState.targetPin}).`;
    showToast('Beamed & encrypted');
    if (file) {
      setBeamFile(null);
      fileInput.value = '';
    } else {
      textInput.value = '';
    }
  } catch (err) {
    sendStatus.textContent = err.message || 'Beam failed.';
  } finally {
    btnSend.disabled = false;
    btnSend.textContent = 'Beam Now';
  }
});

if (btnMirror) {
  btnMirror.addEventListener('click', async () => {
    if (sendState.mirrorStream) {
      stopActiveBroadcast(true);
      return;
    }

    if (!sendState.peerPubKey || sendState.targetPin !== pinInput.value.trim()) {
      const ok = await connectToTargetRoom(pinInput.value);
      if (!ok) return;
    }

    try {
      const stream = await navigator.mediaDevices.getDisplayMedia({
        video: { frameRate: { ideal: 30 } },
        audio: true
      });
      sendState.mirrorStream = stream;

      const { pc, senderEcdh, aesKey, sessionId } = await startFreshSenderP2P();
      stream.getTracks().forEach(track => pc.addTrack(track, stream));

      const fallbackWatch = setTimeout(() => {
        if (sendState.mirrorStream === stream && pc.connectionState !== 'connected') {
          startFallbackFrameCast(stream, senderEcdh, aesKey);
        }
      }, 4500);

      pc.onconnectionstatechange = () => {
        if (pc.connectionState === 'connected') {
          clearTimeout(fallbackWatch);
          stopFallbackFrameCast();
          sendStatus.textContent = `P2P HD screen mirror active on ${sendState.peerName} (${sendState.targetPin}).`;
        } else if (pc.connectionState === 'failed') {
          clearTimeout(fallbackWatch);
          startFallbackFrameCast(stream, senderEcdh, aesKey);
        }
      };

      await negotiateSenderOffer(pc, senderEcdh, aesKey, sessionId);

      btnMirror.textContent = 'Stop Mirroring';
      sendStatus.textContent = `Connecting live screen to ${sendState.peerName} (${sendState.targetPin})...`;
      showToast('Live screen mirror started');

      const videoTrack = stream.getVideoTracks()[0];
      if (videoTrack) {
        videoTrack.addEventListener('ended', () => {
          if (sendState.mirrorStream === stream) stopActiveBroadcast(true);
        });
      }
    } catch (err) {
      if (err && err.name !== 'NotAllowedError') {
        sendStatus.textContent = 'Screen mirror could not start on this browser.';
      }
    }
  });
}

renderSavedPins();
startReceiverRoom();

const urlPin = new URLSearchParams(location.search).get('pin');
if (urlPin && /^\d{4}$/.test(urlPin)) {
  pinInput.value = urlPin;
  connectToTargetRoom(urlPin);
}
