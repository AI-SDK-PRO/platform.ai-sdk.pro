import { describe, expect, it } from "vitest";

import { resolvePostgresSsl } from "./postgres-ssl";

const UNVERIFIED = { rejectUnauthorized: false };

describe("resolvePostgresSsl", () => {
  it("keeps strict verification by default", () => {
    expect(resolvePostgresSsl("postgresql://u:p@db.example.com:5432/app"))
      .toBe("verify-full");
  });

  it("honors explicit sslmode values", () => {
    expect(resolvePostgresSsl("postgresql://u:p@h/db?sslmode=verify-full")).toBe("verify-full");
    expect(resolvePostgresSsl("postgresql://u:p@h/db?sslmode=verify-ca")).toBe("verify-full");
    expect(resolvePostgresSsl("postgresql://u:p@h/db?sslmode=require")).toEqual(UNVERIFIED);
    expect(resolvePostgresSsl("postgresql://u:p@h/db?sslmode=prefer")).toEqual(UNVERIFIED);
    expect(resolvePostgresSsl("postgresql://u:p@h/db?sslmode=allow")).toEqual(UNVERIFIED);
    expect(resolvePostgresSsl("postgresql://u:p@h/db?sslmode=no-verify")).toEqual(UNVERIFIED);
    expect(resolvePostgresSsl("postgresql://u:p@h/db?sslmode=disable")).toBe(false);
  });

  it("accepts sslmode case-insensitively", () => {
    expect(resolvePostgresSsl("postgresql://u:p@h/db?sslmode=REQUIRE")).toEqual(UNVERIFIED);
  });

  it("detects DigitalOcean managed database hosts without sslmode", () => {
    expect(
      resolvePostgresSsl(
        "postgresql://doadmin:secret@db-postgresql-sgp1-12345-do-user-1-0.b.db.ondigitalocean.com:25060/defaultdb"
      )
    ).toEqual(UNVERIFIED);
    expect(
      resolvePostgresSsl("postgresql://doadmin:secret@private-sgp1.db.ondigitalocean.com:25060/defaultdb")
    ).toEqual(UNVERIFIED);
  });

  it("does not downgrade strict urls hosted elsewhere", () => {
    expect(resolvePostgresSsl("postgresql://u:p@ep-cool-rain.ap-southeast-1.aws.neon.tech:5432/neondb")).toBe("verify-full");
  });

  it("treats an unparseable url as strict", () => {
    expect(resolvePostgresSsl("not a url")).toBe("verify-full");
  });
});
