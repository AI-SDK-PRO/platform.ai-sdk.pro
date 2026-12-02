# Cloudflare manual deployment settings

This repository uses separate deployables. The app preview and the optional Git deploy platform are not deployed together.

## Main Next.js web app

Deploy from the repository root using the commands in [NEW-ACCOUNT-DEPLOY.md](./NEW-ACCOUNT-DEPLOY.md). Target Worker: `aisdkpro-web-staging` in the new account. Its workers.dev URL is isolated; do not attach production domains during the initial deploy.

## Optional platform API and dispatcher

| Setting | Value |
| --- | --- |
| Repository | `AI-SDK-PRO/platform.ai-sdk.pro` |
| Branch | `cloudflare-new-account-manual-deploy` |
| Root directory | `infra/cloudflare-platform` |
| Build command | Leave empty; Wrangler bundles the Worker |
| API deploy command | `npx wrangler deploy --config wrangler.jsonc` |
| Dispatcher deploy command | `npx wrangler deploy --config wrangler.dispatch.jsonc` |
| API Worker | `aisdkpro-platform-api-staging` |
| Dispatcher Worker | `aisdkpro-platform-dispatch-staging` |

Before deploying the API/dispatcher, create a KV namespace and the dead-letter queue described in the new-account guide, then replace the KV placeholder in both Wrangler configs. Configure secrets directly in Cloudflare. Do not commit credentials.

No automatic deployment is configured by this guide. The previous account instructions in [ASSEMBLY-STATE.md](./ASSEMBLY-STATE.md) are historical and do not describe the target account.

## Database note

The app's Better Auth and application data still use Neon PostgreSQL through `NEON_DATABASE_URL`. The new account's D1 database is for platform metadata only. This branch does not migrate the app database.
