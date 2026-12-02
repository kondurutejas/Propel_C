"""
Propel Career: job listings from the Adzuna job search API (https://developer.adzuna.com/).

Listings come only from Adzuna's official API; no job site is scraped. Set ADZUNA_APP_ID and
ADZUNA_APP_KEY in the environment (never in code). Without them no live listings are fetched.
Adzuna's terms require every displayed listing to carry an "Adzuna" label linked to Adzuna,
and a licence for revenue-generating use after a 14-day trial.
"""

import logging
from datetime import datetime

import requests
from django.conf import settings

logger = logging.getLogger(__name__)

ADZUNA_SEARCH_URL = 'https://api.adzuna.com/v1/api/jobs/{country}/search/{page}'
# Local Adzuna sites used for the required attribution link.
ADZUNA_SITES = {
    'in': 'https://www.adzuna.in', 'gb': 'https://www.adzuna.co.uk', 'us': 'https://www.adzuna.com',
    'au': 'https://www.adzuna.com.au', 'ca': 'https://www.adzuna.ca', 'de': 'https://www.adzuna.de',
    'fr': 'https://www.adzuna.fr', 'nl': 'https://www.adzuna.nl', 'sg': 'https://www.adzuna.sg',
}
COUNTRY_NAMES = {'in': 'india', 'gb': 'united kingdom', 'us': 'united states', 'au': 'australia', 'ca': 'canada',
                 'de': 'germany', 'fr': 'france', 'nl': 'netherlands', 'sg': 'singapore'}


def adzuna_site():
    return ADZUNA_SITES.get(settings.ADZUNA_COUNTRY, 'https://www.adzuna.com')


def fetch_jobs(search_term='software intern', location='India', results_wanted=20):
    """Return a list of job dicts from Adzuna. Returns [] when keys are missing or Adzuna is unavailable."""
    if not (settings.ADZUNA_APP_ID and settings.ADZUNA_APP_KEY):
        logger.warning('Adzuna keys are not set; no live job listings fetched.')
        return []
    params = {
        'app_id': settings.ADZUNA_APP_ID,
        'app_key': settings.ADZUNA_APP_KEY,
        'what': search_term,
        'results_per_page': max(1, min(int(results_wanted), 50)),
        'max_days_old': 30,
        'sort_by': 'date',
        'content-type': 'application/json',
    }
    # The country is already chosen by the URL; only pass a narrower place such as a city.
    if location and location.strip().lower() != COUNTRY_NAMES.get(settings.ADZUNA_COUNTRY, ''):
        params['where'] = location
    try:
        response = requests.get(ADZUNA_SEARCH_URL.format(country=settings.ADZUNA_COUNTRY, page=1),
                                params=params, headers={'Accept': 'application/json'}, timeout=15)
        response.raise_for_status()
        results = response.json().get('results', [])
    except (requests.RequestException, ValueError):
        # Never log the URL: it contains the app key.
        logger.error('Adzuna request failed')
        return []
    jobs = []
    for row in results:
        if not isinstance(row, dict) or not row.get('title') or not row.get('redirect_url'):
            continue
        jobs.append({
            'title': str(row['title'])[:300],
            'company': str((row.get('company') or {}).get('display_name') or 'Company not listed')[:200],
            'location': str((row.get('location') or {}).get('display_name') or location)[:200],
            'source': 'adzuna',
            'url': str(row['redirect_url'])[:500],
            'salary': _format_salary(row),
            'job_type': _job_type(row),
            'description': str(row.get('description') or '')[:20000],
            'posted_date': _parse_date(row.get('created')),
        })
    return jobs


def get_demo_jobs(search_term='software', location='India'):
    """Fallback demo jobs when scrapers aren't available."""
    return [
        {'title':'Backend Engineering Intern','company':'Example Software Team','location':'Bengaluru, India',
         'source':'sample','url':'','salary':'Not specified','job_type':'internship',
         'description':'Sample only. Python, SQL, Git, REST API and Testing. This is not a verified vacancy.',
         'posted_date':None,'is_demo':True},
        {'title':'Data Science Intern','company':'Example Analytics Team','location':'Remote',
         'source':'sample','url':'','salary':'Not specified','job_type':'internship',
         'description':'Sample only. Python, Pandas, NumPy, Statistics, SQL and Machine Learning.',
         'posted_date':None,'is_demo':True},
    ]



# --- Helpers ---

def _format_salary(row):
    # Adzuna marks estimated salaries with salary_is_predicted; showing those needs separate
    # "Adzuna Jobsworth" attribution, so only advertised salaries are shown.
    if str(row.get('salary_is_predicted', '0')) == '1':
        return ''
    low, high = row.get('salary_min'), row.get('salary_max')
    cur = '₹' if settings.ADZUNA_COUNTRY == 'in' else ''
    try:
        if low and high and int(low) != int(high):
            return f"{cur}{int(low):,} - {cur}{int(high):,}"
        if low or high:
            return f"{cur}{int(low or high):,}"
    except (TypeError, ValueError):
        pass
    return ''


def _job_type(row):
    title = str(row.get('title', '')).lower()
    if 'intern' in title:
        return 'internship'
    if row.get('contract_time') == 'part_time':
        return 'part-time'
    if row.get('contract_type') == 'contract':
        return 'contract'
    return 'full-time'


def _parse_date(value):
    try:
        return datetime.fromisoformat(str(value).replace('Z', '+00:00')).date()
    except (TypeError, ValueError):
        return None
