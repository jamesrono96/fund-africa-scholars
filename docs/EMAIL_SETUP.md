# Transactional email setup (development)

The Worker contains email-verification and password-recovery endpoints. Verification requests fail closed when the provider is not configured. Password-reset requests always return a generic response to avoid revealing whether an account exists.

## 1. Create and verify the sending domain

1. Create an account at https://resend.com/.
2. In Resend, add the sending subdomain `mail.fundafricascholars.com`.
3. Add the exact DNS records Resend provides in the DNS manager for `fundafricascholars.com` (Cloudflare, if it hosts the DNS zone).
4. Wait until Resend reports the domain as verified. Confirm SPF and DKIM; publish a DMARC policy for the domain before sending real user mail.
5. Use the sender `Fund Africa Scholars <accounts@mail.fundafricascholars.com>` unless a different verified sender is intentionally configured.

Do not guess or manually alter DNS record values. Resend supplies the authoritative values for the account and domain.

## 2. Add Worker configuration privately

In Cloudflare Workers & Pages, open the **fund-africa-scholars-api** development Worker settings and add:

- Secret: `RESEND_API_KEY` — the API key generated in Resend.
- Variable: `EMAIL_FROM` — optional; default is `Fund Africa Scholars <accounts@mail.fundafricascholars.com>`.
- Variable: `APP_BASE_URL` — `https://fundafricascholars.com`.

Never paste the API key into chat, GitHub, a source file or a screenshot. Do not use a production key for development.

## 3. Apply only the pending development database migration

Migration `db/migrations/0009_auth_tokens.sql` creates storage for hashed, single-use verification and password-reset tokens. It must be applied to the development D1 database before the email endpoints can work.

A dedicated, manually triggered workflow applies **only migration 0009** and verifies the table, columns and indexes. It first checks the exact development database name and ID; it does not replay the older schema migrations.

1. Open [Apply development auth-token migration](https://github.com/jamesrono96/fund-africa-scholars/actions/workflows/apply-dev-auth-token-migration.yml).
2. Choose **Run workflow**.
3. Enter exactly `fund-africa-scholars-db` in the confirmation field.
4. Run the workflow and confirm every step is green.

This requires the existing `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID` repository secrets. Never share those values in chat. Do not use the older full-schema workflow to apply this one migration; it replays historical migrations and is not the right tool for a one-off incremental update.

## 4. Deploy and test

After migration 0009 and provider configuration are complete, deploy the development Worker and test:

- A signed-in account requests a verification message; the link expires after 30 minutes and is single-use.
- The verification link marks only the matching account as verified.
- Password-reset requests give the same public response whether or not the email exists.
- Reset links expire after 20 minutes, are single-use, and passwords must be 12–128 characters.
- A successful reset revokes all existing sessions for that account.
- Repeated verification/reset requests are rate limited.

The public account page exposes a verification action and password-recovery link. The pages are `reset-password.html` and `verify-email.html`.

## Current limitation

Email delivery is **not live** until the sending domain is verified, the API key is configured privately, migration 0009 is applied to development D1, and end-to-end tests pass. Registration does not claim that an email has been verified. Do not invite students or claim password recovery works before completing those setup and test steps.
