// Propel homepage story: the rocket climbs as you scroll through the quick resume check.
// The match score uses the same rules as the backend (backend/api/engine.py) for resume-only evidence.
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';

gsap.registerPlugin(ScrollTrigger);

const $ = (id) => document.getElementById(id);
let story;

// ---------- Matching rules (kept in step with engine.py) ----------
const ALIASES = {
  JavaScript: ['javascript', 'ecmascript'], 'Node.js': ['node.js', 'nodejs'], React: ['react', 'reactjs'],
  Git: ['git', 'github', 'gitlab'], SQL: ['sql', 'mysql', 'postgresql', 'sqlite'],
  OOP: ['oop', 'object oriented', 'object-oriented'], 'REST API': ['rest api', 'restful'],
  'CI/CD': ['ci/cd', 'continuous integration'], 'Machine Learning': ['machine learning'],
  'Data Structures': ['data structures'], 'Scikit-learn': ['scikit-learn', 'sklearn'],
  AWS: ['aws', 'amazon web services'], NLP: ['nlp', 'natural language processing'],
};
const RESUME_VALUE = 0.6; // engine: resume evidence value
const escapeRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
function matches(text, skill) {
  return (ALIASES[skill] || [skill]).some((v) => new RegExp('(?<![\\w])' + escapeRe(v) + '(?![\\w])', 'i').test(text));
}
const targetFor = (s) => (s.priority === 'high' ? 0.7 : 0.6); // engine.role_requirements

function evaluate(role, text) {
  const body = text.slice(0, 100000);
  const rows = role.skills.map((s) => {
    const found = matches(body, s.name);
    const target = targetFor(s);
    return { ...s, found, target, cover: Math.min(1, (found ? RESUME_VALUE : 0) / target) };
  });
  const coverage = Math.round((100 * rows.reduce((a, r) => a + r.cover, 0)) / rows.length);
  return { rows, coverage, found: rows.filter((r) => r.found).length };
}

const EXAMPLE = `Example resume (fictional)
Asha Rao, final-year computer science student

Projects
- Built a course-planner web app with React, HTML and CSS, backed by a REST API in Python (Flask).
- Wrote data cleaning scripts with Pandas and stored results in PostgreSQL.
- Packaged the API with Docker and deployed it on a Linux server.

Skills: Python, JavaScript, SQL, Git, Docker, Linux, object-oriented design, unit testing.`;

// ---------- State ----------
const state = { catalog: null, roleKey: null, text: '' };
let lastResult = null;

// ---------- Catalog (real API, with skeleton, error and retry) ----------
async function loadCatalog() {
  const grid = $('quick-roles');
  const status = $('quick-roles-status');
  status.classList.remove('err');
  status.textContent = 'Loading job types.';
  try {
    const res = await fetch('/api/twin/catalog/', { headers: { Accept: 'application/json' } });
    if (!res.ok) throw new Error('HTTP ' + res.status);
    state.catalog = await res.json();
  } catch {
    grid.replaceChildren();
    status.classList.add('err');
    status.textContent = 'Job types could not be loaded. Check your connection and try again.';
    const retry = document.createElement('button');
    retry.type = 'button';
    retry.className = 'btn btn-quiet';
    retry.textContent = 'Try again';
    retry.onclick = () => { grid.innerHTML = '<span class="skel skel-chip"></span>'.repeat(8); loadCatalog(); };
    grid.append(retry);
    $('quick-skills').replaceChildren(el('li', 'empty', 'The comparison needs the job types. Try loading them again in stage 2.'));
    return;
  }
  grid.replaceChildren();
  for (const [key, role] of Object.entries(state.catalog.roles)) {
    const wrap = document.createElement('div');
    wrap.className = 'role';
    const input = Object.assign(document.createElement('input'), { type: 'radio', name: 'quick-role', id: 'quick-role-' + key, value: key });
    const label = Object.assign(document.createElement('label'), { htmlFor: 'quick-role-' + key, textContent: role.name });
    input.addEventListener('change', () => { state.roleKey = key; update(); });
    wrap.append(input, label);
    grid.append(wrap);
  }
  status.textContent = 'Choose one of ' + Object.keys(state.catalog.roles).length + ' job types.';
  update();
}

// ---------- Resume input ----------
let typing;
$('quick-text').addEventListener('input', (e) => {
  clearTimeout(typing);
  typing = setTimeout(() => { state.text = e.target.value; update(); }, 250);
});
$('quick-example').addEventListener('click', () => {
  $('quick-text').value = EXAMPLE;
  state.text = EXAMPLE;
  update();
});
$('quick-file').addEventListener('change', async (e) => {
  const file = e.target.files[0];
  const status = $('quick-status');
  e.target.value = '';
  if (!file) return;
  status.classList.remove('err');
  if (!/\.txt$/i.test(file.name) || file.size > 1024 * 1024) {
    status.classList.add('err');
    status.textContent = 'The quick check takes a .txt file under 1 MB. For PDF and Word, use the tracker below.';
    return;
  }
  const text = await file.text();
  $('quick-text').value = text;
  state.text = text;
  update();
});

// ---------- Rendering ----------
function el(tag, cls, text) {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text != null) n.textContent = text;
  return n;
}

function update() {
  const status = $('quick-status');
  const words = state.text.trim() ? state.text.trim().split(/\s+/).length : 0;
  if (!status.classList.contains('err') || words) {
    status.classList.remove('err');
    status.textContent = words ? `Resume loaded: ${words} words.` : 'No resume yet.';
  }
  const role = state.catalog && state.roleKey ? state.catalog.roles[state.roleKey] : null;
  const skills = $('quick-skills');
  const gaps = $('quick-gaps');

  if (!state.catalog) return; // skeletons stay until the catalog arrives
  if (!role || !words) {
    const msg = !words && !role ? 'Add a resume in stage 1 and choose a job type in stage 2.'
      : !words ? 'Add a resume in stage 1 to compare.' : 'Choose a job type in stage 2 to compare.';
    skills.replaceChildren(el('li', 'empty', msg));
    gaps.replaceChildren(el('li', 'empty', 'Your next steps will appear here.'));
    $('quick-compare-intro').textContent = 'Each skill the job type asks for is checked against your resume.';
    setScore(null);
    return;
  }

  const result = evaluate(role, state.text);
  lastResult = { ...result, role };
  $('quick-compare-intro').textContent = `${role.name} asks for 12 skills. Your resume mentions ${result.found} of them.`;
  skills.replaceChildren(...result.rows.map((r) => {
    const li = el('li');
    const name = el('span', 'name', r.name);
    if (r.priority === 'high') name.append(el('span', 'core', 'core'));
    li.append(name, el('span', 'tag ' + (r.found ? 'found' : 'missing'), r.found ? 'In resume' : 'Not found'));
    return li;
  }));
  revealRows();

  const missing = result.rows.filter((r) => !r.found).sort((a, b) => (a.priority === 'high' ? 0 : 1) - (b.priority === 'high' ? 0 : 1));
  if (!missing.length) {
    gaps.replaceChildren(el('li', 'empty', 'Your resume mentions every skill on this list. Next, prove them with skill checks and projects in the tracker below.'));
  } else {
    gaps.replaceChildren(...missing.map((r) => {
      const li = el('li');
      li.append(el('strong', null, r.name + (r.priority === 'high' ? ' (core)' : '')));
      const info = state.catalog.skills[r.name] || {};
      const line = el('span');
      if (info.url && /^https:\/\//.test(info.url)) {
        const a = Object.assign(el('a', null, info.resource || 'Start here'), { href: info.url, target: '_blank', rel: 'noopener' });
        line.append('Start with ', a, info.hours ? `, about ${info.hours} hours.` : '.');
      } else {
        line.textContent = 'Add evidence for this skill in the tracker below.';
      }
      li.append(line);
      return li;
    }));
  }
  $('quick-orbit-intro').textContent = missing.length
    ? `${missing.length} skill${missing.length === 1 ? '' : 's'} to add for ${role.name}, core skills first.`
    : 'Nothing missing from the list.';
  setScore(result, role);
}

// ---------- Score gauge ----------
let scoreVisible = false;
let shown = 0;
function setScore(result, role) {
  const num = $('quick-score-num');
  const fill = $('quick-gauge-fill');
  if (!result) {
    num.textContent = '--';
    gsap.set(fill, { strokeDashoffset: 100 });
    $('quick-fact-found').textContent = $('quick-fact-verified').textContent = $('quick-fact-role').textContent = '--';
    $('quick-score-summary').textContent = 'Add a resume and choose a job type to see your match.';
    shown = 0;
    return;
  }
  $('quick-fact-found').textContent = `${result.found} of 12`;
  $('quick-fact-verified').textContent = '0 of 12';
  $('quick-fact-role').textContent = role.name;
  $('quick-score-summary').textContent = `Your resume covers ${result.coverage}% of what ${role.name} asks for. `
    + 'No skill is verified yet, because a resume mention alone is not proof.';
  if (scoreVisible) animateScore();
}
function animateScore() {
  if (!lastResult) return;
  const target = lastResult.coverage;
  const fill = $('quick-gauge-fill');
  const num = $('quick-score-num');
  if (reduced()) {
    num.textContent = target;
    gsap.set(fill, { strokeDashoffset: 100 - target });
    shown = target;
    return;
  }
  const o = { v: shown };
  gsap.to(o, { v: target, duration: 1.1, ease: 'power2.out', overwrite: true, onUpdate: () => { num.textContent = Math.round(o.v); } });
  gsap.to(fill, { strokeDashoffset: 100 - target, duration: 1.1, ease: 'power2.out', overwrite: true });
  shown = target;
}

// ---------- Scroll choreography ----------
const reduced = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
let rowsArmed = false;
function revealRows() {
  if (reduced() || !rowsArmed) return;
  gsap.from('#quick-skills li', { opacity: 0, y: 10, duration: 0.35, stagger: 0.05, ease: 'power1.out', overwrite: true });
}

function makeStars() {
  const box = document.querySelector('.stars');
  let seed = 7;
  const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < 70; i++) {
    const s = el('i', rand() > 0.85 ? 'big' : null);
    s.style.left = (rand() * 100).toFixed(2) + '%';
    s.style.top = (rand() * 75).toFixed(2) + '%';
    box.append(s);
  }
}

function setupScroll() {
  const rail = [...story.querySelectorAll('.rail a')];
  story.querySelectorAll('.stage').forEach((sec) => {
    ScrollTrigger.create({
      trigger: sec, start: 'top center', end: 'bottom center',
      onToggle: (self) => {
        if (!self.isActive) return;
        rail.forEach((a) => {
          if (a.dataset.stage === sec.dataset.stage) a.setAttribute('aria-current', 'step');
          else a.removeAttribute('aria-current');
        });
      },
    });
  });
  ScrollTrigger.create({ trigger: '#compare', start: 'top 65%', once: true, onEnter: () => { rowsArmed = true; revealRows(); } });
  ScrollTrigger.create({
    trigger: '#match', start: 'top 60%', end: 'bottom 20%',
    onToggle: (self) => { scoreVisible = self.isActive; if (self.isActive) animateScore(); },
  });

  // Altitude drives the sky colour in every motion setting; a colour fade is not movement.
  ScrollTrigger.create({
    trigger: '.story', start: 'top top', end: 'bottom bottom',
    onUpdate: (self) => story.style.setProperty('--alt', self.progress.toFixed(3)),
  });

  const mm = gsap.matchMedia();
  mm.add('(prefers-reduced-motion: no-preference)', () => {
    // How far the rocket must drop to sit on the launch pad deck.
    // Worked out from layout sizes, not live rects, so it is right even after a refresh mid-flight.
    const padOffset = () => {
      const wrap = document.querySelector('.rocket-wrap');
      const ground = document.querySelector('.ground');
      const deckTop = document.querySelector('.scene').clientHeight - ground.offsetHeight * 0.26 - 12;
      const wrapTop = parseFloat(getComputedStyle(wrap).top) - wrap.offsetHeight / 2;
      return deckTop - (wrapTop + wrap.offsetHeight * (232 / 260));
    };

    const tl = gsap.timeline({
      defaults: { ease: 'none' },
      scrollTrigger: { trigger: '.story', start: 'top top', end: 'bottom bottom', scrub: 0.8, invalidateOnRefresh: true },
    });
    // 0.00 to 0.10: ignition on the pad
    tl.fromTo('.flame', { scaleY: 0, xPercent: -50 }, { scaleY: 0.6, xPercent: -50, duration: 0.08 }, 0.02)
      .fromTo('.rocket-wrap', { x: 0 }, { x: 1.5, duration: 0.01, repeat: 5, yoyo: true }, 0.04)
    // 0.10 to 0.30: liftoff, the ground falls away
      .fromTo('.rocket-wrap', { y: padOffset }, { y: 0, duration: 0.2, ease: 'power1.in' }, 0.1)
      .to('.flame', { scaleY: 1, duration: 0.1 }, 0.1)
      .fromTo('.dish', { rotation: -14, svgOrigin: '344 132' }, { rotation: 16, svgOrigin: '344 132', duration: 0.14 }, 0)
      .to('.ground', { yPercent: 110, duration: 0.3 }, 0.14)
      .to(['.base', '.pad'], { y: () => innerHeight * 0.35, duration: 0.3 }, 0.14)
      .fromTo('.trail', { scaleY: 0 }, { scaleY: 1, duration: 0.25 }, 0.16)
    // 0.15 to 0.60: climbing through cloud
      .fromTo('.c1', { y: 0 }, { y: () => innerHeight * 0.9, duration: 0.3 }, 0.15)
      .fromTo('.c2', { y: 0 }, { y: () => innerHeight * 0.9, duration: 0.35 }, 0.2)
      .fromTo('.c3', { y: 0, opacity: 0.75 }, { y: () => innerHeight * 1.0, opacity: 0, duration: 0.4 }, 0.22)
      .fromTo('.stars', { y: 0 }, { y: () => innerHeight * 0.15, duration: 0.6 }, 0.4)
    // 0.68 to 0.80: stage separation as the match is calculated
      .to('.booster', { y: 160, rotation: 18, transformOrigin: '50% 0%', opacity: 0, duration: 0.12, ease: 'power1.in' }, 0.68)
      .to('.flame', { top: '64%', scaleY: 0.7, duration: 0.06 }, 0.7)
      .to('.trail', { opacity: 0, duration: 0.1 }, 0.72)
    // 0.82 to 1.00: into orbit
      .to('.rocket-wrap', { rotation: 62, duration: 0.18, ease: 'power1.inOut' }, 0.82)
      .to('.orbit ellipse', { strokeDashoffset: 0, duration: 0.18 }, 0.82)
      .to('.flame', { scaleY: 0.25, duration: 0.1 }, 0.9);

    return () => gsap.set(['.rocket-wrap', '.flame', '.ground', '.base', '.pad', '.dish', '.trail', '.booster', '.c1', '.c2', '.c3', '.stars', '.orbit ellipse'], { clearProps: 'all' });
  });

  mm.add('(prefers-reduced-motion: reduce)', () => {
    // Still picture: rocket parked mid-sky, flame on, nothing moves with scroll.
    gsap.set('.flame', { scaleY: 0.8, xPercent: -50 });
    gsap.set('.ground', { yPercent: 60 });
  });
}

export function initStory({ onSignup } = {}) {
  story = document.getElementById('story');
  if (!story) return;
  $('quick-signup')?.addEventListener('click', () => onSignup?.());
  makeStars();
  setupScroll();
  loadCatalog();
}
