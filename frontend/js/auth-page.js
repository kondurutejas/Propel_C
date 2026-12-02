// Full-screen sign in / sign up page, styled to match the homepage.
//  - 4 astronauts with white blinking eyes that follow the mouse
//  - eyes follow the caret while typing the email
//  - the crew turns away while the password field is focused
//  - "Show" password makes one astronaut sneak a peek

let uid = 0;

function astronautSVG(p) {
  const id = `astro-helm-${uid++}`;
  return `
  <svg class="astro-svg" viewBox="0 0 160 204" aria-hidden="true">
    <defs><clipPath id="${id}"><circle cx="80" cy="70" r="53"/></clipPath></defs>
    <g>
      <rect x="28" y="104" width="104" height="64" rx="22" fill="${p.pack}"/>
      <g class="astro-arm-l"><rect x="20" y="114" width="28" height="56" rx="14" fill="${p.suit}" transform="rotate(16 34 118)"/></g>
      <g class="astro-arm-r"><rect x="112" y="114" width="28" height="56" rx="14" fill="${p.suit}" transform="rotate(-16 126 118)"/></g>
      <rect x="45" y="162" width="29" height="38" rx="13" fill="${p.suit}"/>
      <rect x="86" y="162" width="29" height="38" rx="13" fill="${p.suit}"/>
      <rect x="45" y="188" width="29" height="12" rx="6" fill="${p.trim}"/>
      <rect x="86" y="188" width="29" height="12" rx="6" fill="${p.trim}"/>
      <rect x="38" y="108" width="84" height="70" rx="28" fill="${p.suit}"/>
      <rect x="60" y="128" width="40" height="25" rx="7" fill="${p.panel}"/>
      <circle cx="70" cy="140.5" r="4" fill="${p.accent}"/>
      <circle cx="81" cy="140.5" r="3" fill="#fff" opacity=".85"/>
      <circle cx="90" cy="140.5" r="2.4" fill="${p.accent}" opacity=".6"/>
    </g>
    <g class="astro-head">
      <line x1="80" y1="18" x2="80" y2="6" stroke="${p.trim}" stroke-width="3" stroke-linecap="round"/>
      <circle class="astro-light" cx="80" cy="5" r="4.2" fill="${p.accent}"/>
      <rect x="20" y="56" width="12" height="28" rx="6" fill="${p.trim}"/>
      <rect x="128" y="56" width="12" height="28" rx="6" fill="${p.trim}"/>
      <circle cx="80" cy="70" r="53" fill="${p.suit}"/>
      <g clip-path="url(#${id})">
        <g class="astro-face">
          <rect x="35" y="41" width="90" height="62" rx="31" fill="${p.visor}"/>
          <path d="M50 54 q12 -9 30 -7" stroke="#fff" stroke-width="4" stroke-linecap="round" fill="none" opacity=".28"/>
          <g class="astro-eye"><ellipse cx="64" cy="74" rx="10.5" ry="12.5" fill="#fff"/>
            <g class="astro-pupil"><circle cx="64" cy="75" r="5.4" fill="#0b0b14"/><circle cx="66" cy="72.6" r="1.7" fill="#fff"/></g></g>
          <g class="astro-eye"><ellipse cx="96" cy="74" rx="10.5" ry="12.5" fill="#fff"/>
            <g class="astro-pupil"><circle cx="96" cy="75" r="5.4" fill="#0b0b14"/><circle cx="98" cy="72.6" r="1.7" fill="#fff"/></g></g>
        </g>
      </g>
      <circle cx="80" cy="70" r="53" fill="none" stroke="${p.trim}" stroke-width="2.5" opacity=".45"/>
    </g>
  </svg>`;
}

const SUIT = { suit: '#efe9dd', pack: '#d7cfbf', panel: '#e2dacb', trim: '#8f8778', visor: '#18202e' };
const PALETTES = ['#b9501f', '#4d6a8a', '#2f6b4d', '#a5781f'].map((accent) => ({ ...SUIT, accent }));
const PEEK_INDEX = 2;

function initCrew(container) {
  container.innerHTML = PALETTES
    .map((p, i) => `<div class="astro astro-${i + 1}"><div class="astro-float">${astronautSVG(p)}</div></div>`)
    .join('');

  const crew = [...container.querySelectorAll('.astro')].map((el, i) => ({
    el,
    face: el.querySelector('.astro-face'),
    head: el.querySelector('.astro-head'),
    pupils: [...el.querySelectorAll('.astro-pupil')],
    speed: 0.1 + i * 0.025,
    cur: { fx: 0, fy: 0, px: 0, py: 0, rot: 0 },
  }));

  const pointer = { x: innerWidth * 0.75, y: innerHeight * 0.5 };
  let mode = 'watch';
  let peek = false;
  let focusPoint = null;
  let running = false;

  addEventListener('pointermove', (e) => { pointer.x = e.clientX; pointer.y = e.clientY; });

  // Blinking is a CSS animation (see auth.css), so no timers are needed here.

  const lerp = (a, b, t) => a + (b - a) * t;

  function frame() {
    if (!running) return;
    crew.forEach((a, i) => {
      let t;
      if (mode === 'shy' && peek && i === PEEK_INDEX) {
        t = { fx: 12, fy: 4, px: 5, py: 2, rot: 9 };
      } else if (mode === 'shy') {
        t = { fx: -46, fy: 3, px: -5, py: 0, rot: -10 };
      } else {
        const r = a.el.getBoundingClientRect();
        const target = focusPoint || pointer;
        const dx = target.x - (r.left + r.width / 2);
        const dy = target.y - (r.top + r.height * 0.36);
        const d = Math.hypot(dx, dy) || 1;
        const n = Math.min(1, d / 260);
        const ux = dx / d, uy = dy / d;
        t = { fx: ux * n * 10, fy: uy * n * 7, px: ux * n * 4.6, py: uy * n * 5, rot: ux * n * 7 };
      }
      const c = a.cur;
      for (const k in t) c[k] = lerp(c[k], t[k], a.speed);
      a.face.setAttribute('transform', `translate(${c.fx.toFixed(2)} ${c.fy.toFixed(2)})`);
      a.head.setAttribute('transform', `rotate(${c.rot.toFixed(2)} 80 100)`);
      a.pupils.forEach((p) => p.setAttribute('transform', `translate(${c.px.toFixed(2)} ${c.py.toFixed(2)})`));
    });
    requestAnimationFrame(frame);
  }

  return {
    start() { if (!running) { running = true; requestAnimationFrame(frame); } },
    stop() { running = false; },
    setMode(m) { mode = m; container.classList.toggle('shy', m === 'shy'); },
    setPeek(v) { peek = v; container.classList.toggle('peek', v); },
    setFocusPoint(p) { focusPoint = p; },
    // Plays a crew reaction and resolves when every part of it has finished.
    react(name) {
      container.classList.remove('cheer', 'shake');
      void container.offsetWidth;
      container.classList.add(name);
      const playing = container.getAnimations({ subtree: true }).filter((anim) => anim.animationName === (name === 'cheer' ? 'ap-cheer' : 'ap-nope'));
      return Promise.allSettled(playing.map((anim) => anim.finished)).then(() => container.classList.remove(name));
    },
  };
}

const ICONS = {
  google: `<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 0 1-2.2 3.32v2.77h3.57c2.08-1.92 3.27-4.74 3.27-8.1z"/><path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84A11 11 0 0 0 12 23z"/><path fill="#FBBC05" d="M5.84 14.09A6.6 6.6 0 0 1 5.49 12c0-.73.13-1.43.35-2.09V7.07H2.18A11 11 0 0 0 1 12c0 1.78.43 3.45 1.18 4.93l3.66-2.84z"/><path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"/></svg>`,
  github: `<svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor" aria-hidden="true"><path d="M12 .5C5.73.5.5 5.73.5 12c0 5.08 3.29 9.39 7.86 10.91.58.11.79-.25.79-.56v-2c-3.2.7-3.87-1.37-3.87-1.37-.52-1.33-1.28-1.69-1.28-1.69-1.04-.71.08-.7.08-.7 1.15.08 1.76 1.18 1.76 1.18 1.03 1.76 2.69 1.25 3.35.96.1-.75.4-1.25.73-1.54-2.55-.29-5.24-1.28-5.24-5.68 0-1.25.45-2.28 1.18-3.08-.12-.29-.51-1.46.11-3.04 0 0 .97-.31 3.17 1.18a11 11 0 0 1 5.77 0c2.2-1.49 3.17-1.18 3.17-1.18.63 1.58.23 2.75.11 3.04.74.8 1.18 1.83 1.18 3.08 0 4.41-2.69 5.38-5.25 5.67.41.36.78 1.06.78 2.14v3.17c0 .31.21.67.8.56A11.5 11.5 0 0 0 23.5 12C23.5 5.73 18.27.5 12 .5z"/></svg>`,
  apple: `<svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor" aria-hidden="true"><path d="M16.37 12.6c-.02-2.3 1.88-3.4 1.96-3.46-1.07-1.56-2.73-1.78-3.32-1.8-1.41-.14-2.76.83-3.48.83-.72 0-1.83-.81-3-.79-1.55.02-2.97.9-3.77 2.28-1.6 2.78-.41 6.9 1.15 9.16.76 1.1 1.67 2.34 2.86 2.3 1.15-.05 1.58-.74 2.97-.74 1.38 0 1.77.74 2.98.72 1.23-.02 2.01-1.12 2.77-2.23.87-1.28 1.23-2.52 1.25-2.58-.03-.01-2.4-.92-2.42-3.66zM14.1 5.86c.63-.77 1.06-1.83.94-2.89-.91.04-2.01.61-2.66 1.37-.58.67-1.09 1.75-.96 2.79 1.02.08 2.05-.52 2.68-1.27z"/></svg>`,
};

const COPY = {
  signup: { title: 'Join the crew', sub: 'Create a free account to save your resume match and evidence.', cta: 'Create account', switchText: 'Already have an account?', switchLink: 'Sign in' },
  signin: { title: 'Welcome back, explorer', sub: 'Sign in to pick up where you left off.', cta: 'Sign in', switchText: 'New to Propel?', switchLink: 'Create an account' },
};

/**
 * Mounts the full-screen auth page into `page` (the #auth-page element).
 * onSubmit(tab, email, password) -> Promise; resolve on success, throw Error on failure.
 * onSocial(provider) is called for Google / GitHub / Apple.
 */
export function initAuthPage(page, { onSubmit, onSocial }) {
  page.innerHTML = `
    <div class="ap-shell">
      <section class="ap-scene" aria-hidden="true">
        <div class="ap-stars"></div>
        <div class="ap-shooting"><i></i><i></i><i></i><i></i><i></i><i></i><i></i><i></i><i></i><i></i></div>
        <div class="ap-rocks back"><svg class="ap-rock r1" viewBox="0 0 60 48"><path d="M8 20 L18 6 L36 4 L52 14 L56 30 L44 44 L22 46 L6 36 Z" fill="#4b5160"/><circle cx="24" cy="20" r="5" fill="rgba(0,0,0,.18)"/><circle cx="40" cy="30" r="3.5" fill="rgba(0,0,0,.18)"/><circle cx="20" cy="34" r="2.5" fill="rgba(0,0,0,.18)"/></svg><svg class="ap-rock r2" viewBox="0 0 60 48"><path d="M8 20 L18 6 L36 4 L52 14 L56 30 L44 44 L22 46 L6 36 Z" fill="#454b59"/><circle cx="24" cy="20" r="5" fill="rgba(0,0,0,.18)"/><circle cx="40" cy="30" r="3.5" fill="rgba(0,0,0,.18)"/><circle cx="20" cy="34" r="2.5" fill="rgba(0,0,0,.18)"/></svg></div>
        <div class="ap-earth"><span class="ap-land l1"></span><span class="ap-land l2"></span><span class="ap-land l3"></span></div>
        <div class="ap-rocks front"><svg class="ap-rock r3" viewBox="0 0 60 48"><path d="M8 20 L18 6 L36 4 L52 14 L56 30 L44 44 L22 46 L6 36 Z" fill="#7a7f8b"/><circle cx="24" cy="20" r="5" fill="rgba(0,0,0,.18)"/><circle cx="40" cy="30" r="3.5" fill="rgba(0,0,0,.18)"/><circle cx="20" cy="34" r="2.5" fill="rgba(0,0,0,.18)"/></svg><svg class="ap-rock r4" viewBox="0 0 60 48"><path d="M8 20 L18 6 L36 4 L52 14 L56 30 L44 44 L22 46 L6 36 Z" fill="#6e7380"/><circle cx="24" cy="20" r="5" fill="rgba(0,0,0,.18)"/><circle cx="40" cy="30" r="3.5" fill="rgba(0,0,0,.18)"/><circle cx="20" cy="34" r="2.5" fill="rgba(0,0,0,.18)"/></svg></div>
        <div class="ap-caption"><b>PROPEL</b><p>Your crew is standing by. <span>Sign in to keep climbing.</span></p></div>
        <div class="ap-ground">
          <svg class="ap-moon" viewBox="0 0 1000 300" preserveAspectRatio="none">
            <path class="m-ridge" d="M0 70 Q140 30 300 58 T620 44 T1000 52 V300 H0 Z"/>
            <path class="m-surface" d="M0 110 Q500 40 1000 110 V300 H0 Z"/>
            <path class="m-shade" d="M0 220 Q500 180 1000 220 V300 H0 Z"/>
          </svg>
          <span class="ap-crater k1"></span><span class="ap-crater k2"></span><span class="ap-crater k3"></span>
          <span class="ap-crater k4"></span><span class="ap-crater k5"></span>
          <span class="ap-steps"><i></i><i></i><i></i><i></i><i></i><i></i><i></i></span>
        </div>
        <div class="ap-flag"><span class="ap-flag-cloth">P</span></div>
        <div class="ap-pad"><span class="ap-tower"></span><span class="ap-deck"></span>
          <svg class="ap-rocket" viewBox="0 0 120 260">
            <rect x="38" y="178" width="44" height="46" rx="3" class="r-hull-dark"/>
            <path d="M38 196 L18 232 L38 226 Z" class="r-fin"/><path d="M82 196 L102 232 L82 226 Z" class="r-fin"/>
            <rect x="46" y="224" width="28" height="8" class="r-nozzle"/>
            <path d="M60 10 C84 36 86 78 86 112 L86 176 L34 176 L34 112 C34 78 36 36 60 10 Z" class="r-hull"/>
            <path d="M60 10 C72 24 79 40 82 58 L38 58 C41 40 48 24 60 10 Z" class="r-fin"/>
            <circle cx="60" cy="98" r="13" class="r-rim"/><circle cx="60" cy="98" r="8.5" class="r-window"/>
            <rect x="34" y="140" width="52" height="5" class="r-band"/>
          </svg>
        </div>
        <div class="ap-crew"></div>
      </section>
      <section class="ap-panel">
        <button type="button" class="ap-close" aria-label="Close and go back to the site">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
        </button>
        <div class="ap-auth" role="dialog" aria-modal="true" aria-labelledby="ap-title">
          <div class="ap-tabs" role="tablist">
            <button type="button" role="tab" data-tab="signup">Sign up</button>
            <button type="button" role="tab" data-tab="signin">Sign in</button>
            <span class="ap-tabs-pill"></span>
          </div>
          <h1 class="ap-title" id="ap-title"></h1>
          <p class="ap-sub"></p>
          <form class="ap-form" novalidate>
            <label class="ap-field"><span class="ap-label">Email</span>
              <input class="ap-email" type="email" autocomplete="email" placeholder="you@example.com" required></label>
            <label class="ap-field"><span class="ap-label">Password</span>
              <span class="ap-pw"><input class="ap-password" type="password" autocomplete="new-password" placeholder="At least 8 characters" required>
              <button type="button" class="ap-pw-toggle" aria-label="Show password">Show</button></span></label>
            <div class="ap-row"><label class="ap-check"><input type="checkbox"> <span>Remember me</span></label><a href="#" class="ap-forgot">Forgot password?</a></div>
            <p class="ap-error" role="alert" hidden></p>
            <button type="submit" class="ap-continue"></button>
          </form>
          <div class="ap-divider"><span>or continue with</span></div>
          <div class="ap-social">
            <button type="button" class="ap-btn-social" data-provider="Google">${ICONS.google}<span>Continue with Google</span></button>
            <button type="button" class="ap-btn-social" data-provider="GitHub">${ICONS.github}<span>Continue with GitHub</span></button>
            <button type="button" class="ap-btn-social" data-provider="Apple">${ICONS.apple}<span>Continue with Apple</span></button>
          </div>
          <p class="ap-switch"><span class="ap-sw-text"></span> <a href="#" class="ap-sw-link"></a></p>
          <p class="ap-legal">By continuing you agree to Propel's <a href="/terms.html" target="_blank" rel="noopener">Terms</a> and <a href="/privacy.html" target="_blank" rel="noopener">Privacy Policy</a>.</p>
        </div>
      </section>
    </div>`;
  {
    const sky = page.querySelector('.ap-stars');
    let seed = 11;
    const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    for (let i = 0; i < 46; i++) {
      const star = document.createElement('i');
      if (rand() > 0.85) star.className = 'big';
      star.style.left = (rand() * 100).toFixed(2) + '%';
      star.style.top = (rand() * 62).toFixed(2) + '%';
      sky.append(star);
    }
  }

  const $ = (s) => page.querySelector(s);
  const auth = $('.ap-auth');
  const email = $('.ap-email');
  const pw = $('.ap-password');
  const toggle = $('.ap-pw-toggle');
  const errorEl = $('.ap-error');
  const submitBtn = $('.ap-continue');
  const crew = initCrew($('.ap-crew'));
  let tab = 'signup';
  let lastFocus = null;

  const showError = (msg) => {
    errorEl.textContent = msg;
    errorEl.hidden = !msg;
    if (msg) { auth.classList.remove('error'); void auth.offsetWidth; auth.classList.add('error'); crew.react('shake'); }
  };

  function setTab(t) {
    tab = t;
    auth.dataset.tab = t;
    const c = COPY[t];
    $('.ap-title').textContent = c.title;
    $('.ap-sub').textContent = c.sub;
    submitBtn.textContent = c.cta;
    $('.ap-sw-text').textContent = c.switchText;
    $('.ap-sw-link').textContent = c.switchLink;
    pw.autocomplete = t === 'signup' ? 'new-password' : 'current-password';
    page.querySelectorAll('[data-tab]').forEach((b) => b.setAttribute('aria-selected', String(b.dataset.tab === t)));
    showError('');
  }
  page.querySelectorAll('[data-tab]').forEach((b) => b.addEventListener('click', () => setTab(b.dataset.tab)));
  $('.ap-sw-link').addEventListener('click', (e) => { e.preventDefault(); setTab(tab === 'signup' ? 'signin' : 'signup'); });
  $('.ap-forgot').addEventListener('click', (e) => { e.preventDefault(); onSocial?.('forgot'); });

  const caret = () => {
    const r = email.getBoundingClientRect();
    crew.setFocusPoint({ x: r.left + Math.min(16 + email.value.length * 8, r.width - 12), y: r.top + r.height / 2 });
  };
  email.addEventListener('focus', caret);
  email.addEventListener('input', caret);
  email.addEventListener('blur', () => crew.setFocusPoint(null));

  pw.addEventListener('focus', () => crew.setMode('shy'));
  pw.addEventListener('blur', () => crew.setMode('watch'));
  toggle.addEventListener('mousedown', (e) => e.preventDefault());
  toggle.addEventListener('click', () => {
    const show = pw.type === 'password';
    pw.type = show ? 'text' : 'password';
    toggle.textContent = show ? 'Hide' : 'Show';
    toggle.setAttribute('aria-label', show ? 'Hide password' : 'Show password');
    crew.setPeek(show);
  });

  page.querySelectorAll('.ap-btn-social').forEach((b) => b.addEventListener('click', () => onSocial?.(b.dataset.provider)));

  $('.ap-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!/\S+@\S+\.\S+/.test(email.value)) return showError('Please enter a valid email address.');
    if (pw.value.length < 8) return showError('Password must be at least 8 characters.');
    showError('');
    submitBtn.disabled = true;
    try {
      await onSubmit(tab, email.value.trim(), pw.value);
      await crew.react('cheer');
      close();
      $('.ap-form').reset();
    } catch (err) {
      showError(err?.message || 'Something went wrong. Please try again.');
    } finally {
      submitBtn.disabled = false;
    }
  });

  function open(startTab = 'signup') {
    lastFocus = document.activeElement;
    setTab(startTab);
    page.hidden = false;
    document.documentElement.classList.add('ap-lock');
    requestAnimationFrame(() => page.classList.add('is-open'));
    crew.start();
    email.focus({ preventScroll: true });
  }
  function close() {
    page.classList.remove('is-open');
    document.documentElement.classList.remove('ap-lock');
    crew.stop();
    // Hide once the fade-out transition ends (or straight away if there is none).
    const fades = page.getAnimations().filter((anim) => anim.transitionProperty === 'opacity');
    Promise.allSettled(fades.map((anim) => anim.finished)).then(() => {
      if (!page.classList.contains('is-open')) page.hidden = true;
    });
    lastFocus?.focus?.({ preventScroll: true });
  }
  $('.ap-close').addEventListener('click', close);
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !page.hidden) close(); });

  return { open, close };
}
