#!/bin/sh
# Verify a macOS release is shippable: Developer ID signed, hardened runtime,
# notarized + stapled, and accepted by Gatekeeper. Fails (non-zero) on the
# first problem so CI never publishes an artifact users' Macs would block.
#
#   sh scripts/release/verify-macos.sh path/to/Stackroost.app [path/to/Stackroost.dmg]
#
# Exit codes: 0 shippable · 1 a check failed · 2 bad usage / missing tool.
set -eu

APP=${1:-}
DMG=${2:-}
[ -n "$APP" ] && [ -d "$APP" ] || { echo "usage: $0 path/to/App.app [path/to/App.dmg]" >&2; exit 2; }
for tool in codesign spctl xcrun; do
  command -v "$tool" >/dev/null 2>&1 || { echo "verify: missing $tool (Xcode Command Line Tools)" >&2; exit 2; }
done

fail() { echo "verify: FAIL — $1" >&2; exit 1; }
ok() { echo "verify: ok — $1"; }

# 1. Signature is intact for every nested binary and resource.
codesign --verify --deep --strict --verbose=2 "$APP" >/dev/null 2>&1 \
  || fail "codesign --verify --deep --strict rejected $APP (unsigned, ad-hoc or modified after signing)"
ok "signature valid (deep, strict)"

INFO=$(codesign --display --verbose=4 "$APP" 2>&1)

# 2. Signed by a Developer ID Application certificate (not ad-hoc / Apple Development).
echo "$INFO" | grep -q '^Authority=Developer ID Application:' \
  || fail "not signed with a Developer ID Application certificate"
ok "$(echo "$INFO" | grep -m1 '^Authority=Developer ID Application:')"

# 3. Hardened runtime is on (required for notarization).
echo "$INFO" | grep -Eq 'flags=0x[0-9a-f]*\(.*runtime.*\)' \
  || fail "hardened runtime flag missing"
ok "hardened runtime enabled"

# 4. A secure timestamp is present (signature stays valid after the cert expires).
echo "$INFO" | grep -q '^Timestamp=' || fail "no secure timestamp in the signature"
ok "secure timestamp present"

# 5. Notarization ticket is stapled (works offline, first launch included).
xcrun stapler validate "$APP" >/dev/null 2>&1 || fail "no stapled notarization ticket on $APP"
ok "notarization ticket stapled to the app"

# 6. Gatekeeper accepts it as a notarized Developer ID app.
GK=$(spctl --assess --type execute --verbose=4 "$APP" 2>&1 || true)
echo "$GK" | grep -q 'accepted' || fail "Gatekeeper rejected the app: $GK"
echo "$GK" | grep -q 'source=Notarized Developer ID' \
  || fail "Gatekeeper accepted it, but not as 'Notarized Developer ID': $GK"
ok "Gatekeeper: accepted (Notarized Developer ID)"

# 7. The disk image, when given: signed, notarized, stapled, Gatekeeper-accepted.
if [ -n "$DMG" ]; then
  [ -f "$DMG" ] || fail "dmg not found: $DMG"
  codesign --verify --verbose=2 "$DMG" >/dev/null 2>&1 || fail "dmg signature invalid: $DMG"
  xcrun stapler validate "$DMG" >/dev/null 2>&1 || fail "no stapled notarization ticket on $DMG"
  GKD=$(spctl --assess --type open --context context:primary-signature --verbose=4 "$DMG" 2>&1 || true)
  echo "$GKD" | grep -q 'accepted' || fail "Gatekeeper rejected the dmg: $GKD"
  ok "dmg signed, stapled and accepted"
fi

echo "verify: PASS — $APP is shippable"
