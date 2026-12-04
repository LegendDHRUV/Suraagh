export const b64u = {
  enc(buf) {
    const u8 = new Uint8Array(buf);
    let s = '';
    for (let i = 0; i < u8.length; i += 0x8000) {
      s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000));
    }
    return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  },
  dec(str) {
    let s = str.replace(/-/g, '+').replace(/_/g, '/');
    while (s.length % 4) s += '=';
    const bin = atob(s);
    const u8 = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
    return u8;
  }
};
 
function pack(bytes, meta) {
  const header = new TextEncoder().encode(JSON.stringify(meta || {}));
  const out = new Uint8Array(4 + header.length + bytes.length);
  new DataView(out.buffer).setUint32(0, header.length);
  out.set(header, 4);
  out.set(bytes, 4 + header.length);
  return out;
}
 
function unpack(u8) {
  const len = new DataView(u8.buffer, u8.byteOffset).getUint32(0);
  const meta = JSON.parse(new TextDecoder().decode(u8.subarray(4, 4 + len)));
  return { meta, bytes: u8.subarray(4 + len) };
}
 
export async function encryptRandomKey(bytes, meta) {
  const key = await crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, true, ['encrypt']);
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, pack(bytes, meta)));
  const combined = new Uint8Array(12 + ct.length);
  combined.set(iv, 0);
  combined.set(ct, 12);
  const rawKey = await crypto.subtle.exportKey('raw', key);
  return { cipher: b64u.enc(combined), keyB64: b64u.enc(rawKey) };
}
 
export async function decryptRandomKey(cipherB64, keyB64) {
  const key = await crypto.subtle.importKey('raw', b64u.dec(keyB64), 'AES-GCM', false, ['decrypt']);
  const all = b64u.dec(cipherB64);
  const pt = new Uint8Array(
    await crypto.subtle.decrypt({ name: 'AES-GCM', iv: all.subarray(0, 12) }, key, all.subarray(12))
  );
  return unpack(pt);
}
 
async function deriveKey(password, salt) {
  const base = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(password),
    'PBKDF2',
    false,
    ['deriveKey']
  );
  return crypto.subtle.deriveKey(
    { name: 'PBKDF2', salt, iterations: 310000, hash: 'SHA-256' },
    base,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt']
  );
}
 
export async function encryptWithPassword(bytes, meta, password) {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const key = await deriveKey(password, salt);
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, pack(bytes, meta)));
  const combined = new Uint8Array(12 + ct.length);
  combined.set(iv, 0);
  combined.set(ct, 12);
  return { cipher: b64u.enc(combined), saltB64: b64u.enc(salt) };
}
 
export async function decryptWithPassword(cipherB64, saltB64, password) {
  const key = await deriveKey(password, b64u.dec(saltB64));
  const all = b64u.dec(cipherB64);
  const pt = new Uint8Array(
    await crypto.subtle.decrypt({ name: 'AES-GCM', iv: all.subarray(0, 12) }, key, all.subarray(12))
  );
  return unpack(pt);
}
