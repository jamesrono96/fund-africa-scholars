# Owner handover and final development checklist

**Prepared:** 28 November 2026  
**Repository:** `jamesrono96/fund-africa-scholars`  
**Environment:** Development preview only  
**Release status:** NOT READY FOR REAL STUDENT DATA OR PRODUCTION

## 1. Confirmed development foundation
The custom API hostname integration and admin-dashboard endpoint correction are committed on `feature/custom-domain-api` (head `3ec3438`, 28 November 2026). The latest validation run for this branch passed JavaScript syntax, high-severity dependency audit, Worker API security tests, all Playwright browser tests, and SQLite schema/migration integrity checks. CodeQL also passed. The repository contains:
- Public landing page, scholarship directory and scholarship detail pages.
- Homepage search routing to the directory with query, destination and study-level filters.
- Student registration/login UI and Worker API foundation, password hashing and HTTP-only session-cookie foundation.
- Student dashboard with profile, saved scholarships, application tracker, notes, preferred destinations and deadline watch.
- Admin dashboard and server-side admin API foundations for scholarship management, verification, publication, read-only users and audit logs.
- Official scholarship-source registry and candidate discovery/review workflow. Discovery does not verify or publish scholarships automatically.
- D1 base schema and numbered migrations.
- GitHub Actions for validation, browser tests, CodeQL, Pages preview and development service smoke checks.
- Draft operational, release and source-verification documentation.

## 2. Owner-approved membership policy
- **Monthly Plan USD $3 per month or Annual Plan USD $20 per year; same benefits on both. No lifetime plan. No automatic renewal until payments are approved.**
- **Free for everyone:** browse publicly available scholarship opportunities. Full scholarship details and official application links are Premium-only.
- **All five premium features for active paid members:**
  1. Save/bookmark scholarships.
  2. Application tracker.
  3. Deadline watch and reminders.
  4. Private application notes.
  5. Enhanced personalised recommendations.
- Premium access lasts for the paid term only: one month on the Monthly Plan, one year on the Annual Plan. Access ends on the expiry date and is enforced on the server.
- **Refund policy:** the owner has stated that membership payments are not voluntarily refunded. This does not override mandatory consumer rights, chargeback/card-network rules or other non-waivable legal remedies. A draft is in `docs/MEMBERSHIP_TERMS_DRAFT.md` and needs jurisdiction-specific legal review.
- Payments remain disabled until provider selection, integration approval and live activation approval are complete.

Membership entitlements must be enforced server-side after independently verified payment. No client-side switch, redirect or editable browser value may grant paid access.

## 3. Latest automated checks
The custom API integration branch at `3ec3438` passed GitHub Actions validation: JavaScript syntax, high-severity dependency audit, Worker API security tests, Playwright browser end-to-end tests, SQLite schema/migration integrity checks, and CodeQL. The previous browser-test failures were caused by the admin dashboard retaining the old API hostname; this was corrected and the subsequent full validation passed. These checks validate development code and test fixtures, not production readiness or live cross-browser session behavior.

These are automated CI checks against test fixtures and a local SQLite validation database. They do not substitute for live end-to-end tests against the development Worker/D1, cross-browser cookie/session testing or an independent security review.

## 4. Development tasks still requiring work
- Confirm deployment of the development Worker with the `api.fundafricascholars.com` custom hostname and run live health/session checks against it.
- Run the controlled manual browser test plan against the current preview.
- Test registration, login, logout, session expiry and private student endpoints against the live development Worker/D1.
- Test admin review, field-level evidence checks, draft conversion and publication using synthetic records.
- Test source registration, scan, candidate extraction and changed-source review using approved official sources.
- Review and remediate any new CodeQL and Dependabot findings.
- Complete manual keyboard, screen-reader and real-device/mobile review.
- Configure automated development backups and rehearse a restore.
- Complete independent security review of private endpoints, CSRF/origin controls and session cookie behaviour.
- Server-side premium endpoints now require a valid active paid membership backed by a succeeded, verified payment record for an unexpired Monthly (USD $3) or Annual (USD $20) plan. Lifetime memberships granted earlier are preserved and not converted.
- A membership-status endpoint and free-student dashboard state are implemented.
- Public scholarship browsing remains free; premium endpoints return a clear membership-required response.
- Live payment integration, signed webhooks and membership activation remain unimplemented until separately approved.
- [x] Add automated regression coverage for unpaid, active, expired and legacy membership entitlement states in the Worker and student dashboard.
- [ ] Run live Worker/D1 and cross-browser tests for both unpaid and paid synthetic test accounts.

## 5. Owner actions — required before final operational setup
### A. Approve source registry and reviewers
- Review `INITIAL_OFFICIAL_SOURCE_REGISTRY.md`.
- Confirm initial destinations and providers.
- Name the people who will verify scholarship candidates.
- Approve the review cadence.
- Only then register the approved sources in development.

### B. Securely activate the owner administrator
- Register the owner account through the site using an email address controlled by the owner.
- Confirm the exact email address through a secure owner-controlled channel.
- Use the private development D1 database to promote only that account.
- Never share a password, session token or Cloudflare credential in chat or GitHub.

### C. Choose transactional email
- Select a provider that delivers to intended student countries.
- Choose a sender address and verify the sender domain.
- Add the provider API token as a Cloudflare Worker secret, never a repository file.
- Implement and test email verification and password reset before accepting real accounts.

### D. Confirm domain, hosting and legal jurisdiction
- Choose and purchase the domain.
- Confirm Cloudflare production account and hosting plan.
- Identify operator jurisdiction and countries actively served.
- Obtain qualified review of privacy notice, terms, data retention, membership and no-voluntary-refund terms and statutory-rights review.
- Configure support and privacy-request contact details.

### E. Payment integration and activation (still owner-gated)
- Owner must separately approve payment integration before any provider or checkout is connected.
- Select a provider supporting target countries and payment methods.
- Confirm settlement currency, failed/pending payments, disputes and support. The owner's no-voluntary-refund policy is recorded in the membership terms draft, subject to non-waivable law.
- Implement signed webhooks, idempotency and audit logging only after approval.
- Test successful, failed, pending, duplicate, refunded and disputed cases in test mode.
- Obtain separate explicit owner approval before live payments are activated.

### F. Optional AI
- Decide whether Workers AI should be enabled.
- Confirm the model and private development configuration.
- AI output remains a suggestion and cannot publish a scholarship.

## 6. Do not do yet
- Do not enter real student personal information into the GitHub Pages preview or development API.
- Do not advertise candidate research documents as verified scholarships.
- Do not accept money, activate checkout or collect membership fees.
- Do not add payment-provider integrations or secrets before separate owner approval.
- Do not commit production secrets to GitHub.
- Do not deploy production or point a purchased domain at the preview until the release gate is satisfied.

## 7. Recommended owner sequence after handover
1. Review and approve the source registry and nominate reviewers.
2. Register the owner account and securely activate administrator access.
3. Complete synthetic-data tests of student and admin workflows.
4. Select email provider and sender domain; complete verification/reset workflows.
5. Choose custom domain and production hosting architecture.
6. Obtain privacy/legal review and complete independent security review.
7. Review the implemented membership entitlement rules and publish legally reviewed membership, no-voluntary-refund and support terms.
8. Approve payment integration separately when ready; keep live payments off until final approval.
9. Approve production deployment explicitly.
10. Run a final owner acceptance test before inviting real students.

## Final status
The USD $3 monthly / USD $20 annual membership pricing policy and all five premium benefits are approved. Scholarship browsing remains free. Server-side premium entitlement checks and free-versus-member dashboard handling are implemented. The custom API hostname integration and admin API client correction are committed; automated CI and CodeQL pass. Live development Worker/D1 session checks, email verification/password recovery, owner admin activation, legal review, production operations and explicit production approval remain outstanding. Payments remain disabled by explicit owner instruction. The site must not be represented as ready to accept real student data or payments until the release gate is cleared.
