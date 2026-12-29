// Reads permission names from an APK (a ZIP file) without running or uploading it.
export const RISKY = {
  BIND_ACCESSIBILITY_SERVICE: 'Can read your screen and tap for you',
  READ_SMS: 'Can read your messages, including OTPs',
  RECEIVE_SMS: 'Can catch incoming OTPs',
  SEND_SMS: 'Can send SMS from your number',
  BIND_NOTIFICATION_LISTENER_SERVICE: 'Can read your notifications',
  REQUEST_INSTALL_PACKAGES: 'Can ask to install more apps',
  SYSTEM_ALERT_WINDOW: 'Can draw over other apps',
  READ_CALL_LOG: 'Can see your call history',
  CALL_PHONE: 'Can place calls',
  READ_CONTACTS: 'Can read your contacts'
};
export async function inspectApk(file) {
  const view = async (from, to) => new DataView(await file.slice(from, to).arrayBuffer());
  const tailStart = Math.max(0, file.size - 66000);
  const tail = await view(tailStart, file.size);
  let end = tail.byteLength - 22;
  while (end >= 0 && tail.getUint32(end, true) !== 0x06054b50) end--;
  if (end < 0) throw new Error('not a zip');
  const size = tail.getUint32(end + 12, true), start = tail.getUint32(end + 16, true);
  if (size > 20e6) throw new Error('too large');
  const dir = await view(start, start + size);
  for (let p = 0; p + 46 <= dir.byteLength;) {
    const nameLen = dir.getUint16(p + 28, true);
    const name = new TextDecoder().decode(new Uint8Array(dir.buffer, p + 46, nameLen));
    if (name === 'AndroidManifest.xml') {
      const method = dir.getUint16(p + 10, true), packed = dir.getUint32(p + 20, true), at = dir.getUint32(p + 42, true);
      if (packed > 5e6 || (method !== 0 && method !== 8)) throw new Error('unusual manifest');
      const head = await view(at, at + 30);
      const from = at + 30 + head.getUint16(26, true) + head.getUint16(28, true);
      let blob = file.slice(from, from + packed);
      if (method === 8) blob = await new Response(blob.stream().pipeThrough(new DecompressionStream('deflate-raw'))).blob();
      // Manifest text is stored as UTF-8 or UTF-16; dropping zero bytes covers both.
      const text = new TextDecoder().decode(new Uint8Array(await blob.arrayBuffer()).filter(Boolean));
      if (!text.includes('manifest')) throw new Error('unreadable manifest');
      return Object.keys(RISKY).filter(k => text.includes('android.permission.' + k));
    }
    p += 46 + nameLen + dir.getUint16(p + 30, true) + dir.getUint16(p + 32, true);
  }
  throw new Error('no manifest');
}
