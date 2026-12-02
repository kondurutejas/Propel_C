"""
Propel Career — DRF Serializers
"""

from rest_framework import serializers
from django.contrib.auth.models import User
from .models import (
    UserProfile, Job, ReadinessLevel, ReadinessTask,
    UserProgress, Notification, ContactMessage,
)


class UserSerializer(serializers.ModelSerializer):
    career_goal = serializers.CharField(source='profile.career_goal', read_only=True)
    current_level = serializers.IntegerField(source='profile.current_level', read_only=True)

    class Meta:
        model = User
        fields = ['id', 'username', 'email', 'career_goal', 'current_level']


class UserProfileSerializer(serializers.ModelSerializer):
    username = serializers.CharField(source='user.username', read_only=True)
    email = serializers.EmailField(source='user.email', read_only=True)

    class Meta:
        model = UserProfile
        fields = ['id', 'username', 'email', 'career_goal', 'skills', 'bio', 'current_level']


class JobSerializer(serializers.ModelSerializer):
    # Adzuna's terms: every displayed Adzuna listing carries an "Adzuna" label linked to Adzuna.
    attribution_url = serializers.SerializerMethodField()

    def get_attribution_url(self, job):
        from .scraper import adzuna_site
        return adzuna_site() if job.source == 'adzuna' else ''

    class Meta:
        model = Job
        fields = [
            'id', 'title', 'company', 'location', 'source', 'url',
            'salary', 'job_type', 'description', 'posted_date', 'scraped_at', 'is_demo', 'attribution_url',
        ]


class ReadinessTaskSerializer(serializers.ModelSerializer):
    class Meta:
        model = ReadinessTask
        fields = ['id', 'title', 'description', 'category', 'order']


class ReadinessLevelSerializer(serializers.ModelSerializer):
    tasks = ReadinessTaskSerializer(many=True, read_only=True)

    class Meta:
        model = ReadinessLevel
        fields = ['id', 'order', 'name', 'icon', 'description', 'tasks']


class UserProgressSerializer(serializers.ModelSerializer):
    task_title = serializers.CharField(source='task.title', read_only=True)

    class Meta:
        model = UserProgress
        fields = ['id', 'task', 'task_title', 'completed_at']


class NotificationSerializer(serializers.ModelSerializer):
    class Meta:
        model = Notification
        fields = ['id', 'notification_type', 'message', 'icon', 'is_read', 'created_at']


class ContactMessageSerializer(serializers.ModelSerializer):
    message = serializers.CharField(max_length=5000)
    class Meta:
        model = ContactMessage
        fields = ['id', 'name', 'email', 'subject', 'message']


def username_from_email(email):
    """Build an unused username from the part of the email before the @."""
    import re
    base = re.sub(r'[^\w.@+-]', '', email.split('@')[0])[:140] or 'explorer'
    candidate, n = base, 1
    while User.objects.filter(username__iexact=candidate).exists():
        n += 1
        candidate = f'{base}{n}'
    return candidate


class RegisterSerializer(serializers.Serializer):
    # Username is optional: the full-screen sign-up page only asks for email + password.
    username = serializers.CharField(max_length=150, required=False, allow_blank=True)
    email = serializers.EmailField()
    password = serializers.CharField(min_length=8, max_length=1024, write_only=True)
    career_goal = serializers.CharField(max_length=50, required=False, default='software')

    def validate(self, attrs):
        from django.contrib.auth.password_validation import validate_password
        if not attrs.get('username'):
            attrs['username'] = username_from_email(attrs['email'])
        validate_password(attrs['password'], User(username=attrs['username'], email=attrs['email']))
        return attrs

    def validate_username(self, value):
        if not value:
            return value
        from django.contrib.auth.validators import UnicodeUsernameValidator
        from django.core.exceptions import ValidationError
        try:
            UnicodeUsernameValidator()(value)
        except ValidationError:
            raise serializers.ValidationError("Use only letters, numbers and . + - _ in your username.")
        if '@' in value:
            # Sign-in treats anything with @ as an email address.
            raise serializers.ValidationError("Usernames cannot contain @.")
        if User.objects.filter(username__iexact=value).exists():
            raise serializers.ValidationError("Username already taken.")
        return value

    def validate_career_goal(self, value):
        if value not in dict(UserProfile.CAREER_GOALS):
            raise serializers.ValidationError("Choose one of the listed career goals.")
        return value

    def validate_email(self, value):
        if User.objects.filter(email__iexact=value).exists():
            raise serializers.ValidationError("Email already registered.")
        return value


class LoginSerializer(serializers.Serializer):
    username = serializers.CharField()
    password = serializers.CharField(max_length=1024)
