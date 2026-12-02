#!/usr/bin/env bash
# Render build: install the backend, build the website pages, collect admin static files.
set -o errexit
pip install -r backend/requirements.txt
(cd frontend && npm ci && npm run build)
python backend/manage.py collectstatic --no-input
