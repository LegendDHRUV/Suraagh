import { initChrome } from './common.js';
initChrome('Manage Link');

const statusEl = document.getElementById('m-status');
const btnDelete = document.getElementById('btn-delete');
const id = new URLSearchParams(location.search).get('i') || '';
const token = new URLSearchParams(location.hash.replace(/^#/, '')).get('t') || '';

async function init() {
  if (!id || !token) {
    statusEl.textContent = 'Invalid manage link (missing link ID or delete token).';
    return;
  }
  const res = await fetch(`/api/links/${encodeURIComponent(id)}/meta`);
  if (!res.ok) {
    statusEl.textContent = 'This link is already expired, deleted, or fully viewed.';
    return;
  }
  const meta = await res.json();
  statusEl.textContent =
    `Active. Views remaining: ${meta.viewsLeft}. Expires: ${new Date(meta.expiresAt * 1000).toLocaleString()}.`;
  btnDelete.classList.remove('hidden');
}

btnDelete.addEventListener('click', async () => {
  if (!btnDelete.dataset.armed) { btnDelete.dataset.armed = '1'; btnDelete.textContent = 'Tap again to delete'; return; }
  const res = await fetch(`/api/links/${encodeURIComponent(id)}`, {
    method: 'DELETE',
    headers: { 'x-delete-token': token }
  });
  if (res.ok) {
    statusEl.textContent = 'Link permanently deleted from the server.';
    btnDelete.classList.add('hidden');
  } else {
    statusEl.textContent = 'Could not delete link (invalid delete token).';
  }
});

init();
