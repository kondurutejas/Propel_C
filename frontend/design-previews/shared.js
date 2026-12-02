import { initCrew } from '../auth-previews/crew.js';

const SUIT = { suit: '#F7F6F2', pack: '#D9D6CD', panel: '#E4E1D8', trim: '#9b978c', visor: '#1a1714' };
export const MOON_CREW = ['#FF6B3D', '#2F6BFF', '#12B76A', '#F5B400'].map((accent) => ({ ...SUIT, accent }));

export function crew(el, palettes = MOON_CREW) {
  const api = initCrew(el, palettes);
  el.classList.add('crew');
  el.addEventListener('click', () => api.react('cheer'));
  return api;
}

export function reveal() {
  const io = new IntersectionObserver((entries) => entries.forEach((e) => {
    if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); }
  }), { threshold: 0.12 });
  document.querySelectorAll('.reveal').forEach((el) => io.observe(el));
}

// Animate readiness ring + skill bars when they scroll into view
export function meters() {
  const io = new IntersectionObserver((entries) => entries.forEach((e) => {
    if (!e.isIntersecting) return;
    e.target.querySelectorAll('[data-pct]').forEach((m) => m.style.setProperty('--pct', m.dataset.pct));
    io.unobserve(e.target);
  }), { threshold: 0.3 });
  document.querySelectorAll('[data-meters]').forEach((el) => io.observe(el));
}

export function switcher(current) {
  const names = ['A · Moonwalk Light', 'B · Moonwalk Night', 'C · Lunar Bento'];
  const nav = document.createElement('nav');
  nav.className = 'preview-switcher';
  nav.innerHTML = names.map((n, i) => {
    const id = 'abc'[i];
    return `<a href="option-${id}.html" ${id === current ? 'aria-current="page"' : ''}>${n}</a>`;
  }).join('');
  document.body.appendChild(nav);
}
