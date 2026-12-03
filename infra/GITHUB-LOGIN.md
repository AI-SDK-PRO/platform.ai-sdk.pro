# Public GitHub login and repository workspace

This service is for all visitors, not only the operator. The homepage has a Log in action, `/login` starts GitHub OAuth, and `/workspace` is each signed-in user's Dashboard. GitHub App installation authorization is per user/account and selected repositories: one user's authorization does not expose their repositories to other users. Neon queries are scoped to the validated session user. Public BYOK chat remains usable separately without login.

App: https://github.com/apps/ai-sdk-pro. Configure the GitHub App to permit installation on **any account** when offering it to external users; a private/only-owner installation setting will not support their repository imports. Repository Contents Read-only and Metadata Read-only, plus account Email addresses Read-only, are sufficient for the current login/import functionality. Read-only limits modification of source; it does not limit the number of users. Broader write/admin permissions are unnecessary for this release even if the operator enabled them. The GitHub consent screen is authoritative.

The OAuth callback is `https://ai-sdk.pro/api/auth/callback/github`. It handles sign-in only; it is separate from the deployment webhook.

## GitHub App deployment webhook

The Cloudflare Worker currently serves `ai-sdk.pro` and `www.ai-sdk.pro`. Use this canonical Payload URL:

```text
https://ai-sdk.pro/api/github/webhook
```

Configure the GitHub App webhook with:

- **Active:** enabled
- **Content type:** `application/json`
- **SSL verification:** enabled
- **Secret:** the same random value as the production runtime secret `GITHUB_DEPLOY_WEBHOOK_SECRET`
- **Events:** Pushes and Pull requests

Do not paste a hand-written JSON body into GitHub. GitHub generates the event payload. The route verifies the HMAC from the original raw bytes using `X-Hub-Signature-256`, checks `X-GitHub-Delivery` for a UUID, and selects the event using `X-GitHub-Event`.

The current receiver accepts:

- `push`: a non-deleted branch push with a valid, non-zero 40-character commit SHA; the branch comes from `ref` and the SHA from `after`.
- `pull_request`: actions `opened`, `synchronize`, or `reopened`, with valid branch and commit data. Only same-repository pull requests are accepted; fork pull requests are ignored.

Tags, branch deletions, closed/edited pull requests, fork pull requests, and unsupported event types do not create deployment intake records. A valid event is recorded only when an enabled project matches both the GitHub App installation and repository. Pushes to the configured production branch target production; other accepted pushes and pull requests target preview slots.

Receiving a webhook records an intake row; it does not by itself run a customer build. The deployment queue consumer/build worker must be configured and running for intake rows to become jobs. See [Project deployment](./PROJECT-DEPLOYMENT.md). The endpoint also requires the `0007_deployment_intake.sql` migration and database access.

Runtime credentials are the GitHub App Client ID/Client Secret, an app-specific random Better Auth secret, and a Neon role scoped to `aisdk_pro`. Never use the task's GitHub connector token or infrastructure/AI keys as website OAuth credentials. The existing `neon_auth` schema is not modified. A migration owner must apply `apps/web/migrations/0001_platform.sql` explicitly; the app role is not an administrative migration role. `platform:migrate` runs the committed additive SQL in a transaction and needs an owner connection for migrations, not the runtime app DSN.

## Delivered data flow

A visitor signs in via GitHub and obtains a secure server session. Their dashboard lists repositories accessible through their installation of ai-sdk-pro. Import rechecks installation access, pins the default-branch commit, and saves actual repository metadata/text snapshots in Neon. It reads at most 100 eligible files, 64 KiB per file and 2 MiB total, skipping sensitive paths, binaries and dependency/vendor trees. The viewer shows pinned metadata and escaped text only. Every metadata/file route validates session and ownership; client user IDs are never accepted.

## Not a repository deployment service yet

Repository import does not execute package scripts, build containers, publish websites or run customer services. A separate isolated build/runtime worker, quota and abuse controls, deployment logs/events and per-project routing are required before an external user's Deploy action can honestly run code. Do not expose the production app's Docker socket or Neon/GitHub secrets to imported code. The VPS deployment of this platform itself is separate from deploying the visitors' repositories.
