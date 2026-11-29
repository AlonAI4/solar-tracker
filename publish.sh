#!/bin/sh
# Copies ONLY the website's files into _site/ and uploads that to Cloudflare Pages.
# Set your site's name once: edit SITE below (letters, numbers and dashes). The first run creates it.
# Notes, scripts and the plain copies in locked/ stay on your computer.
set -e
SITE="my-project-tracker"
cd "$(dirname "$0")"
python3 sync.py
rm -rf _site && mkdir -p _site/chat-maps
cp -R index.html chat.html robots.txt projects maps assets _site/
# The group chat board only, with email addresses hidden.
sed -E 's/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/[email]/g' chat-maps/GROUP-CHAT.md > _site/chat-maps/GROUP-CHAT.md
# Security headers: hidden from search engines, HTTPS only, a script and content allowlist, no framing.
cat > _site/_headers <<'HDR'
/*
  X-Robots-Tag: noindex, nofollow, noarchive
  Referrer-Policy: no-referrer
  Strict-Transport-Security: max-age=31536000; includeSubDomains
  Content-Security-Policy: default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self' data:; connect-src 'self'; frame-ancestors 'none'; base-uri 'self'; form-action 'none'; object-src 'none'
  X-Frame-Options: DENY
  X-Content-Type-Options: nosniff
  Permissions-Policy: camera=(), microphone=(), geolocation=()
HDR
npx wrangler pages project create "$SITE" --production-branch main 2>/dev/null || true
npx wrangler pages deploy _site --project-name "$SITE" --branch main --commit-dirty=true
