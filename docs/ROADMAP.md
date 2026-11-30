# Fund Africa Scholars — Build Roadmap

The repository remains the development workspace. The development Worker and D1 database are deployed; production deployment remains disabled pending owner approval.

## Phase 1 — Product foundation

- [x] Create repository and initial landing page
- [x] Define initial data model and API foundation
- [x] Add student account page and frontend sign-in/registration interactions
- [ ] Establish reusable frontend component structure and design system
- [x] Add automated mobile-width overflow checks and basic account/directory form accessibility assertions
- [ ] Complete manual keyboard, screen-reader and real-device accessibility review

## Phase 2 — Scholarship directory

- [x] Public scholarship directory and scholarship detail page
- [x] Search by keyword, destination, study level, funding, eligibility and deadline
- [x] Loading, empty and error states plus offset pagination
- [x] Side-by-side comparison of up to three verified opportunities; selections are session-only
- [x] Official source links, source-checked date and verification status
- [x] Admin review and publication status foundations

**Acceptance:** visitors can find verified published opportunities, understand eligibility/deadlines and open official provider sources.

## Phase 3 — Student accounts

- [x] Registration/login API, password hashing, HTTP-only session cookies, logout and current-session endpoint
- [x] Basic login/registration rate limiting
- [x] Development D1 base schema and migrations through 0008 applied and verified
- [x] Email verification/password reset endpoints/pages with hashed single-use tokens, expiry, rate limits and reset session revocation
- [x] Apply migration 0009_auth_tokens.sql to development D1
- [x] Configure and verify transactional email sender domain/provider and live delivery
- [x] Owner confirmed verification links and password recovery work for test student and admin accounts
- [ ] Verify token expiry, single-use, rate-limit and session-revocation edge cases
- [ ] Validate cross-browser session persistence and complete CSRF/origin security review
- [x] Student profile, preferences, recommendations, saved-scholarships and application-tracker API foundations
- [x] Student dashboard for saved opportunities, status updates and private notes
- [ ] Independent authorization/security review of private endpoints

**Acceptance:** students can access only their own profile, saved records and application data; account email verification and password recovery work end-to-end before general use.

## Phase 4 — Membership and payments

- [x] Legacy lifetime entitlement checks remain available for existing members
- [ ] Recurring monthly and annual Premium entitlement checks and Paystack test-mode billing
- [x] Membership-status API and free-student dashboard gating
- [x] Regression tests for unpaid premium reads and mutations
- [ ] Owner separately approves payment integration
- [ ] Confirm provider/countries/currencies/payment methods
- [ ] Implement provider-verified checkout, signed webhook, idempotency and audit logging
- [ ] Test successful, failed, pending, duplicate, refunded and disputed scenarios
- [ ] Owner explicitly approves live payment activation

**Acceptance:** no client-side redirect or editable browser state can grant paid access. Payments remain off until explicit owner approval.

## Phase 5 — Administration

- [x] Admin dashboard and admin-only create/edit/archive/review API foundations
- [x] Verification required before publication and admin action audit log
- [x] Securely promote owner's development admin account; owner confirmed admin dashboard works on 29 November 2026
- [x] Read-only paginated admin user directory and audit-log viewer
- [ ] Operational review of sensitive audit actions
- [ ] Role-based access control beyond the current owner/admin foundation
- [ ] Safe handling of reported or expired opportunities

**Acceptance:** a student cannot invoke admin actions by changing a URL or request payload.

## Phase 6 — Scholarship discovery and monitoring

- [x] Official source registry and bounded same-domain scanning
- [x] Candidate review queue, duplicate detection, source snapshots and changed-source review
- [x] Human approve/reject/needs-follow-up decisions for extracted fields
- [x] Seven-item scholarship evidence checklist and server-side publication gate
- [x] Scheduled discovery checks queue candidates for human review only
- [ ] Owner approval of curated official provider sources and review cadence
- [ ] Configure/test optional Workers AI binding/model if desired
- [x] Student dashboard in-app deadline watch for saved/tracked opportunities
- [ ] Email or push notifications for approaching deadlines

**Acceptance:** automated discovery never silently publishes an uncertain scholarship as verified.

## Phase 7 — Quality and release readiness

- [x] JavaScript syntax, dependency audit, Worker API security and SQLite migration validation in GitHub Actions
- [x] Playwright browser tests, mobile-width overflow checks and accessibility assertions
- [x] CodeQL and weekly Dependabot workflows
- [x] Development Worker deployment and live website/API smoke checks passed
- [x] Live development authentication smoke test passed (registration, session, current-user, login, logout)
- [ ] Live development Worker/D1 tests for the full student and admin workflows
- [ ] Cross-browser cookie/session tests in supported desktop and mobile browsers
- [ ] Independent security review and dependency-alert remediation
- [ ] Manual accessibility and real-device/mobile review
- [ ] Publish privacy notice, terms and retention policy after qualified legal/privacy review
- [ ] Configure backups, retention, monitoring and rehearse a restore
- [ ] Finalize incident-response contacts and operational ownership
- [ ] Production configuration review and explicit owner approval

See [RELEASE_GATE.md](RELEASE_GATE.md) and [OWNER_DECISIONS.md](OWNER_DECISIONS.md) for exact release blockers and owner decisions. Never add production credentials or payment secrets to GitHub.
