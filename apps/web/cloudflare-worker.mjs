// OpenNext's generated Worker handles the Next.js application. This outer
// Worker applies Cloudflare Rate Limiting only to API requests, leaving pages,
// static assets, and OAuth redirects unaffected.
import handler from "./.open-next/worker.js";

function rateLimitFor(pathname, env) {
  if (pathname === "/api/auth" || pathname.startsWith("/api/auth/")) {
    return { binding: env.AUTH_RATE_LIMITER, group: "auth" };
  }
  if (pathname === "/api/chat" || pathname.startsWith("/api/chat/")) {
    return { binding: env.CHAT_RATE_LIMITER, group: "chat" };
  }
  if (pathname === "/api" || pathname.startsWith("/api/")) {
    return { binding: env.API_RATE_LIMITER, group: "api" };
  }
  return null;
}

export default {
  async fetch(request, env, ctx) {
    const { pathname } = new URL(request.url);

    // CORS preflight requests do not consume the API quota.
    if (request.method === "OPTIONS") {
      return handler.fetch(request, env, ctx);
    }

    const target = rateLimitFor(pathname, env);
    const clientIp = request.headers.get("cf-connecting-ip");

    // Cloudflare supplies this header for requests entering from the public
    // edge. If a local/test request has no client IP, leave it unthrottled.
    if (target?.binding && clientIp) {
      try {
        const { success } = await target.binding.limit({
          key: `${target.group}:${clientIp}`,
        });

        if (!success) {
          return new Response(
            JSON.stringify({
              error: "rate_limit_exceeded",
              message: "Too many requests. Please try again shortly.",
            }),
            {
              status: 429,
              headers: {
                "content-type": "application/json; charset=utf-8",
                "cache-control": "no-store",
                "retry-after": "60",
              },
            },
          );
        }
      } catch (error) {
        // Keep the app available if the rate-limit service is temporarily
        // unavailable. The Worker bindings/config remain visible in logs.
        console.error("Cloudflare rate limit check failed", error);
      }
    }

    return handler.fetch(request, env, ctx);
  },
};
