// Account icon in the top-right of the header. Signed in: shows the user's initial and opens a menu
// with Profile, Settings and Sign out. Signed out: the regular "Sign in" button shows instead.
import { api } from './api.js';

const initial = (user) => (user?.email || user?.username || '?').trim().charAt(0).toUpperCase();

export function initAccountMenu({ onSignIn, onSignedOut } = {}) {
  const slot = document.getElementById('account-slot');
  const signIn = document.getElementById('btn-login');
  if (!slot) return;

  slot.innerHTML = `
    <button type="button" class="avatar-btn" id="account-btn" aria-haspopup="menu" aria-expanded="false" aria-controls="account-menu">
      <span class="avatar" aria-hidden="true"></span><span class="sr-only">Account menu</span>
    </button>
    <div class="account-menu" id="account-menu" role="menu" hidden>
      <div class="account-menu-head"><span class="avatar avatar-lg" aria-hidden="true"></span>
        <div><strong class="account-name"></strong><span class="account-email"></span></div></div>
      <a role="menuitem" href="/account.html#profile">Profile</a>
      <a role="menuitem" href="/account.html#settings">Settings</a>
      <button type="button" role="menuitem" class="account-signout">Sign out</button>
    </div>`;
  const btn = slot.querySelector('#account-btn');
  const menu = slot.querySelector('#account-menu');
  const items = () => [...menu.querySelectorAll('[role="menuitem"]')];

  const setOpen = (open, focusFirst = false) => {
    menu.hidden = !open;
    btn.setAttribute('aria-expanded', String(open));
    if (open && focusFirst) items()[0].focus();
  };
  btn.addEventListener('click', () => setOpen(menu.hidden, true));
  btn.addEventListener('keydown', (e) => { if (e.key === 'ArrowDown') { e.preventDefault(); setOpen(true, true); } });
  menu.addEventListener('keydown', (e) => {
    const list = items();
    const i = list.indexOf(document.activeElement);
    if (e.key === 'ArrowDown') { e.preventDefault(); list[(i + 1) % list.length].focus(); }
    if (e.key === 'ArrowUp') { e.preventDefault(); list[(i - 1 + list.length) % list.length].focus(); }
    if (e.key === 'Escape') { setOpen(false); btn.focus(); }
    if (e.key === 'Tab') setOpen(false);
  });
  document.addEventListener('click', (e) => { if (!slot.contains(e.target)) setOpen(false); });
  menu.querySelector('.account-signout').addEventListener('click', async () => {
    setOpen(false);
    try { await api.logout(); } catch { api.clearAuth(); }
    onSignedOut?.();
  });
  signIn?.addEventListener('click', () => { if (!api.isLoggedIn()) onSignIn?.(); });

  const render = () => {
    const on = api.isLoggedIn();
    slot.hidden = !on;
    if (signIn) signIn.hidden = on;
    document.getElementById('mobile-login')?.toggleAttribute('hidden', on);
    if (!on) { setOpen(false); return; }
    slot.querySelectorAll('.avatar').forEach((a) => { a.textContent = initial(api.user); });
    slot.querySelector('.account-name').textContent = api.user?.username || 'Your account';
    slot.querySelector('.account-email').textContent = api.user?.email || '';
  };
  window.addEventListener('propel-auth', render);
  render();
}
