# Public GitHub login and repository workspace

This service is for all visitors, not only the operator. The homepage has a Log in action, `/login` starts GitHub OAuth, and `/workspace` is each signed-in user's Dashboard. GitHub App installation authorization is per user/account and selected repositories: one user's authorization does not expose their repositories to other users. Neon queries are scoped to the validated session user. Public BYOK chat remains usable separately without login.

App: https://github.com/apps/ai-sdk-pro. Configure the GitHub App to permit installation on **any account** when offering it to external users; a private/only-owner installation setting will not support their repository imports. Repository Contents Read-only and Metadata Read-only, plus account Email addresses Read-only, are sufficient for the current login/import functionality. Read-only limits modification of source; it does not limit the number of users. Broader write/admin permissions are unnecessary for this release even if the operator enabled them. The GitHub consent screen is authoritative.

The OAuth callback is `https://ai-sdk.pro/api/auth/callback/github`. It handles sign-in only; it is separate from both webhook endpoints below.

## Two webhook receivers

There are two code paths with the same URL path but different hosts, secrets, and behavior. Do not mix their settings.

### Web app intake (does not start a build job)

The production web Worker serves `ai-sdk.pro` and `www.ai-sdk.pro`. Its endpoint is:

```text
https://ai-sdk.pro/api/github/webhook
```

It uses the runtime secret `GITHUB_DEPLOY_WEBHOOK_SECRET`, verifies `X-Hub-Signature-256` against the original raw body, and checks `X-GitHub-Delivery`. It accepts non-deleted branch pushes and same-repository pull requests with actions `opened`, `synchronize`, or `reopened`. It records eligible events in the Neon deployment-intake table when an enabled project matches the GitHub App installation and repository. The intake table has no running build consumer in this web-app path, so this endpoint does not create Cloudflare build jobs.

### Cloudflare deployment API (the queue-backed job path)

The intended API Worker endpoint is:

```text
https://aisdkpro-platform-api-staging.ai-sdk-pro.workers.dev/api/github/webhook
```

It uses the runtime secret `GITHUB_WEBHOOK_SECRET` and currently accepts **Pushes only**. GitHub generates the standard push body; do not paste or invent a JSON payload. The receiver verifies `X-Hub-Signature-256`, validates `X-GitHub-Delivery`, then reads `installation.id`, `repository.id`, `ref`, `after`, and `deleted`. It queues a deployment only for a matching project with auto-deploy enabled. Tags and deleted branches are ignored.

**This endpoint is not live yet.** At the time of verification, the Cloudflare account has the main `platform-ai-sdk-pro` Worker and `container`, but no `aisdkpro-platform-api-staging` Worker. Deploy that API Worker, configure its `GITHUB_WEBHOOK_SECRET` and required D1/Queue/Workflow bindings, and verify its `/health` endpoint before changing the GitHub App Payload URL or enabling the webhook. Until then, pointing GitHub to this URL cannot start jobs.

For the GitHub App webhook configuration, use Content type `application/json`, keep SSL verification enabled, set the secret to the matching runtime secret for the selected receiver, and subscribe only to the events that receiver accepts. The API Worker queue path needs Pushes only. Do not send a custom payload body; GitHub constructs it. Never use the OAuth callback URL as a webhook URL.

## Runtime credentials

Runtime credentials are the GitHub App Client ID/Client Secret, an app-specific random Better Auth secret, and a Neon role scoped to `aisdk_pro`. Never use the task's GitHub connector token or infrastructure/AI keys as website OAuth credentials. The existing `neon_auth` schema is not modified. A migration owner must apply `apps/web/migrations/0001_platform.sql` explicitly; the app role is not an administrative migration role. `platform:migrate` runs the committed additive SQL in a transaction and needs an owner connection for migrations, not the runtime app DSN.

## Delivered data flow

A visitor signs in via GitHub and obtains a secure server session. Their dashboard lists repositories accessible through their installation of ai-sdk-pro. Import rechecks installation access, pins the default-branch commit, and saves actual repository metadata/text snapshots in Neon. It reads at most 100 eligible files, 64 KiB per file and 2 MiB total, skipping sensitive paths, binaries and dependency/vendor trees. The viewer shows pinned metadata and escaped text only. Every metadata/file route validates session and ownership; client user IDs are never accepted.

## Deployment limits

Repository import itself does not execute package scripts, build containers, publish websites or run customer services. The optional Cloudflare deployment API has a D1/Queue/Workflow/BuildSandbox implementation in the repository, but it must be deployed and validated before enabling project deployments. Do not expose the production app's Docker socket or Neon/GitHub secrets to imported code. The VPS deployment of this platform itself is separate from deploying the visitors' repositories.
