import express from "express";
import request from "supertest";
import { describe, expect, it } from "vitest";
import { errorHandler } from "./error-handler.js";
import { createRateLimiter } from "./rate-limit.js";

describe("createRateLimiter", () => {
  it("blocks requests exceeding the configured limit with 429 RATE_LIMITED", async () => {
    const app = express();
    app.get(
      "/limited",
      createRateLimiter({
        name: "unit-test",
        windowMs: 60_000,
        maxRequests: 2,
      }),
      (_req, res) => {
        res.status(200).json({ success: true });
      },
    );
    app.use(errorHandler);

    const first = await request(app).get("/limited").set("x-test-enable-rate-limit", "true");
    const second = await request(app).get("/limited").set("x-test-enable-rate-limit", "true");
    const third = await request(app).get("/limited").set("x-test-enable-rate-limit", "true");

    expect(first.status).toBe(200);
    expect(second.status).toBe(200);
    expect(third.status).toBe(429);
    expect(third.body.error.code).toBe("RATE_LIMITED");
    expect(third.headers["retry-after"]).toBeTruthy();
  });
});
