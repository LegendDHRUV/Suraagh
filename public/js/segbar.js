function paint(host) {
  host.timers.forEach(clearTimeout);
  host.timers = [...host.children].map((s, i) => setTimeout(() => s.classList.toggle('on', i < host.dataset.n), 200 + i * 170));
}
const view = new IntersectionObserver(list => list.forEach(e => {
  if (!e.isIntersecting) return;
  view.unobserve(e.target);
  paint(e.target);
}), { threshold: 0.6 });
export function segbar(host, pct) {
  host.classList.add('seg');
  host.timers ||= [];
  host.timers.forEach(clearTimeout);
  while (host.children.length < 10) host.appendChild(document.createElement('s'));
  host.dataset.n = pct > 0 ? Math.max(1, Math.round(pct / 10)) : 0;
  host.setAttribute('role', 'img');
  host.setAttribute('aria-label', `${host.dataset.n} of 10`);
  [...host.children].forEach(s => s.classList.remove('on'));
  view.unobserve(host);
  view.observe(host);
}
