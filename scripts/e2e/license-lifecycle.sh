#!/bin/sh
# End-to-end subscription → licence lifecycle: the REAL desktop licence code
# (services::license::LicenseState) against a REAL local stackroost-backend.
#
# Prerequisites (local only, never production):
#   - backend running: `npm run dev` + `npm run worker` in $BACKEND_DIR, with
#     `npm run seed:plans` and `npm run dev:paddle -- prices` applied
#   - this Mac's debug build verifies the backend's dev key (fetched below)
#
#   BACKEND_DIR=../stackroost-backend sh scripts/e2e/license-lifecycle.sh
#
# Steps: subscribe Pro → activate → offline restart → upgrade to Max → refresh →
# past-due (grace keeps access) → cancel → refresh locks everything → deactivate.
# Exit 0 only if every assertion holds.
set -eu

API=${API_URL:-http://localhost:4000}
BACKEND_DIR=${BACKEND_DIR:-../stackroost-backend}
MANIFEST=src-tauri/Cargo.toml
EMAIL="e2e+$(date +%s)@stackroost.test"
STATE_DIR=$(mktemp -d)
trap 'rm -rf "$STATE_DIR"' EXIT

fail() { echo "lifecycle: FAIL — $1" >&2; exit 1; }
step() { printf '\n== %s\n' "$1"; }

curl -sf "$API/health/ready" >/dev/null || fail "backend not reachable at $API"

# The debug build must verify tokens with the key this backend signs with.
PUB=$(curl -sf "$API/v1/licenses/keys" | node -e 'let s="";process.stdin.on("data",c=>s+=c).on("end",()=>console.log(JSON.parse(s).keys[0].x))')
export STACKROOST_LICENSE_PUBLIC_KEY="$PUB"
echo "backend signing key: $PUB"

paddle() { (cd "$BACKEND_DIR" && npm run -s dev:paddle -- "$@"); }

# Runs one LicenseState operation in a fresh process; prints its JSON result.
license() {
  LICENSE_DIR="$STATE_DIR" LICENSE_OP="$1" cargo test --quiet --manifest-path "$MANIFEST" \
    license_live_step -- --ignored --nocapture 2>/dev/null \
    | sed -n 's/^LICENSE_RESULT //p'
}

# expect <json> <js-condition over r> <message>
expect() {
  printf '%s\n' "$1"
  printf '%s' "$1" | node -e 'let s="";process.stdin.on("data",c=>s+=c).on("end",()=>{const r=JSON.parse(s);process.exit(eval(process.argv[1])?0:1)})' "$2" \
    || fail "$3"
}

step "build (debug, dev key)"
cargo test --quiet --manifest-path "$MANIFEST" --no-run 2>/dev/null || fail "cargo build failed"

step "subscribe to Pro (signed Paddle webhooks)"
paddle subscribe "$EMAIL" pro month
KEY=$(paddle key "$EMAIL")
[ -n "$KEY" ] || fail "no licence key issued"
echo "licence issued: $(printf '%s' "$KEY" | cut -c1-6)…"

step "a wrong key is rejected"
expect "$(LICENSE_KEY="SR-AAAAA-BBBBB-CCCCC-DDDDD" license activate)" '!r.ok' "a bogus key activated"

step "activate this Mac → Pro modules unlocked"
R=$(LICENSE_KEY="$KEY" license activate)
expect "$R" 'r.ok && r.plan==="pro" && r.allowsHomebrew && !r.allowsKafka' "Pro activation"

step "restart offline → token verified locally, still Pro"
expect "$(license status)" 'r.activated && r.plan==="pro" && r.allowsHomebrew' "offline status after restart"

step "upgrade to Max → refresh → Max modules unlocked"
paddle change "$EMAIL" max month
expect "$(license refresh)" 'r.ok && r.plan==="max" && r.allowsKafka' "upgrade not picked up"

step "payment fails (past_due) → refresh → grace keeps access"
paddle past-due "$EMAIL"
expect "$(license refresh)" 'r.ok && r.plan==="max" && r.allowsKafka' "past_due should stay entitled during grace"

step "cancel → refresh → everything locked"
paddle cancel "$EMAIL"
expect "$(license refresh)" 'r.ok && r.plan===null && !r.allowsHomebrew && !r.allowsKafka' "cancel did not lock"

step "deactivate → seat freed"
expect "$(license deactivate)" 'r.ok && !r.activated' "deactivate"

printf '\nlifecycle: PASS — subscribe → activate → offline → upgrade → past_due → cancel → deactivate\n'
