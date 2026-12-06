import { createHash, createHmac, randomBytes, scrypt as scryptCallback, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
import { Router, type Request, type Response, type NextFunction } from "express";
import mongoose, { Schema } from "mongoose";
import { z } from "zod";
import { env } from "./config/env.js";
import { calculateHealth } from "./health-intelligence.logic.js";

const scrypt = promisify(scryptCallback);
const roles = ["owner", "admin", "success_manager", "analyst", "viewer"] as const;
type Role = typeof roles[number];
type Principal = { userId: string; organizationId: string; role: Role };
type AuthedRequest = Request & { principal?: Principal };

const User = mongoose.models.CPUser || mongoose.model("CPUser", new Schema({
  name: { type: String, required: true, trim: true, maxlength: 100 },
  email: { type: String, required: true, lowercase: true, unique: true, index: true },
  passwordHash: { type: String, required: true }
}, { timestamps: true }));
const Organization = mongoose.models.CPOrganization || mongoose.model("CPOrganization", new Schema({
  name: { type: String, required: true, trim: true, maxlength: 120 }
}, { timestamps: true }));
const Membership = mongoose.models.CPMembership || mongoose.model("CPMembership", new Schema({
  organizationId: { type: Schema.Types.ObjectId, ref: "CPOrganization", required: true, index: true },
  userId: { type: Schema.Types.ObjectId, ref: "CPUser", required: true, index: true },
  role: { type: String, enum: roles, required: true },
  status: { type: String, enum: ["active", "suspended"], default: "active" }
}, { timestamps: true }).index({ organizationId: 1, userId: 1 }, { unique: true }));
const Session = mongoose.models.CPSession || mongoose.model("CPSession", new Schema({
  userId: { type: Schema.Types.ObjectId, ref: "CPUser", required: true, index: true },
  organizationId: { type: Schema.Types.ObjectId, ref: "CPOrganization", required: true, index: true },
  tokenHash: { type: String, required: true, unique: true },
  expiresAt: { type: Date, required: true, index: { expires: 0 } },
  revokedAt: Date
}, { timestamps: true }));
const Account = mongoose.models.CPAccount || mongoose.model("CPAccount", new Schema({
  organizationId: { type: Schema.Types.ObjectId, required: true, index: true },
  name: { type: String, required: true, trim: true, maxlength: 160 },
  domain: { type: String, trim: true, lowercase: true, maxlength: 160 },
  industry: { type: String, trim: true, maxlength: 100 },
  ownerId: { type: Schema.Types.ObjectId, ref: "CPUser", required: true },
  lifecycle: { type: String, enum: ["onboarding", "adoption", "renewal", "at_risk", "churned"], default: "onboarding" },
  contractValue: { type: Number, min: 0, default: 0 },
  currency: { type: String, match: /^[A-Z]{3}$/, default: "USD" },
  renewalDate: Date,
  notes: { type: String, maxlength: 2000, default: "" },
  healthScore: { type: Number, min: 0, max: 100, default: 50 },
  healthBand: { type: String, enum: ["healthy", "watch", "at_risk"], default: "watch" },
  archivedAt: Date
}, { timestamps: true }).index({ organizationId: 1, name: 1 }));
const Onboarding = mongoose.models.CPOnboarding || mongoose.model("CPOnboarding", new Schema({
  organizationId: { type: Schema.Types.ObjectId, required: true, index: true },
  accountId: { type: Schema.Types.ObjectId, required: true, index: true },
  title: { type: String, required: true, maxlength: 160 },
  dueDate: Date,
  status: { type: String, enum: ["not_started", "in_progress", "blocked", "completed"], default: "not_started" },
  ownerId: { type: Schema.Types.ObjectId, ref: "CPUser", required: true }
}, { timestamps: true }));
const Feedback = mongoose.models.CPFeedback || mongoose.model("CPFeedback", new Schema({
  organizationId: { type: Schema.Types.ObjectId, required: true, index: true },
  accountId: { type: Schema.Types.ObjectId, required: true, index: true },
  source: { type: String, enum: ["survey", "call", "support", "email", "other"], default: "other" },
  sentiment: { type: String, enum: ["positive", "neutral", "negative"], required: true },
  score: { type: Number, min: 1, max: 10 },
  summary: { type: String, required: true, maxlength: 1200 },
  recordedBy: { type: Schema.Types.ObjectId, ref: "CPUser", required: true }
}, { timestamps: true }));

const HealthSnapshot = mongoose.models.CPHealthSnapshot || mongoose.model("CPHealthSnapshot", new Schema({
  organizationId: { type: Schema.Types.ObjectId, required: true, index: true },
  accountId: { type: Schema.Types.ObjectId, required: true, index: true },
  healthScore: { type: Number, min: 0, max: 100, required: true },
  healthBand: { type: String, enum: ["healthy", "watch", "at_risk"], required: true },
  factors: { type: [String], default: [] },
  modelVersion: { type: String, required: true },
  sourceFeedbackCount: { type: Number, required: true },
  openOnboardingCount: { type: Number, required: true },
  blockedOnboardingCount: { type: Number, required: true },
  recordedAt: { type: Date, default: Date.now, required: true }
}, { timestamps: true }).index({ organizationId: 1, accountId: 1, recordedAt: -1 }));
const Audit = mongoose.models.CPAudit || mongoose.model("CPAudit", new Schema({
  organizationId: { type: Schema.Types.ObjectId, required: true, index: true },
  actorId: { type: Schema.Types.ObjectId, required: true },
  action: { type: String, required: true },
  entityType: { type: String, required: true },
  entityId: { type: String, required: true },
  metadata: { type: Schema.Types.Mixed, default: {} }
}, { timestamps: true }));

const emailSchema = z.string().email().max(254).transform(v => v.toLowerCase());
const registerSchema = z.object({ name: z.string().trim().min(2).max(100), email: emailSchema, password: z.string().min(12).max(128), organizationName: z.string().trim().min(2).max(120) });
const loginSchema = z.object({ email: emailSchema, password: z.string().min(1).max(128) });
const accountSchema = z.object({
  name: z.string().trim().min(2).max(160), domain: z.string().trim().max(160).optional(),
  industry: z.string().trim().max(100).optional(), contractValue: z.number().finite().min(0).max(1_000_000_000).default(0),
  currency: z.string().regex(/^[A-Z]{3}$/).default("USD"), renewalDate: z.string().datetime().optional(),
  notes: z.string().max(2000).default("")
});
const onboardingSchema = z.object({ title: z.string().trim().min(2).max(160), dueDate: z.string().datetime().optional() });
const feedbackSchema = z.object({ source: z.enum(["survey", "call", "support", "email", "other"]).default("other"), sentiment: z.enum(["positive", "neutral", "negative"]), score: z.number().int().min(1).max(10).optional(), summary: z.string().trim().min(3).max(1200) });

function digest(value: string) { return createHash("sha256").update(value).digest("hex"); }
async function passwordHash(password: string) {
  const salt = randomBytes(16).toString("hex");
  const key = await scrypt(password, salt, 64) as Buffer;
  return `${salt}:${key.toString("hex")}`;
}
async function passwordMatches(password: string, stored: string) {
  const [salt, key] = stored.split(":");
  if (!salt || !key) return false;
  const derived = await scrypt(password, salt, 64) as Buffer;
  const expected = Buffer.from(key, "hex");
  return expected.length === derived.length && timingSafeEqual(expected, derived);
}
function accessToken(principal: Principal) {
  const payload = Buffer.from(JSON.stringify({ ...principal, exp: Date.now() + 15 * 60_000 })).toString("base64url");
  const signature = createHmac("sha256", env.JWT_SECRET).update(payload).digest("base64url");
  return `${payload}.${signature}`;
}
function verifyAccess(token: string): Principal | null {
  const [payload, signature] = token.split(".");
  if (!payload || !signature) return null;
  const expected = createHmac("sha256", env.JWT_SECRET).update(payload).digest();
  let actual: Buffer;
  try { actual = Buffer.from(signature, "base64url"); } catch { return null; }
  if (actual.length !== expected.length || !timingSafeEqual(actual, expected)) return null;
  try {
    const value = JSON.parse(Buffer.from(payload, "base64url").toString()) as Principal & { exp: number };
    if (value.exp < Date.now() || !roles.includes(value.role)) return null;
    return { userId: value.userId, organizationId: value.organizationId, role: value.role };
  } catch { return null; }
}
async function issueSession(principal: Principal) {
  const refreshToken = randomBytes(48).toString("base64url");
  await Session.create({ userId: principal.userId, organizationId: principal.organizationId, tokenHash: digest(refreshToken), expiresAt: new Date(Date.now() + 30 * 86400_000) });
  return { accessToken: accessToken(principal), refreshToken, expiresIn: 900 };
}
async function authenticate(req: AuthedRequest, res: Response, next: NextFunction) {
  const header = req.header("authorization") || "";
  const principal = header.startsWith("Bearer ") ? verifyAccess(header.slice(7)) : null;
  if (!principal) return res.status(401).json({ error: { code: "UNAUTHORIZED", message: "A valid access token is required" } });
  const membership = await Membership.findOne({ organizationId: principal.organizationId, userId: principal.userId, status: "active" }).lean() as unknown as { role: Role } | null;
  if (!membership || membership.role !== principal.role) return res.status(403).json({ error: { code: "MEMBERSHIP_REQUIRED", message: "Active organization membership is required" } });
  req.principal = principal;
  return next();
}
function allow(...permitted: Role[]) {
  return (req: AuthedRequest, res: Response, next: NextFunction) => {
    if (!req.principal || !permitted.includes(req.principal.role)) return res.status(403).json({ error: { code: "FORBIDDEN", message: "Insufficient workspace permissions" } });
    return next();
  };
}
async function audit(p: Principal, action: string, entityType: string, entityId: string, metadata: Record<string, unknown> = {}) {
  await Audit.create({ organizationId: p.organizationId, actorId: p.userId, action, entityType, entityId, metadata });
}
function healthFromSignals(feedback: Array<{ sentiment: string; score?: number }>, openTasks: number) {
  const sentiment = feedback.length ? feedback.reduce((n, f) => n + (f.sentiment === "positive" ? 12 : f.sentiment === "negative" ? -18 : 0), 0) / feedback.length : 0;
  const score = Math.max(0, Math.min(100, Math.round(65 + sentiment - Math.min(openTasks, 5) * 4)));
  return { healthScore: score, healthBand: score >= 75 ? "healthy" : score >= 50 ? "watch" : "at_risk" };
}

export const customerSuccessRouter = Router();
customerSuccessRouter.post("/auth/register", async (req, res) => {
  const input = registerSchema.parse(req.body);
  if (await User.exists({ email: input.email })) return res.status(409).json({ error: { code: "EMAIL_IN_USE", message: "An account with this email already exists" } });
  const user = await User.create({ name: input.name, email: input.email, passwordHash: await passwordHash(input.password) });
  const organization = await Organization.create({ name: input.organizationName });
  await Membership.create({ organizationId: organization._id, userId: user._id, role: "owner", status: "active" });
  const principal: Principal = { userId: String(user._id), organizationId: String(organization._id), role: "owner" };
  const tokens = await issueSession(principal);
  return res.status(201).json({ user: { id: String(user._id), name: user.name, email: user.email }, organization: { id: String(organization._id), name: organization.name }, ...tokens });
});
customerSuccessRouter.post("/auth/login", async (req, res) => {
  const input = loginSchema.parse(req.body);
  const user = await User.findOne({ email: input.email });
  if (!user || !(await passwordMatches(input.password, user.passwordHash))) return res.status(401).json({ error: { code: "INVALID_CREDENTIALS", message: "Email or password is incorrect" } });
  const membership = await Membership.findOne({ userId: user._id, status: "active" }).sort({ createdAt: 1 }).populate("organizationId");
  if (!membership) return res.status(403).json({ error: { code: "NO_WORKSPACE", message: "No active workspace membership exists" } });
  const organization = membership.organizationId as unknown as { _id: mongoose.Types.ObjectId; name: string };
  const principal: Principal = { userId: String(user._id), organizationId: String(organization._id), role: membership.role as Role };
  return res.json({ user: { id: String(user._id), name: user.name, email: user.email }, organization: { id: String(organization._id), name: organization.name }, ...await issueSession(principal) });
});
customerSuccessRouter.post("/auth/refresh", async (req, res) => {
  const token = z.string().min(32).safeParse(req.body?.refreshToken);
  if (!token.success) return res.status(400).json({ error: { code: "INVALID_REFRESH_TOKEN", message: "Refresh token is required" } });
  const session = await Session.findOneAndUpdate({ tokenHash: digest(token.data), revokedAt: null, expiresAt: { $gt: new Date() } }, { $set: { revokedAt: new Date() } }, { new: false });
  if (!session) return res.status(401).json({ error: { code: "INVALID_REFRESH_TOKEN", message: "Refresh token is invalid or expired" } });
  const membership = await Membership.findOne({ userId: session.userId, organizationId: session.organizationId, status: "active" });
  if (!membership) return res.status(403).json({ error: { code: "MEMBERSHIP_REQUIRED", message: "Active membership is required" } });
  return res.json(await issueSession({ userId: String(session.userId), organizationId: String(session.organizationId), role: membership.role as Role }));
});
customerSuccessRouter.post("/auth/logout", async (req, res) => {
  const token = z.string().min(32).safeParse(req.body?.refreshToken);
  if (token.success) await Session.updateOne({ tokenHash: digest(token.data), revokedAt: null }, { $set: { revokedAt: new Date() } });
  return res.status(204).send();
});
customerSuccessRouter.use(authenticate);
customerSuccessRouter.get("/auth/me", async (req: AuthedRequest, res) => {
  const p = req.principal!;
  const [user, organization] = await Promise.all([User.findById(p.userId).select("name email").lean(), Organization.findById(p.organizationId).select("name").lean()]);
  return res.json({ user: { id: p.userId, ...user }, organization: { id: p.organizationId, ...organization }, role: p.role });
});
customerSuccessRouter.get("/dashboard", async (req: AuthedRequest, res) => {
  const organizationId = req.principal!.organizationId;
  const [total, healthy, watch, atRisk, renewals, onboarding, recent] = await Promise.all([
    Account.countDocuments({ organizationId, archivedAt: null }),
    Account.countDocuments({ organizationId, healthBand: "healthy", archivedAt: null }),
    Account.countDocuments({ organizationId, healthBand: "watch", archivedAt: null }),
    Account.countDocuments({ organizationId, healthBand: "at_risk", archivedAt: null }),
    Account.find({ organizationId, archivedAt: null, renewalDate: { $gte: new Date(), $lte: new Date(Date.now() + 30 * 86400_000) } }).sort({ renewalDate: 1 }).limit(10).select("name renewalDate healthBand").lean(),
    Onboarding.countDocuments({ organizationId, status: { $ne: "completed" } }),
    Account.find({ organizationId, archivedAt: null }).sort({ updatedAt: -1 }).limit(6).select("name lifecycle healthScore healthBand renewalDate").lean()
  ]);
  return res.json({ metrics: { totalAccounts: total, healthyAccounts: healthy, watchAccounts: watch, atRiskAccounts: atRisk, renewalsNext30Days: renewals.length, openOnboardingItems: onboarding }, renewals, recentAccounts: recent });
});
customerSuccessRouter.get("/accounts", async (req: AuthedRequest, res) => {
  const p = req.principal!;
  const page = Math.max(1, Number(req.query.page) || 1), limit = Math.min(100, Math.max(1, Number(req.query.limit) || 20));
  const filter: Record<string, unknown> = { organizationId: p.organizationId, archivedAt: null };
  if (typeof req.query.q === "string" && req.query.q.trim()) filter.name = { $regex: req.query.q.trim().slice(0, 80).replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), $options: "i" };
  if (["onboarding", "adoption", "renewal", "at_risk", "churned"].includes(String(req.query.lifecycle))) filter.lifecycle = req.query.lifecycle;
  if (["healthy", "watch", "at_risk"].includes(String(req.query.healthBand))) filter.healthBand = req.query.healthBand;
  const [items, total] = await Promise.all([Account.find(filter).sort({ updatedAt: -1 }).skip((page - 1) * limit).limit(limit).lean(), Account.countDocuments(filter)]);
  return res.json({ items, page, limit, total, pages: Math.ceil(total / limit) });
});
customerSuccessRouter.post("/accounts", allow("owner", "admin", "success_manager"), async (req: AuthedRequest, res) => {
  const input = accountSchema.parse(req.body), p = req.principal!;
  const account = await Account.create({ ...input, renewalDate: input.renewalDate ? new Date(input.renewalDate) : undefined, organizationId: p.organizationId, ownerId: p.userId });
  await audit(p, "account.created", "account", String(account._id));
  return res.status(201).json(account);
});
customerSuccessRouter.get("/accounts/:id", async (req: AuthedRequest, res) => {
  const p = req.principal!, account = await Account.findOne({ _id: req.params.id, organizationId: p.organizationId, archivedAt: null }).lean();
  if (!account) return res.status(404).json({ error: { code: "ACCOUNT_NOT_FOUND", message: "Account not found" } });
  const [onboarding, feedback] = await Promise.all([Onboarding.find({ organizationId: p.organizationId, accountId: req.params.id }).sort({ createdAt: -1 }).lean(), Feedback.find({ organizationId: p.organizationId, accountId: req.params.id }).sort({ createdAt: -1 }).limit(20).lean()]);
  return res.json({ account, onboarding, feedback });
});
customerSuccessRouter.patch("/accounts/:id", allow("owner", "admin", "success_manager"), async (req: AuthedRequest, res) => {
  const input = accountSchema.partial().strict().parse(req.body), p = req.principal!;
  const account = await Account.findOneAndUpdate({ _id: req.params.id, organizationId: p.organizationId, archivedAt: null }, { $set: { ...input, ...(input.renewalDate ? { renewalDate: new Date(input.renewalDate) } : {}) } }, { new: true, runValidators: true });
  if (!account) return res.status(404).json({ error: { code: "ACCOUNT_NOT_FOUND", message: "Account not found" } });
  await audit(p, "account.updated", "account", String(account._id), { fields: Object.keys(input) });
  return res.json(account);
});
customerSuccessRouter.delete("/accounts/:id", allow("owner", "admin"), async (req: AuthedRequest, res) => {
  const p = req.principal!, account = await Account.findOneAndUpdate({ _id: req.params.id, organizationId: p.organizationId, archivedAt: null }, { $set: { archivedAt: new Date() } }, { new: true });
  if (!account) return res.status(404).json({ error: { code: "ACCOUNT_NOT_FOUND", message: "Account not found" } });
  await audit(p, "account.archived", "account", String(account._id));
  return res.status(204).send();
});
customerSuccessRouter.post("/accounts/:id/onboarding", allow("owner", "admin", "success_manager"), async (req: AuthedRequest, res) => {
  const input = onboardingSchema.parse(req.body), p = req.principal!;
  const account = await Account.findOne({ _id: req.params.id, organizationId: p.organizationId, archivedAt: null });
  if (!account) return res.status(404).json({ error: { code: "ACCOUNT_NOT_FOUND", message: "Account not found" } });
  const item = await Onboarding.create({ ...input, dueDate: input.dueDate ? new Date(input.dueDate) : undefined, organizationId: p.organizationId, accountId: account._id, ownerId: p.userId });
  await audit(p, "onboarding.created", "onboarding", String(item._id));
  return res.status(201).json(item);
});
customerSuccessRouter.patch("/onboarding/:id", allow("owner", "admin", "success_manager"), async (req: AuthedRequest, res) => {
  const input = z.object({ status: z.enum(["not_started", "in_progress", "blocked", "completed"]) }).strict().parse(req.body), p = req.principal!;
  const item = await Onboarding.findOneAndUpdate({ _id: req.params.id, organizationId: p.organizationId }, { $set: input }, { new: true });
  if (!item) return res.status(404).json({ error: { code: "ONBOARDING_NOT_FOUND", message: "Onboarding item not found" } });
  await audit(p, "onboarding.status_changed", "onboarding", String(item._id), input);
  return res.json(item);
});
customerSuccessRouter.post("/accounts/:id/feedback", async (req: AuthedRequest, res) => {
  const input = feedbackSchema.parse(req.body), p = req.principal!;
  const account = await Account.findOne({ _id: req.params.id, organizationId: p.organizationId, archivedAt: null });
  if (!account) return res.status(404).json({ error: { code: "ACCOUNT_NOT_FOUND", message: "Account not found" } });
  const feedback = await Feedback.create({ ...input, organizationId: p.organizationId, accountId: account._id, recordedBy: p.userId });
  const [signals, openTasks, blockedTasks] = await Promise.all([Feedback.find({ organizationId: p.organizationId, accountId: account._id }).sort({ createdAt: -1 }).limit(10).select("sentiment createdAt").lean(), Onboarding.countDocuments({ organizationId: p.organizationId, accountId: account._id, status: { $ne: "completed" } }), Onboarding.countDocuments({ organizationId: p.organizationId, accountId: account._id, status: "blocked" })]);
  const health = calculateHealth({ feedback: signals as unknown as Array<{sentiment:string;createdAt:Date}>, openTasks, blockedTasks, renewalDate: account.renewalDate ?? null, now: new Date() });
  await Account.updateOne({ _id: account._id, organizationId: p.organizationId }, { $set: { healthScore: health.healthScore, healthBand: health.healthBand } });
  await HealthSnapshot.create({ organizationId: p.organizationId, accountId: account._id, healthScore: health.healthScore, healthBand: health.healthBand, factors: health.factors, modelVersion: health.modelVersion, sourceFeedbackCount: signals.length, openOnboardingCount: openTasks, blockedOnboardingCount: blockedTasks });
  await audit(p, "feedback.recorded", "feedback", String(feedback._id), { sentiment: input.sentiment, healthScore: health.healthScore, modelVersion: health.modelVersion });
  return res.status(201).json({ feedback, health });
});
customerSuccessRouter.get("/audit", allow("owner", "admin"), async (req: AuthedRequest, res) => {
  const p = req.principal!, page = Math.max(1, Number(req.query.page) || 1);
  const [items, total] = await Promise.all([Audit.find({ organizationId: p.organizationId }).sort({ createdAt: -1 }).skip((page - 1) * 25).limit(25).lean(), Audit.countDocuments({ organizationId: p.organizationId })]);
  return res.json({ items, page, total, pages: Math.ceil(total / 25) });
});


const successPlanSchema = z.object({
  title: z.string().trim().min(3).max(160),
  objective: z.string().trim().min(3).max(1000),
  targetDate: z.string().datetime().optional(),
  milestones: z.array(z.object({
    title: z.string().trim().min(2).max(160),
    description: z.string().trim().max(800).default(""),
    dueDate: z.string().datetime().optional()
  })).min(1).max(30)
});
const SuccessPlan = mongoose.models.CPSuccessPlan || mongoose.model("CPSuccessPlan", new Schema({
  organizationId: { type: Schema.Types.ObjectId, required: true, index: true },
  accountId: { type: Schema.Types.ObjectId, required: true, index: true },
  title: { type: String, required: true, maxlength: 160 },
  objective: { type: String, required: true, maxlength: 1000 },
  targetDate: Date,
  status: { type: String, enum: ["draft", "active", "paused", "completed"], default: "draft" },
  createdBy: { type: Schema.Types.ObjectId, required: true },
  milestones: [{
    title: { type: String, required: true, maxlength: 160 },
    description: { type: String, maxlength: 800, default: "" },
    dueDate: Date,
    status: { type: String, enum: ["not_started", "in_progress", "blocked", "completed"], default: "not_started" },
    completedAt: Date
  }]
}, { timestamps: true }).index({ organizationId: 1, accountId: 1, createdAt: -1 }));

customerSuccessRouter.get("/success-plans", async (req: AuthedRequest, res) => {
  const p = req.principal!;
  const plans = await SuccessPlan.find({ organizationId: p.organizationId }).sort({ updatedAt: -1 }).limit(100).lean();
  return res.json({ items: plans });
});
customerSuccessRouter.post("/accounts/:id/success-plans", allow("owner", "admin", "success_manager"), async (req: AuthedRequest, res) => {
  const input = successPlanSchema.strict().parse(req.body), p = req.principal!;
  const account = await Account.findOne({ _id: req.params.id, organizationId: p.organizationId, archivedAt: null }).select("_id");
  if (!account) return res.status(404).json({ error: { code: "ACCOUNT_NOT_FOUND", message: "Account not found" } });
  const plan = await SuccessPlan.create({
    organizationId: p.organizationId, accountId: account._id, title: input.title, objective: input.objective,
    targetDate: input.targetDate ? new Date(input.targetDate) : undefined, createdBy: p.userId,
    milestones: input.milestones.map(m => ({ title: m.title, description: m.description, dueDate: m.dueDate ? new Date(m.dueDate) : undefined }))
  });
  await audit(p, "success_plan.created", "success_plan", String(plan._id), { accountId: String(account._id), milestoneCount: input.milestones.length });
  return res.status(201).json(plan);
});
customerSuccessRouter.patch("/success-plans/:id/status", allow("owner", "admin", "success_manager"), async (req: AuthedRequest, res) => {
  const input = z.object({ status: z.enum(["draft", "active", "paused", "completed"]) }).strict().parse(req.body), p = req.principal!;
  const plan = await SuccessPlan.findOne({ _id: req.params.id, organizationId: p.organizationId });
  if (!plan) return res.status(404).json({ error: { code: "SUCCESS_PLAN_NOT_FOUND", message: "Success plan not found" } });
  const allowed: Record<string, string[]> = { draft: ["active"], active: ["paused", "completed"], paused: ["active", "completed"], completed: [] };
  if (!allowed[plan.status]?.includes(input.status)) return res.status(409).json({ error: { code: "INVALID_PLAN_TRANSITION", message: "This success plan status transition is not allowed" } });
  plan.status = input.status;
  await plan.save();
  await audit(p, "success_plan.status_changed", "success_plan", String(plan._id), input);
  return res.json(plan);
});
customerSuccessRouter.patch("/success-plans/:id/milestones/:milestoneId", allow("owner", "admin", "success_manager"), async (req: AuthedRequest, res) => {
  const input = z.object({ status: z.enum(["not_started", "in_progress", "blocked", "completed"]) }).strict().parse(req.body), p = req.principal!;
  const plan = await SuccessPlan.findOne({ _id: req.params.id, organizationId: p.organizationId });
  if (!plan) return res.status(404).json({ error: { code: "SUCCESS_PLAN_NOT_FOUND", message: "Success plan not found" } });
  const milestone = plan.milestones.id(req.params.milestoneId);
  if (!milestone) return res.status(404).json({ error: { code: "MILESTONE_NOT_FOUND", message: "Milestone not found" } });
  milestone.status = input.status;
  milestone.completedAt = input.status === "completed" ? new Date() : undefined;
  await plan.save();
  await audit(p, "success_plan.milestone_updated", "success_plan", String(plan._id), { milestoneId: req.params.milestoneId, status: input.status });
  return res.json(plan);
});

customerSuccessRouter.get("/insights/health", async (req:AuthedRequest,res)=>{const p=req.principal!;const accounts=await Account.find({organizationId:p.organizationId,archivedAt:null}).sort({updatedAt:-1}).limit(100).lean();const items=await Promise.all(accounts.map(async account=>{const [feedback,openTasks,blockedTasks]=await Promise.all([Feedback.find({organizationId:p.organizationId,accountId:account._id}).sort({createdAt:-1}).limit(10).select("sentiment createdAt").lean(),Onboarding.countDocuments({organizationId:p.organizationId,accountId:account._id,status:{$ne:"completed"}}),Onboarding.countDocuments({organizationId:p.organizationId,accountId:account._id,status:"blocked"})]);const health=calculateHealth({feedback:feedback as unknown as Array<{sentiment:string;createdAt:Date}>,openTasks,blockedTasks,renewalDate:account.renewalDate??null,now:new Date()});return {accountId:String(account._id),name:account.name,lifecycle:account.lifecycle,renewalDate:account.renewalDate??null,contractValue:account.contractValue,currency:account.currency,...health};}));return res.json({modelVersion:"customer-health-v2",items:items.sort((a,b)=>a.healthScore-b.healthScore),asOf:new Date().toISOString()});});
customerSuccessRouter.post("/accounts/:id/health/recalculate",allow("owner","admin","success_manager"),async(req:AuthedRequest,res)=>{const p=req.principal!,account=await Account.findOne({_id:req.params.id,organizationId:p.organizationId,archivedAt:null});if(!account)return res.status(404).json({error:{code:"ACCOUNT_NOT_FOUND",message:"Account not found"}});const [feedback,openTasks,blockedTasks]=await Promise.all([Feedback.find({organizationId:p.organizationId,accountId:account._id}).sort({createdAt:-1}).limit(10).select("sentiment createdAt").lean(),Onboarding.countDocuments({organizationId:p.organizationId,accountId:account._id,status:{$ne:"completed"}}),Onboarding.countDocuments({organizationId:p.organizationId,accountId:account._id,status:"blocked"})]);const health=calculateHealth({feedback:feedback as unknown as Array<{sentiment:string;createdAt:Date}>,openTasks,blockedTasks,renewalDate:account.renewalDate??null,now:new Date()});account.healthScore=health.healthScore;account.healthBand=health.healthBand;await account.save();const snapshot=await HealthSnapshot.create({organizationId:p.organizationId,accountId:account._id,healthScore:health.healthScore,healthBand:health.healthBand,factors:health.factors,modelVersion:health.modelVersion,sourceFeedbackCount:feedback.length,openOnboardingCount:openTasks,blockedOnboardingCount:blockedTasks});await audit(p,"account.health_recalculated","account",String(account._id),{healthScore:health.healthScore,modelVersion:health.modelVersion});return res.status(201).json({health,snapshot});});
customerSuccessRouter.get("/accounts/:id/health-history",async(req:AuthedRequest,res)=>{const p=req.principal!,page=Math.max(1,Number(req.query.page)||1),limit=Math.min(100,Math.max(1,Number(req.query.limit)||20));const account=await Account.findOne({_id:req.params.id,organizationId:p.organizationId,archivedAt:null}).select("_id");if(!account)return res.status(404).json({error:{code:"ACCOUNT_NOT_FOUND",message:"Account not found"}});const [items,total]=await Promise.all([HealthSnapshot.find({organizationId:p.organizationId,accountId:account._id}).sort({recordedAt:-1}).skip((page-1)*limit).limit(limit).lean(),HealthSnapshot.countDocuments({organizationId:p.organizationId,accountId:account._id})]);return res.json({items,page,limit,total});});
customerSuccessRouter.get("/accounts/:id/qbr",async(req:AuthedRequest,res)=>{const p=req.principal!,account=await Account.findOne({_id:req.params.id,organizationId:p.organizationId,archivedAt:null}).lean();if(!account)return res.status(404).json({error:{code:"ACCOUNT_NOT_FOUND",message:"Account not found"}});const [feedback,onboarding,successPlans,lastHealth]=await Promise.all([Feedback.find({organizationId:p.organizationId,accountId:account._id}).sort({createdAt:-1}).limit(10).lean(),Onboarding.find({organizationId:p.organizationId,accountId:account._id}).sort({dueDate:1}).lean(),SuccessPlan.find({organizationId:p.organizationId,accountId:account._id}).sort({updatedAt:-1}).lean(),HealthSnapshot.findOne({organizationId:p.organizationId,accountId:account._id}).sort({recordedAt:-1}).lean()]);return res.json({generatedAt:new Date().toISOString(),account:{id:String(account._id),name:account.name,lifecycle:account.lifecycle,contractValue:account.contractValue,currency:account.currency,renewalDate:account.renewalDate??null,healthScore:account.healthScore,healthBand:account.healthBand},healthSnapshot:lastHealth,feedback,onboarding:{total:onboarding.length,completed:onboarding.filter(x=>x.status==="completed").length,blocked:onboarding.filter(x=>x.status==="blocked").length,items:onboarding},successPlans:successPlans.map(plan=>({id:String(plan._id),title:plan.title,status:plan.status,milestones:plan.milestones.length,completed:plan.milestones.filter(m=>m.status==="completed").length}))});});
