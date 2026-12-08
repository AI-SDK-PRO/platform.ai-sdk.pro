import { toNextJsHandler } from "better-auth/next-js";
import { getAuth, isAllowedAuthEndpoint } from "@/lib/auth";
import { getPlatformConfig, isTrustedMutationOrigin, jsonError, noStoreHeaders, safePlatformError, trustedPlatformOrigins } from "@/lib/platform-policy";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
type Context = { params: Promise<{ all?: string[] }> };

async function sanitize(response: Response) {
  const headers = new Headers(response.headers);
  headers.set("Cache-Control", "no-store");
  if (!(headers.get("content-type") || "").includes("application/json")) return new Response(response.body, { status: response.status, headers });
  try {
    const payload = await response.json() as Record<string, unknown>;
    delete payload.token;
    if (payload.session && typeof payload.session === "object") delete (payload.session as Record<string, unknown>).token;
    return Response.json(payload, { status: response.status, headers });
  } catch { return jsonError("Authentication response could not be read.", 500); }
}

function sanitizeSession(payload: unknown): Response {
  if (payload && typeof payload === "object" && !Array.isArray(payload)) {
    const safePayload = { ...(payload as Record<string, unknown>) };
    delete safePayload.token;
    const session = safePayload.session;
    if (session && typeof session === "object" && !Array.isArray(session)) {
      const safeSession = { ...(session as Record<string, unknown>) };
      delete safeSession.token;
      safePayload.session = safeSession;
    }
    return Response.json(safePayload, { headers: noStoreHeaders() });
  }
  return Response.json(payload, { headers: noStoreHeaders() });
}

async function handle(request: Request, context: Context) {
  const path = (await context.params).all?.join("/") ?? "";
  if (!isAllowedAuthEndpoint(request.method, path)) return jsonError("Unsupported authentication operation.", 404);
  if (request.method === "POST" && !isTrustedMutationOrigin(request)) return jsonError("Invalid request origin.", 403);
  try {
    if (path === "callback/google" || path === "callback/github" || path === "github/callback") {
      const callbackRequest = path === "github/callback"
        ? new Request(new URL("/api/auth/callback/github" + new URL(request.url).search, request.url), {
            method: request.method,
            headers: request.headers,
          })
        : request;
      return await toNextJsHandler(getAuth())[request.method as "GET" | "POST"](callbackRequest);
    }
    if (path === "get-session") {
      const session = await getAuth().api.getSession({ headers: request.headers, query: { disableRefresh: true } });
      return sanitizeSession(session);
    }
    if (path === "sign-in/social") {
      let body: unknown;
      try { body = await request.json(); } catch { return jsonError("Invalid sign-in request.", 400); }
      if (!body || typeof body !== "object" || Array.isArray(body)) return jsonError("Invalid sign-in request.", 400);
      const input = body as Record<string, unknown>;
      const provider = input.provider;
      if ((provider !== "google" && provider !== "github") || Object.keys(input).some(key => !["provider", "callbackURL", "errorCallbackURL", "newUserCallbackURL"].includes(key)))
        return jsonError("Only Google or GitHub sign-in is available.", 400);
      if (provider === "github" && !getPlatformConfig().githubConfigured)
        return jsonError("GitHub sign-in is not configured.", 503);
      for (const key of ["callbackURL", "errorCallbackURL", "newUserCallbackURL"]) {
        if (input[key] === undefined) continue;
        if (typeof input[key] !== "string" || !trustedPlatformOrigins().includes(new URL(input[key] as string, request.url).origin))
          return jsonError("Invalid sign-in redirect.", 400);
      }
      const headers = new Headers(request.headers);
      headers.set("content-type", "application/json");
      const safeBody = { ...input, provider };
      const forwarded = new Request(request.url, { method: "POST", headers, body: JSON.stringify(safeBody) });
      return sanitize(await toNextJsHandler(getAuth()).POST(forwarded));
    }
    return sanitize(await toNextJsHandler(getAuth())[request.method as "GET" | "POST"](request));
  } catch (error) {
    const safe = safePlatformError(error);
    return jsonError(safe.message, safe.status);
  }
}

export const GET = handle;
export const POST = handle;
