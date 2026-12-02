# ai-sdk.pro · Cloudflare deployment platform

## Current setup

Use [NEW-ACCOUNT-DEPLOY.md](./NEW-ACCOUNT-DEPLOY.md) for the current account, preview URLs, resource mapping, missing setup, and manual deployment steps.

This branch targets the new Cloudflare account. It does not deploy, merge to `main`, change production DNS, attach `ai-sdk.pro` or `www.ai-sdk.pro`, or stop the current DigitalOcean application. Deploy the main Next.js web app as an isolated workers.dev preview first. The platform API and dispatcher are optional separate deployables.

The previous-account notes in [ASSEMBLY-STATE.md](./ASSEMBLY-STATE.md) are historical. Do not copy their account ID, resource IDs, hostnames, or routes into this setup.

## Platform components

| Component | Purpose |
| --- | --- |
| Main web Worker | Next.js dashboard and application UI |
| API Worker | GitHub App OAuth, project settings, environment variables, signed webhook and queue coordination |
| Workflow and build sandbox | Reads a selected commit, builds supported project types, records status and artifacts |
| Dispatch Worker | Routes project hostnames to published user Workers |
| D1 | Deployment-platform users, projects, deployment history and metadata |
| KV, R2, Queues | Host routing, artifacts and asynchronous deploy work |

The main web app still depends on Neon PostgreSQL for Better Auth and application data. The platform's D1 database does not replace Neon; this branch does not migrate that application database.

## Current feature limits

- Static HTML deployment is the supported baseline.
- Astro and Next.js static builds require separate sandbox and egress validation before enabling framework builds.
- Server-side rendering, API routes, arbitrary user Worker code and build-time project secrets are not enabled by default.
- Keep platform feature gates disabled until you have manually deployed and checked the isolated preview.

Do not enable a wildcard route over the current production application. Review existing DNS and routes before any future custom-domain cutover.

## References

- [Workers for Platforms dynamic dispatch](https://developers.cloudflare.com/cloudflare-for-platforms/workers-for-platforms/configuration/dynamic-dispatch/)
- [User Worker static assets upload](https://developers.cloudflare.com/cloudflare-for-platforms/workers-for-platforms/configuration/static-assets/)
- [Cloudflare Sandbox security](https://developers.cloudflare.com/sandbox/concepts/security/)
- [Cloudflare for SaaS Worker fallback origin](https://developers.cloudflare.com/cloudflare-for-platforms/cloudflare-for-saas/start/advanced-settings/worker-as-origin/)
