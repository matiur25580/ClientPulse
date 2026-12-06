import { useCallback, useEffect, useState, type FormEvent } from "react";
import SuccessPlans from "./SuccessPlans.js";
import HealthInsights from "./HealthInsights.js";

type Account = { _id: string; name: string; domain?: string; industry?: string; lifecycle: string; healthScore: number; healthBand: string; contractValue: number; currency: string; renewalDate?: string };
type Dashboard = { metrics: { totalAccounts: number; healthyAccounts: number; watchAccounts: number; atRiskAccounts: number; renewalsNext30Days: number; openOnboardingItems: number }; renewals: Account[]; recentAccounts: Account[] };
const API = import.meta.env.VITE_API_URL || "http://localhost:4000/api";
export default function App() {
  const [token, setToken] = useState(() => sessionStorage.getItem("cp_access") || "");
  const [refresh, setRefresh] = useState(() => sessionStorage.getItem("cp_refresh") || "");
  const [mode, setMode] = useState<"login" | "register">("login");
  const [form, setForm] = useState({ name: "", email: "", password: "", organizationName: "" });
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [dashboard, setDashboard] = useState<Dashboard | null>(null);
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [query, setQuery] = useState("");
  const [newAccount, setNewAccount] = useState({ name: "", domain: "", industry: "", contractValue: "0", currency: "USD", renewalDate: "" });
  const [showCreate, setShowCreate] = useState(false);
  const [feedback, setFeedback] = useState({ accountId: "", sentiment: "positive", summary: "" });

  const api = useCallback(async (path: string, init: RequestInit = {}) => {
    const headers = new Headers(init.headers);
    headers.set("Content-Type", "application/json");
    if (token) headers.set("Authorization", `Bearer ${token}`);
    let response = await fetch(`${API}${path}`, { ...init, headers });
    if (response.status === 401 && refresh && !path.startsWith("/auth/")) {
      const renewed = await fetch(`${API}/auth/refresh`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ refreshToken: refresh }) });
      if (renewed.ok) {
        const session = await renewed.json();
        setToken(session.accessToken); setRefresh(session.refreshToken);
        sessionStorage.setItem("cp_access", session.accessToken); sessionStorage.setItem("cp_refresh", session.refreshToken);
        headers.set("Authorization", `Bearer ${session.accessToken}`);
        response = await fetch(`${API}${path}`, { ...init, headers });
      } else { logout(); }
    }
    if (!response.ok) {
      const body = await response.json().catch(() => ({}));
      throw new Error(body.error?.message || `Request failed (${response.status})`);
    }
    return response.status === 204 ? null : response.json();
  }, [token, refresh]);

  function logout() {
    if (refresh) void fetch(`${API}/auth/logout`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ refreshToken: refresh }) });
    setToken(""); setRefresh(""); setDashboard(null); setAccounts([]);
    sessionStorage.removeItem("cp_access"); sessionStorage.removeItem("cp_refresh");
  }
  const load = useCallback(async () => {
    if (!token) return;
    try {
      const [summary, portfolio] = await Promise.all([api("/dashboard"), api(`/accounts?q=${encodeURIComponent(query)}&limit=50`)]);
      setDashboard(summary); setAccounts(portfolio.items);
      setError("");
    } catch (e) { setError(e instanceof Error ? e.message : "Unable to load workspace"); }
  }, [api, token, query]);
  useEffect(() => { void load(); }, [load]);

  async function authenticate(event: FormEvent) {
    event.preventDefault(); setBusy(true); setError("");
    try {
      const endpoint = mode === "register" ? "/auth/register" : "/auth/login";
      const payload = mode === "register" ? form : { email: form.email, password: form.password };
      const session = await api(endpoint, { method: "POST", body: JSON.stringify(payload) });
      setToken(session.accessToken); setRefresh(session.refreshToken);
      sessionStorage.setItem("cp_access", session.accessToken); sessionStorage.setItem("cp_refresh", session.refreshToken);
    } catch (e) { setError(e instanceof Error ? e.message : "Authentication failed"); }
    finally { setBusy(false); }
  }
  async function createAccount(event: FormEvent) {
    event.preventDefault(); setBusy(true);
    try {
      await api("/accounts", { method: "POST", body: JSON.stringify({ ...newAccount, contractValue: Number(newAccount.contractValue), renewalDate: newAccount.renewalDate ? new Date(newAccount.renewalDate).toISOString() : undefined }) });
      setNewAccount({ name: "", domain: "", industry: "", contractValue: "0", currency: "USD", renewalDate: "" }); setShowCreate(false); await load();
    } catch (e) { setError(e instanceof Error ? e.message : "Could not create account"); }
    finally { setBusy(false); }
  }
  async function recordFeedback(event: FormEvent) {
    event.preventDefault(); setBusy(true);
    try { await api(`/accounts/${feedback.accountId}/feedback`, { method: "POST", body: JSON.stringify({ sentiment: feedback.sentiment, summary: feedback.summary, source: "other" }) }); setFeedback({ accountId: "", sentiment: "positive", summary: "" }); await load(); }
    catch (e) { setError(e instanceof Error ? e.message : "Could not record feedback"); }
    finally { setBusy(false); }
  }

  if (!token) return <main className="auth-shell"><form className="auth-card" onSubmit={authenticate}><div className="brand-mark">◈</div><small>CLIENT SUCCESS OPERATIONS</small><h1>{mode === "login" ? "Welcome back." : "Create your workspace."}</h1><p>Build stronger customer relationships with a clear view of every account.</p>{mode === "register" && <><label>Your name<input required minLength={2} value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} /></label><label>Organization<input required minLength={2} value={form.organizationName} onChange={e => setForm({ ...form, organizationName: e.target.value })} /></label></>}<label>Work email<input type="email" required value={form.email} onChange={e => setForm({ ...form, email: e.target.value })} /></label><label>Password<input type="password" required minLength={mode === "register" ? 12 : 1} value={form.password} onChange={e => setForm({ ...form, password: e.target.value })} /></label>{error && <p className="error">{error}</p>}<button disabled={busy}>{busy ? "Please wait…" : mode === "login" ? "Sign in" : "Create workspace"}</button><p className="switch">{mode === "login" ? "New to ClientPulse?" : "Already have a workspace?"} <a onClick={() => { setMode(mode === "login" ? "register" : "login"); setError(""); }}>{mode === "login" ? "Create an account" : "Sign in"}</a></p></form></main>;

  return <main className="app-shell"><aside className="sidebar"><div className="brand"><span>◈</span> ClientPulse</div><small>WORKSPACE</small><a className="active">Overview</a><a href="#accounts">Accounts</a><a href="#renewals">Renewal radar</a><a href="#feedback">Feedback signals</a><div className="side-bottom"><small>SECURE WORKSPACE</small><button className="ghost" onClick={logout}>Sign out ↗</button></div></aside><section className="content"><header className="topbar"><div><small>CUSTOMER SUCCESS / OVERVIEW</small><h1>Customer command center</h1><p>See the signals. Strengthen the relationships.</p></div><button onClick={() => setShowCreate(!showCreate)}>＋ New account</button></header>{error && <p className="error banner">{error}</p>}{showCreate && <form className="create-card" onSubmit={createAccount}><div className="section-head"><h2>Add customer account</h2><button type="button" className="ghost" onClick={() => setShowCreate(false)}>Close</button></div><div className="form-grid"><label>Company name<input required minLength={2} value={newAccount.name} onChange={e => setNewAccount({ ...newAccount, name: e.target.value })}/></label><label>Domain<input value={newAccount.domain} onChange={e => setNewAccount({ ...newAccount, domain: e.target.value })} placeholder="example.com"/></label><label>Industry<input value={newAccount.industry} onChange={e => setNewAccount({ ...newAccount, industry: e.target.value })}/></label><label>Annual contract value<input type="number" min="0" value={newAccount.contractValue} onChange={e => setNewAccount({ ...newAccount, contractValue: e.target.value })}/></label><label>Currency<select value={newAccount.currency} onChange={e => setNewAccount({ ...newAccount, currency: e.target.value })}><option>USD</option><option>EUR</option><option>GBP</option><option>INR</option></select></label><label>Renewal date<input type="date" value={newAccount.renewalDate} onChange={e => setNewAccount({ ...newAccount, renewalDate: e.target.value })}/></label></div><button disabled={busy}>Save account</button></form>}
  <div className="welcome"><div><small>THE CUSTOMER SUCCESS SIGNAL</small><h2>Make every relationship count.</h2><p>A practical view of customer health, onboarding workload and upcoming renewals.</p></div><div className="welcome-orb">↗</div></div>
  <div className="metric-grid">{[["Customer accounts",dashboard?.metrics.totalAccounts ?? "—","Across your portfolio"],["Healthy accounts",dashboard?.metrics.healthyAccounts ?? "—","Strong relationship signals"],["Needs attention",dashboard?.metrics.atRiskAccounts ?? "—","Accounts in the risk band"],["Renewals · 30 days",dashboard?.metrics.renewalsNext30Days ?? "—","Upcoming renewal dates"]].map(([label,value,hint])=><article className="metric-card" key={label}><small>{label}</small><strong>{value}</strong><p>{hint}</p></article>)}</div>
  <section className="panel" id="accounts"><div className="section-head"><div><small>YOUR CUSTOMER PORTFOLIO</small><h2>Accounts</h2></div><input className="search" placeholder="Search accounts…" value={query} onChange={e => setQuery(e.target.value)}/></div>{accounts.length ? <div className="table-wrap"><table><thead><tr><th>Company</th><th>Lifecycle</th><th>Health</th><th>Contract value</th><th>Renewal</th></tr></thead><tbody>{accounts.map(a=><tr key={a._id}><td><b>{a.name}</b><small>{a.domain || a.industry || "Customer account"}</small></td><td><span className="pill">{a.lifecycle.replace("_"," ")}</span></td><td><span className={`health ${a.healthBand}`}>{a.healthScore} · {a.healthBand.replace("_"," ")}</span></td><td>{new Intl.NumberFormat(undefined,{style:"currency",currency:a.currency,maximumFractionDigits:0}).format(a.contractValue)}</td><td>{a.renewalDate ? new Date(a.renewalDate).toLocaleDateString() : "—"}</td></tr>)}</tbody></table></div> : <div className="empty"><span>◎</span><h3>Your portfolio starts here</h3><p>Add your first customer account to start tracking health and renewals.</p><button onClick={() => setShowCreate(true)}>＋ Add first account</button></div>}</section>
  <div className="lower-grid"><section className="panel" id="renewals"><small>COMING UP</small><h2>Renewal radar</h2>{dashboard?.renewals.length ? dashboard.renewals.map(a=><div className="list-row" key={a._id}><b>{a.name}</b><span>{a.renewalDate ? new Date(a.renewalDate).toLocaleDateString() : ""}</span></div>) : <p className="muted">No renewals due in the next 30 days.</p>}<p className="muted">Open onboarding items: {dashboard?.metrics.openOnboardingItems ?? "—"}</p></section>
  <section className="panel" id="feedback"><small>VOICE OF CUSTOMER</small><h2>Record a feedback signal</h2><form onSubmit={recordFeedback} className="feedback-form"><label>Account<select required value={feedback.accountId} onChange={e => setFeedback({ ...feedback, accountId: e.target.value })}><option value="">Choose account</option>{accounts.map(a=><option key={a._id} value={a._id}>{a.name}</option>)}</select></label><label>Sentiment<select value={feedback.sentiment} onChange={e => setFeedback({ ...feedback, sentiment: e.target.value })}><option value="positive">Positive</option><option value="neutral">Neutral</option><option value="negative">Negative</option></select></label><label>What did the customer say?<textarea required minLength={3} maxLength={1200} value={feedback.summary} onChange={e => setFeedback({ ...feedback, summary: e.target.value })}/></label><button disabled={busy || !accounts.length}>Save signal</button></form></section></div>
  <SuccessPlans token={token} accounts={accounts} />
  <HealthInsights token={token} accounts={accounts} />
  <footer className="footer">ClientPulse · Customer relationships, made actionable · Milestone 3</footer></section></main>;
}
