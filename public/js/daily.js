import { initChrome, toast } from './common.js';
import { CASES } from './daily-data.js';

initChrome('Suraagh Daily Case');

const box = document.getElementById('box');
const status = document.getElementById('status');
const now = new Date();
const day = Math.floor((now.getTime() - now.getTimezoneOffset() * 60000) / 86400000);
const today = [0, 1, 2].map(n => CASES[(day * 3 + n) % CASES.length]);

let s = { day: 0, marks: [], streak: 0, total: 0 };
try { s = { ...s, ...JSON.parse(localStorage.getItem('suraagh-daily')) }; } catch {}
if (s.day !== day) {
  if (s.day !== day - 1) s.streak = 0;
  s.marks = [];
}
const save = () => { try { localStorage.setItem('suraagh-daily', JSON.stringify(s)); } catch {} };
const rank = () => s.total >= 150 ? 'Chief Investigator' : s.total >= 60 ? 'Investigator' : s.total >= 15 ? 'Analyst' : 'Rookie';

function el(tag, text, cls) {
  const e = document.createElement(tag);
  e.textContent = text;
  if (cls) e.className = cls;
  return e;
}
function button(text, onClick, cls = 'btn') {
  const b = el('button', text, cls);
  b.type = 'button';
  b.addEventListener('click', onClick);
  return b;
}
function paintStatus() {
  status.textContent = `${rank()} · ${s.streak}-day streak · ${s.total} clues solved`;
}

function ask() {
  paintStatus();
  const i = s.marks.length;
  if (i >= 3) return done();
  const [text, isScam, type] = today[i];
  const row = el('div', '', 'row2');
  const answer = guess => {
    const right = guess === isScam;
    s.day = day;
    s.marks.push(right);
    if (right) s.total++;
    if (s.marks.length === 3) s.streak++;
    save();
    paintStatus();
    const why = isScam ? `It is a scam (${type}). Never pay, share a PIN or open the link.` : 'This one looks genuine. Still confirm through the official app.';
    row.replaceChildren(el('p', `${right ? 'Correct.' : 'Missed it.'} ${why}`), button('Next', ask));
  };
  row.append(button('Scam', () => answer(true)), button('Genuine', () => answer(false), 'btn btn-secondary'));
  box.replaceChildren(el('small', `Case ${i + 1} of 3`, 'muted'), el('p', text, 'quiz-msg'), row);
}

function done() {
  const score = s.marks.filter(Boolean).length;
  const line = `Suraagh Daily Case ${score}/3 ${s.marks.map(m => m ? '🟩' : '🟥').join('')}\n${rank()} · ${s.streak}-day streak\n${location.origin}/daily`;
  const share = async () => {
    try {
      if (navigator.share) await navigator.share({ text: line });
      else { await navigator.clipboard.writeText(line); toast('Copied. Paste it to a friend.'); }
    } catch {}
  };
  box.replaceChildren(el('h2', `${score} of 3 solved`), el('p', 'New cases arrive at midnight.', 'muted'), button('Challenge a friend', share));
}

ask();
