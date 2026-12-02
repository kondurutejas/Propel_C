"""Account endpoints: profile with score history, settings, password change and account deletion."""
from django.contrib.auth import authenticate
from django.contrib.auth.models import User
from django.contrib.auth.password_validation import validate_password
from django.core.exceptions import ValidationError
from django.core.validators import validate_email
from django.db import transaction
from rest_framework import status
from rest_framework.authtoken.models import Token
from rest_framework.decorators import api_view, permission_classes, throttle_classes
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response

from .models import ScoreSnapshot, UserProfile
from .throttles import LoginThrottle


def snapshot_dict(s):
    return dict(target_name=s.target_name, readiness=s.readiness, coverage=s.coverage,
                ready_count=s.ready_count, skill_count=s.skill_count, at=s.created_at.isoformat())


def account_payload(user):
    profile, _ = UserProfile.objects.get_or_create(user=user)
    history = list(ScoreSnapshot.objects.filter(user=user)[:30])
    return dict(
        username=user.username, email=user.email, joined=user.date_joined.isoformat(),
        career_goal=profile.career_goal, career_goals=[dict(value=v, label=l) for v, l in UserProfile.CAREER_GOALS],
        current=snapshot_dict(history[0]) if history else None,
        previous=snapshot_dict(history[1]) if len(history) > 1 else None,
        history=[snapshot_dict(s) for s in history],
    )


def bad(message, code=status.HTTP_400_BAD_REQUEST):
    return Response({'error': message}, status=code)


@api_view(['GET', 'PATCH'])
@permission_classes([IsAuthenticated])
def account(request):
    user = request.user
    if request.method == 'PATCH':
        data = request.data
        if 'email' in data:
            email = str(data['email']).strip()
            try:
                validate_email(email)
            except ValidationError:
                return bad('Enter a valid email address.')
            if len(email) > 254:
                return bad('Enter a valid email address.')
            if email.lower() != user.email.lower():
                # Sign-in uses the email, so changing it needs the current password, with the same
                # attempt limit as sign-in. A stolen session alone cannot take over the account.
                throttle = LoginThrottle()
                if not throttle.allow_request(request, None):
                    return bad('Too many attempts. Try again in a minute.', status.HTTP_429_TOO_MANY_REQUESTS)
                password = str(data.get('password', ''))[:1024]
                if not authenticate(username=user.username, password=password):
                    return bad('Enter your current password to change your email.')
                if User.objects.filter(email__iexact=email).exclude(pk=user.pk).exists():
                    return bad('That email is already used by another account.')
            user.email = email
            user.save(update_fields=['email'])
        if 'career_goal' in data:
            goal = data['career_goal']
            if goal not in dict(UserProfile.CAREER_GOALS):
                return bad('Choose one of the listed career goals.')
            profile, _ = UserProfile.objects.get_or_create(user=user)
            profile.career_goal = goal
            profile.save(update_fields=['career_goal', 'updated_at'])
    return Response(account_payload(user))


@api_view(['POST'])
@permission_classes([IsAuthenticated])
@throttle_classes([LoginThrottle])
def change_password(request):
    current = str(request.data.get('current_password', ''))[:1024]
    new = str(request.data.get('new_password', ''))[:1024]
    if not authenticate(username=request.user.username, password=current):
        return bad('Your current password is not correct.')
    try:
        validate_password(new, request.user)
    except ValidationError as e:
        return bad(' '.join(e.messages))
    request.user.set_password(new)
    request.user.save(update_fields=['password'])
    # Sign out every other device by replacing the token.
    Token.objects.filter(user=request.user).delete()
    token = Token.objects.create(user=request.user)
    return Response({'status': 'password changed', 'token': token.key})


@api_view(['POST'])
@permission_classes([IsAuthenticated])
def sign_out_everywhere(request):
    Token.objects.filter(user=request.user).delete()
    return Response({'status': 'signed out everywhere'})


@api_view(['POST'])
@permission_classes([IsAuthenticated])
@throttle_classes([LoginThrottle])
def delete_account(request):
    password = str(request.data.get('password', ''))[:1024]
    if not authenticate(username=request.user.username, password=password):
        return bad('Your password is not correct.')
    with transaction.atomic():
        request.user.delete()  # cascades to profile, evidence, scores, attempts, notifications and tokens
    return Response({'status': 'account deleted'})
