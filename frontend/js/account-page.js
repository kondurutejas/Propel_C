// Profile and Settings page.
import { api } from './api.js';
import { initAccountMenu } from './account-menu.js';
import { showToast, showWelcome } from './notifications.js';
import { loadJobAlert, jobAlertText } from './job-alerts.js';

const $ = (id) => document.getElementById(id);
const el = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; };
const fmtDate = (iso, withTime = false) => new Date(iso).toLocaleString(undefined, withTime
  ? { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' }
  : { day: 'numeric', month: 'short', year: 'numeric' });
const SVG = 'http://www.w3.org/2000/svg';
const svg = (tag, attrs = {}) => { const n = document.createElementNS(SVG, tag); for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v); return n; };

let account = null;

// ---------- Tabs (hash: #profile or #settings) ----------
const tabs = { profile: [$('tab-profile'), $('panel-profile')], settings: [$('tab-settings'), $('panel-settings')] };
function showTab(name, focus = false) {
  if (!tabs[name]) name = 'profile';
  for (const [key, [tab, panel]] of Object.entries(tabs)) {
    const on = key === name;
    tab.setAttribute('aria-selected', String(on));
    tab.tabIndex = on ? 0 : -1;
    panel.hidden = !on;
  }
  if (focus) tabs[name][0].focus();
  if (location.hash !== '#' + name) history.replaceState(null, '', '#' + name);
}
Object.entries(tabs).forEach(([name, [tab]]) => {
  tab.addEventListener('click', () => { status(''); showTab(name); });
  tab.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') { e.preventDefault(); showTab(name === 'profile' ? 'settings' : 'profile', true); }
  });
});
window.addEventListener('hashchange', () => showTab(location.hash.slice(1)));

function status(text, error = false) { const s = $('account-status'); s.textContent = text; s.classList.toggle('error', error); }

// ---------- Profile ----------
function scoreTile(title, snap, compare) {
  const tile = el('div', 'panel tile');
  tile.append(el('p', 'step', title));
  if (!snap) {
    tile.append(el('p', 'tile-empty', title === 'Present score'
      ? 'No score yet. Set a target and add evidence in the tracker.'
      : 'No earlier score yet. It appears after your score changes.'));
    if (title === 'Present score') { const a = el('a', 'btn btn-primary btn-sm', 'Open the tracker'); a.href = '/#tracker'; tile.append(a); }
    return tile;
  }
  const big = el('p', 'tile-value');
  big.append(String(snap.coverage), el('span', 'tile-unit', '%'));
  tile.append(big, el('p', 'tile-label', 'Match score'));
  if (compare) {
    const diff = snap.coverage - compare.coverage;
    const word = diff > 0 ? `Up ${diff} points` : diff < 0 ? `Down ${-diff} points` : 'No change';
    tile.append(el('p', 'tile-delta ' + (diff > 0 ? 'up' : diff < 0 ? 'down' : ''), `${word} from previous`));
  }
  const dl = el('dl', 'tile-facts');
  for (const [k, v] of [['Readiness', `${snap.readiness}%`], ['Skills ready', `${snap.ready_count} of ${snap.skill_count}`], ['Target', snap.target_name], ['Recorded', fmtDate(snap.at, true)]]) {
    const row = el('div'); row.append(el('dt', null, k), el('dd', null, v)); dl.append(row);
  }
  tile.append(dl);
  return tile;
}

function renderChart(history) {
  const box = $('trend-chart');
  box.replaceChildren();
  const points = [...history].reverse(); // oldest first
  if (points.length < 2) {
    box.append(el('p', 'chart-empty', points.length
      ? 'Your trend line appears once your score changes. Add evidence or take a skill check in the tracker.'
      : 'No scores recorded yet.'));
    return;
  }
  const W = 640, H = 220, L = 40, R = 16, T = 14, B = 30;
  const x = (i) => L + (i * (W - L - R)) / (points.length - 1);
  const y = (v) => T + ((100 - v) * (H - T - B)) / 100;
  const s = svg('svg', { viewBox: `0 0 ${W} ${H}`, class: 'trend', role: 'img', 'aria-label': `Match score from ${points[0].coverage}% to ${points.at(-1).coverage}% across ${points.length} changes. Full values are in the score history table.` });
  for (const v of [0, 50, 100]) {
    s.append(svg('line', { x1: L, x2: W - R, y1: y(v), y2: y(v), class: 'grid' }));
    const t = svg('text', { x: L - 8, y: y(v) + 4, class: 'axis', 'text-anchor': 'end' }); t.textContent = v + '%'; s.append(t);
  }
  for (const [i, anchor] of [[0, 'start'], [points.length - 1, 'end']]) {
    const t = svg('text', { x: x(i), y: H - 8, class: 'axis', 'text-anchor': anchor }); t.textContent = fmtDate(points[i].at); s.append(t);
  }
  s.append(svg('path', { d: points.map((p, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)} ${y(p.coverage).toFixed(1)}`).join(' '), class: 'line' }));
  const hair = svg('line', { y1: T, y2: H - B, class: 'hair', visibility: 'hidden' });
  s.append(hair);
  const dots = points.map((p, i) => { const c = svg('circle', { cx: x(i), cy: y(p.coverage), r: 4, class: 'dot' }); s.append(c); return c; });
  // Direct label on the latest value only.
  const last = svg('text', { x: x(points.length - 1) - 8, y: y(points.at(-1).coverage) - 10, class: 'value', 'text-anchor': 'end' });
  last.textContent = points.at(-1).coverage + '%';
  s.append(last);

  const tip = el('div', 'chart-tip');
  tip.hidden = true;
  const show = (i) => {
    const p = points[i];
    hair.setAttribute('x1', x(i)); hair.setAttribute('x2', x(i)); hair.setAttribute('visibility', 'visible');
    dots.forEach((d, j) => d.setAttribute('r', j === i ? 6 : 4));
    tip.replaceChildren(el('strong', null, `${p.coverage}% match`), el('span', null, `Readiness ${p.readiness}%`), el('span', null, p.target_name), el('span', null, fmtDate(p.at, true)));
    tip.hidden = false;
    const pct = x(i) / W;
    tip.style.left = `${pct * 100}%`;
    tip.style.top = `${(y(p.coverage) / H) * 100}%`;
    tip.classList.toggle('flip', pct > 0.6);
  };
  const hide = () => { tip.hidden = true; hair.setAttribute('visibility', 'hidden'); dots.forEach((d) => d.setAttribute('r', 4)); };
  const nearest = (clientX) => {
    const r = s.getBoundingClientRect();
    const px = ((clientX - r.left) / r.width) * W;
    let best = 0;
    points.forEach((_, i) => { if (Math.abs(x(i) - px) < Math.abs(x(best) - px)) best = i; });
    return best;
  };
  s.addEventListener('pointermove', (e) => show(nearest(e.clientX)));
  s.addEventListener('pointerleave', hide);
  // Keyboard: focus the chart, then use the arrow keys to step through points.
  let cur = points.length - 1;
  s.tabIndex = 0;
  s.addEventListener('focus', () => show(cur));
  s.addEventListener('blur', hide);
  s.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowRight') cur = Math.min(points.length - 1, cur + 1);
    else if (e.key === 'ArrowLeft') cur = Math.max(0, cur - 1);
    else return;
    e.preventDefault(); show(cur);
  });
  box.append(s, tip);
}

function renderProfile() {
  const a = account;
  $('me-avatar').textContent = (a.email || a.username).charAt(0).toUpperCase();
  $('me-name').textContent = a.username;
  const goal = a.career_goals.find((g) => g.value === a.career_goal)?.label || a.career_goal;
  $('me-meta').textContent = `${a.email} · Member since ${fmtDate(a.joined)} · Career goal: ${goal}`;
  $('score-tiles').replaceChildren(scoreTile('Present score', a.current, a.previous), scoreTile('Previous score', a.previous));
  renderChart(a.history);
  const rows = $('history-rows');
  rows.replaceChildren(...(a.history.length ? a.history.map((h) => {
    const tr = el('tr');
    for (const v of [fmtDate(h.at, true), h.target_name, `${h.coverage}%`, `${h.readiness}%`, `${h.ready_count} of ${h.skill_count}`]) tr.append(el('td', null, v));
    return tr;
  }) : [(() => { const tr = el('tr'); const td = el('td', 'empty', 'No scores recorded yet.'); td.colSpan = 5; tr.append(td); return tr; })()]));
  // Settings fields
  $('set-email').value = a.email;
  $('set-goal').replaceChildren(...a.career_goals.map((g) => Object.assign(el('option', null, g.label), { value: g.value, selected: g.value === a.career_goal })));
}

async function load() {
  const signedIn = api.isLoggedIn();
  $('signed-out').hidden = signedIn;
  $('signed-in').hidden = !signedIn;
  if (!signedIn) return;
  try {
    account = await api.getAccount();
    renderProfile();
    status('');
    notify();
  } catch (e) {
    if (!api.isLoggedIn()) return load();
    status(e.message + ' Reload the page to try again.', true);
  }
}

// ---------- Notifications: welcome, then fresh jobs ----------
let notified = false;
async function notify() {
  if (notified) return;
  notified = true;
  showWelcome('profile', { title: `Welcome to your profile, ${account.username}`, message: 'Your present and previous scores are below.' });
  try {
    const alert = await loadJobAlert();
    showToast({ ...jobAlertText(alert), duration: 6000, actionLabel: 'View jobs', onClick: () => { location.href = '/#jobs'; } });
  } catch { /* jobs are optional on this page */ }
}

// ---------- Settings ----------
async function withButton(form, action) {
  const b = form.querySelector('button');
  b.disabled = true;
  try { await action(); } catch (e) { status(e.message, true); } finally { b.disabled = false; }
}

// Changing the email needs the current password; show that field only when the email is edited.
const emailChanged = () => !!account && $('set-email').value.trim().toLowerCase() !== account.email.toLowerCase();
$('set-email').addEventListener('input', () => {
  const show = emailChanged();
  $('email-password-row').hidden = !show;
  $('set-email-password').required = show;
});

$('details-form').addEventListener('submit', (e) => {
  e.preventDefault();
  withButton(e.target, async () => {
    const fields = { career_goal: $('set-goal').value };
    if (emailChanged()) Object.assign(fields, { email: $('set-email').value.trim(), password: $('set-email-password').value });
    account = await api.updateAccount(fields);
    api.updateSession({ user: { email: account.email } });
    $('set-email-password').value = '';
    $('email-password-row').hidden = true;
    $('set-email-password').required = false;
    renderProfile();
    status('Details saved.');
  });
});

$('password-form').addEventListener('submit', (e) => {
  e.preventDefault();
  if ($('pw-new').value !== $('pw-confirm').value) { status('The new passwords do not match.', true); $('pw-confirm').focus(); return; }
  withButton(e.target, async () => {
    const r = await api.request('POST', '/account/password/', { current_password: $('pw-current').value, new_password: $('pw-new').value });
    api.updateSession({ token: r.token });
    e.target.reset();
    status('Password changed. Other devices have been signed out.');
  });
});

$('export-data').addEventListener('click', async (e) => {
  const b = e.currentTarget;
  b.disabled = true;
  try {
    const [twin, acct] = await Promise.all([api.request('GET', '/twin/'), api.getAccount()]);
    const blob = new Blob([JSON.stringify({ account: acct, readiness: twin }, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = Object.assign(document.createElement('a'), { href: url, download: 'propel-my-data.json' });
    a.click();
    URL.revokeObjectURL(url);
    status('Your data file has been downloaded.');
  } catch (err) { status(err.message, true); } finally { b.disabled = false; }
});

$('sign-out-all').addEventListener('click', async (e) => {
  e.currentTarget.disabled = true;
  try { await api.request('POST', '/account/sign-out-everywhere/'); } catch { /* already signed out */ }
  api.clearAuth();
  location.href = '/';
});

$('delete-form').addEventListener('submit', (e) => {
  e.preventDefault();
  withButton(e.target, async () => {
    await api.request('POST', '/account/delete/', { password: $('del-password').value });
    api.clearAuth();
    location.href = '/?deleted=1';
  });
});

// ---------- Start ----------
initAccountMenu({ onSignedOut: () => { location.href = '/'; } });
window.addEventListener('propel-auth', () => { if (!api.isLoggedIn()) load(); });
showTab(location.hash.slice(1));
load();
