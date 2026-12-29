import test from 'node:test';
import assert from 'node:assert/strict';
import {
  encryptRandomKey, decryptRandomKey,
  encryptWithPassword, decryptWithPassword
} from '../public/js/crypto.js';

test('AES-GCM random key round-trip on 500 KB payload', async () => {
  const bytes = new Uint8Array(500_000);
  for (let i = 0; i < bytes.length; i += 65_536) {
    crypto.getRandomValues(bytes.subarray(i, Math.min(i + 65_536, bytes.length)));
  }
  const { cipher, keyB64 } = await encryptRandomKey(bytes, { type: 'image/jpeg' });
  const out = await decryptRandomKey(cipher, keyB64);
  assert.deepEqual(out.bytes, bytes);
  assert.equal(out.meta.type, 'image/jpeg');
});

test('Decryption fails with wrong key', async () => {
  const a = await encryptRandomKey(new Uint8Array([1, 2, 3]), {});
  const b = await encryptRandomKey(new Uint8Array([1, 2, 3]), {});
  await assert.rejects(() => decryptRandomKey(a.cipher, b.keyB64));
});

test('Fresh unique IV generated on every encryption', async () => {
  const x = await encryptRandomKey(new Uint8Array([42]), {});
  const y = await encryptRandomKey(new Uint8Array([42]), {});
  assert.notEqual(x.cipher.slice(0, 16), y.cipher.slice(0, 16));
});
test('Password mode round-trip and wrong-password rejection', async () => {
  const bytes = new TextEncoder().encode('test-secret-image-bytes');
  const { cipher, saltB64 } = await encryptWithPassword(bytes, { type: 'image/jpeg' }, 'pass-123');
  const ok = await decryptWithPassword(cipher, saltB64, 'pass-123');
  assert.deepEqual(ok.bytes, bytes);
  await assert.rejects(() => decryptWithPassword(cipher, saltB64, 'wrong-pass')); });
