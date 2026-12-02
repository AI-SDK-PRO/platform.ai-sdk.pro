# Deploy the platform worker manually

Branch: `cloudflare-platform-ai-sdk-pro-ratelimit`  
Account: `sdkbank-815` (`81586cba2b970316c2e48877328f9e0d`)  
Zone: `ai-sdk.pro` (`658ad4c9523720b80138974f3782928f`)  
Workers.dev subdomain: `ai-sdk-pro`

This branch updates the repository configuration only. It does not deploy, merge to `main`, change production DNS, or stop the DigitalOcean app. The configured Wrangler file for the web app is `apps/web/wrangler.jsonc`; there is no separate `wrangler.toml` for this app.

## Worker and bound resources

| Purpose | Name / binding |
| --- | --- |
| Main Next.js Worker | `platform-ai-sdk-pro` |
| Preview URL | `https://platform-ai-sdk-pro.ai-sdk-pro.workers.dev` |
| Platform API Worker | `aisdkpro-platform-api-staging` |
| Dispatch namespace | `check-out_dispatch` |
| D1 | `porgrass_ai-sdk-pro` |
| KV routes | `ade5b8f5d1694d00a33f49e50277550c` |
| R2 | `bugget` |
| Queue | `queuesc` |
| Rate limits | `API_RATE_LIMITER`, `AUTH_RATE_LIMITER`, `CHAT_RATE_LIMITER` |

The main Worker's Wrangler config contains the bindings you supplied (AI Search, AI, Browser, Containers/service, dispatch, email, Flags, Images, KV, Media, version metadata, VPC, D1, Queue, R2, Stream) and the three rate-limit bindings. The API and dispatcher configs reuse the supplied KV namespace with the binding names their code expects.

## Rate limit behavior

A custom outer Worker applies limits before the Next.js/OpenNext handler, only for `/api/*` requests. It does not rate-limit pages, static assets, or OAuth redirects.

| API group | Default limit | Key |
| --- | ---: | --- |
| Other API routes | 120 requests per 60 seconds | Cloudflare client IP |
| `/api/auth/*` | 10 requests per 60 seconds | Cloudflare client IP |
| `/api/chat/*` | 30 requests per 60 seconds | Cloudflare client IP |

These use namespace IDs `81586001`–`81586003`. Cloudflare's Workers Rate Limiting API is approximate per Cloudflare location; it is not a strict global quota. The app fails open if a rate-limit check errors, to avoid taking the site offline. The thresholds can be adjusted in `apps/web/wrangler.jsonc` and the wrapper in `apps/web/cloudflare-worker.mjs`.

## Configure Cloudflare Workers Builds

In the Git connection settings, choose branch `cloudflare-platform-ai-sdk-pro-ratelimit`. In the build form use:

| Setting | Value |
| --- | --- |
| Worker/project name | `platform-ai-sdk-pro` |
| Root directory | `/` |
| Build command | `npm run cloudflare:build` |
| Deploy command | `npm run cf:deploy --workspace=apps/web` |
| Preview command | `npm run cf:preview --workspace=apps/web` |

Cloudflare Workers Builds may automatically build and deploy commits pushed to the selected production branch. Disable Preview builds if you do not want other branches to create previews. The Worker has `workers_dev` enabled and no production custom-domain route in this config.

## App runtime configuration

Set runtime secrets in Cloudflare, not GitHub: `NEON_DATABASE_URL`, `BETTER_AUTH_SECRET`, Google OAuth credentials and any other enabled backend credentials. The web app's Better Auth/Postgres data still uses Neon; this branch does not migrate it to D1. For Google OAuth, register the callback used by the deployed app/config. Keep production callbacks for the later domain cutover.

## Deploy and cut over

1. Deploy this branch to the Worker preview and review its Workers Builds logs.
2. Configure runtime secrets and verify login, chat and API behavior.
3. Add `ai-sdk.pro` and `www.ai-sdk.pro` only after the preview is verified.
4. Keep the DigitalOcean app online until you verify Cloudflare and complete your own DNS cutover.
