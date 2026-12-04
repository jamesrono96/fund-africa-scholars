# Development browser testing guide

This guide covers controlled development testing. For a limited supervised session with students, follow [SUPERVISED_STUDENT_PILOT.md](SUPERVISED_STUDENT_PILOT.md) and complete its privacy/consent gates first.

## Safety before testing

- The development environment is not production. Do not enter real student identity or sensitive information.
- Use synthetic test accounts, test-only email addresses and unique test passwords. Never reuse a personal, school or banking password.
- Do not upload identity documents or send payment details.
- Do not add unverified scholarship information to the public directory.
- The directory must contain only genuine opportunities verified against official provider evidence.
- The admin account must be promoted by the database owner using the private development D1 console. Never expose an admin-promotion endpoint.

## Current environment — preview isolation required

The repository currently configures the public website at `https://fundafricascholars.com` and the API at `https://api.fundafricascholars.com`. The Wrangler D1 database is named `fund-africa-scholars-db`, but its isolation from any production data has not been independently confirmed.

**Do not use these endpoints for student testing, real student identities, real passwords or sensitive information.** The Pages and Worker workflows are now manual-only. The Worker workflow blocks deployment while the shared API hostname remains configured. A separate Pages project, Worker hostname and D1 database are required before the browser smoke test below can be considered a preview test.

Until then, run automated tests locally or through the pull-request validation workflow only. Use synthetic data. Payments and production deployment remain disabled.

## Browser smoke test

Run in current Chrome, Firefox and Edge where available. Repeat key layout checks at a narrow mobile viewport (approximately 390 px wide).

### Public pages

1. Open the website above and confirm the home page loads without a blank screen or horizontal scrolling.
2. Open the scholarship directory. With no verified records, confirm the empty state is clear and does not invent opportunities.
3. Submit a keyword search and clear it. Confirm clear loading, result, empty or error states.
4. Open a scholarship detail URL without an identifier and confirm a helpful not-found message.
5. Check navigation and official-source link behavior on mobile.

### Student account (synthetic account only)

1. Open the account page and switch between Sign in and Create account.
2. Submit an invalid email and a password shorter than 12 characters; confirm validation prevents submission.
3. Create a test account using a test-only email and unique password.
4. Confirm the account page displays the signed-in test profile.
5. Open the student dashboard and confirm profile, saved-scholarship and application sections load.
6. Edit the synthetic profile and preferences; save and reload to confirm persistence.
7. Sign out and confirm protected dashboard data is no longer accessible.
8. Try an incorrect password and confirm the error is clear without exposing account secrets.
9. Owner has confirmed verification request/confirmation and password reset using controlled test accounts. Still test expiry, single use, generic reset responses, rate limits and session revocation.

### Admin workflow (owner-controlled synthetic account)

1. Use only the owner's account promoted through private development D1.
2. Confirm a normal student account is denied admin access.
3. Create an unpublished test draft using clearly labelled synthetic data; never publish it.
4. Confirm publishing is blocked until all evidence checklist items are complete.
5. Confirm changed official source evidence resets verification/publication as required.
6. Remove test records and sources after testing.

## API and security checks

The automated Node test suite covers authentication origin checks, private endpoint authentication, per-user ownership, scholarship publication gates, evidence validation, bounded JSON bodies, logout origin validation, monthly and annual membership entitlement and expiry checks (including real-SQL tests in `tests/membership.test.js`, which need Node 22.5 or newer for `node:sqlite`) and blocked unpaid premium reads/mutations.

GitHub Actions checks the development website, Worker health, CORS, public scholarship API shape, development D1 identity/schema, live registration/login/session/logout, JavaScript syntax, dependency audit, Worker API tests, Playwright browser tests, SQLite migrations and CodeQL. These checks do not replace manual browser cookie/session testing or an independent security review.

## Known release blockers

- Live cross-browser session persistence has not yet been independently confirmed across Chrome, Firefox, Safari and mobile browsers.
- Email verification and password recovery are not live until provider/domain configuration, migration 0009 and end-to-end delivery tests are complete.
- Privacy notice, terms, retention policy, legal review, backups, monitoring and incident-response arrangements need completion before general real-student use.
- Manual keyboard, screen-reader and real-device accessibility review remains outstanding.
- No scholarship should be described as available until an administrator verifies it against the official source and publishes it.
- Payments and production deployment are deliberately disabled.

## Reporting a test failure

Record the browser/version, page URL, approximate viewport, steps, expected result and actual result. Do not include passwords, session cookies, API tokens, email verification links or personal student information in screenshots or reports.
