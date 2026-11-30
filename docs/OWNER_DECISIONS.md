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

## 3. Owner-approved recurring membership model (2026-11-30)

**Owner-approved commercial policy:**
- Free access remains available for browsing public scholarship previews.
- Premium monthly subscription: **KES 250 or USD $2**, billed monthly.
- Premium annual subscription: **KES 2,000 or USD $15**, billed annually.
- **No free trial.**
- The same five premium features are included in both plans:
  1. Save/bookmark scholarships.
  2. Maintain an application tracker.
  3. Use deadline watch and in-dashboard reminders.
  4. Keep private application notes.
  5. Receive enhanced personalised recommendations.
- Subscription access is granted only after authoritative server-side verification of the provider payment.
- Card-based recurring billing is the initial automated renewal method. Paystack's subscription feature supports cards (and Direct Debit in Nigeria), not M-Pesa recurring debits; an M-Pesa renewal must be a separately initiated payment and is not part of this first implementation.
- Failed renewals must not erase payment history. Keep access only through the verified paid-through date; a short grace period must not be granted unless the owner separately approves it.
- Cancellation/non-renewal must preserve access through the already-paid period, subject to provider event confirmation and applicable law.
- **Development integration is authorised in test mode only.** The test integration must reject live API keys and must not accept or process real money.
- **Live payments, production credentials, production deployment and changes to the live website remain disabled** until the owner gives separate, explicit approval.

The initial development checkout uses Paystack test plans for KES monthly (KES 250), KES annual (KES 2,000), USD monthly ($2) and USD annual ($15). Test plan codes and a Paystack test secret must be configured only in the development environment. Do not commit API secrets or plan credentials to GitHub.

Before accepting money, the owner must also:
- Complete Jaro Tech business registration and Paystack merchant verification.
- Confirm bank settlement and multi-currency settlement arrangements with Paystack and the bank.
- Obtain jurisdiction-specific legal review of subscription renewal, cancellation, refunds, no-voluntary-refund policy, privacy notice and mandatory consumer rights.
- Confirm customer support contact details and billing reminders.
- Approve live payment activation separately after test results are reviewed.

The earlier USD $5 lifetime proposal is superseded for new memberships by this recurring model. Any already-valid lifetime entitlement must remain honoured; do not silently convert it to a time-limited subscription.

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
Production deployment, live payments, real student data collection and production secrets remain disabled until the owner explicitly approves the relevant decisions and the release gate is satisfied. Approval of the recurring subscription pricing and test-mode integration is not permission to activate live payments or deploy. Never send passwords, API tokens or payment credentials in chat or commit them to GitHub.
