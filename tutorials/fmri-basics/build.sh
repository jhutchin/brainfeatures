#!/bin/sh
# Test this tutorial and copy its pages into OUT_DIR. Called by the repo's
# build/make_site.py with OUT_DIR = <site>/fmri-basics.
set -eu
here=$(cd "$(dirname "$0")" && pwd)
out=${1:?usage: build.sh OUT_DIR}

node "$here/tests/test_scan.js"
mkdir -p "$out"
cp -R "$here/web/." "$out/"
cp "$here/licenses/ICBM152.txt" "$out/ICBM152-license.txt"
