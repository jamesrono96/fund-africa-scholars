# Release gate — owner review required

This checklist separates completed development work from provider setup, legal review and production approval. A checked code task does not mean a live provider, legal review or production deployment has been completed.

## Completed development foundations

- [x] Public landing page, scholarship directory, free individual listings of published, verified opportunities (public-safe fields only) and accessible comparison of up to three opportunities
- [x] Free visitors and free students receive individual published, verified listings with public-safe fields only (title, destination, study levels, subjects, funding category, eligibility summary, deadline, availability); provider names, full funding details, source information and official application links are selected from the database and returned only for active Premium members
- [x] Student registration/login foundation, profile, saved opportunities and application tracker
- [x] Admin scholarship management, evidence-based verification gate, read-only user directory and audit viewer
- [x] Official-source discovery queue with human approval; no automatic verification or publishing
- [x] Development Worker and D1 schema/migrations through 0008
- [x] JavaScript, API-security, dependency, Playwright browser and SQLite migration checks in GitHub Actions
- [x] CodeQL analysis passed on the latest merged application changes
- [x] Custom website/API domain configuration and exact-origin CORS allowlist
- [x] Development API Worker deployment to the configured D1 target verified by GitHub Actions
- [x] Development website/API smoke check passed: website response, API health, CORS and public scholarship endpoint
- [x] Live development authentication smoke test passed: registration, session, current-user, login and logout
- [x] Canonical URLs, social metadata, robots.txt and sitemap updated for fundafricascholars.com
- [x] Owner confirmed the admin dashboard works (29 November 2026)
- [x] Mobile homepage, directory and scholarship pages expose a Register / sign in route; registration tab opens directly from the CTA
- [x] Responsive browser checks cover all ten pages at six viewport widths (360, 390, 430, 768, 1024 and 1440 pixels)

Latest verified application commit: c096ff4e619370a272be9a7d5d4f7a57ca4bcec1. The development Worker deployment and live smoke checks were completed successfully on the preceding backend commit 2349ba1028fb4db3a726f6036fe74e52011d20ef. The later application commit passed validation, CodeQL and Pages preview. These are development checks, not production approval.

## Requirements before a supervised, no-payment student pilot

- [x] Define a supervised pilot protocol using the development environment only and prohibiting payment collection
- [x] Define a small pilot using aliases/test-only emails and prohibit sensitive student data
- [x] Identify James Rono as the Fund Africa Scholars pilot operator
- [x] Record pilot privacy contact: fundafricanscholars@gmail.com
- [x] Set pilot account/test-data retention to 14 days after pilot end
- [ ] Complete and publish the pilot privacy notice after owner review; obtain qualified legal/privacy review where required
- [ ] Obtain voluntary participant consent and parent/guardian permission where required for minors
- [ ] Reconfirm the development API and database targets immediately before inviting participants
- [ ] Clearly label the site as a development pilot and explain that email verification/password recovery are not live until provider setup, migration 0009 and end-to-end tests are complete
- [ ] Confirm premium features remain locked; do not create fake payment records or paid memberships

## Requirements before general real-student use

- [x] Implement email verification and password recovery endpoints/pages with hashed, expiring, single-use tokens and password-reset session revocation
- [x] Deploy the custom API hostname and pass development health/CORS/public endpoint checks
- [x] Choose and verify the Resend sender domain; configure SPF, DKIM and DMARC
- [x] Add RESEND_API_KEY as a restricted Cloudflare Worker secret and set EMAIL_FROM and APP_BASE_URL
- [x] Apply development migration 0009_auth_tokens.sql to the exact development D1 database
- [x] Owner manually confirmed live verification email delivery/link and password-reset flow working for test student and admin accounts
- [ ] Independently verify token expiry, single-use enforcement, rate limits and password-reset session revocation
- [ ] Test session persistence and CORS from the website origin in Chrome, Firefox, Safari and mobile browsers
- [ ] Complete independent security review of private endpoints, origin/CSRF controls, cookies and dependency findings
- [ ] Complete manual accessibility, keyboard/screen-reader and real-device/mobile review
- [ ] Complete jurisdiction-specific legal/privacy review and publish privacy notice, terms and data-retention policy
- [ ] Configure automated database backups, retention, monitoring and incident contacts; rehearse a restore using the operations runbook
- [ ] Owner approves the official scholarship source list, review cadence and human reviewers
- [ ] Populate the directory only with genuine opportunities checked against official sources
- [ ] Test student and administrator workflows with synthetic accounts/records, including read-only admin tables and deadline watch
- [ ] Complete supervised pilot feedback review and delete pilot accounts/data within the published retention period

## Approved membership policy

- [x] USD $3 monthly / USD $20 annual pricing is approved (2 December 2026); a lifetime plan is not offered
- [x] Free students can browse publicly available opportunities; full scholarship details and official application links are Premium-only
- [x] All five premium features are included together for active paid members: saved scholarships, application tracker, deadline watch/reminders, private application notes and enhanced personalised recommendations
- [x] Server-side premium entitlement checks require an unexpired monthly (USD $3) or annual (USD $20) membership backed by a succeeded, verified payment; previously granted lifetime memberships are preserved, not converted
- [x] Student dashboard and membership-status API show the current plan and expiry date
- [ ] Payment provider, verified grant flow and renewal recording approved by the owner (not started; payments disabled)
- [x] Membership-status API and free-versus-member dashboard messaging implemented
- [x] Regression tests cover unpaid premium reads and mutations, plan prices, expiry and preserved legacy memberships against real SQL (`tests/membership.test.js`)
- [ ] Complete live development Worker/D1 premium-gating tests for unpaid and synthetic entitled accounts
- [ ] Publish membership, support and no-voluntary-refund terms after legal review

## Decisions required before payments (payments are currently OFF)

- [ ] Owner gives separate explicit approval to begin payment integration
- [ ] Select a provider supporting intended customer countries and payment methods
- [ ] Confirm currency display, settlement currency, disputes and customer-support process
- [x] Record no-voluntary-refund owner policy, subject to non-waivable legal rights and provider remedies
- [ ] Implement provider-side payment verification, signed webhooks, idempotency and audit logging
- [ ] Test successful, failed, pending, duplicate, refunded and disputed scenarios in provider test mode
- [ ] Owner explicitly approves live payment activation after test-mode acceptance

## Production release gate

- [ ] Owner explicitly approves production deployment
- [ ] Production database, Worker and secrets are separate from development
- [ ] Production migrations and rollback plan are reviewed
- [ ] Production smoke tests pass on the custom domain
- [ ] Payment integration passes provider test mode before any live transaction
- [ ] Final owner acceptance test is completed

See [SUPERVISED_STUDENT_PILOT.md](SUPERVISED_STUDENT_PILOT.md) for the permitted no-payment pilot boundaries.

## Current restrictions

Payments are not integrated or activated. The premium API gate is implemented, but no user can obtain a paid membership through the website yet. Do not add a payment provider, checkout, live payment credentials or payment webhook/membership activation workflow until the owner separately approves that work. Production hosting and production data collection are not enabled. The GitHub Pages preview and development Worker are approved only for a limited supervised pilot using aliases/test-only accounts after privacy and consent checks. They are not approved for general collection of real student personal information. Automated scholarship discovery produces review candidates only and never verifies or publishes an opportunity by itself.
