import { initChrome } from './common.js';
initChrome('Get the app');
const APK = '/download/suraagh.apk';
let prompt;
addEventListener('beforeinstallprompt', e => { e.preventDefault(); prompt = e; });
document.getElementById('apk').onclick = async () => {
  const res = await fetch(APK, { method: 'HEAD', cache: 'no-store' }).catch(() => null);
  if (res?.ok && !res.headers.get('content-type')?.includes('text/html')) { location.href = APK; return; }
  if (prompt) { await prompt.prompt(); prompt = null; return; }
  document.getElementById('apk-note').textContent = 'The APK is not uploaded yet. For now, open the browser menu and tap “Install app” or “Add to Home screen”.';
};
