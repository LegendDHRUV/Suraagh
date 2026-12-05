const SCRUB_RULES = [
  [/[\w.+-]+@[\w-]+\.[\w.-]+/g, '[EMAIL]'],
  [/\b[A-Z]{5}[0-9]{4}[A-Z]\b/g, '[PAN]'],
  [/\b\d{4}[\s-]?\d{4}[\s-]?\d{4}\b/g, '[ID_NUM]'],
  [/\b[A-Z]{4}0[A-Z0-9]{6}\b/g, '[IFSC]'],
  [/(?:\+?91[\s-]?)?[6-9]\d{9}\b/g, '[PHONE]'],
  [/\b[\w.-]{2,}@[a-z]{2,}\b/gi, '[UPI]'],
  [/\b\d{9,18}\b/g, '[NUMBER]']
];
 
export function scrub(text) {
  return SCRUB_RULES.reduce((acc, [re, rep]) => acc.replace(re, rep), String(text || ''));
}
 
export function extractUrls(text) {
  const re = /\b((?:https?:\/\/|www\.)[^\s<>"')]+|[a-z0-9-]+(?:\.[a-z0-9-]+)+\/[^\s<>"')]*)/gi;
  const raw = String(text || '').match(re) || [];
  return [...new Set(raw.map(u => u.replace(/[.,;!?]+$/, '')))].slice(0, 5);
}
