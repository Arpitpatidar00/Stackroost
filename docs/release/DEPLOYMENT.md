# Environments and automated delivery (app + website + backend)

All three repos use the same two long-lived branches:

| Branch    | Backend                                                                  | Website                                                                  | Desktop app                                                         |
| --------- | ------------------------------------------------------------------------ | ------------------------------------------------------------------------ | ------------------------------------------------------------------- |
| `staging` | deploys `stackroost-api-staging.arpitpatidarappi01.workers.dev`          | deploys `stackroost-web-staging.arpitpatidarappi01.workers.dev`          | QA `.dmg` (debug, staging endpoints) as a run artifact              |
| `main`    | deploys `stackroost-api.arpitpatidarappi01.workers.dev` (after approval) | deploys `stackroost-web.arpitpatidarappi01.workers.dev` (after approval) | if the version is new: tag `v<version>` + signed, notarized release |

Flow: feature branch → PR into `staging` (CI must pass) → merge → staging deploys → test →
PR `staging` → `main` → merge → production deploys / app release.

## Desktop app workflows (`.github/workflows/`)

| Workflow           | Trigger                                                        | Does                                                                                                                                         |
| ------------------ | -------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| `ci.yml`           | PRs; pushes to `main`, `staging`, `fix/**`, `feat/**`; nightly | lint, format, typecheck, vitest, build, clippy, cargo test, release check, sharded WebKit E2E                                                |
| `auto-release.yml` | CI succeeded on a push to `main`                               | If `package.json`'s version has no tag: checks the three manifests agree, tags that commit `v<version>`, dispatches `release.yml` on the tag |
| `release.yml`      | the dispatch above, a manual `v*` tag push, or a manual run    | Signs, notarizes, verifies, uploads `.dmg` + `latest.json` to a GitHub release (refuses to publish unsigned)                                 |
| `staging-app.yml`  | push to `staging`                                              | Debug build against the staging API/website, uploaded as an artifact for 14 days                                                             |

**Cutting a release** = `npm run version:set -- x.y.z` → `npm run changelog` → PR → merge to `main`.
Nothing else: CI → tag → release runs by itself. Pushes without a version bump release nothing.

The release is a **draft** by default, so you can install it on a Mac and then press Publish.
Publishing is what reaches every user's updater (`releases/latest/download/latest.json`). To publish
automatically, set the repo variable `RELEASE_AUTO_PUBLISH=true`.

**Staging QA builds** are debug builds. They run unlocked until a licence is activated, accept
licences signed by the staging backend (repo variable `STAGING_LICENSE_PUBLIC_KEY` = the raw
base64url line printed by stackroost-backend's `npm run keys:generate`), and declare
`stackroost-api-staging.arpitpatidarappi01.workers.dev` in Settings → Privacy. Release builds never reach the staging host
(`core::net`, test `staging_api_only_in_debug_builds`). They're unsigned, so right-click → Open the
first time.

App secrets for signing and notarization: `docs/release/SIGNING.md`.

## Backend and website

- Backend: stackroost-backend `docs/DEPLOYMENT.md` (Cloudflare Containers + Neon; secrets per
  environment; rollback).
- Website: stackroost-web `DEPLOYMENT.md` (static export on Cloudflare).

## Setup checklist (once)

- [ ] Collaborator access: `arpitTI-Fameo` invited with **Write** to `Stackroost`, `Stackroost-Web`,
      `stackroost-backend` (or push from the owner account).
- [ ] Push the `staging` branch in each repo (created locally from the release-prep commit).
- [ ] Branch protection on `main` and `staging` in each repo: PR required, CI status check required.
- [ ] Cloudflare: Workers Paid plan; API token; `CLOUDFLARE_API_TOKEN` + `CLOUDFLARE_ACCOUNT_ID`
      in the backend and website repos.
- [ ] Neon project with `main` and `staging` branches.
- [ ] GitHub environments `staging` + `production` (production: required reviewers, branch `main`)
      in the backend and website repos, with the secrets in stackroost-backend `docs/DEPLOYMENT.md`.
- [ ] Google OAuth redirect URIs for both API hosts; Paddle sandbox (staging) and live (production)
      webhook destinations.
- [ ] Separate licence keypairs for staging and production. The production public key goes in
      `RELEASE_PUBLIC_KEY`; the staging raw key goes in the app repo variable `STAGING_LICENSE_PUBLIC_KEY`.
- [ ] App signing secrets (`docs/release/SIGNING.md`) for `release.yml`.
- [ ] First run: push `staging` (backend, then website). Then on staging: sign in, sandbox checkout,
      confirm the Paddle webhook is accepted (this proves the client-IP forwarding), licence email
      arrives, staging app build activates, admin console works. Then merge to `main`.
