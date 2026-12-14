# Fund Africa Scholars

A scholarship discovery and student-support platform focused on helping African students find international study opportunities.

## Development status

**The GitHub Pages preview, development Cloudflare Worker and development D1 schema/migrations are deployed.** The student account, scholarship directory, student dashboard and admin interfaces are connected to the development API. On 14 December 2026, GitHub Actions passed JavaScript syntax checks, dependency audit, Worker API/security tests, Playwright browser tests, SQLite migration/integrity checks, CodeQL and the live development website/API smoke check (homepage, API health, CORS and public scholarship endpoint). The smoke-check workflow was corrected to validate the current public API contract and to assert that protected Premium fields are not exposed and payments remain disabled. The owner admin account was activated in development on 29 November 2026 and the owner confirmed the admin dashboard works. Remaining pre-production work includes live cross-browser session testing, manual accessibility and independent security review, backup/restore rehearsal, legal/privacy approval and production operations setup. **Payments and production deployment remain disabled.** The approved plans are USD $3 monthly and USD $20 annually; no lifetime plan is offered. The no-voluntary-refund policy remains subject to mandatory legal rights and requires jurisdiction-specific legal review before publication. See [GitHub Pages preview instructions](docs/GITHUB_PAGES_PREVIEW.md) and the [release gate](docs/RELEASE_GATE.md).

## Planned features

- Scholarship directory with destination, study level, subject, funding, eligibility and deadline filters
- Scholarship detail pages with official source links and verification dates
- Student registration, login and profile management
- Saved scholarships and application tracking
- Owner-approved Premium membership with two plans that carry identical benefits: Monthly Plan USD $3 per month and Annual Plan USD $20 per year. Free students browse publicly available opportunities; active Premium members get protected scholarship information (full details and official application links) plus saved scholarships, application tracker, deadline watch/reminders, private notes and personalised recommendations. Payments are not integrated or activated
- Admin dashboard for scholarships, users, memberships and moderation
- Scholarship discovery and deadline-monitoring workflows with human review
- Email notifications and referral features

## Repository structure

- `index.html` — responsive landing-page preview
- `directory.html` — public scholarship directory and search interface
- `scholarship.html` — individual verified scholarship details
- `account.html` — student sign-in and registration interface
- `admin.html` — administrator scholarship, read-only user directory and audit-log interface
- `assets/js/directory.js` — public scholarship search, rendering and signed-in destination recommendations
- `assets/js/scholarship.js` — scholarship details and student save/track actions
- `assets/js/account.js` — account page interactions and API client
- `dashboard.html` — student profile, saved-scholarships and application-tracking workspace
- `assets/js/dashboard.js` — student profile/preferences, dashboard interface and API client
- `assets/js/admin.js` — admin dashboard interactions
- `worker/admin.js` — admin-only scholarship management API handlers
- `worker/student.js` — authenticated profile, destination recommendations, saved-scholarship and application-tracking API handlers
- `db/schema.sql` — initial relational database schema
- `worker/index.js` — API foundation with scholarship listing, detail and student authentication endpoints
- `db/migrations/0002_auth_rate_limits.sql` — rate-limit table migration
- `db/migrations/0003_admin_setup_template.sql` — owner-only admin role setup template
- `db/migrations/0004_scholarship_discovery.sql` — discovery sources, runs and candidate queue
- `db/migrations/0005_candidate_source_snapshots.sql` — official-page snapshot and change history
- `db/migrations/0006_candidate_field_reviews.sql` — append-only administrator decisions on individual extracted fields
- `db/migrations/0007_scholarship_verification_checklist.sql` — evidence-backed scholarship-level verification checklist
- `db/migrations/0008_field_review_follow_up.sql` — preserves field-review history and adds needs-follow-up decisions
- `docs/ADMIN_SETUP.md` — secure admin setup instructions
- `.github/workflows/validate.yml` — GitHub Actions JavaScript syntax, Worker API tests, browser tests and SQLite migration checks
- `.github/workflows/codeql.yml` — scheduled CodeQL security analysis
- `.github/dependabot.yml` — weekly dependency and GitHub Actions update checks
- `wrangler.toml` — development Worker and D1 binding configuration
- `docs/ROADMAP.md` — build sequence and completion criteria

## Important

- Do not commit secrets, API tokens, passwords, private keys, or live payment credentials.
- Payment access must be granted only after server-side verification from the payment provider.
- Scholarship records must include an official source URL and a checked date. Unverified records must not be presented as verified.
- Admin actions and payment state changes must be validated on the server.
- Do not deploy a production version or connect production data until the owner explicitly approves it.

## Local development

The GitHub Pages preview uses the Cloudflare development Worker at `https://api.fundafricascholars.com` and the configured D1 database. The base schema and numbered migrations were successfully applied in the development database, and the development Worker deployment workflow has succeeded. Browser-level end-to-end testing and cross-site session-cookie validation remain outstanding. Payment processing and production deployment are not enabled.

Run browser tests with `npm run test:e2e`. See [transactional email setup](docs/EMAIL_SETUP.md) for Resend configuration and migration steps. See [the roadmap](docs/ROADMAP.md) for the planned implementation sequence and [the controlled browser testing guide](docs/DEVELOPMENT_TESTING.md) for live development test procedures and release blockers. See the [scholarship source policy](docs/SCHOLARSHIP_SOURCE_POLICY.md) for source acceptance and human verification rules. See the [initial Australia review queue](docs/INITIAL_AUSTRALIA_REVIEW_QUEUE.md) and [international review queue](docs/INITIAL_GLOBAL_REVIEW_QUEUE.md) for official-source scholarship candidates awaiting administrator verification. The [proposed official source registry](docs/INITIAL_OFFICIAL_SOURCE_REGISTRY.md) lists university and government portals for owner approval before registration. The [owner handover and final checklist](docs/OWNER_HANDOVER_FINAL_CHECKLIST.md) explains the remaining tests, owner decisions and recommended launch sequence. See the [owner decision list](docs/OWNER_DECISIONS.md) for the exact confirmations needed before launch. See [the release gate](docs/RELEASE_GATE.md) for the remaining owner decisions and launch requirements. The draft [operations runbook](docs/OPERATIONS_RUNBOOK.md) describes the backup, recovery and incident-response work that must be configured before production.


## Scholarship discovery foundation

The admin API includes a manual official-source registry and a candidate review queue. The development D1 schema and numbered migrations through `0008_field_review_follow_up.sql` have been applied successfully. Do not rerun the one-time schema workflow against this database. Discovery candidates are never published automatically; an administrator must verify and separately create/publish a scholarship. Daily scheduled checks are configured for active registered sources. They queue candidates for human review only and never verify or publish records automatically. AI extraction remains optional and requires a configured Workers AI binding. Email and push notifications are not implemented; the student dashboard currently provides an in-dashboard deadline watch for saved and tracked scholarships.


### Monthly and annual membership pricing

The owner-approved pricing (2 December 2026) is **USD $3 per month (Monthly Plan)** or **USD $20 per year (Annual Plan)**. Both plans provide exactly the same Premium benefits. The earlier USD $5 one-time lifetime plan and the earlier USD $2 / USD $12 prices are withdrawn and must not be advertised.

- Free visitors and free students can browse and open individual published, verified scholarship listings. `worker/scholarship-fields.js` is the single definition of the public-safe fields (title, destination country, study levels, subject areas, funding category, eligibility summary, deadline, availability) and of the protected fields (provider, full funding details, official application link, source check date), which are never selected from the database for a free request. Free keyword search matches public fields only.
- The administrator student directory reports each membership from the same server-side decision that grants access (membership status, verified successful payment at the plan price, refunds and expiry); a row that only says `active` is shown as unverified or inactive.
- Protected scholarship information, including full scholarship details and official application links, plus saved scholarships, application tracking, deadline watch, private application notes and personalised recommendations, requires an active Premium membership.
- Plans, prices and the entitlement decision live in one place: `worker/membership.js`. Access is decided on the server for every request from the `memberships` row and its verified payment. A `monthly` or `annual` membership is active only between `starts_at` and `ends_at`, with a succeeded, verified USD payment of the plan price; an expired, unpaid, revoked, refunded or unknown plan is refused. Client-side state never grants access.
- `GET /api/student/membership` returns the student's current plan, status and expiry date, the two plans on offer and `payments_enabled: false`. The student dashboard shows the plan and expiry date; the administrator user list shows each student's plan, state and expiry date (read-only).
- Existing records are preserved. Nothing converts, extends or removes an existing membership or payment. A lifetime membership that was legitimately granted earlier (verified USD $5 payment, no end date) keeps its access and is shown as a legacy plan; it is no longer offered.
- No database structure change was needed: `memberships.membership_type` already accepts `monthly` and `annual`, and `memberships.ends_at` already stores the expiry date.
- No payment provider, checkout, webhook, automatic renewal or membership-granting endpoint exists or is enabled. Before payments are approved, the remaining design work is: choosing the provider, a verified-payment grant flow that sets `ends_at`, and deciding how renewals are recorded (the table currently allows one membership row per student and one payment per membership, so renewal history needs an owner-approved schema change).

Deadline watch currently displays in-dashboard reminders; email and push notifications are not implemented.


### Manual source checks

An administrator can trigger a check for a registered source. The Worker fetches the registered HTTPS page without following redirects, limits the HTML response size, and only queues matching scholarship-related links on that same official domain. These are link-title candidates, not verified scholarship facts. Every candidate stays private for human review; no scan publishes records. Daily scheduled checks are configured for active registered sources. They queue candidates for human review only; they do not verify or publish records. AI extraction remains optional and requires a configured Workers AI binding.


**Reviewing and publishing discovered scholarships.** The administrator inbox lists each opportunity found on a registered official source with the evidence found on its page, a warning when the deadline has passed and a warning when it looks like a duplicate. An opportunity is published only when a verified administrator confirms the destination, study levels, funding type, eligibility summary and deadline and ticks that the official page was checked; the scholarship is then stored as verified and published. AI output alone never publishes anything. Rejecting or withdrawing an opportunity removes its scholarship from students and keeps the record as a draft. Each search checks up to 10 sources, queues at most 15 new links per source and runs at most 6 AI checks.

Accepted discovery candidates can be converted by an administrator into unpublished scholarship drafts. Drafts start with pending verification and a prominent eligibility placeholder; conversion does not verify or publish them.


### Candidate source change tracking

Each manual candidate-page extraction stores a SHA-256 content fingerprint, page title, description and a bounded text excerpt. A later extraction compares the page with its previous snapshot. If the content differs, the candidate is moved to `needs_review` (unless already rejected or marked duplicate), an audit event is recorded, and administrators can inspect the snapshot history. A detected change is only a review signal; it does not establish what changed or whether scholarship details are different.

### Candidate detail extraction

Administrators can request a bounded HTML inspection of a candidate page on its registered official domain. The current rule-based helper captures page title/description and possible funding, study-level, eligibility and deadline clues into the private candidate record. It does not infer a confirmed deadline from ambiguous text, does not call an AI model, and does not publish anything. Administrators must compare every suggestion with the official page before editing or verifying a scholarship.


### Evidence-backed extraction suggestions

Manual extraction now stores structured funding, study-level, eligibility and deadline clues with short evidence excerpts from the fetched official page. Each clue has a conservative review-confidence label and an explanation of why it received that label. Date-shaped strings are deliberately not treated as confirmed deadlines, and the helper does not assign automatic high confidence. This is deterministic rule-based extraction, not an AI model; every suggestion requires human verification. An AI provider/model integration remains a separate future task and must preserve source evidence and human approval.


### Optional AI-assisted candidate review

The admin API includes an optional Workers AI review route at `POST /api/admin/discovery/candidates/:id/ai-extract`. It is inactive unless a Workers AI binding named `AI` is configured in a development environment. The model can be selected with the non-secret `AI_MODEL` environment variable; the code has a default model identifier that must be confirmed against the account's enabled Workers AI models. The route fetches only the candidate's registered official HTTPS page, treats page text as untrusted input, asks for JSON suggestions with exact quotations, and discards suggestions whose evidence is not found verbatim in the fetched text. Rule-based extraction results are preserved alongside AI results. This is an optional integration foundation, not a live AI feature: no binding is enabled here, no credentials are stored in GitHub, and the route has not been tested against a configured AI account. AI output remains unverified and cannot publish scholarships.


### Field-level evidence review

The candidate queue now supports individual approve/reject decisions for rule-based and AI-assisted funding, study-level, eligibility and deadline suggestions. Each decision records the reviewer, timestamp, exact evidence excerpt and candidate official URL in an append-only review table. These decisions are an audit trail only: they do not copy values into scholarship records, mark a scholarship verified, or publish it. Migration `0006_candidate_field_reviews.sql` is included in the applied development migration set.

### Scholarship-level verification gate

The admin scholarship records now include a seven-item checklist covering official source identity, current intake, eligible nationalities, study level, funding terms, application deadline and application route. Every item requires an HTTPS evidence URL on the scholarship's official hostname and an evidence excerpt. The API blocks marking a scholarship verified or publishing it until all seven items are confirmed or explicitly marked not applicable. A checklist item marked needs follow-up automatically returns the scholarship to needs-review and draft status. Migration `0007_scholarship_verification_checklist.sql` is included in the applied development migration set.

### Automated repository checks

GitHub Actions now runs JavaScript syntax checks for Worker and browser scripts, then applies the initial SQLite schema and migrations 0002 and 0004–0007 to an in-memory database and checks referential integrity. The latest development D1 workflow also confirmed the configured database target, applied the base schema and numbered migrations, and verified expected tables. Browser-level end-to-end tests are still required.

### Student profile foundation

The student dashboard includes a profile section for editing a student's display name and country of residence, plus up to ten preferred study destinations. The email address is read-only. The authenticated API validates profile fields, restricts destination choices to supported countries, checks the application origin for updates, and returns only the signed-in student's profile. The development Worker and D1 database are configured. Browser-level testing is still required.


### Destination-based recommendations

Signed-in students can see a small set of published, verified scholarships whose destination country matches one of their saved study preferences. The recommendation endpoint is private, uses only the student's own preferences, and never includes draft or unverified records. The directory labels these as destination matches only; it does not claim that the student meets each scholarship's eligibility criteria. The recommendation endpoint is deployed with the development API; it still needs browser-level testing and verified scholarship records.


Administrator API operations and access-control notes: [docs/ADMIN_OPERATIONS.md](docs/ADMIN_OPERATIONS.md).
