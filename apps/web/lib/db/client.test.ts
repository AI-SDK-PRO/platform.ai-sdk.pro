import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
const { postgres, drizzle } = vi.hoisted(() => ({
  postgres: vi.fn(),
  drizzle: vi.fn(),
}));
vi.mock("postgres", () => ({ default: postgres }));
vi.mock("drizzle-orm/postgres-js", () => ({ drizzle }));

import { getPlatformDb, resetDatabaseClientsForTests } from "./client";

beforeEach(async () => {
  await resetDatabaseClientsForTests();
  vi.resetAllMocks();
  vi.stubEnv(
    "NEON_DATABASE_URL",
    "postgres://fixture:fixture@localhost/fixture"
  );
});
afterEach(async () => { await resetDatabaseClientsForTests(); vi.unstubAllEnvs(); });

describe("authentication database persistence", () => {
  it("uses the configured connection string with strict ssl by default", () => {
    vi.stubEnv(
      "NEON_DATABASE_URL",
      "postgres://fixture:fixture@neon.example/integration"
    );
    postgres.mockReturnValue({ end: vi.fn().mockResolvedValue(undefined) });
    drizzle.mockReturnValue({ select: vi.fn() });
    expect(getPlatformDb()).not.toBeNull();
    expect(postgres).toHaveBeenCalledWith(
      "postgres://fixture:fixture@neon.example/integration",
      expect.objectContaining({ prepare: false, ssl: "verify-full" })
    );
  });
  it("returns no database when it is not configured", () => {
    vi.stubEnv("NEON_DATABASE_URL", "");
    vi.stubEnv("DATABASE_URL", "");
    expect(getPlatformDb()).toBeNull();
    expect(postgres).not.toHaveBeenCalled();
  });

  it("disables certificate verification for DigitalOcean managed databases", () => {
    vi.stubEnv(
      "NEON_DATABASE_URL",
      "postgresql://doadmin:secret@db-postgresql-sgp1-12345-do-user-1-0.b.db.ondigitalocean.com:25060/defaultdb"
    );
    postgres.mockReturnValue({ end: vi.fn().mockResolvedValue(undefined) });
    drizzle.mockReturnValue({ select: vi.fn() });
    expect(getPlatformDb()).not.toBeNull();
    expect(postgres).toHaveBeenCalledWith(
      expect.stringContaining("db.ondigitalocean.com"),
      expect.objectContaining({ ssl: { rejectUnauthorized: false } })
    );
  });

  it("falls back to DATABASE_URL when NEON_DATABASE_URL is unset", () => {
    vi.stubEnv("NEON_DATABASE_URL", "");
    vi.stubEnv(
      "DATABASE_URL",
      "postgresql://doadmin:secret@private-db-1.db.ondigitalocean.com:25060/db"
    );
    postgres.mockReturnValue({ end: vi.fn().mockResolvedValue(undefined) });
    drizzle.mockReturnValue({ select: vi.fn() });
    expect(getPlatformDb()).not.toBeNull();
    expect(postgres).toHaveBeenCalledWith(
      expect.stringContaining("ondigitalocean.com"),
      expect.objectContaining({ ssl: { rejectUnauthorized: false } })
    );
  });

  it("propagates an invalid connection configuration instead of faking writes", () => {
    postgres.mockImplementation(() => {
      throw new Error("Invalid connection");
    });
    expect(() => getPlatformDb()).toThrow("Invalid connection");
    expect(drizzle).not.toHaveBeenCalled();
  });

  it("does not replace a failed database adapter with a mock", () => {
    postgres.mockReturnValue({ end: vi.fn().mockResolvedValue(undefined) });
    drizzle.mockImplementation(() => {
      throw new Error("Invalid adapter");
    });
    expect(() => getPlatformDb()).toThrow("Invalid adapter");
  });

  it("keeps a failed configuration change from reusing the previous database", () => {
    const database = { select: vi.fn() };
    postgres.mockReturnValue({ end: vi.fn().mockResolvedValue(undefined) });
    drizzle.mockReturnValue(database);
    expect(getPlatformDb()).toBe(database);
    vi.stubEnv("NEON_DATABASE_URL", "invalid");
    postgres.mockImplementation(() => {
      throw new Error("Invalid connection");
    });
    expect(() => getPlatformDb()).toThrow("Invalid connection");
    expect(() => getPlatformDb()).toThrow("Invalid connection");
  });
});
