import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import mongoose from "mongoose";
import request from "supertest";
import { createApp } from "./app.js";

const mongoUri = process.env.MONGODB_URI;
const integration = mongoUri ? describe : describe.skip;

integration("ClientPulse tenant and session integration", () => {
  const app = createApp();
  const password = "Integration-Test-Password-42!";

  beforeAll(async () => {
    await mongoose.connect(mongoUri!);
  });

  beforeEach(async () => {
    await mongoose.connection.dropDatabase();
    await Promise.all(mongoose.modelNames().map((name) => mongoose.model(name).createIndexes()));
  });

  afterAll(async () => {
    await mongoose.disconnect();
  });

  async function register(label: string) {
    const response = await request(app).post("/api/auth/register").send({
      name: `Test ${label}`,
      email: `${label.toLowerCase()}-${Date.now()}-${Math.random().toString(16).slice(2)}@example.test`,
      password,
      organizationName: `Workspace ${label}`,
    });

    expect(response.status).toBe(201);
    return response.body as {
      user: { id: string; email: string };
      organization: { id: string };
      accessToken: string;
      refreshToken: string;
    };
  }

  async function createAccount(token: string, name: string) {
    const response = await request(app)
      .post("/api/accounts")
      .set("Authorization", `Bearer ${token}`)
      .send({ name, domain: `${name.toLowerCase().replace(/[^a-z0-9]+/g, "-")}.example.test` });

    expect(response.status).toBe(201);
    return response.body as { _id: string; name: string };
  }

  it("isolates accounts, onboarding, feedback, success plans, retention insights and audit history", async () => {
    const tenantA = await register("TenantA");
    const tenantB = await register("TenantB");
    const accountA = await createAccount(tenantA.accessToken, "Tenant A Account");
    const accountB = await createAccount(tenantB.accessToken, "Tenant B Account");

    const onboardingA = await request(app)
      .post(`/api/accounts/${accountA._id}/onboarding`)
      .set("Authorization", `Bearer ${tenantA.accessToken}`)
      .send({ title: "Tenant A onboarding", dueDate: new Date(Date.now() + 86400000).toISOString() });
    expect(onboardingA.status).toBe(201);

    const feedbackA = await request(app)
      .post(`/api/accounts/${accountA._id}/feedback`)
      .set("Authorization", `Bearer ${tenantA.accessToken}`)
      .send({ source: "survey", sentiment: "negative", score: 3, summary: "Synthetic test feedback" });
    expect(feedbackA.status).toBe(201);

    const planA = await request(app)
      .post(`/api/accounts/${accountA._id}/success-plans`)
      .set("Authorization", `Bearer ${tenantA.accessToken}`)
      .send({
        title: "Tenant A recovery plan",
        objective: "Improve adoption and renewal readiness",
        milestones: [{ title: "Complete onboarding review", description: "Review blockers" }],
      });
    expect(planA.status).toBe(201);

    const accountsForB = await request(app)
      .get("/api/accounts")
      .set("Authorization", `Bearer ${tenantB.accessToken}`);
    expect(accountsForB.status).toBe(200);
    expect(accountsForB.body.items.map((item: { _id: string }) => item._id)).toEqual([accountB._id]);

    const foreignAccount = await request(app)
      .get(`/api/accounts/${accountA._id}`)
      .set("Authorization", `Bearer ${tenantB.accessToken}`);
    expect(foreignAccount.status).toBe(404);
    expect(foreignAccount.body.error.code).toBe("ACCOUNT_NOT_FOUND");

    const foreignOnboarding = await request(app)
      .patch(`/api/onboarding/${onboardingA.body._id}`)
      .set("Authorization", `Bearer ${tenantB.accessToken}`)
      .send({ status: "completed" });
    expect(foreignOnboarding.status).toBe(404);
    expect(foreignOnboarding.body.error.code).toBe("ONBOARDING_NOT_FOUND");

    const foreignFeedback = await request(app)
      .post(`/api/accounts/${accountA._id}/feedback`)
      .set("Authorization", `Bearer ${tenantB.accessToken}`)
      .send({ sentiment: "positive", summary: "Cross-tenant write attempt" });
    expect(foreignFeedback.status).toBe(404);
    expect(foreignFeedback.body.error.code).toBe("ACCOUNT_NOT_FOUND");

    const plansForB = await request(app)
      .get("/api/success-plans")
      .set("Authorization", `Bearer ${tenantB.accessToken}`);
    expect(plansForB.status).toBe(200);
    expect(plansForB.body.items).toHaveLength(0);

    const foreignPlan = await request(app)
      .patch(`/api/success-plans/${planA.body._id}/status`)
      .set("Authorization", `Bearer ${tenantB.accessToken}`)
      .send({ status: "active" });
    expect(foreignPlan.status).toBe(404);
    expect(foreignPlan.body.error.code).toBe("SUCCESS_PLAN_NOT_FOUND");

    const retentionForB = await request(app)
      .get("/api/retention-insights")
      .set("Authorization", `Bearer ${tenantB.accessToken}`);
    expect(retentionForB.status).toBe(200);
    expect(retentionForB.body.items.map((item: { accountId: string }) => item.accountId)).toEqual([accountB._id]);

    const auditForB = await request(app)
      .get("/api/audit")
      .set("Authorization", `Bearer ${tenantB.accessToken}`);
    expect(auditForB.status).toBe(200);
    expect(auditForB.body.items.length).toBeGreaterThan(0);
    expect(auditForB.body.items.every((item: { organizationId: string }) =>
      item.organizationId === tenantB.organization.id,
    )).toBe(true);
  });

  it("enforces viewer permissions and rechecks suspended membership for an existing access token", async () => {
    const account = await register("Viewer");
    const memberships = mongoose.connection.collection("cpmemberships");
    const membershipFilter = {
      organizationId: new mongoose.Types.ObjectId(account.organization.id),
      userId: new mongoose.Types.ObjectId(account.user.id),
    };

    await memberships.updateOne(membershipFilter, { $set: { role: "viewer" } });

    const login = await request(app).post("/api/auth/login").send({
      email: account.user.email,
      password,
    });
    expect(login.status).toBe(200);

    const read = await request(app)
      .get("/api/accounts")
      .set("Authorization", `Bearer ${login.body.accessToken}`);
    expect(read.status).toBe(200);

    const write = await request(app)
      .post("/api/accounts")
      .set("Authorization", `Bearer ${login.body.accessToken}`)
      .send({ name: "Viewer write attempt" });
    expect(write.status).toBe(403);
    expect(write.body.error.code).toBe("FORBIDDEN");

    const auditRead = await request(app)
      .get("/api/audit")
      .set("Authorization", `Bearer ${login.body.accessToken}`);
    expect(auditRead.status).toBe(403);
    expect(auditRead.body.error.code).toBe("FORBIDDEN");

    const retentionRead = await request(app)
      .get("/api/retention-insights")
      .set("Authorization", `Bearer ${login.body.accessToken}`);
    expect(retentionRead.status).toBe(200);

    await memberships.updateOne(membershipFilter, { $set: { status: "suspended" } });
    const suspendedRead = await request(app)
      .get("/api/accounts")
      .set("Authorization", `Bearer ${login.body.accessToken}`);
    expect(suspendedRead.status).toBe(403);
    expect(suspendedRead.body.error.code).toBe("MEMBERSHIP_REQUIRED");
  });

  it("allows only one concurrent refresh rotation and rejects replay and logout-revoked tokens", async () => {
    const account = await register("Refresh");
    const attempts = await Promise.all([
      request(app).post("/api/auth/refresh").send({ refreshToken: account.refreshToken }),
      request(app).post("/api/auth/refresh").send({ refreshToken: account.refreshToken }),
    ]);

    expect(attempts.map((response) => response.status).sort()).toEqual([200, 401]);
    const successfulRotation = attempts.find((response) => response.status === 200)!;
    const replay = await request(app)
      .post("/api/auth/refresh")
      .send({ refreshToken: account.refreshToken });
    expect(replay.status).toBe(401);
    expect(replay.body.error.code).toBe("INVALID_REFRESH_TOKEN");

    const logout = await request(app)
      .post("/api/auth/logout")
      .send({ refreshToken: successfulRotation.body.refreshToken });
    expect(logout.status).toBe(204);

    const revokedRefresh = await request(app)
      .post("/api/auth/refresh")
      .send({ refreshToken: successfulRotation.body.refreshToken });
    expect(revokedRefresh.status).toBe(401);
    expect(revokedRefresh.body.error.code).toBe("INVALID_REFRESH_TOKEN");
  });
});
