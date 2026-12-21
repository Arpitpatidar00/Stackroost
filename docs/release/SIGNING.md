# macOS signing, notarization and updates

Stackroost ships outside the Mac App Store. For macOS to open it without warnings, and for in-app
updates to work, every public release must be:

1. **signed** with a _Developer ID Application_ certificate, with hardened runtime and a secure timestamp;
2. **notarized** by Apple, with the ticket **stapled** to the `.app` and the `.dmg`;
3. accompanied by **updater artifacts** (`.tar.gz` + `.sig`), signed with the Tauri updater key whose
   public half is in `src-tauri/tauri.conf.json`.

`.github/workflows/release.yml` enforces all three on every `v*` tag. A tag build **fails** if any
secret is missing, and every artifact must pass `scripts/release/verify-macos.sh` before the draft
release is created.

## One-time setup

### 1. Apple Developer Program

Enroll at <https://developer.apple.com/programs/> (paid, yearly). Note the 10-character **Team ID**
(Membership details).

### 2. Developer ID Application certificate

1. On a Mac: Keychain Access › Certificate Assistant › _Request a Certificate From a Certificate
   Authority…_ › save the CSR to disk.
2. developer.apple.com › Certificates › **+** › **Developer ID Application** › upload the CSR ›
   download the `.cer` and double-click it to install.
3. Check it: `security find-identity -v -p codesigning` should list
   `Developer ID Application: <Name> (<TEAMID>)`. That exact string is `APPLE_SIGNING_IDENTITY`.
4. Export it with its private key: Keychain Access › My Certificates › right-click › Export ›
   `.p12`, with a strong password. Then `base64 -i cert.p12 | pbcopy` and paste it as `APPLE_CERTIFICATE`.

### 3. Notarization credentials (choose one)

- **App Store Connect API key (preferred for CI):** appstoreconnect.apple.com › Users and Access ›
  Integrations › App Store Connect API › generate a key with the _Developer_ role. Download
  `AuthKey_<KEYID>.p8` (you can download it **once**). Set `APPLE_API_KEY` = key id,
  `APPLE_API_ISSUER` = issuer id, and `APPLE_API_KEY_P8` = the file's full contents.
- **Apple ID:** appleid.apple.com › Sign-In and Security › App-Specific Passwords. Set `APPLE_ID`,
  `APPLE_PASSWORD` (the app-specific password, never your real one) and `APPLE_TEAM_ID`.

### 4. Updater key pair

`tauri.conf.json` already contains an updater **public** key, and its private half must exist for
updates to work. It is **not** in `~/.tauri/` on the release machine checked on 2026-11-29.

- **If you have it** (password manager, another machine): store its contents as
  `TAURI_SIGNING_PRIVATE_KEY` (and its password, if any, as `TAURI_SIGNING_PRIVATE_KEY_PASSWORD`).
- **If it is lost:** do this **before** the first public release, since afterwards a new key strands every
  installed copy.
  ```bash
  npx tauri signer generate -w ~/.tauri/stackroost-updater.key
  ```
  Put the printed public key into `plugins.updater.pubkey` in `src-tauri/tauri.conf.json`, store the
  private key as the secret, and back it up somewhere safe. Losing it means no more updates.

### 5. GitHub secrets

Repository › Settings › Secrets and variables › Actions › _New repository secret_:

| Secret                                                  | Value                                         |
| ------------------------------------------------------- | --------------------------------------------- |
| `APPLE_CERTIFICATE`                                     | base64 of the `.p12`                          |
| `APPLE_CERTIFICATE_PASSWORD`                            | the `.p12` export password                    |
| `APPLE_SIGNING_IDENTITY`                                | `Developer ID Application: <Name> (<TEAMID>)` |
| `APPLE_API_KEY`, `APPLE_API_ISSUER`, `APPLE_API_KEY_P8` | API-key notarization, **or**…                 |
| `APPLE_ID`, `APPLE_PASSWORD`, `APPLE_TEAM_ID`           | …Apple ID notarization                        |
| `TAURI_SIGNING_PRIVATE_KEY`                             | updater private key contents                  |
| `TAURI_SIGNING_PRIVATE_KEY_PASSWORD`                    | its password (empty if none)                  |

Never commit any of these. `.p12`, `.p8` and `*.key` must not enter the repository.

## Releasing

1. **Dry run first:** Actions › _Build & Release_ › _Run workflow_ (manual). With all secrets set it
   builds, signs, notarizes, runs `verify-macos.sh` and `app-smoke.sh`, and uploads the `.dmg` as
   an artifact. Download it on a **second Mac**, open it, and confirm there is no Gatekeeper warning.
2. Bump the version: `npm run version:set -- x.y.z`, `npm run changelog`, commit.
3. Tag and push: `git tag vx.y.z && git push origin vx.y.z`. The workflow creates a **draft**
   release with the `.dmg`, the updater bundle and `latest.json`.
4. Publish the draft. In-app updates read
   `releases/latest/download/latest.json`, so they only see it once it is published.
5. From an older installed version: Settings › Check for updates → it must find and install the
   new version.

## Verifying a build yourself

```bash
sh scripts/release/verify-macos.sh path/to/Stackroost.app path/to/Stackroost.dmg
```

This checks a strict deep signature, a Developer ID authority, hardened runtime, a secure timestamp,
stapled notarization tickets, and that Gatekeeper reports "accepted, source=Notarized Developer ID".
It passes on a real notarized Developer ID app (verified against Visual Studio Code) and fails on an
unsigned build.

## Builds without a Developer ID ("Stackroost is damaged")

`bundle.macOS.signingIdentity` is `"-"`, so a build with no certificate is still signed **ad hoc**
over the whole bundle. `APPLE_SIGNING_IDENTITY` overrides it whenever a certificate is configured.
Without it, Tauri leaves only the linker's signature on the executable: no sealed resources and an
unbound `Info.plist`. `codesign --verify` then fails ("code has no resources but signature indicates
they must be present"), and a downloaded (quarantined) copy is reported as **damaged** with no way to
open it. v0.2.0 shipped like that.

An ad-hoc build is still not notarized. On first launch macOS says it can't verify the developer.
The user opens **System Settings → Privacy & Security** and clicks **Open Anyway** (on macOS 14 and
earlier, Control-click the app and choose **Open**). If they prefer the terminal, after copying the
app to Applications they can run `xattr -dr com.apple.quarantine /Applications/Stackroost.app`.
Only Developer ID signing plus notarization removes the prompt entirely.

## Entitlements

None are needed. Stackroost is not sandboxed. Its privileged steps (`kill`, `/etc/hosts`, cache
deletes) use `osascript … with administrator privileges` in Apple's own `osascript` process, so the app
sends no Apple Events to other apps. Keychain access via `security-framework` works under hardened
runtime. If a future feature needs JIT, camera, microphone or Apple Events to other apps, add
`src-tauri/Entitlements.plist` and set `bundle.macOS.entitlements`.

## Known consequences of signing

- **Keychain prompts after the first signed release.** Keychain items created by unsigned or ad-hoc
  builds are tied to that code signature. Users upgrading from an unsigned beta are asked once to
  allow access, or must re-enter saved database passwords. Mention this in the release notes.
- **Apple Silicon only.** CI runs on `macos-latest` (arm64), so the build is `aarch64` and won't run on
  Intel Macs. To support them, build `--target universal-apple-darwin`; the bundle paths then move
  under `target/universal-apple-darwin/`.
- **Keep the bundle identifier.** `com.vss.stackroost` must stay the same: changing it breaks updates,
  keychain access and saved settings.
