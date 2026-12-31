#!/usr/bin/env bash
# The check suite. Usage: checks/run.sh [fast|all|live] [--fresh]   (default: all)
#   fast = the checks that need no browser (a few seconds)
#   all  = everything: static, quality, code, needs, mistakes, bug hunts, Chromium + WebKit (iPhone Safari) + Firefox, the real worker,
#          and the proofs (puts every known mistake back and expects it to be refused). Whatever can't be affected by your change is
#          not run again (checks/suite.js remembers); --fresh runs all of it.
#   live = after a deploy: is the new version live, complete and working?
# BROWSERS="chromium" limits the browsers. Exits non-zero if ANY check fails (warnings don't fail). Run from anywhere.
set -u
cd "$(dirname "$0")/.."
export NODE_PATH="${NODE_PATH:-$(npm root -g 2>/dev/null)}"
git config core.hooksPath checks/hooks 2>/dev/null || true   # nothing reaches production except through checks/ship.sh
mode="${1:-all}"; shift || true; rc=0
case "$mode" in
  fast) node checks/suite.js fast "$@" || rc=1 ;;
  all)  node checks/suite.js all "$@" || rc=1 ;;
  live) node checks/check-live.js --wait || rc=1 ;;
  *) echo "usage: checks/run.sh [fast|all|live] [--fresh]"; exit 2 ;;
esac
echo; if [ $rc -eq 0 ]; then echo "ALL CHECKS PASSED ($mode)"; else echo "CHECKS FAILED ($mode) — do not merge"; fi
exit $rc
