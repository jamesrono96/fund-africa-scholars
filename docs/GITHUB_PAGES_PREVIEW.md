# Preview deployment status

## Current status: isolated preview not configured

The repository's existing GitHub Pages workflow deploys to the Pages site configured in repository settings. The documentation and repository configuration identify the public website domain as:

https://fundafricascholars.com/

This is a shared public hostname, not a separate preview site. The current Cloudflare Worker configuration also routes to:

https://api.fundafricascholars.com

That API hostname is shared with the public website. The configured D1 database identity has not been independently confirmed as a separate preview database. Therefore, do not treat the current Pages/Worker/D1 combination as an isolated test environment.

## Safety changes

- GitHub Pages deployment no longer runs automatically on pushes to `main`; it requires an explicit manual confirmation.
- Worker deployment no longer runs automatically on pushes to `main`.
- The Worker deployment workflow refuses to run while `wrangler.toml` still contains the shared public API hostname.
- The former authentication smoke test that wrote a temporary account through the shared API has been removed from the Worker deployment workflow.
- No deployment or database migration is performed by the development review branch.

## What must exist before a temporary live preview

1. A separate Cloudflare Pages project, for example `fund-africa-scholars-preview`, with its own `.pages.dev` preview address.
2. A separate Cloudflare Worker deployed to a unique `.workers.dev` hostname (not `api.fundafricascholars.com`).
3. A new D1 database dedicated to preview testing. It must not reuse the current configured database ID.
4. Preview-only allowed origins and API base configuration so the preview website talks only to the preview Worker.
5. Synthetic test accounts and a preview-only admin setup. Do not use real student records or passwords.

The preview can then be deployed and tested without replacing the public website or connecting to its database.

## Manual deployment of the existing shared Pages site

The workflow named **GitHub Pages preview** is now manual-only and asks for the exact confirmation string `deploy-shared-site`. Running it updates the repository's configured Pages site, which may be the public website. Do not run it to create a temporary preview.

## Payments

Payment processing, checkout, webhooks and automatic renewal remain disabled.
