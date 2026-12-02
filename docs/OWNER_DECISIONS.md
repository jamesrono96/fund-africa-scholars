# Owner decisions required before final launch work

The platform can continue to be developed in GitHub. The owner has approved the membership policy below, but no payment provider, checkout, paid subscription, production service or live payment has been activated.

## 1. Website domain and production hosting
- Choose and purchase the custom domain.
- Confirm whether the website and API should both run under the same registrable domain.
- Approve the production Cloudflare account, Worker, D1 database and Pages/Workers deployment plan.
- Confirm the production environment is separate from development.

## 2. Email delivery
- Select an email provider that can deliver transactional messages to the countries you intend to serve.
- Choose the sender address and verify the sending domain.
- Authorize the required provider account and secret configuration outside GitHub.
- Email verification and password reset must be completed and tested before real student accounts are accepted.

## 3. Approved membership model
**Owner-approved commercial policy:**
- Monthly Plan: **USD $3 per month**.
- Annual Plan: **USD $20 per year**.
- Decided by the owner on 2 December 2026; this overrides every earlier price, including USD $2 / USD $12 and the USD $5 one-time lifetime plan. A lifetime plan is not offered.
- Both plans provide the same Premium benefits.
- Public access: free students can browse publicly available scholarship opportunities.
- An active Premium member receives protected scholarship information (full scholarship details and official application links) and **all five premium features while the membership is active**:
  1. Save/bookmark scholarships.
  2. Maintain an application tracker.
  3. Use deadline watch and reminders.
  4. Keep private application notes.
  5. Receive enhanced personalised recommendations.
- The five features are included together; there are no separate premium tiers in this approved model.
- **Payments remain disabled** until the owner gives separate, explicit approval to begin payment integration and another explicit approval to activate live payments.

The membership term and renewal/expiry state must be recorded server-side after payment is independently verified by the selected provider. A browser redirect or client-side flag must never grant membership. Monthly and annual entitlements expire on their recorded expiry date, enforced on the server. Automatic renewals, payment webhooks and real transactions are not active and require the owner's approval of the payment provider and integration. Existing accounts, payment records and legitimate membership entitlements are preserved and are never converted automatically.

Before accepting money, the owner must also:
- Select a provider that supports intended African countries and payment methods, including intended mobile-money/card options.
- **Owner-confirmed policy:** no voluntary refunds. Mandatory statutory consumer rights and payment-provider/card-network remedies remain unaffected. See [membership terms draft](MEMBERSHIP_TERMS_DRAFT.md); obtain jurisdiction-specific legal review before checkout. The draft is in [MEMBERSHIP_TERMS_DRAFT.md](MEMBERSHIP_TERMS_DRAFT.md) and requires local legal review.
- Confirm settlement/currency display, failed/pending payments, disputes and customer-support rules.
- Approve provider-specific checkout, signed webhook verification, idempotency, audit logging and membership activation tests.

No payment provider or checkout should be connected, configured or activated without that separate approval.

## 4. Owner administrator identity
- Confirm the exact email address of the owner account already registered in the private development database.
- Approve the secure one-time promotion of that account to administrator.
- This must be done against the private development database, not by editing frontend code or committing credentials.

## 5. Legal and privacy review
- Confirm the country/jurisdiction of the platform operator and the main countries in which it will actively serve students.
- Obtain qualified review of the privacy notice, terms, data-retention policy, membership terms and no-voluntary-refund membership policy and mandatory consumer-rights wording.
- Confirm the contact address for privacy requests and customer support.

## 6. Scholarship source priorities
- Approve the initial source list and priority destinations/provider types.
- Assign the people who will review scholarship candidates and verify evidence.
- Agree the re-check cadence and the process for expired or changed opportunities.

## 7. Optional AI-assisted discovery
- Decide whether to enable Cloudflare Workers AI in the development environment.
- Confirm the model available to the account and approve the use of source-page text for evidence-backed suggestions.
- AI suggestions remain unverified; human approval is mandatory.

## Final approval boundary
Production deployment, live payments, real student data collection and production secrets remain disabled until the owner explicitly approves the relevant decisions and the release gate is satisfied. Approval of the USD $3 monthly / USD $20 annual pricing policy is not permission to activate payment integration or live recurring billing. Never send passwords, API tokens or payment credentials in chat or commit them to GitHub.
