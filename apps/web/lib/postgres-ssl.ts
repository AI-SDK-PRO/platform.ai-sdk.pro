export type PostgresSslOption =
  | "verify-full"
  | { rejectUnauthorized: false }
  | false;

// DigitalOcean managed Postgres serves a self-signed certificate chain, so
// strict identity verification fails with SELF_SIGNED_CERT_IN_CHAIN. Neon (or
// any publicly-signed endpoint) keeps the strict default.
export function resolvePostgresSsl(databaseUrl: string): PostgresSslOption {
  let hostname = "";
  let sslmode: string | null = null;
  try {
    const parsed = new URL(databaseUrl);
    hostname = parsed.hostname;
    sslmode = parsed.searchParams.get("sslmode");
  } catch {
    return "verify-full";
  }
  const mode = sslmode?.toLowerCase() ?? null;
  if (mode === "disable") return false;
  if (mode === "verify-full" || mode === "verify-ca") return "verify-full";
  if (
    mode === "require" ||
    mode === "prefer" ||
    mode === "allow" ||
    mode === "no-verify"
  ) {
    return { rejectUnauthorized: false };
  }
  if (!mode && hostname.endsWith(".ondigitalocean.com")) {
    return { rejectUnauthorized: false };
  }
  return "verify-full";
}
