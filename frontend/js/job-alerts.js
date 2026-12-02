import { api, escapeHTML as esc, safeURL } from './api.js';
import { showToast } from './notifications.js';

// Shared by the homepage and the profile page.
export async function loadJobAlert() {
  let alert = await api.request('GET', '/jobs/alert/');
  // Few or no recent listings: the server fetches fresh ones (at most once per 15 minutes), then we show them.
  if (alert.count < 10) alert = await api.request('POST', '/jobs/refresh/');
  return alert;
}

export function jobAlertText({ personalized, count, jobs }) {
  const fromAdzuna = jobs.some((job) => job.source === 'adzuna') ? ' from Adzuna' : '';
  return {
    title: personalized ? 'Jobs for your resume' : 'Fresh jobs',
    message: count
      ? personalized
        ? `${count} recent ${count === 1 ? 'listing mentions' : 'listings mention'} your resume skills${fromAdzuna}.`
        : `${count} new ${count === 1 ? 'listing' : 'listings'}${fromAdzuna}.`
      : personalized ? 'No new listings match your resume yet.' : 'No new listings right now. Search in Jobs.',
  };
}

export class JobAlerts {
  constructor() {
    this.results = document.getElementById('job-alert-results');
    this.close = () => {};
    this.bell = document.getElementById('notif-jobs');
    this.bell.onclick = () => {
      document.getElementById('notification-panel').classList.add('hidden');
      this.openResults();
    };
    this.version = 0;
    window.addEventListener('propel-alert-dismissed', () => { this.bell.hidden = true; this.close(); });
    window.addEventListener('propel-auth', () => this.update());
    window.addEventListener('propel-jobs-updated', () => this.update());
    this.update();
  }

  openResults() {
    this.results.focus({ preventScroll: true });
    this.results.scrollIntoView({ block: 'center' });
  }

  async update() {
    const version = ++this.version;
    this.close();
    this.bell.hidden = true;
    this.bell.textContent = '';
    this.results.hidden = true;
    this.results.replaceChildren();
    let alert;
    try {
      alert = await loadJobAlert();
    } catch {
      if (version !== this.version) return;
      this.close();
      this.close = showToast({
        title: 'Fresh jobs', message: 'Job listings could not be loaded. Open Jobs to try again.', actionLabel: 'Open Jobs',
        onClick: () => document.getElementById('jobs').scrollIntoView()
      });
      return;
    }
    if (version !== this.version) return;
    const { personalized, count, jobs } = alert;
    const { title, message } = jobAlertText(alert);
    const cards = jobs.map((job, index) => {
      const url = safeURL(job.url);
      const role = url ? `<a href="${esc(url)}" target="_blank" rel="noopener noreferrer">${esc(job.title)} ↗</a>` : esc(job.title);
      const skills = job.matched_skills?.length ? `<small>Resume match · ${esc(job.matched_skills.join(', '))}</small>` : '';
      const other = job.other_skills?.length ? `<small>Also in listing · ${esc(job.other_skills.join(', '))}</small>` : '';
      const target = personalized ? `<button type="button" class="toast-action" data-review="${index}">Review as my target</button>` : '';
      const label = safeURL(job.attribution_url) ? `<a class="adzuna-label" href="${esc(safeURL(job.attribution_url))}" target="_blank" rel="noopener noreferrer">Jobs by Adzuna</a>` : '';
      return `<li><strong>${role}</strong><span>${esc([job.company, job.location].filter(Boolean).join(' · '))}</span>${skills}${other}${target}${label}</li>`;
    }).join('');
    this.results.innerHTML = `<h3>${title}</h3><p>${count ? `Showing ${jobs.length} of ${count} listings fetched in the past 30 days.` : esc(message)}</p>${cards ? `<ul>${cards}</ul>` : ''}`;
    for (const button of this.results.querySelectorAll('[data-review]')) {
      button.onclick = () => window.dispatchEvent(new CustomEvent('propel-job-target', {
        detail: jobs[Number(button.dataset.review)]
      }));
    }
    this.results.hidden = false;
    this.bell.textContent = title + ' · ' + count;
    this.bell.hidden = false;
    this.close = showToast({ title, message, duration: 6000,
      actionLabel: 'View jobs', onClick: () => this.openResults() });
  }
}
