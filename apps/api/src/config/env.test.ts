import { describe, expect, it } from "vitest";
import { loadEnv } from "./env.js";

describe("loadEnv", () => {
  it("fails clearly when DATABASE_URL is missing", () => {
    expect(() => loadEnv({ NODE_ENV: "test" })).toThrow(/DATABASE_URL/);
  });

  it("rejects non-postgres DATABASE_URL values", () => {
    expect(() =>
      loadEnv({
        NODE_ENV: "test",
        DATABASE_URL: "mysql://user:pass@localhost:3306/db",
      }),
    ).toThrow(/postgres/);
  });

  it("parses valid configuration, defaults cookieSecure by env, and freezes result", () => {
    const devConfig = loadEnv({
      NODE_ENV: "development",
      API_PORT: "4100",
      ALLOWED_ORIGINS: "http://localhost:3000, https://example.com",
      DATABASE_URL: "postgresql://tester@localhost:5432/briefline_test",
      PG_SSL: "false",
    });

    expect(devConfig.apiPort).toBe(4100);
    expect(devConfig.allowedOrigins).toEqual(["http://localhost:3000", "https://example.com"]);
    expect(devConfig.cookieSecure).toBe(false);
    expect(Object.isFrozen(devConfig)).toBe(true);

    const prodConfig = loadEnv({
      NODE_ENV: "production",
      DATABASE_URL: "postgresql://tester@localhost:5432/briefline_prod",
    });
    expect(prodConfig.cookieSecure).toBe(true);
  });
});
