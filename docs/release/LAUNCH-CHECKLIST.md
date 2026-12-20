# Launch checklist: app + website + backend

Stackroost ships as three repos that share one contract:

| Repo                     | Role                                                                                                            |
| ------------------------ | --------------------------------------------------------------------------------------------------------------- |
| `Stackroost` (this repo) | macOS app. Verifies the licence token offline, gates modules/features, blocks itself below the minimum version. |
| `stackroost-backend`     | Accounts, Paddle billing, licences, version policy, admin API (`/v1/admin`). The only source of truth.          |
| `stackroost-web`         | Marketing, pricing, checkout, account page, **admin console (`/admin`)**.                                       |

**The contract.** Module and feature ids live in `stackroost-backend/src/domain/catalog/modules.ts`.
They must match `src/shared/modules/modules.config.ts` (`MODULE_IDS`) and the feature gates in
`src-tauri/src/core/capabilities.rs` (`maclean.deep_scan`, `maclean.clean`, `remote.terminal`).
The admin console reads them from `GET /v1/admin/catalogue`, so it never keeps its own copy.
Adding a module = add it to the app **and** the backend list in the same release.

## 1. How the subscription flow works (verified 2026-12-11)

1. A user signs in on the website (Google or an emailed link). Nothing is unlocked: there is no free tier.
2. Pricing shows the active plans and prices that admins created.
3. Checkout: the backend creates the Paddle transaction and signs the account link. The webhook
   mirrors the subscription, and the licence key is emailed (outbox → Resend).
4. App activation (`/v1/licenses/activate`) returns an Ed25519 token listing the plan's `modules` and
   `features`. Rust `module_gate` rejects any other command, and background jobs are restricted too.
5. The app refreshes the token every 6 h. Upgrades apply immediately (prorated). Downgrades apply at
   renewal, and the old plan stays unlocked until the paid period ends. Cancel, past-due grace,
   revoke and device limits all flow through the same refresh.
6. Forced update: an admin raises the minimum version. The app checks the policy at launch and every
   6 h, caches it (it stays blocked offline) and shows only the update screen. The licence API answers
   `426 UPDATE_REQUIRED` to older builds, so a patched client can't renew either.

Tests that cover it: backend `npm run check` (205), app vitest (749) + cargo test (591) +
`e2e/specs/license/force-update.spec.ts`, web Playwright (70, including 22 admin tests).

## 2. Admin console: what an admin can do (`https://stackroost.dpdns.org/admin`)

| Section       | Actions                                                                                                                                                      | Backend                        |
| ------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------ |
| Overview      | Accounts, paying subscriptions, MRR per currency, subscribers per plan × status                                                                              | `GET stats`                    |
| Plans         | Create/edit plan (name, rank, description, **modules + features from the catalogue**, on sale); add a price (created in Paddle); activate/deactivate a price | `plans`, `prices`, `catalogue` |
| Coupons       | Create (percent / fixed, renewals, usage limit, expiry, plans); activate/deactivate                                                                          | `coupons`                      |
| Subscriptions | Search/filter; pause or cancel (now / end of period); resume                                                                                                 | `subscriptions`                |
| Accounts      | Search; detail (plan, subscription, licence, Macs); make/remove admin; revoke/restore licence; sign out everywhere                                           | `accounts`                     |
| App updates   | Set minimum / latest version + message (type-to-confirm when raising the minimum)                                                                            | `app-versions/macos`           |
| Audit log     | Every admin action, filter by target / mine                                                                                                                  | `audit-log`                    |

Access: admin role from the database, plus a sign-in younger than 12 h. Non-admins see "Admins only",
and an older sign-in is asked to sign in again. The first admin is whoever signs in with an address
in `ADMIN_EMAILS`; promote others from **Accounts**.

**Not in the console (yet):** editing a coupon after creation (create a new one), a per-account Mac
limit (global `LICENSE_MAX_DEVICES`), removing one Mac for a user (the user does it on /account),
refunds (Paddle dashboard).

## 3. Before launch (blockers)

### Commit and ship the work in progress

- [ ] All three repos have uncommitted work (app: force update, storage, e2e; backend: avatar
      migration `20261211000000_account_avatar`, admin catalogue; web: admin console, legal pages).
      Commit each on a branch, run its checks, merge.

### Keys and secrets

- [ ] **Licence signing key.** The local `stackroost-backend/.env` currently holds the same Ed25519
      keypair that release builds trust (`RELEASE_PUBLIC_KEY` in `src-tauri/src/services/license/mod.rs`).
      Either move that private key to the production secret manager and give local dev its own keypair
      (debug builds accept `STACKROOST_LICENSE_PUBLIC_KEY`), or generate a fresh production pair
      (`npm run keys:generate`) and update `RELEASE_PUBLIC_KEY` before building the release.
      Either way, the production private key must exist only in the secret manager.
- [ ] Updater key: the minisign private key + password are CI secrets only (`docs/release/SIGNING.md`).
- [ ] Production secrets in a secret manager: `SESSION_SECRET`, `GOOGLE_CLIENT_SECRET`, `PADDLE_API_KEY`,
      `PADDLE_WEBHOOK_SECRET`, `RESEND_API_KEY`, `LICENSE_SIGNING_PRIVATE_KEY`.

Hosting and delivery are automated: push `staging` / `main` deploys each repo. One-time
setup (Cloudflare, Neon, GitHub environments, branches): [DEPLOYMENT.md](DEPLOYMENT.md).

### Backend (`stackroost.dpdns.org/api`)

- [ ] `NODE_ENV=production`, `API_URL=https://stackroost.dpdns.org/api`, `WEBSITE_URL=https://stackroost.dpdns.org`,
      `TRUST_PROXY_HOPS`, `ADMIN_EMAILS=<founder email>`.
- [ ] `npx prisma migrate deploy` on the production DB (includes the avatar migration).
- [ ] API **and** worker running (`dist/server.js`, `dist/worker.js`). Without the worker no licence
      email is sent and scheduled downgrades never apply.
- [ ] Google OAuth redirect `https://stackroost.dpdns.org/api/v1/auth/google/callback`; consent screen published.
- [ ] Paddle live: webhook → `/v1/webhooks/paddle` (`subscription.*`, `customer.created`,
      `customer.updated`); live client token + API key; website domain approved.
- [ ] Resend: sending domain verified (SPF/DKIM/DMARC).
- [ ] Remaining items in `stackroost-backend/docs/SECURITY.md` → Production checklist (backups, alerts).

### Catalogue (in the admin console, after the backend is live)

- [ ] Sign in as the `ADMIN_EMAILS` account → `/admin`.
- [ ] Plans: create **Pro** and **Max** (or `npm run seed:plans`), tick their modules/features, then
      add a monthly and a yearly price to each (this creates them in Paddle). A plan without a price
      isn't shown on the pricing page.
- [ ] Optional launch coupon.
- [ ] App updates: set `minimumVersion` = the first public version (e.g. `0.2.0`) and
      `latestVersion` = the same.

### Website (`stackroost.dpdns.org`)

- [ ] `NEXT_PUBLIC_API_URL=https://stackroost.dpdns.org/api`, `NEXT_PUBLIC_DOWNLOAD_URL`,
      `NEXT_PUBLIC_APP_VERSION` (= app version), company/support values.
- [ ] `npm run typecheck && npm run build && npm run test:e2e` green; deploy.

### App release

- [ ] `npm run version:set -- x.y.z` (keeps `package.json`, `Cargo.toml`, `tauri.conf.json` in step).
- [ ] Every gate in `docs/testing/e2e/RELEASE-CHECKLIST.md` (lint, typecheck, vitest, E2E, clippy,
      cargo test, packaged smoke, real-app suite).
- [ ] Tag → CI signs, notarizes, publishes the `.dmg` + `latest.json` (`verify-macos.sh` PASS).
- [ ] On a clean Mac: install → activate with a real (sandbox, then live) purchase → modules match the
      plan → upgrade on the website → "Check my plan" in Settings unlocks → cancel → locks after the period.

## 4. Runbook: forcing an update

1. Publish the new version first (tag → signed `latest.json` on GitHub). Check from an old install:
   Settings → Check for updates finds it.
2. `/admin#updates`: set **Latest** to the new version (users see it on the update screen).
3. Only if old builds must stop (security fix, licence format change): raise **Minimum**. Running
   apps block within ~6 h (at once on next launch), and the licence API refuses older builds right away.
4. Never raise the minimum above a version that isn't downloadable yet: affected users would be
   locked out with nothing to install.

## 5. Runbook: changing what a plan unlocks

`/admin#plans` → Edit → tick modules/features → Save. Subscribers get the new set at their next
token refresh (≤ 6 h, or Settings → Licence → Check my plan). Removing a module from a plan locks it for existing
subscribers too, so announce it first. Prices can't be edited: add a new price and deactivate the
old one (existing subscribers keep theirs).
