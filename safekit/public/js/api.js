import { encryptRandomKey, encryptWithPassword } from './crypto.js';
 
export async function createSecureLink({ bytes, meta, ttl, maxViews, password, turnstileToken }) {
  let cipher, fragment;
  const pwMode = Boolean(password);
 
  if (pwMode) {
    const res = await encryptWithPassword(bytes, meta, password);
    cipher = res.cipher;
    fragment = '#s=' + res.saltB64;
  } else {
    const res = await encryptRandomKey(bytes, meta);
    cipher = res.cipher;
    fragment = '#k=' + res.keyB64;
  }
 
  const res = await fetch('/api/links', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ ct: cipher, ttl, maxViews, pw: pwMode, turnstile: turnstileToken })
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'upload_failed');
 
  return {
    viewUrl: `${location.origin}/v.html?i=${data.id}${fragment}`,
    manageUrl: `${location.origin}/manage.html?i=${data.id}#t=${data.deleteToken}`,
    expiresAt: data.expiresAt
  };
}
