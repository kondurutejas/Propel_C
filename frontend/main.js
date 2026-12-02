import { JobAlerts } from './js/job-alerts.js';
import { api } from './js/api.js';
import { initAuthPage } from './js/auth-page.js';
import { showToast, showWelcome, NotificationPanel } from './js/notifications.js';
import { ReadinessTracker } from './js/tracker.js';
import { JobsDashboard } from './js/jobs.js';
import { initStory } from './js/story.js';
import { initAccountMenu } from './js/account-menu.js';

const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

class PropelApp {
  constructor() {
    this.notifPanel = new NotificationPanel();
    this.tracker = new ReadinessTracker();
    this.jobs = new JobsDashboard(this.notifPanel);
    this.setupNav();
    this.setupAuth();
    this.setupContactForm();
    initStory({ onSignup: () => this.openAuth('signup') });
    this.welcome();
    this.jobAlerts = new JobAlerts();
  }

  // First notification: a short welcome.
  welcome() {
    const name = api.isLoggedIn() ? api.user?.username : '';
    showWelcome('home', {
      title: name ? `Welcome back, ${name}` : 'Welcome to Propel',
      message: name ? 'Your scores are saved in your profile.' : 'See how well your resume matches a job.',
    });
  }

  setupNav() {
    const nav = document.getElementById('main-nav');
    const toggle = document.getElementById('mobile-menu-toggle');
    const menu = document.getElementById('mobile-menu');
    const setMenu = (open) => { menu?.classList.toggle('hidden', !open); toggle?.setAttribute('aria-expanded', String(open)); };

    window.addEventListener('scroll', () => nav?.classList.toggle('scrolled', window.scrollY > 8), { passive: true });
    toggle?.addEventListener('click', () => setMenu(menu.classList.contains('hidden')));
    document.querySelectorAll('.mobile-link').forEach((l) => l.addEventListener('click', () => setMenu(false)));
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape') setMenu(false); });

    // Smooth in-page links that also move keyboard focus to the target.
    document.querySelectorAll('a[href^="#"]').forEach((a) => a.addEventListener('click', (e) => {
      const target = document.querySelector(a.getAttribute('href'));
      if (!target) return;
      e.preventDefault();
      target.scrollIntoView({ behavior: reducedMotion() ? 'auto' : 'smooth' });
      if (!target.hasAttribute('tabindex')) target.setAttribute('tabindex', '-1');
      target.focus({ preventScroll: true });
    }));

    // Highlight the nav link for the section in view.
    const links = [...document.querySelectorAll('.nav-link')];
    const observer = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        links.forEach((l) => {
          const on = l.dataset.section === entry.target.id;
          l.classList.toggle('active', on);
          if (on) l.setAttribute('aria-current', 'true'); else l.removeAttribute('aria-current');
        });
      });
    }, { rootMargin: '-45% 0px -50% 0px' });
    ['story', 'tracker', 'jobs', 'contact'].forEach((id) => { const el = document.getElementById(id); if (el) observer.observe(el); });
  }

  setupAuth() {
    this.authPage = initAuthPage(document.getElementById('auth-page'), {
      onSubmit: async (tab, email, password) => {
        try {
          if (tab === 'signup') {
            await api.register('', email, password);
            showToast({ title: 'Account created', message: 'You are signed in. Your evidence will now be saved.', type: 'success' });
          } else {
            await api.login(email, password);
            showToast({ title: 'Signed in', message: 'Your saved evidence is loading.', type: 'success' });
          }
        } catch (err) {
          throw new Error(err?.message || err?.error || (tab === 'signup' ? 'Could not create your account.' : 'Invalid email or password.'));
        }
      },
      onSocial: (provider) => showToast({
        title: provider === 'forgot' ? 'Password reset is not available yet' : `${provider} sign-in is not available yet`,
        message: provider === 'forgot' ? 'Contact us from the Contact section and we will help.' : 'Use your email and password for now.',
      }),
    });
    initAccountMenu({
      onSignIn: () => this.openAuth('signin'),
      onSignedOut: () => showToast({ title: 'Signed out', message: 'Sign in again any time to see your scores.' }),
    });
    document.getElementById('mobile-login')?.addEventListener('click', () => this.openAuth('signin'));
    // Other pages link here with ?auth=signin or ?auth=signup to open the sign-in page.
    if (new URLSearchParams(location.search).has('deleted')) {
      history.replaceState(null, '', location.pathname + location.hash);
      showToast({ title: 'Account deleted', message: 'Your account and its data have been removed.', type: 'success' });
    }
    const wanted = new URLSearchParams(location.search).get('auth');
    if ((wanted === 'signin' || wanted === 'signup') && !api.isLoggedIn()) {
      history.replaceState(null, '', location.pathname + location.hash);
      this.openAuth(wanted);
    }
  }

  openAuth(tab = 'signin') {
    document.getElementById('mobile-menu')?.classList.add('hidden');
    this.authPage.open(tab);
  }

  setupContactForm() {
    document.getElementById('contact-form')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const button = e.submitter;
      if (button) { button.disabled = true; button.textContent = 'Sending'; }
      try {
        await api.sendContact(
          document.getElementById('contact-name').value,
          document.getElementById('contact-email').value,
          document.getElementById('contact-subject').value,
          document.getElementById('contact-message').value,
        );
        showToast({ title: 'Message sent', message: 'Thanks. We will reply by email.', type: 'success' });
        e.target.reset();
      } catch (err) {
        showToast({ title: 'Message not sent', message: err.message, type: 'error' });
      } finally {
        if (button) { button.disabled = false; button.textContent = 'Send message'; }
      }
    });
  }
}

document.addEventListener('DOMContentLoaded', () => new PropelApp());
