import { initChrome } from './common.js';
import { inspectApk, RISKY } from './apk-read.js';
initChrome('APK Check');
const $ = id => document.getElementById(id);
const line = (tag, text, cls) => Object.assign(document.createElement(tag), { textContent: text, className: cls || '' });
async function check(file) {
  if (!file) return;
  const slip = line('div', '', 'slip');
  slip.append(line('p', 'FILE: ' + file.name));
  $('out').replaceChildren(slip);
  try {
    const found = await inspectApk(file);
    slip.append(line('em', found.length ? 'DO NOT INSTALL' : 'NOT CLEARED', 'stamp'), ...found.map(k => line('p', RISKY[k] + ' (' + k + ')')),
      line('p', found.length ? 'These powers are often abused to steal money. Delete the file unless you know exactly who made it and why.' : 'None of the listed permissions were found. This does not prove the app is safe. Install apps only from an official store.'));
  } catch {
    slip.append(line('em', 'CANNOT READ', 'stamp'), line('p', 'This file could not be checked. Do not install it.'));
  }
}
$('file').onchange = e => check(e.target.files[0]);
$('drop').ondragover = e => e.preventDefault();
$('drop').ondrop = e => { e.preventDefault(); check(e.dataTransfer.files[0]); };
