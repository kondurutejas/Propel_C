from rest_framework.throttling import UserRateThrottle


class LoginThrottle(UserRateThrottle):
    scope = 'login'
    rate = '10/min'

    def get_cache_key(self, request, view):
        return self.cache_format % {'scope': self.scope, 'ident': self.get_ident(request)}


class ContactThrottle(UserRateThrottle):
    """The public contact form: a few messages per hour per client is plenty."""
    scope = 'contact'
    rate = '5/hour'

    def get_cache_key(self, request, view):
        return self.cache_format % {'scope': self.scope, 'ident': self.get_ident(request)}


class WorkThrottle(UserRateThrottle):
    scope = 'expensive'
    rate = '30/min'
