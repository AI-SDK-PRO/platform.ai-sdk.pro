# Cloudflare manual build settings

The main Next.js app deploys as Worker `platform-ai-sdk-pro` from the repository root. Use the branch `cloudflare-platform-ai-sdk-pro-ratelimit` and the commands in [NEW-ACCOUNT-DEPLOY.md](./NEW-ACCOUNT-DEPLOY.md).

The optional Git deploy platform remains a separate API Worker named `aisdkpro-platform-api-staging` plus a dispatch Worker. Its Wrangler files are under `infra/cloudflare-platform`; they now use the prepared account's D1, KV, R2, Queue and dispatch namespace.

No code in this guide changes production routes or DNS. The app config is JSONC (`apps/web/wrangler.jsonc`); don't add a competing `wrangler.toml` beside it.
