#!/usr/bin/env bash
# Vercel build: publish docs/ as the site, and on production deploys with ANTHROPIC_API_KEY
# set (as an encrypted Vercel environment variable), run the real agent team and publish
# that run instead. The key is only read from the environment by the Anthropic SDK; nothing
# here prints it or writes it into the site. Any failure falls back to the pre-built sample.
set -u
rm -rf site && mkdir -p site && cp -r docs/. site/ && mkdir -p site/data && cp data/*.csv data/inbox.json site/data/

msg="${VERCEL_GIT_COMMIT_MESSAGE:-}"
if [ -z "${ANTHROPIC_API_KEY:-}" ]; then
  echo "No ANTHROPIC_API_KEY: serving the pre-built sample."; exit 0
fi
if [ "${VERCEL_ENV:-}" != "production" ]; then
  echo "Not a production deploy: serving the pre-built sample."; exit 0
fi
case "$msg" in *"[skip live]"*) echo "Commit says [skip live]: serving the pre-built sample."; exit 0;; esac

echo "Running the CloseDesk team live (model: ${CLOSEDESK_MODEL:-claude-sonnet-4-6})…"
if npx tsx src/main.ts --quiet --out site/live --max-calls 400 --timeout 1500; then
  cp site/live/close-report.html site/index.html
  cp site/live/eval.json site/eval.json
  cp site/live/close-manifest.json site/close-manifest.json
  cp site/live/demo.html site/demo.html
  rm -f site/live/close-report.fragment.html
  echo "Live run published."
  cat site/eval.json
else
  echo "Live run failed: serving the pre-built sample."
  rm -rf site/live
fi
exit 0
