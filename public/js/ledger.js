const KEY = 'suraagh-trail';
const DAY = 86400000;
export const load = () => { try { const v = JSON.parse(localStorage.getItem(KEY)); return Array.isArray(v) ? v : []; } catch { return []; } };
export const save = list => { try { localStorage.setItem(KEY, JSON.stringify(list)); return true; } catch { return false; } };
export function newCode() {
  const a = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
  const used = new Set(load().map(e => e.code));
  let c;
  do { c = 'SG-' + Array.from(crypto.getRandomValues(new Uint8Array(4)), n => a[n % 32]).join(''); } while (used.has(c));
  return c;
}
export function record(entry) {
  const list = load();
  if (list.some(e => e.code === entry.code)) return true;
  list.unshift({ date: Date.now(), remind: 90, asked: 0, deleted: 0, ...entry });
  return save(list);
}
export const dueAt = e => e.date + e.remind * DAY;
export const isDue = e => !e.deleted && Date.now() >= dueAt(e);
