#!/bin/sh
# The build on Vercel. A migration can change until its merge, so a preview runs only what master has.
set -e
: "${VERCEL_ENV:?}"

as_in_master() {
  git fetch -q --depth=1 https://github.com/nixrajput/portfolio-nextjs.git master &&
    git diff --quiet FETCH_HEAD HEAD -- drizzle
}

if [ "$VERCEL_ENV" = production ] || { [ "$VERCEL_ENV" = preview ] && as_in_master; }; then
  drizzle-kit migrate
fi
next build --webpack
