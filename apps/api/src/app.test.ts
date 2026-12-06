import { describe, it, expect } from "vitest";
import request from "supertest";
import { createApp } from "./app.js";

describe("ClientPulse API", () => {
  it("serves liveness", async () => {
    const response = await request(createApp()).get("/api/health/live");
    expect(response.status).toBe(200);
    expect(response.body.status).toBe("ok");
  });
  it("returns a standard 404", async () => {
    const response = await request(createApp()).get("/unknown");
    expect(response.status).toBe(404);
    expect(response.body.error.code).toBe("NOT_FOUND");
  });
  it("protects tenant data endpoints without a bearer token", async () => {
    const response = await request(createApp()).get("/api/accounts");
    expect(response.status).toBe(401);
    expect(response.body.error.code).toBe("UNAUTHORIZED");
  });
  it("validates registration input before creating a workspace", async () => {
    const response = await request(createApp()).post("/api/auth/register").send({ email: "not-an-email", password: "short" });
    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe("VALIDATION_ERROR");
  });
});
