from django.core.management import call_command
from django.db import migrations


def create_cache_table(apps, schema_editor):
    # Creates the table for the database cache in settings.CACHES. Safe to run more than once.
    call_command('createcachetable', database=schema_editor.connection.alias, verbosity=0)


class Migration(migrations.Migration):
    dependencies = [('api', '0003_score_snapshot')]
    operations = [migrations.RunPython(create_cache_table, migrations.RunPython.noop)]
