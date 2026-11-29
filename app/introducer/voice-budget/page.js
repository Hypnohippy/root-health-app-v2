"use client";

import { useEffect, useState } from "react";
import { supabase } from "../../../lib/supabase";

const money = (value, currency = "GBP") => new Intl.NumberFormat("en-GB", {
  style: "currency", currency, minimumFractionDigits: 2, maximumFractionDigits: 4,
}).format(Number(value || 0));

export default function IntroducerVoiceBudgetPage() {
  const [report, setReport] = useState(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState("");
  const [newBudget, setNewBudget] = useState("");
  const [selectedGrant, setSelectedGrant] = useState("");
  const [individualSessions, setIndividualSessions] = useState("3");

  useEffect(() => {
    let active = true;
    async function loadReport() {
      try {
        const { data } = await supabase.auth.getSession();
        const token = data?.session?.access_token;
        if (!token) throw new Error("Sign in with a Root administrator account to view this report.");
        const response = await fetch("/api/introducer/root-voice-usage", {
          cache: "no-store",
          headers: { Authorization: `Bearer ${token}` },
        });
        const body = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(body?.error || "Voice budget report is unavailable.");
        if (active) setReport(body);
      } catch (loadError) {
        if (active) setError(loadError?.message || "Voice budget report is unavailable.");
      } finally {
        if (active) setLoading(false);
      }
    }
    loadReport();
    return () => { active = false; };
  }, []);

  async function savePatch(endpoint, payload) {
    setSaving(true); setNotice("");
    try {
      const { data } = await supabase.auth.getSession();
      if (!data?.session?.access_token) throw new Error("Admin sign-in required.");
      const response = await fetch(endpoint, {
        method: "PATCH",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${data.session.access_token}` },
        body: JSON.stringify(payload),
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result.error || "The change could not be verified.");
      const refresh = await fetch("/api/introducer/root-voice-usage", {
        cache: "no-store", headers: { Authorization: `Bearer ${data.session.access_token}` },
      });
      const reportBody = await refresh.json().catch(() => ({}));
      if (!refresh.ok) throw new Error("Change saved, but updated report could not be verified.");
      setReport(reportBody);
      setNotice("Saved and verified in the isolated Introducer Preview.");
    } catch (e) { setNotice(e?.message || "Change not saved."); }
    finally { setSaving(false); }
  }

  return (
    <main style={{ maxWidth: 980, margin: "48px auto", padding: 24, color: "#24251f", fontFamily: "Arial, sans-serif" }}>
      <p style={{ fontSize: 12, fontWeight: 700, letterSpacing: ".14em", textTransform: "uppercase" }}>Root only · isolated introducer Preview</p>
      <h1 style={{ fontSize: 32 }}>Demonstration AI budget</h1>
      <p>Shared calendar-month estimate for authorised Voice Coach and Playbook transcription/revisions. Prerecorded playback makes no inference requests.</p>
      {loading ? <p>Loading protected report…</p> : error ? <p role="alert">{error}</p> : report ? (
        <>
          <section aria-label="Monthly budget summary" style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(190px,1fr))", gap: 12, margin: "24px 0" }}>
            {[
              ["Monthly ceiling", money(report.policy.monthly_budget_gbp)],
              ["Estimated reserved", money(report.estimatedReservedCostGbp)],
              ["Estimated remaining", money(report.estimatedBudgetRemainingGbp)],
              ["Provider-reconciled actual", report.actualUsageAvailable ? money(report.actualCostGbp) : "Not available"],
              ["Denied session requests", String(report.deniedSessionRequests)],
              ["Live session starts", String(report.sessionStarts)],
              ["Playbook AI requests", String(report.playbookAiRequests || 0)],
              ["Playbook AI reserved", money(report.playbookAiReservedGbp || 0)],
            ].map(([label, value]) => <div key={label} style={{ background: "#f3f1ea", borderRadius: 14, padding: 16 }}><div style={{ fontSize: 12, opacity: .7 }}>{label}</div><strong style={{ display: "block", marginTop: 8, fontSize: 21 }}>{value}</strong></div>)}
          </section>
          <p>FX basis: {report.policy.usd_per_gbp ? `${report.policy.usd_per_gbp} USD per GBP` : "not configured"} · {report.policy.fx_period || "no current month"} · {report.policy.fx_source || "source not set"} · {report.policy.fx_safety_margin_percent}% reservation margin.</p>
          <p>AI policy is {report.policy.enabled && report.policy.server_termination_ready ? "enabled" : "disabled"}. Live Voice and Playbook revisions draw from the same project allowance. Reservations are estimates, not a hard provider-billing cap; reconcile against provider usage.</p>
          <section style={{ border: "1px solid #d5d9cd", borderRadius: 16, padding: 18, marginBottom: 24 }}>
            <h2>Root-controlled allocations</h2>
            <p>Changes apply only to this isolated Preview. Raising an individual's session allowance never raises the shared monthly ceiling automatically. Voice remains off until the provider and termination worker pass acceptance.</p>
            <label htmlFor="voice-month-budget">Shared monthly estimated budget (£)</label>
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap", margin: "8px 0 24px" }}>
              <input id="voice-month-budget" type="number" step="1" min="0" max="1000"
                value={newBudget} placeholder={String(report.policy.monthly_budget_gbp)}
                onChange={(event) => setNewBudget(event.target.value)} />
              <button disabled={saving || !newBudget || !Number.isFinite(Number(newBudget)) || Number(newBudget) < 0 || Number(newBudget) > 1000}
                onClick={() => savePatch("/api/introducer/root-voice-usage", { monthlyBudgetGbp: Number(newBudget) })}>
                Save revised ceiling
              </button>
            </div>
            <label htmlFor="voice-introducer">Verified introducer grant</label>
            <select id="voice-introducer" value={selectedGrant} onChange={(event) => setSelectedGrant(event.target.value)}
              style={{ display: "block", maxWidth: "100%", margin: "8px 0 12px" }}>
              <option value="">Select an active grant</option>
              {(report.allocations || []).map((row) => <option key={row.grantId} value={row.grantId}>
                {row.userId} · {row.enabled ? "Voice approved" : "Voice not approved"} · {row.grantId}
              </option>)}
            </select>
            <label htmlFor="voice-daily-sessions">Allowed sessions per 24 hours (0–25)</label>
            <input id="voice-daily-sessions" type="number" min="0" max="25" step="1"
              style={{ display: "block", margin: "8px 0 12px" }}
              value={individualSessions} onChange={(event) => setIndividualSessions(event.target.value)} />
            <button disabled={saving || !selectedGrant || !/^\\d+$/.test(individualSessions) || Number(individualSessions) > 25}
              onClick={() => {
                const grant = (report.allocations || []).find((row) => row.grantId === selectedGrant);
                if (grant) void savePatch("/api/introducer/voice-allocation", {
                  userId: grant.userId, grantId: grant.grantId, sessionsPer24h: Number(individualSessions),
                });
              }}>Save individual session allowance</button>
            {notice && <p role="status">{notice}</p>}
          </section>
          <h2>Per-introducer reservations</h2>
          {report.perIntroducer.length ? <div style={{ overflowX: "auto" }}><table style={{ width: "100%", borderCollapse: "collapse" }}><thead><tr><th align="left">User</th><th align="left">Grant</th><th align="right">Starts</th><th align="right">Reserved GBP</th><th align="right">Active</th><th align="right">Termination pending</th></tr></thead><tbody>{report.perIntroducer.map((row) => <tr key={`${row.userId}:${row.grantId}`}><td>{row.userId}</td><td>{row.grantId || "revoked/deleted"}</td><td align="right">{row.sessionStarts}</td><td align="right">{money(row.estimatedReservedCostGbp)}</td><td align="right">{row.activeLeases}</td><td align="right">{row.terminationPending + row.untrackedCallIdPending}</td></tr>)}</tbody></table></div> : <p>No session reservations this month.</p>}
          <h2>Denial reasons</h2>
          {Object.keys(report.denialReasons || {}).length ? <ul>{Object.entries(report.denialReasons).map(([reason, count]) => <li key={reason}>{reason}: {count}</li>)}</ul> : <p>No post-auth reservation denials recorded this month. Requests denied before reservation are not included.</p>}
        </>
      ) : null}
      <footer style={{ marginTop: 48, fontSize: 12, opacity: .72 }}>© 2024–2026 Root Health. All rights reserved.</footer>
    </main>
  );
}
