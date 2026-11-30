# Recurring membership billing — development test mode

## Owner-approved prices

- Monthly: KES 250 or USD 2.
- Annual: KES 2,000 or USD 15.
- No free trial.
- Free scholarship browsing remains available.
- Both paid plans include the existing five Premium features.
- Existing valid lifetime entitlements remain honoured; they are not converted into expiring subscriptions.

## Payment method limitation

Paystack's Subscriptions product supports recurring card payments (and Direct Debit in Nigeria). It does not automatically debit M-Pesa for recurring subscriptions. This first integration therefore uses card-based recurring plans only. M-Pesa requires a separately initiated renewal flow and is not enabled by this implementation.

For live USD payouts, Paystack requires a USD bank account domiciled in a Kenyan bank. With only a KSh account, confirm whether you want to add a qualifying USD account or price/settle in KES instead. Paystack says international card payments can otherwise be charged and settled in the merchant's local currency when prices are listed in that currency. Paystack's supported-currency documentation lists both KES and USD for Kenya. However, the current Plan API reference's explicit currency enum lists NGN, GHS, ZAR and USD, not KES. Therefore, KES recurring-plan creation must be verified directly in Paystack Test Mode before treating KES auto-renew as supported. If Paystack rejects KES plan creation, do not silently substitute a currency or amount: pause KES recurring checkout and decide whether to offer KES as a manually initiated renewal or select another provider. Confirm the merchant's approved settlement currencies and bank-account setup with Paystack before production.

## Test-only safety controls

The Worker accepts checkout only when all of these conditions are true:

1. `PAYMENTS_ENABLED=true`.
2. `PAYMENT_MODE=test`.
3. `PAYSTACK_SECRET_KEY` begins with `sk_test_`.
4. The selected test plan code is configured.

A live key (`sk_live_*`) is rejected by the application. Do not put any secret key in GitHub, `wrangler.toml`, browser JavaScript or a commit.

The repository's development configuration sets `PAYMENT_MODE=test` and `PAYMENTS_ENABLED=true`, but contains no provider credentials or plan codes. Checkout therefore remains unavailable until test credentials are supplied to the development Worker. No production or live-payment configuration is included.

## Create the four plans in Paystack test mode

In the Paystack Dashboard, switch to **Test Mode** and create:

| Environment variable | Plan name | Currency | Amount | Interval |
|---|---|---:|---:|---|
| `PAYSTACK_PLAN_KES_MONTHLY` | FAS Premium Monthly KES | KES | 250 | Monthly |
| `PAYSTACK_PLAN_KES_ANNUAL` | FAS Premium Annual KES | KES | 2,000 | Annually |
| `PAYSTACK_PLAN_USD_MONTHLY` | FAS Premium Monthly USD | USD | 2 | Monthly |
| `PAYSTACK_PLAN_USD_ANNUAL` | FAS Premium Annual USD | USD | 15 | Annually |

Copy each returned plan code (for example, `PLN_...`) into the matching **development Worker variable**. Plan codes are identifiers, not secret API keys.

Configure the Paystack test secret as a **development Worker secret** named `PAYSTACK_SECRET_KEY`. Never use a live key in this environment.

## Development webhook

After the development Worker has been deliberately deployed by the owner, configure the Paystack **test-mode** webhook to:

`https://api.fundafricascholars.com/api/billing/webhook`

Do not configure a live-mode webhook. Do not deploy this branch or apply its migration to the shared D1 database without separate owner approval.

The webhook verifies the `x-paystack-signature` HMAC-SHA512 using the test secret. For `charge.success`, the server independently verifies the transaction with Paystack and checks reference, amount and currency before granting or extending Premium access.

Handled events include initial and renewal `charge.success`, `subscription.create`, `invoice.payment_failed`, `subscription.not_renew` and `subscription.disable`. Webhook event and payment references are stored for audit and duplicate protection.

## Database migration

The new schema is in `db/migrations/0011_recurring_subscriptions.sql`. It adds payment intents, subscriptions, payment history and webhook event records while preserving the existing lifetime-membership tables for compatibility.

The migration has not been applied to any shared D1 database. Apply it to a disposable/local SQLite database during validation first. Applying it to the development D1 database requires separate approval.

## Test checklist

- Checkout is rejected if the test key, test mode, enable switch or plan code is missing.
- Checkout is rejected if the configured secret is a live key.
- Unauthenticated and unverified users cannot start checkout.
- The server creates a pending intent before redirecting to Paystack.
- A browser return alone never activates membership.
- An invalid webhook signature is rejected.
- A valid signature is not sufficient on its own: transaction verification, expected amount and expected currency must also match.
- Repeated webhooks do not create duplicate subscription payments or extend the term twice.
- Monthly and annual periods are calculated correctly.
- Failed renewal events do not extend paid access.
- Cancellation/non-renewal preserves access only through the verified paid-through date.
- Admin subscription reporting does not expose API secrets or payment credentials.
- Existing registration, email verification, scholarship, admin and student workflows continue to pass.

## Not yet available

- M-Pesa recurring debits (Paystack does not support them for subscriptions).
- Cancellation controls are implemented for students and administrators in test mode. The Worker fetches the provider email token server-side and never returns or stores it in the browser or D1.
- Live payment processing.
- Production deployment or live database migration.
- Live provider plan codes, secret keys or webhook configuration.

These items must not be represented as complete until implemented and tested.
