from datetime import datetime, timedelta, timezone
from io import BytesIO
from itertools import combinations
from unittest.mock import patch
from django.test import TestCase, SimpleTestCase
from django.contrib.auth.models import User
from django.core.files.uploadedfile import SimpleUploadedFile
from rest_framework.test import APIClient
from .engine import fuse, assess, feedback, optimize, matches, parse_requirements
from django.utils import timezone as dj_timezone
from rest_framework.authtoken.models import Token
from .models import Evidence, ReliabilityAdjustment, TwinProfile, AssessmentAttempt, ScoreSnapshot
from .service import recalculate
from .assessments import BANK

NOW=datetime(2026,11,5,tzinfo=timezone.utc)
def item(skill='Python',value=.8,kind='assessment',days=0):
    return dict(skill=skill,value=value,kind=kind,observed_at=(NOW-timedelta(days=days)).isoformat())

class EngineTests(SimpleTestCase):
    def test_report_explains_only_active_evidence_and_reconciles_with_score(self):
        evidence = [item(kind='declaration', value=.95), item(value=1, days=200),
                    item(value=.5, days=180)]
        state = assess(evidence, {'Python': .7}, {'Python': .7}, now=NOW)['states'][0]
        by_channel = {row['channel']: row for row in state['contributions']}
        self.assertEqual(len(state['contributions']), 2)
        self.assertAlmostEqual(by_channel['assessment']['freshness'], .5)
        self.assertAlmostEqual(by_channel['declaration']['effective_weight'], .245)
        self.assertAlmostEqual(by_channel['assessment']['points'], 100 * .9 * .5 * .5 / 1.145)
        self.assertAlmostEqual(sum(row['points'] for row in by_channel.values()), 100 * state['score'])
        self.assertEqual(fuse('Python', [], now=NOW)['contributions'], [])

    def test_half_life_really_reduces_single_item_score(self):
        self.assertAlmostEqual(fuse('Python',[item()],now=NOW)['score'],.8)
        self.assertAlmostEqual(fuse('Python',[item(days=180)],now=NOW)['score'],.4)
    def test_skill_specific_half_lives(self):
        self.assertAlmostEqual(fuse('Docker',[item('Docker',days=90)],now=NOW)['score'],.4)
        self.assertGreater(fuse('Python',[item(days=90)],now=NOW)['score'],.4)
    def test_low_quality_closed_gap_requires_validation(self):
        r=assess([item(kind='declaration',value=.9)],{'Python':.7},now=NOW)
        self.assertEqual(r['states'][0]['status'],'validate')
        self.assertEqual(r['readiness'],0)
        self.assertEqual(r['plan']['actions'][0]['kind'],'validation')
    def test_valid_assessment_resolves(self):
        self.assertEqual(assess([item()],{'Python':.7},now=NOW)['readiness'],100)
    def test_stale_evidence_fails(self):
        s=assess([item(value=1,days=180)],{'Python':.4},now=NOW)['states'][0]
        self.assertEqual(s['status'],'validate')
        self.assertLess(s['freshness'],.6)
    def test_contradiction_reduces_claim_influence(self):
        evidence=[item(kind='declaration',value=.95),item(value=.2)]
        before=fuse('Python',evidence,now=NOW)['score']
        factor,reason=feedback(evidence[0],evidence[1],1)
        self.assertEqual(reason,'contradiction')
        self.assertLess(fuse('Python',evidence,factor,now=NOW)['score'],before)
    def test_recovery_is_bounded(self):
        self.assertEqual(feedback(item(value=.8),item(value=.8),.95)[0],1)
    def test_resume_and_github_never_lower_measured_evidence(self):
        check = item(value=1)
        resume = item(kind='resume', value=.6)
        github = item(kind='github', value=.5)
        alone = assess([check], {'Python': .7}, now=NOW)['states'][0]
        more = assess([check, resume, github], {'Python': .7}, now=NOW)['states'][0]
        for key in ('score', 'quality', 'freshness', 'consistency'):
            self.assertAlmostEqual(more[key], alone[key])
        self.assertEqual(more['status'], 'ready')
        rows = {r['channel']: r for r in more['contributions']}
        self.assertFalse(rows['resume']['counted'])
        self.assertEqual(rows['resume']['points'], 0)
        self.assertAlmostEqual(sum(r['points'] for r in more['contributions']), 100 * more['score'])
    def test_resume_counts_when_it_is_the_only_evidence(self):
        s = fuse('Python', [item(kind='resume', value=.6)], now=NOW)
        self.assertAlmostEqual(s['score'], .6)
        self.assertTrue(s['contributions'][0]['counted'])
    def test_duplicate_channel_uses_latest_observation(self):
        r=assess([item(value=.2,days=1),item(value=.8)],{'Python':.7},now=NOW)
        self.assertEqual(r['states'][0]['evidence_count'],1)
        self.assertEqual(r['readiness'],100)
    def test_no_evidence(self):
        r=assess([],{'Python':.7},now=NOW)
        self.assertEqual(r['readiness'],0)
        self.assertEqual(r['states'][0]['score'],0)
    def test_no_java_javascript_collision(self):
        self.assertFalse(matches('JavaScript developer','Java'))
        self.assertTrue(matches('Java developer','Java'))
        self.assertFalse(matches('copy typography','Python'))
    def test_requirement_parser(self):
        self.assertEqual(parse_requirements('Python: 0.7, SQL and Git'),{'Python':.7,'Git':.65,'SQL':.65})
    def test_optimizer_fewest_actions(self):
        r=assess([],{'Python':.7,'SQL':.7,'REST API':.7,'Git':.7},now=NOW)
        self.assertEqual(len(r['plan']['actions']),1)
        self.assertEqual(r['plan']['actions'][0]['title'],'Build a web service')
    def test_optimizer_hours_and_budget(self):
        r=assess([],{'Python':.7,'Git':.7},objective='hours',now=NOW)
        self.assertEqual(r['plan']['learning_hours'],8)
        r=assess([],{'Python':.7,'Git':.7},budget=9,now=NOW)
        self.assertTrue(r['plan']['feasible']);self.assertEqual(len(r['plan']['actions']),2)
        self.assertFalse(assess([],{'Python':.7,'Git':.7},budget=8,now=NOW)['plan']['feasible'])
    def test_optimizer_matches_exhaustive_small_catalog(self):
        skills=['Python','SQL','Git','REST API']
        for n in range(1,5):
            for group in combinations(skills,n):
                for objective in ('hours','actions'):
                    targets={s:.7 for s in group}
                    from .engine import CATALOG
                    options=[(set([s]),CATALOG['skills'][s]['hours']) for s in group]
                    if len(group)>1: options.append((set(group),12))
                    for budget in (None,8,12,25):
                        feasible=[]
                        for mask in range(1,1<<len(options)):
                            chosen=[options[i] for i in range(len(options)) if mask&(1<<i)]
                            cost=sum(x[1] for x in chosen)+.25*n
                            if set.union(*(x[0] for x in chosen))==set(group) and (budget is None or cost<=budget):
                                feasible.append((len(chosen),cost))
                        r=assess([],targets,objective=objective,budget=budget,now=NOW)['plan']
                        self.assertEqual(r['feasible'],bool(feasible))
                        if feasible:
                            best=min(feasible,key=lambda x:x if objective=='actions' else (x[1],x[0]))
                            self.assertEqual((len(r['actions']),r['total_hours']),best)

class ApiTests(TestCase):
    def setUp(self):
        self.user=User.objects.create_user('student',password='test-password-123')
        self.other=User.objects.create_user('other',password='test-password-456')
        self.c=APIClient();self.c.force_authenticate(self.user)
    def test_auth_required(self):
        self.assertEqual(APIClient().get('/api/twin/').status_code,401)
    def test_target_persists_and_is_private(self):
        self.assertEqual(self.c.post('/api/twin/target/',{'targets':{'Python':.7},'name':'My role'},format='json').status_code,200)
        other=APIClient();other.force_authenticate(self.other)
        self.assertNotEqual(other.get('/api/twin/').data['target_name'],'My role')
    def test_bad_scores_rejected(self):
        for value in (-1,2,'nonsense'):
            self.assertEqual(self.c.post('/api/twin/evidence/',dict(skill='Python',kind='declaration',value=value,observed_at='2026-01-01'),format='json').status_code,400)
    def test_user_cannot_forge_assessment(self):
        self.assertEqual(self.c.post('/api/twin/evidence/',dict(skill='Python',kind='assessment',value=1,observed_at='2026-01-01'),format='json').status_code,400)
    def test_future_date_rejected(self):
        self.assertEqual(self.c.post('/api/twin/evidence/',dict(skill='Python',value=.8,observed_at='2099-01-01'),format='json').status_code,400)
    def test_assessment_score_server_computed_replay_rejected(self):
        start=self.c.post('/api/twin/assessment/start/',{'skill':'Python'},format='json').data
        self.assertNotIn('answer',start['questions'][0])
        answers=[q[2] for q in BANK['Python']]
        path=f"/api/twin/assessment/{start['id']}/submit/"
        r=self.c.post(path,{'answers':answers,'score':0},format='json')
        self.assertEqual(r.status_code,200);self.assertEqual(r.data['assessment_score'],1)
        self.assertEqual(self.c.post(path,{'answers':answers},format='json').status_code,400)
    def test_other_user_cannot_submit_attempt(self):
        a=AssessmentAttempt.objects.create(user=self.other,skill='Python')
        self.assertEqual(self.c.post(f'/api/twin/assessment/{a.id}/submit/',{'answers':[0]*4},format='json').status_code,404)
    def test_feedback_idempotent_on_refresh(self):
        from django.utils import timezone as tz
        for kind,value in [('declaration',.95),('assessment',.25)]:
            Evidence.objects.create(user=self.user,skill='Python',kind=kind,channel=kind,value=value,observed_at=tz.now())
        recalculate(self.user);recalculate(self.user);recalculate(self.user)
        registry=ReliabilityAdjustment.objects.get(user=self.user,skill='Python')
        self.assertEqual(registry.factor,.7);self.assertEqual(len(registry.events),1)
    def test_docx_is_parsed(self):
        from docx import Document
        b=BytesIO();d=Document();d.add_paragraph('Python SQL Git');d.save(b)
        r=self.c.post('/api/twin/resume/',{'file':SimpleUploadedFile('resume.docx',b.getvalue())},format='multipart')
        self.assertEqual(r.status_code,200);self.assertIn('Python',r.data['imported_skills'])
        self.assertTrue(all(e.kind=='resume' for e in Evidence.objects.filter(user=self.user)))
    def test_pdf_is_parsed(self):
        from pypdf import PdfWriter
        b=BytesIO();p=PdfWriter();p.add_blank_page(width=100,height=100);p.write(b)
        r=self.c.post('/api/twin/resume/',{'file':SimpleUploadedFile('blank.pdf',b.getvalue())},format='multipart')
        self.assertEqual(r.status_code,400);self.assertIn('OCR',r.data['error'])
    def test_resume_java_javascript_separate(self):
        r=self.c.post('/api/twin/resume/',{'file':SimpleUploadedFile('resume.txt',b'JavaScript')},format='multipart')
        self.assertNotIn('Java',r.data['imported_skills'])
    def test_activity_completion_does_not_award_proficiency(self):
        self.c.post('/api/twin/target/',{'targets':{'Python':.7}},format='json')
        r=self.c.post('/api/twin/activity/complete/',{'activity_id':'learn:Python'},format='json')
        self.assertEqual(r.status_code,200);self.assertEqual(r.data['states'][0]['score'],0)
    def test_budget_and_target_validation(self):
        for data in [{'targets':{}},{'targets':{'Python':2}},{'targets':{'Python':.7},'budget':-1}]:
            self.assertEqual(self.c.post('/api/twin/target/',data,format='json').status_code,400)
    def test_github_untrusted_url_rejected(self):
        self.assertEqual(self.c.post('/api/twin/github/',{'repository':'http://127.0.0.1/secret'},format='json').status_code,400)
    @patch('api.twin_views.requests.get')
    def test_github_import_not_verified(self,mock):
        mock.return_value.json.return_value={'language':'Python','pushed_at':'2026-01-01T00:00:00Z'}
        r=self.c.post('/api/twin/github/',{'repository':'example/example'},format='json')
        self.assertEqual(r.status_code,200);self.assertEqual(Evidence.objects.get().kind,'github')
        self.assertLess(r.data['states'][0]['quality'],.65)
    def test_sample_does_not_write_account_data(self):
        r=self.c.get('/api/twin/sample/')
        self.assertTrue(r.data['sample']);self.assertEqual(Evidence.objects.count(),0)


class JobAlertTests(TestCase):
    def test_guest_resume_replacement_and_account_boundaries(self):
        from .models import Job
        from django.utils import timezone as clock
        python = Job.objects.create(title='Python Engineer', company='A')
        react = Job.objects.create(title='UI Developer', company='B', description='ReactJS')
        Job.objects.create(title='Python Demo', company='C', is_demo=True)
        Job.objects.create(title='Python Closed', company='D', is_active=False)
        old = Job.objects.create(title='Python Archived', company='E')
        Job.objects.filter(pk=old.pk).update(scraped_at=clock.now()-timedelta(days=31))
        client = APIClient()
        url = '/api/jobs/alert/'
        guest = client.get(url).json()
        self.assertFalse(guest['personalized'])
        self.assertEqual(guest['count'], 2)
        client.force_authenticate(User.objects.create_user('applicant'))
        self.assertFalse(client.get(url).json()['personalized'])
        for skill, expected in [('Python', python), ('React', react), ('Docker', None)]:
            upload = SimpleUploadedFile('resume.txt', skill.encode())
            self.assertEqual(client.post('/api/twin/resume/', {'file':upload}, format='multipart').status_code, 200)
            result = client.get(url).json()
            self.assertTrue(result['personalized'])
            self.assertEqual(result['count'], int(expected is not None))
            if expected:
                self.assertEqual(result['jobs'][0]['id'], expected.pk)
                self.assertEqual(result['jobs'][0]['matched_skills'], [skill])
        client.force_authenticate(User.objects.create_user('another'))
        self.assertFalse(client.get(url).json()['personalized'])

    def test_broader_resume_overlap_outranks_incidental_title_match(self):
        from .models import Job
        from .views import ranked_resume_matches
        incidental = Job(title='Python Developer', description='AWS, Docker, Linux and Java')
        relevant = Job(title='Analytics Engineer', description='Python, PostgreSQL and Git')
        ranked = ranked_resume_matches([incidental, relevant], {'SQL', 'Python'})
        _, first, shared, other = ranked[0]
        self.assertIs(first, relevant)
        self.assertEqual(shared, ['Python', 'SQL'])
        self.assertEqual(other, ['Git'])


class SecurityTests(TestCase):
    def setUp(self):
        from django.core.cache import cache
        cache.clear()
        self.addCleanup(cache.clear)
        self.client = APIClient()

    def test_login_and_admin_throttling(self):
        for _ in range(10):
            self.client.post('/api/auth/login/', {})
            self.client.post('/admin/login/', {})
        self.assertEqual(self.client.post('/api/auth/login/', {}).status_code, 429)
        self.assertEqual(self.client.post('/admin/login/', {}).status_code, 429)

    def test_password_validation_and_json_shape(self):
        data = dict(username='student', email='example@example.org', password='12345678')
        self.assertEqual(self.client.post('/api/auth/register/', data, format='json').status_code, 400)
        self.assertFalse(User.objects.filter(username='student').exists())
        self.assertEqual(self.client.post('/api/twin/parse-target/', [], format='json').status_code, 400)

    def test_expired_token_is_rejected_and_login_issues_a_fresh_one(self):
        from datetime import timedelta
        from django.utils import timezone
        from rest_framework.authtoken.models import Token
        user = User.objects.create_user('old-session', password='orbit-launch-2026')
        token = Token.objects.create(user=user)
        Token.objects.filter(pk=token.pk).update(created=timezone.now() - timedelta(days=30))
        self.client.credentials(HTTP_AUTHORIZATION='Token ' + token.key)
        self.assertEqual(self.client.get('/api/notifications/').status_code, 401)
        self.assertFalse(Token.objects.filter(key=token.key).exists())
        self.client.credentials()
        login = self.client.post('/api/auth/login/', dict(username='old-session', password='orbit-launch-2026'), format='json')
        self.assertEqual(login.status_code, 200)
        self.assertNotEqual(login.json()['token'], token.key)
        self.client.credentials(HTTP_AUTHORIZATION='Token ' + login.json()['token'])
        self.assertEqual(self.client.get('/api/notifications/').status_code, 200)

    def test_contact_form_is_rate_limited(self):
        data = dict(name='Ada', email='ada@example.org', subject='general', message='Hello')
        codes = [self.client.post('/api/contact/', data, format='json').status_code for _ in range(6)]
        self.assertEqual(codes[:5], [201] * 5)
        self.assertEqual(codes[5], 429)

    def test_job_search_filter_length_is_capped(self):
        self.assertEqual(self.client.get('/api/jobs/', {'search': 'x' * 201}).status_code, 400)
        self.assertEqual(self.client.get('/api/jobs/', {'search': 'python'}).status_code, 200)

    def test_register_and_login_with_email_only(self):
        data = dict(email='Moon.Walker@example.org', password='orbit-launch-2026')
        first = self.client.post('/api/auth/register/', data, format='json')
        self.assertEqual(first.status_code, 201)
        self.assertEqual(first.json()['user']['username'], 'Moon.Walker')
        # same local part, different domain -> unique username
        other = self.client.post('/api/auth/register/', dict(data, email='moon.walker@example.com'), format='json')
        self.assertEqual(other.status_code, 201)
        self.assertNotEqual(other.json()['user']['username'], 'Moon.Walker')
        login = self.client.post('/api/auth/login/', dict(username='moon.walker@example.org', password=data['password']), format='json')
        self.assertEqual(login.status_code, 200)
        bad = self.client.post('/api/auth/login/', dict(username='moon.walker@example.org', password='wrong-pass-123'), format='json')
        self.assertEqual(bad.status_code, 401)

    def test_logout_revokes_token_and_guest_cannot_change_progress(self):
        from rest_framework.authtoken.models import Token
        user = User.objects.create_user('reader')
        token = Token.objects.create(user=user)
        self.client.credentials(HTTP_AUTHORIZATION='Token ' + token.key)
        self.assertEqual(self.client.post('/api/auth/logout/').status_code, 200)
        self.assertEqual(self.client.get('/api/notifications/').status_code, 401)
        self.client.credentials()
        self.assertEqual(self.client.post('/api/tracker/complete/', {}).status_code, 401)


class AccountTests(TestCase):
    def setUp(self):
        self.password = 'Orbit-Path-2041'
        self.user = User.objects.create_user('pilot', 'pilot@example.test', self.password)
        self.c = APIClient()
        self.c.force_authenticate(self.user)

    def test_account_requires_sign_in(self):
        self.assertEqual(APIClient().get('/api/account/').status_code, 401)

    def test_score_history_records_changes_only(self):
        self.c.post('/api/twin/target/', {'targets': {'Python': .6}, 'name': 'Backend', 'objective': 'actions'}, format='json')
        self.c.get('/api/twin/')  # same scores again: no new row
        self.assertEqual(ScoreSnapshot.objects.filter(user=self.user).count(), 1)
        self.c.post('/api/twin/evidence/', {'skill': 'Python', 'kind': 'project', 'value': .9,
                                            'observed_at': dj_timezone.now().date().isoformat()}, format='json')
        data = self.c.get('/api/account/').json()
        self.assertEqual(len(data['history']), 2)
        self.assertEqual(data['previous']['coverage'], 0)
        self.assertGreater(data['current']['coverage'], data['previous']['coverage'])
        self.assertEqual(data['current']['target_name'], 'Backend')

    def test_update_email_and_goal_with_validation(self):
        User.objects.create_user('other', 'taken@example.test', self.password)
        self.assertEqual(self.c.patch('/api/account/', {'email': 'TAKEN@example.test'}, format='json').status_code, 400)
        self.assertEqual(self.c.patch('/api/account/', {'email': 'not-an-email'}, format='json').status_code, 400)
        self.assertEqual(self.c.patch('/api/account/', {'career_goal': 'astronaut'}, format='json').status_code, 400)
        # Changing the email needs the current password; the goal alone does not.
        self.assertEqual(self.c.patch('/api/account/', {'email': 'new@example.test'}, format='json').status_code, 400)
        self.assertEqual(self.c.patch('/api/account/', {'email': 'new@example.test', 'password': 'wrong'}, format='json').status_code, 400)
        self.assertEqual(self.c.patch('/api/account/', {'career_goal': 'design'}, format='json').status_code, 200)
        self.assertEqual(self.c.patch('/api/account/', {'email': 'PILOT@example.test'}, format='json').status_code, 200)  # same email, new case
        r = self.c.patch('/api/account/', {'email': 'new@example.test', 'password': self.password, 'career_goal': 'data'}, format='json')
        self.assertEqual(r.status_code, 200)
        self.assertEqual((r.json()['email'], r.json()['career_goal']), ('new@example.test', 'data'))

    def test_change_password_checks_current_and_rotates_token(self):
        old = Token.objects.create(user=self.user)
        self.assertEqual(self.c.post('/api/account/password/', {'current_password': 'wrong', 'new_password': 'Another-Route-77'}, format='json').status_code, 400)
        self.assertEqual(self.c.post('/api/account/password/', {'current_password': self.password, 'new_password': '123'}, format='json').status_code, 400)
        r = self.c.post('/api/account/password/', {'current_password': self.password, 'new_password': 'Another-Route-77'}, format='json')
        self.assertEqual(r.status_code, 200)
        self.assertFalse(Token.objects.filter(key=old.key).exists())
        self.user.refresh_from_db()
        self.assertTrue(self.user.check_password('Another-Route-77'))

    def test_delete_account_needs_password_and_removes_data(self):
        Evidence.objects.create(user=self.user, skill='Python', kind='project', channel='project', value=.5, observed_at=dj_timezone.now())
        self.assertEqual(self.c.post('/api/account/delete/', {'password': 'wrong'}, format='json').status_code, 400)
        self.assertEqual(self.c.post('/api/account/delete/', {'password': self.password}, format='json').status_code, 200)
        self.assertFalse(User.objects.filter(pk=self.user.pk).exists())
        self.assertFalse(Evidence.objects.filter(skill='Python').exists())


class JobRefreshTests(TestCase):
    def setUp(self):
        from django.core.cache import cache
        cache.clear()
        self.c = APIClient()
        self.real = dict(title='Software Intern', company='Acme', source='indeed', url='https://example.test/job/1')

    @patch('api.views.fetch_jobs')
    def test_fetches_when_empty_and_skips_demo_rows(self, scrape):
        scrape.return_value = [self.real, dict(title='Demo role', company='Demo', source='naukri', url='', is_demo=True)]
        r = self.c.post('/api/jobs/refresh/')
        self.assertEqual(r.status_code, 200)
        self.assertTrue(r.data['fetched'])
        self.assertEqual(r.data['count'], 1)
        self.assertEqual(r.data['jobs'][0]['title'], 'Software Intern')
        from .models import Job
        self.assertFalse(Job.objects.filter(title='Demo role').exists())

    @patch('api.views.fetch_jobs')
    def test_one_fetch_per_lock_window_and_none_when_fresh(self, scrape):
        scrape.return_value = []
        self.c.post('/api/jobs/refresh/')
        self.assertFalse(self.c.post('/api/jobs/refresh/').data['fetched'])  # site-wide lock
        self.assertEqual(scrape.call_count, 1)
        from django.core.cache import cache
        cache.clear()
        from .models import Job
        for i in range(10):
            Job.objects.create(title=f'Fresh {i}', company='Acme', source='indeed', url=f'https://example.test/{i}', is_active=True)
        self.assertFalse(self.c.post('/api/jobs/refresh/').data['fetched'])  # fresh listings already exist
        self.assertEqual(scrape.call_count, 1)


class AdzunaTests(TestCase):
    ROW = {'title': 'Python Intern', 'company': {'display_name': 'Acme'}, 'location': {'display_name': 'Pune, Maharashtra'},
           'redirect_url': 'https://www.adzuna.in/land/ad/1', 'description': 'Python and SQL', 'created': '2026-11-30T10:00:00Z',
           'salary_min': 15000, 'salary_max': 20000, 'salary_is_predicted': '0'}

    def test_no_keys_means_no_request_and_no_listings(self):
        from .scraper import fetch_jobs
        with self.settings(ADZUNA_APP_ID='', ADZUNA_APP_KEY=''), patch('api.scraper.requests.get') as get:
            self.assertEqual(fetch_jobs(), [])
            get.assert_not_called()

    @patch('api.scraper.requests.get')
    def test_maps_results_and_hides_predicted_salaries(self, get):
        from .scraper import fetch_jobs
        predicted = dict(self.ROW, title='Data Intern', redirect_url='https://www.adzuna.in/land/ad/2', salary_is_predicted='1')
        get.return_value.json.return_value = {'results': [self.ROW, predicted, {'title': 'No link'}]}
        with self.settings(ADZUNA_APP_ID='id', ADZUNA_APP_KEY='key', ADZUNA_COUNTRY='in'):
            jobs = fetch_jobs('python intern', 'India')
        url, kwargs = get.call_args[0][0], get.call_args[1]
        self.assertEqual(url, 'https://api.adzuna.com/v1/api/jobs/in/search/1')
        self.assertNotIn('where', kwargs['params'])  # the country is already in the URL
        self.assertEqual(len(jobs), 2)  # the row without a link is skipped
        self.assertEqual(jobs[0]['source'], 'adzuna')
        self.assertEqual(jobs[0]['company'], 'Acme')
        self.assertEqual(jobs[0]['salary'], '₹15,000 - ₹20,000')
        self.assertEqual(jobs[0]['job_type'], 'internship')
        self.assertEqual(jobs[1]['salary'], '')

    @patch('api.scraper.requests.get')
    def test_failures_return_nothing_and_never_log_the_key(self, get):
        import requests as req
        from .scraper import fetch_jobs
        get.side_effect = req.ConnectionError('https://api.adzuna.com/...app_key=secret-key')
        with self.settings(ADZUNA_APP_ID='id', ADZUNA_APP_KEY='secret-key'), self.assertLogs('api.scraper', 'ERROR') as logs:
            self.assertEqual(fetch_jobs(), [])
        self.assertNotIn('secret-key', ' '.join(logs.output))

    def test_adzuna_listings_carry_the_attribution_link(self):
        from .models import Job
        from .serializers import JobSerializer
        job = Job.objects.create(title='T', company='C', source='adzuna', url='https://www.adzuna.in/land/ad/1')
        sample = Job.objects.create(title='S', company='C', source='sample', is_demo=True)
        with self.settings(ADZUNA_COUNTRY='in'):
            self.assertEqual(JobSerializer(job).data['attribution_url'], 'https://www.adzuna.in')
        self.assertEqual(JobSerializer(sample).data['attribution_url'], '')

    def test_manual_fetch_falls_back_to_labelled_samples(self):
        user = User.objects.create_user('fetcher')
        c = APIClient(); c.force_authenticate(user)
        with self.settings(ADZUNA_APP_ID='', ADZUNA_APP_KEY=''):
            r = c.post('/api/jobs/scrape/', {'search_term': 'python', 'location': 'India'}, format='json')
        self.assertEqual(r.status_code, 200)
        self.assertTrue(r.data and all(job['is_demo'] for job in r.data))


class LaunchHardeningTests(TestCase):
    def setUp(self):
        from django.core.cache import cache
        cache.clear()

    def register(self, **fields):
        data = dict(email='crew@example.test', password='Orbit-Path-2041', **fields)
        return APIClient().post('/api/auth/register/', data, format='json')

    def test_signup_rejects_bad_usernames_and_goals(self):
        self.assertEqual(self.register(username='<b>hi</b>').status_code, 400)
        self.assertEqual(self.register(username='someone@example.test').status_code, 400)
        self.assertEqual(self.register(career_goal='astronaut').status_code, 400)
        self.assertEqual(self.register(username='crew.one', career_goal='data').status_code, 201)

    def test_rate_limits_use_the_shared_database_cache(self):
        from django.conf import settings
        self.assertEqual(settings.CACHES['default']['BACKEND'], 'django.core.cache.backends.db.DatabaseCache')
        c = APIClient()
        codes = [c.post('/api/auth/login/', dict(username='nobody@example.test', password='x'), format='json').status_code
                 for _ in range(11)]
        self.assertEqual(codes[-1], 429)

    def test_email_change_attempts_are_rate_limited(self):
        user = User.objects.create_user('lim', 'lim@example.test', 'Orbit-Path-2041')
        c = APIClient(); c.force_authenticate(user)
        codes = [c.patch('/api/account/', {'email': 'x@example.test', 'password': 'wrong'}, format='json').status_code
                 for _ in range(11)]
        self.assertEqual(codes[-1], 429)

    @patch('api.twin_views.requests.get')
    def test_github_rejects_dot_paths(self, get):
        user = User.objects.create_user('gh')
        c = APIClient(); c.force_authenticate(user)
        for repo in ('../..', 'owner/..', 'own_er/repo', 'a/b/c'):
            self.assertEqual(c.post('/api/twin/github/', {'repository': repo}, format='json').status_code, 400)
        get.assert_not_called()
