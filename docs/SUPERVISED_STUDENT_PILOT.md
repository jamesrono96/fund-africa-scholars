# Supervised student pilot (development only)

## Purpose

This is a limited usability and workflow test with a small group of real students. It is **not** the public launch, production service, or paid-membership launch. The website and API remain on the development environment and development D1 database. Payments and checkout remain disabled.

## Important current limitations

- Email verification and password reset code is implemented but is not live until Resend is configured, migration 0009 is applied to development D1, and end-to-end delivery tests pass. Until then, students must understand that an account email is not verified and must not use a password they use elsewhere.
- The five premium features remain behind the Premium-membership server gate (Monthly USD $3 or Annual USD $20). No payment is collected and no fake payment or paid membership should be created. The pilot can test public browsing, account registration/sign-in, profile editing and sign-out. Premium features cannot be treated as available until a separately approved pilot entitlement is implemented.
- The directory must contain only scholarships that an administrator has checked against the provider's official source and published through the seven-item evidence checklist. Never add fictional or sample opportunities to the public directory.
- Do not use the development environment for identity documents, financial details, passport numbers, national ID numbers, home addresses, phone numbers, school records, grades, disability/health details or other sensitive information.

## Before inviting students

1. The pilot operator is **James Rono, owner of Fund Africa Scholars**. The contact address for pilot privacy and data requests is **fundafricanscholars@gmail.com**. Before inviting students, publish and show them a short pilot privacy notice that names James Rono as operator, explains what account data is collected, why it is collected, who can access it, how long it is kept, and how a student can request access or deletion. Pilot accounts and associated test data will be retained for **14 days (two weeks) after the pilot ends**, then deleted, subject to applicable legal requirements. Publish this retention period in the privacy notice. Do not invite students until the privacy notice is complete.
2. Obtain informed, voluntary participation. Explain that this is a development test, not a live scholarship application service, and that students should continue to verify and apply directly through official scholarship providers.
3. If any participant is under 18, obtain the required parent/guardian permission and follow the applicable school safeguarding and child-data rules before account creation. Do not assume a teacher's invitation alone is sufficient consent.
4. Use a small supervised group first (suggested: 5–10 participants), not a whole-school rollout.
5. Give each participant a pilot alias and a test-only email account controlled by the participant or supplied for the test. Use a unique password that is not used for school, email, banking or other services. Do not collect or write passwords down.
6. Ask participants to enter only the minimum profile details needed for the test. A pilot alias can be used as the displayed name; country and study preferences can be omitted unless required for a specific test.
7. The owner should confirm the development API and database are still the configured targets before the session. Do not connect the pilot to production or use production credentials.

## Student test sequence

1. Open https://fundafricascholars.com/ and confirm the site is clearly identified as a pilot/development test before entering any account details.
2. Browse the homepage, directory and scholarship details without signing in.
3. Search for a scholarship and inspect its official provider link. Confirm the provider's own website is the final authority.
4. Create an account using the pilot alias, test-only email and unique password.
5. Sign out, sign in again, and check that the account session works.
6. Open the dashboard and edit only the permitted test profile fields.
7. Confirm the free-account message explains that premium features require a Premium membership (USD $3 per month or USD $20 per year) and that no payment is being requested during this pilot.
8. Sign out and close the browser. Do not share the account with another participant.

## Feedback to collect

Collect usability feedback without collecting account credentials or sensitive personal data:
- Device and browser (for example, Android Chrome or Windows Edge)
- Page or feature tested
- Steps taken
- What the student expected
- What actually happened
- A screenshot only after checking that it contains no email address, personal details, tokens or other private data

Record issues using participant codes such as P01 and P02, not student names. Delete test accounts and associated test data no later than **14 days (two weeks) after the pilot ends**, subject to the published retention notice and any applicable legal requirements. Honour earlier valid deletion requests where applicable.

## Owner checks after each session

- Check GitHub Actions for failed validation or smoke checks.
- Review the development admin dashboard for unexpected accounts or activity.
- Do not promote any student to administrator.
- Do not create paid memberships manually or alter payment records to unlock features.
- Remove test accounts when no longer needed and document the deletion.
- Pause the pilot immediately if students see another user's data, encounter a security issue, or are asked to provide sensitive information.

## What this pilot does not approve

This guide does not approve production deployment, general collection of real student personal information, email marketing, scholarship application submissions on behalf of students, checkout, payment processing or live membership sales. Those require separate owner decisions and completion of the release gate.
