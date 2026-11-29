# Transactional email setup (development)

The Worker now contains email-verification and password-recovery endpoints. It uses Resend's transactional email API and fails closed for verification requests when the provider is not configured. Password-reset requests always return a generic response to avoid revealing whether an account exists.

## 1. Create and verify the sending domain

1. Create an account at https://resend.com/.
2. In Resend, add the sending subdomain `mail.fundafricascholars.com`.
3. Add the exact DNS records Resend provides in the DNS manager for `fundafricascholars.com` (Cloudflare, if it hosts the DNS zone).
4. Wait until Resend reports the domain as verified. Confirm SPF and DKIM; publish a DMARC policy for the domain before sending real user mail.
5. Use the sender `Fund Africa Scholars <accounts@mail.fundafricascholars.com>` unless a different verified sender is intentionally configured.

Do not guess or manually alter the DNS record values. Resend supplies the authoritative values for the account and domain.

## 2. Add Worker configuration privately

In Cloudflare Workers & Pages, open the **fund-africa-scholars-api** development Worker settings and add:

- Secret: `RESEND_API_KEY` — the API key generated in Resend.
- Variable: `EMAIL_FROM` — optional; default is `Fund Africa Scholars <accounts@mail.fundafricascholars.com>`.
- Variable: `APP_BASE_URL` — `https://fundafricascholars.com`.

Never paste the API key into chat, GitHub, a source file, or a screenshot. Do not use a production key for development.

## 3. Apply the development database migration

The new migration `db/migrations/0009_auth_tokens.sql` creates storage for hashed, single-use tokens. It is not automatically applied by an ordinary code push.

After confirming the selected database is the development database `fund-africa-scholars-db`, run the repository's **Apply development D1 schema** workflow manually and enter the exact confirmation `fund-africa-scholars-db`. This workflow applies the numbered migrations and verifies the expected schema. Do not run it against production.

## 4. Deploy and test

The Worker deploy workflow deploys code changes to the configured development Worker. After the migration and provider configuration are complete, test:

- Signed-in account requests a verification message; link expires after 30 minutes and is single-use.
- Verification link marks only the matching account as verified.
- Password-reset request gives the same public response whether or not the email exists.
- Reset link expires after 20 minutes, is single-use, and password must be 12–128 characters.
- A successful reset revokes all existing sessions for that account.
- Repeated verification/reset requests are rate limited.

The public account page exposes a verification action and password-recovery link. The reset and verification pages are `reset-password.html` and `verify-email.html`.

## Current limitation

The code is committed, but email delivery is **not live** until the domain is verified, the API key is configured privately, migration 0009 is applied to development D1, and end-to-end tests pass. The account registration flow remains available and does not claim that an email has been verified. Do not invite students or claim password recovery works before completing those setup and test steps.
