from datetime import timedelta

from django.conf import settings
from django.core.cache import cache
from django.http import HttpResponse
from django.utils import timezone
from rest_framework.authentication import TokenAuthentication
from rest_framework.exceptions import AuthenticationFailed, ParseError
from rest_framework.parsers import JSONParser
from rest_framework.throttling import BaseThrottle


def token_expired(token):
    return token.created < timezone.now() - timedelta(days=settings.PROPEL_TOKEN_TTL_DAYS)


class ExpiringTokenAuthentication(TokenAuthentication):
    """Token auth where a token stops working after PROPEL_TOKEN_TTL_DAYS.

    A stolen or forgotten token can no longer be used forever."""

    def authenticate_credentials(self, key):
        user, token = super().authenticate_credentials(key)
        if token_expired(token):
            token.delete()
            raise AuthenticationFailed('Your session has expired. Please sign in again.')
        return user, token


def client_ident(request):
    # Same client-address logic as DRF throttles, so NUM_PROXIES is honoured behind a proxy.
    return BaseThrottle().get_ident(request) or 'unknown'


class ObjectJSONParser(JSONParser):
    def parse(self, stream, media_type=None, parser_context=None):
        data = super().parse(stream, media_type, parser_context)
        if not isinstance(data, dict):
            raise ParseError('Send a JSON object.')
        return data


def admin_login_limit(get_response):
    def middleware(request):
        if request.method == 'POST' and request.path_info == '/admin/login/':
            key = 'admin-login:' + client_ident(request)
            if cache.add(key, 1, timeout=60):
                count = 1
            else:
                try:
                    count = cache.incr(key)
                except ValueError:
                    count = 1
            if count > 10:
                return HttpResponse('Try again in one minute.', status=429, headers={'Retry-After': '60'})
        return get_response(request)
    return middleware
