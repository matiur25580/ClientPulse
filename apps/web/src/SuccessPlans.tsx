import { useCallback, useEffect, useState, type FormEvent } from "react";

type Account = { _id: string; name: string };
type Milestone = { _id: string; title: string; description: string; status: string; dueDate?: string };
type Plan = { _id: string; accountId: string; title: string; objective: string; status: string; targetDate?: string; milestones: Milestone[] };
const API = import.meta.env.VITE_API_URL || "http://localhost:4000/api";

export default function SuccessPlans({ token, accounts }: { token: string; accounts: Account[] }) {
  const [plans, setPlans] = useState<Plan[]>([]);
  const [accountId, setAccountId] = useState("");
  const [title, setTitle] = useState("");
  const [objective, setObjective] = useState("");
  const [milestones, setMilestones] = useState("Kickoff\nConfirm success criteria\nReview outcomes");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const api = useCallback(async (path: string, init: RequestInit = {}) => {
    const response = await fetch(`${API}${path}`, { ...init, headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}`, ...init.headers } });
    if (!response.ok) {
      const body = await response.json().catch(() => ({}));
      throw new Error(body.error?.message || "Request failed");
    }
    return response.status === 204 ? null : response.json();
  }, [token]);
  const load = useCallback(async () => {
    try { const result = await api("/success-plans"); setPlans(result.items); setError(""); }
    catch (e) { setError(e instanceof Error ? e.message : "Unable to load plans"); }
  }, [api]);
  useEffect(() => { void load(); }, [load]);
  async function create(event: FormEvent) {
    event.preventDefault(); setBusy(true); setError("");
    try {
      await api(`/accounts/${accountId}/success-plans`, { method: "POST", body: JSON.stringify({ title, objective, milestones: milestones.split("\n").map(value => value.trim()).filter(Boolean).map(value => ({ title: value })) }) });
      setTitle(""); setObjective(""); setMilestones("Kickoff\nConfirm success criteria\nReview outcomes"); await load();
    } catch (e) { setError(e instanceof Error ? e.message : "Unable to create plan"); }
    finally { setBusy(false); }
  }
  async function updateMilestone(planId: string, milestoneId: string, status: string) {
    try { await api(`/success-plans/${planId}/milestones/${milestoneId}`, { method: "PATCH", body: JSON.stringify({ status }) }); await load(); }
    catch (e) { setError(e instanceof Error ? e.message : "Unable to update milestone"); }
  }
  async function updatePlan(plan: Plan, status: string) {
    try { await api(`/success-plans/${plan._id}/status`, { method: "PATCH", body: JSON.stringify({ status }) }); await load(); }
    catch (e) { setError(e instanceof Error ? e.message : "Unable to update plan"); }
  }
  return <section className="panel" id="success-plans">
    <div className="section-head"><div><small>OUTCOME-BASED CUSTOMER WORK</small><h2>Success plans</h2></div><span className="pill">{plans.length} plans</span></div>
    <form className="feedback-form" onSubmit={create}>
      <label>Customer account<select required value={accountId} onChange={e => setAccountId(e.target.value)}><option value="">Choose account</option>{accounts.map(a => <option key={a._id} value={a._id}>{a.name}</option>)}</select></label>
      <label>Plan title<input required minLength={3} maxLength={160} value={title} onChange={e => setTitle(e.target.value)} placeholder="e.g. Enterprise onboarding"/></label>
      <label>Success objective<textarea required minLength={3} maxLength={1000} value={objective} onChange={e => setObjective(e.target.value)} placeholder="Describe the customer outcome"/></label>
      <label>Milestones (one per line)<textarea required value={milestones} onChange={e => setMilestones(e.target.value)} /></label>
      <button disabled={busy || !accounts.length}>{busy ? "Saving…" : "Create success plan"}</button>
    </form>
    {error && <p className="error">{error}</p>}
    <div className="plan-list">{plans.map(plan => <article className="list-row plan-row" key={plan._id}>
      <div><b>{plan.title}</b><small>{accounts.find(a => a._id === plan.accountId)?.name || "Customer account"} · {plan.objective}</small>
        {plan.milestones.map(m => <div className="list-row" key={m._id}><span>{m.title}</span><select aria-label={`Status for ${m.title}`} value={m.status} onChange={e => void updateMilestone(plan._id, m._id, e.target.value)}><option value="not_started">Not started</option><option value="in_progress">In progress</option><option value="blocked">Blocked</option><option value="completed">Completed</option></select></div>)}
      </div>
      <div><span className="pill">{plan.status.replace("_", " ")}</span>{plan.status === "draft" && <button className="ghost" onClick={() => void updatePlan(plan, "active")}>Activate</button>}{plan.status === "active" && <><button className="ghost" onClick={() => void updatePlan(plan, "paused")}>Pause</button><button className="ghost" onClick={() => void updatePlan(plan, "completed")}>Complete</button></>}</div>
    </article>)}</div>
  </section>;
}
