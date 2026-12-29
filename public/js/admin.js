const el = (tag, text = '') => Object.assign(document.createElement(tag), { textContent: text });
document.getElementById('go').onclick = async () => {
  const out = document.getElementById('out');
  const res = await fetch('/api/admin', { headers: { 'x-admin-key': document.getElementById('key').value } });
  if (!res.ok) { out.textContent = 'Wrong key, or ADMIN_KEY is not set.'; return; }
  out.replaceChildren(...Object.entries(await res.json()).map(([name, rows]) => {
    const wrap = el('section'); wrap.className = 'box scroll';
    const table = el('table');
    if (rows.length) table.insertRow().append(...Object.keys(rows[0]).map(k => el('th', k)));
    for (const r of rows) table.insertRow().append(...Object.entries(r).map(([k, v]) => el('td', k === 'at' ? new Date(v * 1000).toLocaleString('en-IN') : String(v))));
    wrap.append(el('h2', name), rows.length ? table : el('p', 'Nothing yet.'));
    return wrap;
  }));
};
