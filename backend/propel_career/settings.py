"""
Django settings for Propel Career Advancement project.
"""
import os
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent.parent

from django.core.exceptions import ImproperlyConfigured
from django.core.management.utils import get_random_secret_key

DEBUG = os.environ.get('DJANGO_DEBUG') == '1'
SECRET_KEY = os.environ.get('DJANGO_SECRET_KEY')
if not SECRET_KEY:
    if not DEBUG:
        raise ImproperlyConfigured('Set DJANGO_SECRET_KEY before starting the server.')
    SECRET_KEY = get_random_secret_key()
# 43 characters is the shortest base64 form of a 256-bit random key (what Render's generateValue produces).
if not DEBUG and (len(SECRET_KEY) < 43 or len(set(SECRET_KEY)) < 5):
    raise ImproperlyConfigured('Provide a strong, randomly generated DJANGO_SECRET_KEY.')
ALLOWED_HOSTS = [h for h in os.environ.get('DJANGO_ALLOWED_HOSTS', 'localhost,127.0.0.1').split(',') if h]
CSRF_TRUSTED_ORIGINS = [o for o in os.environ.get('DJANGO_CSRF_TRUSTED_ORIGINS', '').split(',') if o]
# On Render, the service's own onrender.com address is added automatically.
if os.environ.get('RENDER_EXTERNAL_HOSTNAME'):
    ALLOWED_HOSTS.append(os.environ['RENDER_EXTERNAL_HOSTNAME'])
    CSRF_TRUSTED_ORIGINS.append('https://' + os.environ['RENDER_EXTERNAL_HOSTNAME'])
SESSION_COOKIE_SECURE = CSRF_COOKIE_SECURE = not DEBUG
# Set DJANGO_SSL_REDIRECT=0 only when the host already redirects HTTP to HTTPS (Render does).
SECURE_SSL_REDIRECT = not DEBUG and os.environ.get('DJANGO_SSL_REDIRECT', '1') != '0'
SECURE_HSTS_SECONDS = 0 if DEBUG else 31536000
# Turn these on only when every subdomain of your domain is HTTPS-only.
SECURE_HSTS_INCLUDE_SUBDOMAINS = os.environ.get('DJANGO_HSTS_INCLUDE_SUBDOMAINS') == '1'
SECURE_HSTS_PRELOAD = os.environ.get('DJANGO_HSTS_PRELOAD') == '1'
SECURE_REFERRER_POLICY = 'same-origin'
# Behind a reverse proxy (Nginx, a load balancer, a PaaS router) set DJANGO_BEHIND_PROXY=1 and
# DJANGO_NUM_PROXIES to the number of proxies, so HTTPS detection and rate limits use the real client.
NUM_PROXIES = int(os.environ.get('DJANGO_NUM_PROXIES', '0'))
if os.environ.get('DJANGO_BEHIND_PROXY') == '1':
    SECURE_PROXY_SSL_HEADER = ('HTTP_X_FORWARDED_PROTO', 'https')
SESSION_COOKIE_HTTPONLY = True
SESSION_COOKIE_SAMESITE = CSRF_COOKIE_SAMESITE = 'Lax'
# Job listings come from the Adzuna API (https://developer.adzuna.com/). Keep the keys in your host's secret
# settings, never in code. ADZUNA_COUNTRY is the Adzuna country code, for example in, gb or us.
ADZUNA_APP_ID = os.environ.get('ADZUNA_APP_ID', '')
ADZUNA_APP_KEY = os.environ.get('ADZUNA_APP_KEY', '')
ADZUNA_COUNTRY = os.environ.get('ADZUNA_COUNTRY', 'in').lower()
# API sign-in tokens stop working after this many days.
PROPEL_TOKEN_TTL_DAYS = int(os.environ.get('PROPEL_TOKEN_TTL_DAYS', '14'))

INSTALLED_APPS = [
    'django.contrib.admin',
    'django.contrib.auth',
    'django.contrib.contenttypes',
    'django.contrib.sessions',
    'django.contrib.messages',
    'django.contrib.staticfiles',
    'rest_framework',
    'rest_framework.authtoken',
    'corsheaders',
    'api',
]

MIDDLEWARE = [
    'corsheaders.middleware.CorsMiddleware',
    'django.middleware.security.SecurityMiddleware',
    # Serves the built site pages (frontend/dist) and admin static files, with the security headers below.
    'whitenoise.middleware.WhiteNoiseMiddleware',
    'django.contrib.sessions.middleware.SessionMiddleware',
    'django.middleware.common.CommonMiddleware',
    'api.security.admin_login_limit',
    'django.middleware.csrf.CsrfViewMiddleware',
    'django.contrib.auth.middleware.AuthenticationMiddleware',
    'django.contrib.messages.middleware.MessageMiddleware',
    'django.middleware.clickjacking.XFrameOptionsMiddleware',
]

ROOT_URLCONF = 'propel_career.urls'

TEMPLATES = [
    {
        'BACKEND': 'django.template.backends.django.DjangoTemplates',
        'DIRS': [],
        'APP_DIRS': True,
        'OPTIONS': {
            'context_processors': [
                'django.template.context_processors.debug',
                'django.template.context_processors.request',
                'django.contrib.auth.context_processors.auth',
                'django.contrib.messages.context_processors.messages',
            ],
        },
    },
]

WSGI_APPLICATION = 'propel_career.wsgi.application'

DATABASES = {
    'default': {
        'ENGINE': 'django.db.backends.sqlite3',
        'NAME': os.environ.get('PROPEL_DB_PATH', str(BASE_DIR / 'db.sqlite3')),
        # Wait for a busy database instead of failing with "database is locked" when two requests write at once.
        'OPTIONS': {'timeout': 20, 'transaction_mode': 'IMMEDIATE'},
    }
}

# Rate limits and the job-fetch lock live in this cache. It is stored in the database so every server
# process shares the same counts (an in-memory cache would give each process its own limits).
CACHES = {
    'default': {
        'BACKEND': 'django.core.cache.backends.db.DatabaseCache',
        'LOCATION': 'propel_cache',
    }
}

AUTH_PASSWORD_VALIDATORS = [
    {'NAME': 'django.contrib.auth.password_validation.UserAttributeSimilarityValidator'},
    {'NAME': 'django.contrib.auth.password_validation.MinimumLengthValidator'},
    {'NAME': 'django.contrib.auth.password_validation.CommonPasswordValidator'},
    {'NAME': 'django.contrib.auth.password_validation.NumericPasswordValidator'},
]

LANGUAGE_CODE = 'en-us'
TIME_ZONE = 'Asia/Kolkata'
USE_I18N = True
USE_TZ = True

STATIC_URL = 'static/'
STATIC_ROOT = BASE_DIR / 'staticfiles'
STORAGES = {
    'default': {'BACKEND': 'django.core.files.storage.FileSystemStorage'},
    'staticfiles': {'BACKEND': 'whitenoise.storage.CompressedStaticFilesStorage'},
}

# The built website (npm run build) is served from the site root, so pages and /api share one address.
FRONTEND_DIST = BASE_DIR.parent / 'frontend' / 'dist'
if FRONTEND_DIST.is_dir():
    WHITENOISE_ROOT = FRONTEND_DIST
    WHITENOISE_INDEX_FILE = True


def WHITENOISE_IMMUTABLE_FILE_TEST(path, url):
    # Vite names built assets like main-AbC123xy.js; those never change, so browsers may cache them for a year.
    import re
    return url.startswith('/assets/') and re.search(r'-[A-Za-z0-9_-]{8,}\.\w+$', url) is not None


def WHITENOISE_ADD_HEADERS_FUNCTION(headers, path, url):
    # Pages must not be embedded by other sites (protects Settings and Delete account from click tricks).
    headers['X-Frame-Options'] = 'DENY'
    headers['Content-Security-Policy'] = "frame-ancestors 'none'"
    if url.endswith('.html') or url.endswith('/'):
        headers['Cache-Control'] = 'no-cache'

DEFAULT_AUTO_FIELD = 'django.db.models.BigAutoField'

REST_FRAMEWORK = {
    'DEFAULT_THROTTLE_CLASSES': ['rest_framework.throttling.UserRateThrottle'],
    'DEFAULT_THROTTLE_RATES': {'user': '300/min'},
    'NUM_PROXIES': NUM_PROXIES,
    'DEFAULT_PARSER_CLASSES': ['api.security.ObjectJSONParser', 'rest_framework.parsers.FormParser', 'rest_framework.parsers.MultiPartParser'],
    'DEFAULT_AUTHENTICATION_CLASSES': [
        'api.security.ExpiringTokenAuthentication',
        'rest_framework.authentication.SessionAuthentication',
    ],
    'DEFAULT_PERMISSION_CLASSES': [
        'rest_framework.permissions.IsAuthenticated',
    ],
}

CORS_ALLOWED_ORIGINS = [origin for origin in os.environ.get('DJANGO_CORS_ORIGINS', 'http://localhost:3000,http://127.0.0.1:3000' if DEBUG else '').split(',') if origin]
# The frontend sends a Token header and never cookies cross-site, so credentials stay off.
CORS_ALLOW_CREDENTIALS = False
DATA_UPLOAD_MAX_MEMORY_SIZE = 6 * 1024 * 1024
FILE_UPLOAD_MAX_MEMORY_SIZE = 5 * 1024 * 1024
