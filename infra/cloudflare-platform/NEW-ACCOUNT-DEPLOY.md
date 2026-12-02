# Deploy to the new Cloudflare account manually

This branch prepares the repository for the new Cloudflare account. It does **not** deploy, change production DNS, or stop the current DigitalOcean app.

## Target account and existing resources

Cloudflare account: `sdkbank-815` (`81586cba2b970316c2e48877328f9e0d`)  
Zone: `ai-sdk.pro` (`658ad4c9523720b80138974f3782928f`)

| Purpose | Existing resource | Value |
| --- | --- | --- |
| Main web preview | Worker to be created on first deploy | `aisdkpro-web-staging` |
| Platform API preview | Worker to be created on first deploy | `aisdkpro-platform-api-staging` |
| Dispatch | Workers for Platforms namespace | `check-out_dispatch` |
| Metadata | D1 database | `porgrass_ai-sdk-pro` (`65a602fa-5863-40e1-bd1e-2bcd8a2e6cb9`) |
| Build artifacts | R2 bucket | `bugget` |
| Deploy events | Queue | `queuesc` |
| Route lookup | KV namespace | **Not created yet** |
| Dead-letter queue | Queue | **Not created yet** |

The deployment preview URLs are:
- Web: `https://aisdkpro-web-staging.sdkbank-815.workers.dev`
- API: `https://aisdkpro-platform-api-staging.sdkbank-815.workers.dev`

The Wrangler files contain a deliberate KV placeholder. Before deploying, create a KV namespace in this account, then replace `REPLACE_WITH_NEW_ACCOUNT_KV_NAMESPACE_ID` in both `apps/web/wrangler.jsonc`? No: replace it in `infra/cloudflare-platform/wrangler.jsonc` and `infra/cloudflare-platform/wrangler.dispatch.jsonc`. Also create the dead-letter queue named `aisdkpro-platform-staging-dead`. Do not create duplicates of the existing D1, R2, queue, or dispatch namespace.

## 1. Deploy the main web app preview

From the repository root, with Node.js 22 and Bun available:

```bash
bun install --no-frozen-lockfile
npm run cloudflare:build
npm run cf:dry-run --workspace=apps/web
npm run cloudflare:deploy
```

This deploys the Next.js app to the isolated `aisdkpro-web-staging` Worker. It does not add `ai-sdk.pro` or `www.ai-sdk.pro` as routes.

Set the Worker runtime variables/secrets in Cloudflare before checking login. The app still expects `NEON_DATABASE_URL` for its Better Auth/Postgres data, plus `BETTER_AUTH_SECRET`, Google OAuth credentials and any enabled app credentials. Register the callback URI that the deployed app actually uses. The code can use `GOOGLE_REDIRECT_URI`; otherwise Better Auth uses its callback path under the configured `BETTER_AUTH_URL`. For GitHub login/repository access, register the callback path expected by the app. Do not paste secret values into GitHub.

## 2. Deploy the platform API and dispatcher (optional platform feature)

The site preview can be deployed and reviewed independently. If you also want the in-repo Git deploy platform, first complete the missing KV and dead-letter queue setup above. Then:

```bash
cd infra/cloudflare-platform
npm ci
npm run check
npm run dry-run
npx wrangler d1 migrations apply DB --config wrangler.jsonc --remote
npx wrangler deploy --config wrangler.jsonc
npx wrangler deploy --config wrangler.dispatch.jsonc
```

The D1 database is currently empty. Apply its migrations once to that database. The API/dispatcher need their Worker secrets configured in Cloudflare, including `GITHUB_APP_PRIVATE_KEY`, `GITHUB_CLIENT_SECRET`, `GITHUB_WEBHOOK_SECRET`, `ENCRYPTION_KEY`, `CLOUDFLARE_DEPLOY_TOKEN`, and `PLATFORM_BRIDGE_SECRET`. Enter these through Wrangler's interactive secret prompts or the Cloudflare dashboard; never commit them. Keep the feature gates `PLATFORM_BRIDGE_ENABLED`, `PROJECT_ROUTING_READY`, and `PUBLIC_DEPLOY_ENABLED` disabled until you have completed your own smoke checks and routing setup.

GitHub App staging URLs, if using the platform API:
- Callback: `https://aisdkpro-platform-api-staging.sdkbank-815.workers.dev/auth/github/callback`
- Webhook: `https://aisdkpro-platform-api-staging.sdkbank-815.workers.dev/api/github/webhook`

## Important: database is still external

This repository change updates Cloudflare Worker/resource targeting. It does **not** migrate Better Auth or the web app's application data off Neon. `NEON_DATABASE_URL` remains required by the current application code. The platform D1 database above is for deployment-platform metadata and does not replace the app's Neon database.

## Safe cutover order

1. Deploy and review the workers.dev preview.
2. Confirm pages, API, Google sign-in, GitHub connection and database behavior.
3. Only after that, add the production custom domains/routes yourself and verify them.
4. Keep the DigitalOcean app running until the Cloudflare version and domain cutover are confirmed.

No production domain route or DNS change is included in this branch.
