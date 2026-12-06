import { useCallback, useEffect, useState } from "react";
type RiskItem = { accountId: string; name: string; healthScore: number; riskScore: number; riskBand: string; factors: string[]; recommendedAction: string; renewalDate?: string };
type Insights = { methodology: string; coverage: { accountsAnalyzed: number; capped: boolean }; summary: Record<string, number>; items: RiskItem[] };
const API = import.meta.env.VITE_API_URL || "http://localhost:4000/api";
export default function RetentionInsights({ token }: { token: string }) {
  const [data, setData] = useState<Insights | null>(null);
  const [error, setError] = useState("");
  const load = useCallback(async () => {
    try {
      const response = await fetch(`${API}/retention-insights`, { headers: { Authorization: `Bearer ${token}` } });
      if (!response.ok) throw new Error("Unable to load retention insights");
      setData(await response.json()); setError("");
    } catch (e) { setError(e instanceof Error ? e.message : "Unable to load retention insights"); }
  }, [token]);
  useEffect(() => { void load(); }, [load]);
  return <section className="panel" id="retention-insights">
    <div className="section-head"><div><small>EXPLAINABLE PORTFOLIO INTELLIGENCE</small><h2>Retention risk radar</h2></div><span className="pill">{data?.coverage.accountsAnalyzed ?? "—"} analyzed</span></div>
    {error && <p className="error">{error}</p>}
    {data && <>
      <div className="metric-grid">{[["Critical",data.summary.critical],["High",data.summary.high],["Watch",data.summary.watch],["Low",data.summary.low]].map(([label,value])=><article className="metric-card" key={label}><small>{label} risk</small><strong>{value}</strong></article>)}</div>
      <p className="muted">{data.methodology} {data.coverage.capped ? "Analysis is capped at the 500 most recently updated accounts." : ""}</p>
      <div className="table-wrap"><table><thead><tr><th>Account</th><th>Risk</th><th>Signals</th><th>Suggested next action</th></tr></thead><tbody>
        {data.items.map(item=><tr key={item.accountId}><td><b>{item.name}</b><small>Health {item.healthScore}/100</small></td><td><span className={`health ${item.riskBand === "critical" || item.riskBand === "high" ? "at_risk" : item.riskBand}`}>{item.riskScore} · {item.riskBand}</span></td><td>{item.factors.length ? item.factors.join(" · ") : "No elevated risk signals"}</td><td>{item.recommendedAction}</td></tr>)}
      </tbody></table></div>
    </>}
  </section>;
}
