# Historical Cloudflare platform assembly — 2026-11-16

> This document describes a **previous Cloudflare account** and is retained only as historical context. Its account ID, resources, worker URLs, routes, and secrets are not the target for the current setup. Use [NEW-ACCOUNT-DEPLOY.md](./NEW-ACCOUNT-DEPLOY.md) for the current account and manual deployment steps.

Staging account `2d92bd5b25768fa9093d6adc0a8887fc` (same zone `ai-sdk.pro`).

## Mapped resources

| Resource | Name | ID |
| --- | --- | --- |
| D1 | `aisdkpro-platform-staging` | `69978225-4049-47f6-b761-b402b73cdda3` |
| KV | `aisdkpro-platform-staging-routes` | `758c9c8189e14c96978c9ea8d9b9bf94` |
| R2 | `aisdkpro-platform-staging-builds` | (bucket name binding) |
| Queue | `aisdkpro-platform-staging-deploy` | producer/consumer on API worker |
| Queue DLQ | `aisdkpro-platform-staging-dead` | configured on consumer |
| WfP dispatch NS | `aisdkpro-platform-staging` | `a15e8723-aeed-4301-bd64-e5f3ab268700` |

## Previous Workers

| Worker | URL / trigger |
| --- | --- |
| `aisdkpro-platform-api-staging` | Custom domain `https://deploy-staging.ai-sdk.pro` |
| `aisdkpro-platform-dispatch-staging` | Zone route `urban-couscous-deploy-test.ai-sdk.pro/*` (pilot) |

The notes below document prior-account operations only. Do not copy these values into the new account.

## Previous operator notes

1. D1 migration bookkeeping — schema tables already existed remotely in the previous account.
2. Project hostnames — the previous setup used a pilot Worker route. Review production DNS and existing routes before any future wildcard.
3. Custom domains (Cloudflare for SaaS) — the previous setup used its own SaaS zone configuration.
4. GitHub App — callback/webhook URLs were associated with the previous staging hostname.

## Previous unified workspace rollout gate (2026-11-17)

The previous Staging Worker was expected to be updated from approved source before first-party Workspace Deploy could be used. Its notes mention `PLATFORM_BRIDGE_SECRET`, `PLATFORM_BRIDGE_ENABLED=false`, and `PROJECT_ROUTING_READY=false`. These are historical notes; use the current guide and the checked-in new-account Wrangler configs for present values.
