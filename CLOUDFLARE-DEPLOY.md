# Cloudflare deployment guide

The repository branch `cloudflare-new-account-manual-deploy` is prepared for the new Cloudflare account. Deployment is manual; this branch does not deploy, merge to `main`, change production DNS, or stop the current DigitalOcean app.

Follow the step-by-step guide here:

[`infra/cloudflare-platform/NEW-ACCOUNT-DEPLOY.md`](infra/cloudflare-platform/NEW-ACCOUNT-DEPLOY.md)

The main Next.js app is deployed separately to an isolated Workers preview. The optional platform API and dispatcher require additional Cloudflare resources and secrets. Keep the existing app online until you have deployed and verified the preview yourself.

Important current limitation: the web app still uses Neon PostgreSQL for Better Auth and application data. The platform's D1 database stores deployment-platform metadata; it is not a replacement for the web app database.

No production custom domain, wildcard route, or DNS cutover is configured by this repository branch.
