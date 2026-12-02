# Cloudflare deployment guide

The branch `cloudflare-platform-ai-sdk-pro-ratelimit` prepares the main web Worker and its platform bindings for the new Cloudflare account. Follow [the manual deployment guide](infra/cloudflare-platform/NEW-ACCOUNT-DEPLOY.md).

The Wrangler name is `platform-ai-sdk-pro`. It deploys only to the account's `workers.dev` hostname; this branch does not attach `ai-sdk.pro` or `www.ai-sdk.pro`, change production DNS, or stop the current DigitalOcean application. The Cloudflare Git integration may build/deploy automatically if you select this branch as its production branch.

The app's Better Auth and application data still require `NEON_DATABASE_URL`; the D1 database is for platform metadata and does not replace Neon.
