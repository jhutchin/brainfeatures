#!/bin/sh
# Build and test this tutorial into OUT_DIR. Called by the repo's build/make_site.py
# with OUT_DIR = <site>/brainfeatures. Set ASSETS_FROM to a directory holding the
# release assets to copy them from there instead of downloading.
set -eu
here=$(cd "$(dirname "$0")" && pwd)
out=${1:?usage: build.sh OUT_DIR}

node "$here/tests/test_sim.js"
python3 "$here/build/make_site.py" "$out"
if [ -n "${ASSETS_FROM:-}" ]; then
  python3 "$here/build/fetch_assets.py" "$out" --from "$ASSETS_FROM"
else
  python3 "$here/build/fetch_assets.py" "$out"
fi
python3 "$here/build/film_design.py" "$out"
node "$here/tests/test_film.js" "$out"
python3 "$here/tests/check_credits.py" "$out"
