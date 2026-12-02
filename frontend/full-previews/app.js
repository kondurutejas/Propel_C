// Shared behaviour for the 3 full-frontend design previews.
// Every design renders the same components; only the CSS and page layout differ.
import { initCrew } from '../auth-previews/crew.js';

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;

/* ------------------------------------------------------------------ data */

export const SOURCES = { linkedin: 'LinkedIn', naukri: 'Naukri', indeed: 'Indeed' };

const JOBS = [
  { id: 1, title: 'Backend Engineering Intern', company: 'Northwind Labs', color: '#4D82FF', location: 'Bengaluru', mode: 'Hybrid', source: 'linkedin', type: 'internship', salary: '₹35,000 / month', posted: 1, skills: ['Python', 'SQL', 'REST API', 'Git'], desc: 'Build and test internal REST services used by our logistics teams. You will write Python, design SQL queries and ship small features end to end with a mentor.' },
  { id: 2, title: 'Software Engineer Intern', company: 'Kestrel Systems', color: '#FF6B3D', location: 'Hyderabad', mode: 'On-site', source: 'naukri', type: 'internship', salary: '₹30,000 / month', posted: 2, skills: ['Java', 'Data Structures', 'Algorithms', 'Git'], desc: 'Work on performance-critical Java services. Strong fundamentals in data structures and algorithms are expected.' },
  { id: 3, title: 'Frontend Developer Intern', company: 'Pixelcraft Studio', color: '#B45CFF', location: 'Remote', mode: 'Remote', source: 'indeed', type: 'internship', salary: '₹25,000 / month', posted: 3, skills: ['JavaScript', 'React', 'CSS', 'HTML'], desc: 'Turn designs into accessible, fast React components for client websites.' },
  { id: 4, title: 'Data Analyst Intern', company: 'Orbit Analytics', color: '#12B76A', location: 'Pune', mode: 'On-site', source: 'naukri', type: 'internship', salary: '₹28,000 / month', posted: 1, skills: ['Python', 'SQL', 'Pandas', 'Statistics'], desc: 'Clean and analyse product data, build weekly dashboards and present findings to the growth team.' },
  { id: 5, title: 'DevOps Trainee', company: 'Lumen Cloud', color: '#F5B400', location: 'Remote', mode: 'Remote', source: 'indeed', type: 'full-time', salary: '₹6–8 LPA', posted: 5, skills: ['Docker', 'Linux', 'CI/CD', 'Git'], desc: 'Maintain build pipelines, containerise services and help run our Linux fleet.' },
  { id: 6, title: 'Full Stack Developer', company: 'Meridian Apps', color: '#00B8D9', location: 'Bengaluru', mode: 'Hybrid', source: 'linkedin', type: 'full-time', salary: '₹8–12 LPA', posted: 4, skills: ['JavaScript', 'React', 'Node.js', 'MongoDB'], desc: 'Own features across a React front end and a Node.js API backed by MongoDB.' },
  { id: 7, title: 'ML Engineer Intern', company: 'Quasar AI', color: '#FF4D8D', location: 'Mumbai', mode: 'Hybrid', source: 'linkedin', type: 'internship', salary: '₹40,000 / month', posted: 6, skills: ['Python', 'Machine Learning', 'PyTorch', 'SQL'], desc: 'Prototype and evaluate models for document understanding with our research team.' },
  { id: 8, title: 'QA Automation Intern', company: 'Beacon Tech', color: '#7A8CFF', location: 'Delhi', mode: 'On-site', source: 'indeed', type: 'internship', salary: '₹20,000 / month', posted: 2, skills: ['Python', 'Testing', 'Git', 'Linux'], desc: 'Write automated test suites and help keep releases stable.' },
  { id: 9, title: 'Associate Software Engineer', company: 'Halcyon Fintech', color: '#2DD4BF', location: 'Pune', mode: 'On-site', source: 'naukri', type: 'full-time', salary: '₹7–9 LPA', posted: 7, skills: ['Java', 'SQL', 'REST API', 'OOP'], desc: 'Build secure payment APIs in Java with a focus on clean object-oriented design.' },
];

// Your role target (Software Engineering) and evidence you already have in your account.
const TARGETS = { Python: .70, SQL: .60, Git: .60, JavaScript: .60, React: .60, Docker: .60 };
const HALF_LIFE = { Docker: 90, React: 90 };
const DAY = 86400000;
const EXISTING = [
  { skill: 'Python', kind: 'assessment', value: .92, age: 20 },
  { skill: 'SQL', kind: 'assessment', value: .55, age: 200 },
  { skill: 'Git', kind: 'github', value: .50, age: 30 },
];
const RESUME_SKILLS = ['Python', 'SQL', 'Git', 'JavaScript', 'React', 'Docker'];

/* ------------------------------------------------- the real scoring formula
   Same maths as backend/api/engine.py fuse() + assess(), ported for the preview. */
const WEIGHTS = { declaration: .35, resume: .35, project: .45, certificate: .50, coursework: .50, github: .45, codeforces: .45, assessment: .90, reviewed: .95 };
const THRESHOLDS = { quality: .65, freshness: .60, consistency: .65 };

function fuse(skill, rows) {
  const hl = HALF_LIFE[skill] || 180;
  const r = rows.map((e) => ({ v: e.value, w: WEIGHTS[e.kind], d: 2 ** (-e.age / hl) }));
  const total = r.reduce((a, x) => a + x.w, 0);
  if (!total) return { score: 0, quality: 0, freshness: 0, consistency: 0 };
  const score = r.reduce((a, x) => a + x.w * x.d * x.v, 0) / total;
  const quality = r.reduce((a, x) => a + x.w * x.w, 0) / total;
  const freshness = r.reduce((a, x) => a + x.w * x.d, 0) / total;
  const fw = r.reduce((a, x) => a + x.w * x.d, 0);
  const mean = fw ? r.reduce((a, x) => a + x.w * x.d * x.v, 0) / fw : 0;
  const variance = fw ? r.reduce((a, x) => a + x.w * x.d * (x.v - mean) ** 2, 0) / fw : 0;
  return { score, quality, freshness, consistency: Math.max(0, 1 - 2 * Math.sqrt(variance)) };
}

function assess(evidence) {
  const states = Object.entries(TARGETS).map(([skill, target]) => {
    const s = fuse(skill, evidence.filter((e) => e.skill === skill));
    const gap = Math.max(0, target - s.score);
    const pass = Object.entries(THRESHOLDS).every(([k, v]) => s[k] >= v);
    const status = gap <= 1e-8 && pass ? 'ready' : gap <= 1e-8 ? 'validate' : 'learn';
    const reason = status === 'ready' ? 'Meets target with strong evidence'
      : status === 'validate' ? 'Meets target, but only self-reported — take a quick check'
      : s.freshness < .6 ? 'Evidence is old — refresh it' : 'Below target — practise and add proof';
    return { skill, target, ...s, status, reason };
  });
  const n = states.length;
  return {
    states,
    readiness: Math.round(100 * states.filter((s) => s.status === 'ready').length / n),
    coverage: Math.round(100 * states.reduce((a, s) => a + Math.min(1, s.score / s.target), 0) / n),
  };
}

/* ---------------------------------------------------------------- state */

const state = {
  skills: new Set(),          // skills found in the resume
  result: assess(EXISTING),   // readiness before the resume
  resumeDone: false,
  stages: { saved: [6], applied: [2], interview: [4], offer: [] },
  notifs: [
    { id: 1, type: 'job', title: '3 new internships match Python', text: 'Northwind Labs, Orbit Analytics and Beacon Tech', time: '5 min ago', unread: true },
    { id: 2, type: 'job', title: 'Northwind Labs posted a role', text: 'Backend Engineering Intern · Bengaluru', time: '2 h ago', unread: true },
    { id: 3, type: 'level', title: 'Python is Ready 🎉', text: 'Your knowledge check pushed Python past its target', time: '1 h ago', unread: true },
    { id: 4, type: 'system', title: 'SQL evidence is getting old', text: 'It is 200 days old. Take a check to refresh it.', time: '1 day ago', unread: false },
  ],
  filter: { source: 'all', q: '', type: '', sort: 'match' },
};

const listeners = new Set();
const emit = () => listeners.forEach((fn) => fn(state));
export const onChange = (fn) => { listeners.add(fn); fn(state); };

const match = (job) => state.skills.size ? Math.round(100 * job.skills.filter((s) => state.skills.has(s)).length / job.skills.length) : null;
const stageOf = (id) => Object.keys(state.stages).find((k) => state.stages[k].includes(id));
const appliedCount = () => state.stages.applied.length + state.stages.interview.length + state.stages.offer.length;

/* ------------------------------------------------------- live stat bindings */

export function bindStats() {
  const get = {
    jobs: () => JOBS.length,
    linkedin: () => JOBS.filter((j) => j.source === 'linkedin').length,
    naukri: () => JOBS.filter((j) => j.source === 'naukri').length,
    indeed: () => JOBS.filter((j) => j.source === 'indeed').length,
    applied: appliedCount,
    saved: () => state.stages.saved.length,
    interview: () => state.stages.interview.length,
    readiness: () => state.result.readiness,
    coverage: () => state.result.coverage,
    matches: () => state.skills.size ? JOBS.filter((j) => match(j) >= 50).length : 0,
    unread: () => state.notifs.filter((n) => n.unread).length,
    skills: () => state.skills.size,
  };
  onChange(() => document.querySelectorAll('[data-stat]').forEach((el) => {
    const v = get[el.dataset.stat]?.();
    if (v == null) return;
    countTo(el, v, el.dataset.suffix || '');
    if (el.dataset.ring != null) el.closest('[data-ring-host]')?.style.setProperty('--pct', v);
  }));
}

function countTo(el, to, suffix) {
  const from = Number(el.dataset.val ?? 0);
  el.dataset.val = to;
  if (reduceMotion || from === to) { el.textContent = to + suffix; return; }
  const t0 = performance.now();
  const step = (t) => {
    const p = Math.min(1, (t - t0) / 900);
    el.textContent = Math.round(from + (to - from) * (1 - (1 - p) ** 3)) + suffix;
    if (p < 1) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}

/* -------------------------------------------------------------- icons */

const I = {
  bell: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.7 21a2 2 0 0 1-3.4 0"/></svg>',
  upload: '<svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M12 16V4M7 9l5-5 5 5"/><path d="M4 16v3a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-3"/></svg>',
  pin: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 21s7-6.2 7-12a7 7 0 0 0-14 0c0 5.8 7 12 7 12z"/><circle cx="12" cy="9" r="2.5"/></svg>',
  clock: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>',
  cash: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="2" y="6" width="20" height="12" rx="2"/><circle cx="12" cy="12" r="2.5"/></svg>',
  search: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/></svg>',
  x: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M18 6 6 18M6 6l12 12"/></svg>',
  bookmark: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z"/></svg>',
  file: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z"/><path d="M14 3v6h6"/></svg>',
};
const NOTIF_ICON = { job: '💼', level: '🚀', system: '🛰️' };

/* ------------------------------------------------------- notifications */

export function mountNotifications(host) {
  host.innerHTML = `<button class="bell" aria-label="Notifications" aria-expanded="false">${I.bell}<span class="bell-badge" data-stat="unread"></span></button>`;
  const bell = host.querySelector('.bell');
  const panel = document.createElement('div');
  panel.className = 'notif-panel glass';
  panel.hidden = true;
  document.body.appendChild(panel);
  ensureToasts();

  const render = () => {
    const unread = state.notifs.filter((n) => n.unread).length;
    host.querySelector('.bell-badge').hidden = !unread;
    panel.innerHTML = `
      <header><div><b>Notifications</b><span>${unread ? `${unread} unread` : 'All caught up'}</span></div><button class="link-btn" data-act="read">Mark all read</button></header>
      <div class="notif-tabs"><span class="on">All</span><span>Jobs</span><span>Progress</span></div>
      <ul>${state.notifs.map((n) => `<li class="${n.unread ? 'unread' : ''}"><span class="n-ic n-${n.type}">${NOTIF_ICON[n.type]}</span><div><b>${esc(n.title)}</b><p>${esc(n.text)}</p><time>${esc(n.time)}</time></div></li>`).join('')}</ul>
      <footer><button class="link-btn" data-act="jobs">View matching jobs →</button></footer>`;
  };
  onChange(render);

  const place = () => {
    const r = bell.getBoundingClientRect();
    panel.style.top = `${r.bottom + 10}px`;
    panel.style.right = `${Math.max(12, innerWidth - r.right - 8)}px`;
  };
  bell.addEventListener('click', (e) => {
    e.stopPropagation();
    panel.hidden = !panel.hidden;
    bell.setAttribute('aria-expanded', String(!panel.hidden));
    if (!panel.hidden) { place(); panel.classList.remove('pop'); void panel.offsetWidth; panel.classList.add('pop'); }
  });
  panel.addEventListener('click', (e) => {
    e.stopPropagation();
    const act = e.target.closest('[data-act]')?.dataset.act;
    if (act === 'read') { state.notifs.forEach((n) => { n.unread = false; }); emit(); }
    if (act === 'jobs') { panel.hidden = true; document.querySelector('[data-section="jobs"]')?.scrollIntoView({ behavior: 'smooth' }); }
  });
  const hide = () => { panel.hidden = true; bell.setAttribute('aria-expanded', 'false'); };
  document.addEventListener('click', hide);
  addEventListener('keydown', (e) => { if (e.key === 'Escape' && !panel.hidden) { hide(); bell.focus(); } });
  addEventListener('resize', () => !panel.hidden && place());

  // A live job alert arrives a few seconds after the page opens
  setTimeout(() => pushNotif({ type: 'job', title: 'New match: Platform Intern', text: 'Vega Systems · Remote · from LinkedIn', time: 'just now' }), 7000);
}

function pushNotif(n) {
  state.notifs.unshift({ id: Date.now(), unread: true, ...n });
  emit();
  toast(n.title, n.text, NOTIF_ICON[n.type]);
  document.querySelectorAll('.bell').forEach((b) => { b.classList.remove('ring'); void b.offsetWidth; b.classList.add('ring'); });
}

function ensureToasts() {
  if (!document.querySelector('.toasts')) document.body.insertAdjacentHTML('beforeend', '<div class="toasts" aria-live="polite"></div>');
}
export function toast(title, text, icon = '🔔') {
  ensureToasts();
  const t = document.createElement('div');
  t.className = 'toast glass';
  t.innerHTML = `<span class="t-ic">${icon}</span><div><b>${esc(title)}</b><p>${esc(text)}</p></div><button aria-label="Dismiss">${I.x}</button>`;
  const close = () => { t.classList.add('out'); setTimeout(() => t.remove(), 300); };
  t.querySelector('button').onclick = close;
  document.querySelector('.toasts').appendChild(t);
  setTimeout(close, 5200);
}

/* ------------------------------------------------------- resume + scores */

export function mountResume(host) {
  host.innerHTML = `
    <div class="resume-grid">
      <div class="drop glass" tabindex="0" role="button" aria-label="Upload your resume">
        <input type="file" accept=".pdf,.docx,.txt" hidden>
        <div class="drop-idle">
          <span class="drop-ic">${I.upload}</span>
          <b>Drop your resume here</b>
          <p>PDF, DOCX or TXT · up to 5 MB · parsed in memory, never stored</p>
          <div class="drop-actions"><span class="btn-primary sm">Choose file</span><button type="button" class="btn-ghost sm" data-sample>Use a sample resume</button></div>
        </div>
        <div class="drop-busy" hidden>
          <div class="file-pill">${I.file}<span class="fname">resume.pdf</span></div>
          <ol class="steps">
            <li>Uploading file</li><li>Reading the text</li><li>Finding your skills</li><li>Calculating readiness</li>
          </ol>
          <div class="progress"><i></i></div>
        </div>
        <div class="drop-done" hidden>
          <span class="done-ic">✓</span><b>Resume analysed</b>
          <p><span data-stat="skills"></span> skills found · <span data-stat="matches"></span> jobs match 50%+</p>
          <div class="found"></div>
          <button type="button" class="btn-ghost sm" data-reset>Upload another</button>
        </div>
      </div>
      <div class="score glass" data-ring-host>
        <div class="score-top">
          <div class="ring"><div class="ring-in"><b data-stat="readiness" data-ring data-suffix="%"></b><span>ready</span></div></div>
          <div class="score-kpis">
            <p class="eyebrow">Target · Software Engineering</p>
            <div class="kpi-row"><div><b data-stat="coverage" data-suffix="%"></b><span>Coverage</span></div><div><b data-stat="skills"></b><span>From resume</span></div><div><b data-stat="matches"></b><span>Job matches</span></div></div>
          </div>
        </div>
        <div class="skill-list"></div>
        <p class="fine">Scores use the same formula as the Propel backend: source reliability × freshness × value. Resume mentions are self-reported, so they need a quick check to become “Ready”.</p>
      </div>
    </div>`;

  const drop = host.querySelector('.drop');
  const input = drop.querySelector('input');
  const show = (which) => ['idle', 'busy', 'done'].forEach((k) => { drop.querySelector(`.drop-${k}`).hidden = k !== which; });

  const run = (name) => {
    drop.querySelector('.fname').textContent = name;
    show('busy');
    const items = [...drop.querySelectorAll('.steps li')];
    items.forEach((li) => li.className = '');
    const bar = drop.querySelector('.progress i');
    items.forEach((li, i) => setTimeout(() => {
      items.forEach((x, j) => { x.className = j < i ? 'ok' : j === i ? 'now' : ''; });
      bar.style.width = `${(i + 1) * 25}%`;
    }, i * (reduceMotion ? 50 : 650)));
    setTimeout(() => {
      RESUME_SKILLS.forEach((s) => state.skills.add(s));
      state.result = assess([...EXISTING, ...RESUME_SKILLS.map((skill) => ({ skill, kind: 'resume', value: .6, age: 0 }))]);
      state.resumeDone = true;
      drop.querySelector('.found').innerHTML = RESUME_SKILLS.map((s, i) => `<span style="animation-delay:${i * 70}ms">${esc(s)}</span>`).join('');
      show('done');
      emit();
      toast('Resume analysed', `${RESUME_SKILLS.length} skills found. Your job matches are updated.`, '📄');
    }, reduceMotion ? 300 : 2900);
  };

  drop.addEventListener('click', (e) => {
    if (e.target.closest('[data-sample]')) { e.stopPropagation(); return run('sample-resume.pdf'); }
    if (e.target.closest('[data-reset]')) { e.stopPropagation(); return show('idle'); }
    if (!drop.querySelector('.drop-idle').hidden) input.click();
  });
  drop.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); input.click(); } });
  input.addEventListener('change', () => input.files[0] && run(input.files[0].name));
  ['dragenter', 'dragover'].forEach((ev) => drop.addEventListener(ev, (e) => { e.preventDefault(); drop.classList.add('over'); }));
  ['dragleave', 'drop'].forEach((ev) => drop.addEventListener(ev, (e) => { e.preventDefault(); drop.classList.remove('over'); }));
  drop.addEventListener('drop', (e) => e.dataTransfer.files[0] && run(e.dataTransfer.files[0].name));

  const list = host.querySelector('.skill-list');
  onChange(() => {
    list.innerHTML = state.result.states.map((s) => `
      <div class="skill s-${s.status}" title="${esc(s.reason)}">
        <span class="sk-name">${esc(s.skill)}</span>
        <div class="sk-bar"><i style="width:${Math.min(100, s.score * 100).toFixed(1)}%"></i><em style="left:${s.target * 100}%"></em></div>
        <span class="sk-num">${s.score.toFixed(2)}</span>
        <span class="pill p-${s.status}">${s.status === 'ready' ? 'Ready' : s.status === 'validate' ? 'Validate' : 'Learn'}</span>
      </div>`).join('');
  });
}

/* ------------------------------------------------------------------ jobs */

export function mountJobs(host) {
  host.innerHTML = `
    <div class="jobs-bar glass">
      <label class="search">${I.search}<input type="search" placeholder="Search title, company or skill" aria-label="Search jobs"></label>
      <div class="src-tabs" role="tablist">
        <button data-src="all" class="on">All <i data-stat="jobs"></i></button>
        <button data-src="linkedin">LinkedIn <i data-stat="linkedin"></i></button>
        <button data-src="naukri">Naukri <i data-stat="naukri"></i></button>
        <button data-src="indeed">Indeed <i data-stat="indeed"></i></button>
      </div>
      <div class="selects">
        <select data-f="type" aria-label="Job type"><option value="">All types</option><option value="internship">Internship</option><option value="full-time">Full time</option></select>
        <select data-f="sort" aria-label="Sort"><option value="match">Best match</option><option value="new">Newest</option></select>
      </div>
    </div>
    <p class="jobs-meta"><span class="jobs-count"></span><span class="sample-tag">Sample listings · refresh to fetch live jobs</span></p>
    <div class="job-grid"></div>`;

  const grid = host.querySelector('.job-grid');
  host.querySelector('input').addEventListener('input', (e) => { state.filter.q = e.target.value.toLowerCase(); emit(); });
  host.querySelectorAll('[data-src]').forEach((b) => b.addEventListener('click', () => {
    state.filter.source = b.dataset.src;
    host.querySelectorAll('[data-src]').forEach((x) => x.classList.toggle('on', x === b));
    emit();
  }));
  host.querySelectorAll('[data-f]').forEach((s) => s.addEventListener('change', () => { state.filter[s.dataset.f] = s.value; emit(); }));

  onChange(() => {
    const f = state.filter;
    let rows = JOBS.filter((j) => (f.source === 'all' || j.source === f.source) && (!f.type || j.type === f.type)
      && (!f.q || `${j.title} ${j.company} ${j.skills.join(' ')} ${j.location}`.toLowerCase().includes(f.q)));
    rows = rows.sort((a, b) => f.sort === 'new' ? a.posted - b.posted : (match(b) ?? 0) - (match(a) ?? 0) || a.posted - b.posted);
    host.querySelector('.jobs-count').textContent = `${rows.length} ${rows.length === 1 ? 'job' : 'jobs'}`;
    grid.innerHTML = rows.map((j) => {
      const m = match(j);
      const st = stageOf(j.id);
      return `
      <article class="job glass" data-tilt data-job="${j.id}" tabindex="0">
        <div class="job-head">
          <span class="co" style="--co:${j.color}">${esc(j.company[0])}</span>
          <div><h3>${esc(j.title)}</h3><p>${esc(j.company)}</p></div>
          <span class="match ${m == null ? 'none' : m >= 75 ? 'hi' : m >= 50 ? 'mid' : 'lo'}" style="--m:${m ?? 0}">${m == null ? '—' : m + '%'}</span>
        </div>
        <ul class="facts"><li>${I.pin}${esc(j.location)} · ${esc(j.mode)}</li><li>${I.cash}${esc(j.salary)}</li><li>${I.clock}${j.posted}d ago</li></ul>
        <div class="tags">${j.skills.map((s) => `<span class="${state.skills.has(s) ? 'hit' : ''}">${esc(s)}</span>`).join('')}</div>
        <div class="job-foot"><span class="src src-${j.source}">${SOURCES[j.source]}</span><span class="type">${j.type === 'internship' ? 'Internship' : 'Full time'}</span>${st ? `<span class="stage st-${st}">${st[0].toUpperCase() + st.slice(1)}</span>` : ''}</div>
      </article>`;
    }).join('') || '<p class="empty">No jobs match these filters.</p>';
    bindTilt(grid);
  });

  // details drawer
  const drawer = document.createElement('div');
  drawer.className = 'drawer-wrap';
  drawer.hidden = true;
  drawer.innerHTML = '<div class="drawer-bg"></div><aside class="drawer glass" role="dialog" aria-modal="true"></aside>';
  document.body.appendChild(drawer);
  const panel = drawer.querySelector('.drawer');
  const close = () => { drawer.classList.remove('open'); setTimeout(() => { drawer.hidden = true; }, 300); };
  drawer.querySelector('.drawer-bg').onclick = close;
  addEventListener('keydown', (e) => e.key === 'Escape' && !drawer.hidden && close());

  const open = (id) => {
    const j = JOBS.find((x) => x.id === id);
    const m = match(j);
    const st = stageOf(j.id);
    panel.innerHTML = `
      <button class="x" aria-label="Close">${I.x}</button>
      <span class="co lg" style="--co:${j.color}">${esc(j.company[0])}</span>
      <h2>${esc(j.title)}</h2>
      <p class="d-co">${esc(j.company)} · ${esc(j.location)} · ${esc(j.mode)}</p>
      <div class="d-grid">
        <div><span>Pay</span><b>${esc(j.salary)}</b></div><div><span>Type</span><b>${j.type === 'internship' ? 'Internship' : 'Full time'}</b></div>
        <div><span>Posted</span><b>${j.posted} day${j.posted > 1 ? 's' : ''} ago</b></div><div><span>Source</span><b>${SOURCES[j.source]}</b></div>
      </div>
      <h4>About the role</h4><p>${esc(j.desc)}</p>
      <h4>Skill match ${m == null ? '' : `· ${m}%`}</h4>
      <ul class="d-skills">${j.skills.map((s) => `<li class="${state.skills.has(s) ? 'hit' : ''}">${state.skills.has(s) ? '✓' : '○'} ${esc(s)}<span>${state.skills.has(s) ? 'On your resume' : 'Gap — add to your plan'}</span></li>`).join('')}</ul>
      ${m == null ? '<p class="hint">Upload your resume to see how well you match.</p>' : ''}
      <div class="d-actions">
        <button class="btn-primary" data-apply ${st && st !== 'saved' ? 'disabled' : ''}>${st && st !== 'saved' ? 'Applied ✓' : `Apply on ${SOURCES[j.source]} ↗`}</button>
        <button class="btn-ghost" data-save>${I.bookmark}${st === 'saved' ? 'Saved' : 'Save'}</button>
      </div>
      <button class="link-btn" data-target>Use this job as my readiness target →</button>`;
    drawer.hidden = false;
    requestAnimationFrame(() => drawer.classList.add('open'));
    panel.querySelector('.x').onclick = close;
    panel.querySelector('[data-apply]').onclick = () => {
      moveTo(j.id, 'applied');
      toast('Application tracked', `${j.title} at ${j.company}. In the live site this also opens the listing.`, '📨');
      open(id);
    };
    panel.querySelector('[data-save]').onclick = () => { if (!stageOf(j.id)) moveTo(j.id, 'saved'); open(id); };
    panel.querySelector('[data-target]').onclick = () => { close(); toast('Target updated', `Readiness now measured against ${j.title}.`, '🎯'); };
  };
  grid.addEventListener('click', (e) => { const c = e.target.closest('[data-job]'); if (c) open(Number(c.dataset.job)); });
  grid.addEventListener('keydown', (e) => { const c = e.target.closest('[data-job]'); if (c && e.key === 'Enter') open(Number(c.dataset.job)); });
}

function moveTo(id, stage) {
  Object.values(state.stages).forEach((arr) => { const i = arr.indexOf(id); if (i > -1) arr.splice(i, 1); });
  state.stages[stage].push(id);
  emit();
}

/* ------------------------------------------------- application tracker */

export function mountTracker(host) {
  const cols = [['saved', 'Saved'], ['applied', 'Applied'], ['interview', 'Interview'], ['offer', 'Offer']];
  onChange(() => {
    host.innerHTML = `<div class="tracker">${cols.map(([k, label]) => `
      <div class="t-col glass t-${k}">
        <header><span>${label}</span><b>${state.stages[k].length}</b></header>
        ${state.stages[k].map((id) => { const j = JOBS.find((x) => x.id === id); return `<div class="t-card"><span class="co sm" style="--co:${j.color}">${esc(j.company[0])}</span><div><b>${esc(j.title)}</b><p>${esc(j.company)}</p></div></div>`; }).join('') || '<p class="t-empty">Nothing here yet</p>'}
      </div>`).join('')}</div>`;
  });
}

/* ----------------------------------------------------- crew (astronauts) */

const SUIT = { suit: '#F7F6F2', pack: '#D9D6CD', panel: '#E4E1D8', trim: '#9b978c', visor: '#1a1714' };
export function mountCrew(el, accents = ['#FF6B3D', '#2F6BFF', '#12B76A', '#F5B400']) {
  const api = initCrew(el, accents.map((accent) => ({ ...SUIT, accent })));
  el.classList.add('crew');
  el.addEventListener('click', () => api.react('cheer'));
  return api;
}

/* --------------------------------------------------- 3D scroll effects */

export function bindTilt(root = document) {
  if (reduceMotion || matchMedia('(hover: none)').matches) return;
  root.querySelectorAll('[data-tilt]').forEach((el) => {
    if (el._tilt) return;
    el._tilt = true;
    el.addEventListener('pointermove', (e) => {
      const r = el.getBoundingClientRect();
      const x = (e.clientX - r.left) / r.width - .5;
      const y = (e.clientY - r.top) / r.height - .5;
      el.style.setProperty('--rx', `${(-y * 8).toFixed(2)}deg`);
      el.style.setProperty('--ry', `${(x * 10).toFixed(2)}deg`);
      el.style.setProperty('--gx', `${((x + .5) * 100).toFixed(1)}%`);
      el.style.setProperty('--gy', `${((y + .5) * 100).toFixed(1)}%`);
    });
    el.addEventListener('pointerleave', () => { el.style.setProperty('--rx', '0deg'); el.style.setProperty('--ry', '0deg'); });
  });
}

/**
 * Scroll-linked 3D:
 *  [data-s3d]          rises and flattens out of a tilted plane as it enters (values: "rise" | "flip" | "zoom")
 *  [data-hero3d]       starts tilted back, flattens as you scroll the first screen
 *  [data-depth="0.2"]  parallax layer
 *  [data-progress]     width follows page scroll
 */
export function scroll3d() {
  if (reduceMotion) return;
  const items = [...document.querySelectorAll('[data-s3d]')];
  const heroes = [...document.querySelectorAll('[data-hero3d]')];
  const layers = [...document.querySelectorAll('[data-depth]')];
  const bars = [...document.querySelectorAll('[data-progress]')];
  const scroller = document.querySelector('[data-scroller]') || null;
  const y = () => (scroller ? scroller.scrollTop : scrollY);
  let ticking = false;

  const update = () => {
    ticking = false;
    const vh = innerHeight;
    items.forEach((el) => {
      const r = el.getBoundingClientRect();
      const p = Math.min(1, Math.max(0, (vh - r.top) / (vh * .55)));
      const k = 1 - p;
      const mode = el.dataset.s3d || 'rise';
      el.style.opacity = (.15 + .85 * p).toFixed(3);
      el.style.transform = mode === 'flip'
        ? `perspective(1400px) rotateY(${(k * -24).toFixed(2)}deg) rotateX(${(k * 8).toFixed(2)}deg) translateX(${(k * 40).toFixed(1)}px)`
        : mode === 'zoom'
          ? `perspective(1400px) translateZ(${(k * -220).toFixed(1)}px) rotateX(${(k * 12).toFixed(2)}deg)`
          : `perspective(1400px) rotateX(${(k * 26).toFixed(2)}deg) translateY(${(k * 70).toFixed(1)}px) scale(${(1 - k * .06).toFixed(3)})`;
    });
    heroes.forEach((el) => {
      const p = Math.min(1, y() / (vh * .65));
      el.style.transform = `perspective(1600px) rotateX(${((1 - p) * 24).toFixed(2)}deg) scale(${(.9 + .1 * p).toFixed(3)}) translateY(${((1 - p) * 10).toFixed(1)}px)`;
    });
    layers.forEach((el) => { el.style.transform = `translate3d(0, ${(y() * Number(el.dataset.depth)).toFixed(1)}px, 0)`; });
    const max = scroller ? scroller.scrollHeight - scroller.clientHeight : document.documentElement.scrollHeight - vh;
    bars.forEach((el) => { el.style.transform = `scaleX(${max > 0 ? (y() / max).toFixed(4) : 0})`; });
  };
  const req = () => { if (!ticking) { ticking = true; requestAnimationFrame(update); } };
  (scroller || window).addEventListener('scroll', req, { passive: true });
  addEventListener('resize', req);
  update();
}

/* ------------------------------------------------------- page switcher */

export function switcher(current) {
  const names = ['1 · Orbit Glass', '2 · Mission Control', '3 · Lunar Daylight'];
  const nav = document.createElement('nav');
  nav.className = 'preview-switcher';
  nav.innerHTML = names.map((n, i) => `<a href="design-${i + 1}.html" ${i + 1 === current ? 'aria-current="page"' : ''}>${n}</a>`).join('');
  document.body.appendChild(nav);
}

export function boot(n) {
  bindStats();
  bindTilt();
  scroll3d();
  switcher(n);
}
