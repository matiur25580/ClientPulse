import { describe, it, expect } from "vitest";
import request from "supertest";
import { createApp } from "./app.js";
import { calculateRetentionRisk } from "./customer-success.js";

const protectedRoutes = [
  ["/api/auth/me", "current-user profile"],
  ["/api/dashboard", "customer success dashboard"],
  ["/api/accounts", "account list"],
  ["/api/accounts/507f1f77bcf86cd799439011", "account detail"],
  ["/api/accounts", "account creation"],
  ["/api/accounts/507f1f77bcf86cd799439011/onboarding", "onboarding creation"],
  ["/api/onboarding/507f1f77bcf86cd799439011", "onboarding update"],
  ["/api/accounts/507f1f77bcf86cd799439011/feedback", "feedback capture"],
  ["/api/audit", "audit history"],
  ["/api/success-plans", "success plan list"],
  ["/api/accounts/507f1f77bcf86cd799439011/success-plans", "success plan creation"],
  ["/api/success-plans/507f1f77bcf86cd799439011/status", "success plan lifecycle"],
  ["/api/success-plans/507f1f77bcf86cd799439011/milestones/507f1f77bcf86cd799439012", "success plan milestone"],
  ["/api/retention-insights", "retention insights"],
] as const;

describe("ClientPulse API", () => {
  it("serves liveness", async () => {
    const response = await request(createApp()).get("/api/health/live");
    expect(response.status).toBe(200);
    expect(response.body.status).toBe("ok");
  });

  it.each(protectedRoutes)("rejects unauthenticated access to %s (%s)", async (path, label) => {
    const response = await request(createApp()).get(path);
    expect(response.status).toBe(401);
    expect(response.body.error.code).toBe("UNAUTHORIZED");
  });

  it("rejects a malformed bearer token before accessing protected data", async () => {
    const response = await request(createApp()).get("/api/accounts").set("Authorization", "Bearer not-a-valid-token");
    expect(response.status).toBe(401);
    expect(response.body.error.code).toBe("UNAUTHORIZED");
  });

  it("returns a standard 404", async () => {
    const response = await request(createApp()).get("/unknown");
    expect(response.status).toBe(404);
    expect(response.body.error.code).toBe("NOT_FOUND");
  });

  it("validates registration input before creating a workspace", async () => {
    const response = await request(createApp()).post("/api/auth/register").send({ email: "not-an-email", password: "short" });
    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe("VALIDATION_ERROR");
  });
});

describe("retention risk scoring", () => {
  it("returns a low, explainable score when no risk signals are present", () => {
    const result = calculateRetentionRisk({ healthScore: 100, negativeFeedbackCount: 0, totalFeedbackCount: 0, blockedOnboardingCount: 0, openOnboardingCount: 0 });
    expect(result.riskScore).toBe(0);
    expect(result.riskBand).toBe("low");
    expect(result.factors).toEqual([]);
  });

  it("increases risk and explains blocked work and near-term renewal", () => {
    const result = calculateRetentionRisk({ healthScore: 80, negativeFeedbackCount: 3, totalFeedbackCount: 4, blockedOnboardingCount: 1, openOnboardingCount: 2, daysToRenewal: 14 });
    expect(result.riskScore).toBe(54);
    expect(result.riskBand).toBe("high");
    expect(result.factors).toContain("One or more onboarding items are blocked");
    expect(result.recommendedAction).toBe("Unblock the customer onboarding work");
  });
});
