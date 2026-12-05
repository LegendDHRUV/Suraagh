import { APP_CONFIG } from './common.js';
 
function wrapLines(ctx, text, maxWidth) {
  const words = text.split(' ');
  const lines = [];
  let cur = '';
  for (const w of words) {
    const test = cur ? `${cur} ${w}` : w;
    if (ctx.measureText(test).width > maxWidth && cur) {
      lines.push(cur);
      cur = w;
    } else {
      cur = test;
    }
  }
  if (cur) lines.push(cur);
  return lines;
}
 
export async function makeWarningCard({ score, level, reasons }) {
  const c = document.createElement('canvas');
  c.width = 1080;
  c.height = 1350;
  const x = c.getContext('2d');
 
  x.fillStyle = '#0E1624';
  x.fillRect(0, 0, 1080, 1350);
 
  const band = level === 'high' ? '#C62828' : level === 'suspicious' ? '#D97706' : '#1A7F37';
  x.fillStyle = band;
  x.fillRect(0, 0, 1080, 32);
 
  x.fillStyle = '#FFFFFF';
  x.font = '700 58px system-ui, Arial, sans-serif';
  x.fillText('SCAM WARNING CHECK', 72, 145);
 
  x.font = '800 200px system-ui, Arial, sans-serif';
  x.fillText(String(score), 72, 385);
 
  x.font = '700 44px system-ui, Arial, sans-serif';
  x.fillStyle = '#CBD5E1';
  const labelText = level === 'high' ? 'HIGH RISK' : level === 'suspicious' ? 'SUSPICIOUS' : 'LOW SIGNS';
  x.fillText(`/ 100  •  ${labelText}`, 390, 365);
 
  x.fillStyle = '#F8FAFC';
  x.font = '600 40px system-ui, Arial, sans-serif';
  let y = 500;
  const items = reasons.length ? reasons.slice(0, 4).map(r => `• ${r.label}`) : ['• No automated triggers matched, stay cautious.'];
  for (const item of items) {
    for (const line of wrapLines(x, item, 936)) {
      x.fillText(line, 72, y);
      y += 56;
    }
    y += 28;
  }
 
  x.fillStyle = '#94A3B8';
  x.font = '500 34px system-ui, Arial, sans-serif';
  x.fillText('Never share OTP or UPI PIN. Never pay to receive money.', 72, 1170);
  x.fillText(`Checked free with ${APP_CONFIG.name} (${location.host})`, 72, 1235);
 
  return new Promise(res => c.toBlob(res, 'image/png'));
}
 
export async function shareWarningCard(blob) {
  const file = new File([blob], 'scam-warning-card.png', { type: 'image/png' });
  if (navigator.canShare?.({ files: [file] })) {
    return navigator.share({ files: [file], text: 'Be careful — this message has scam warning signs.' });
  }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = 'scam-warning-card.png';
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 10000);
}
