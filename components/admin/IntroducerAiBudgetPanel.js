"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { supabase } from "../../lib/supabase";

const CHANNELS = [
  ["writtenCoach", "Written Coach"],
  ["voice", "Voice Coach"],
  ["playbook", "Playbook"],
];
const INCREASES = [25, 50, 100];

function money(value) {
  return Number(value || 0).toLocaleString("en-GB", { style: "currency", currency: "GBP" });
}

function monthLabel(value) {
  const date = new Date(`${String(value || "").slice(0, 7)}-01T12:00:00Z`);
  return Number.isNaN(date.getTime()) ? value : new Intl.DateTimeFormat("en-GB", { month: "long", year: "numeric", timeZone: "Europe/London" }).format(date);
}

export default function IntroducerAiBudgetPanel() {
  const [report, setReport] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [incrementGbp, setIncrementGbp] = useState(25);
  const [reason, setReason] = useState("");
  const [confirming, setConfirming] = useState(false);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState("");
  const [requestId, setRequestId] = useState("");

  const token = useCallback(async () => {
    const { data } = await supabase.auth.getSession();
    return data?.session?.access_token || null;
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const accessToken = await token();
      if (!accessToken) throw new Error("Sign in with a Root administrator account to view the Introducer allowance.");
      const response = await fetch("/api/admin/introducer-ai-budget", { headers: { Authorization: `Bearer ${accessToken}` }, cache: "no-store" });
      const result = await response.json().catch(() => ({}));
      if (!response.ok || result?.ok !== true || !result.report) throw new Error(result?.error || "The isolated Introducer budget is unavailable.");
      setReport(result.report);
    } catch (loadError) {
      setError(loadError?.message || "The Introducer budget is unavailable.");
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => { load(); }, [load]);

  useEffect(() => {
    try {
      const pending = JSON.parse(window.sessionStorage.getItem("root-introducer-budget-pending") || "null");
      if (pending && typeof pending.requestId === "string" && typeof pending.reason === "string" && INCREASES.includes(Number(pending.incrementGbp))) {
        setRequestId(pending.requestId);
        setIncrementGbp(Number(pending.incrementGbp));
        setReason(pending.reason);
        setConfirming(true);
        setNotice("A previous allowance request may still be completing. Retry the same confirmation to retrieve its result safely.");
      }
    } catch {}
  }, []);

  const usagePercent = Number(report?.estimatedUsagePercent || 0);
  const warning = usagePercent >= 90 ? "90% warning: the shared reservation allowance is nearly exhausted." :
    usagePercent >= 70 ? "70% warning: the shared reservation allowance is getting low." : "";
  const warningStyle = usagePercent >= 90 ? styles.alertCritical : styles.alertWarning;
  const month = report?.month || "current UK month";

  const rows = useMemo(() => Array.isArray(report?.perIntroducer) ? report.perIntroducer : [], [report]);

  async function confirmIncrease() {
    const stableRequestId = requestId || globalThis.crypto.randomUUID();
    if (!requestId) setRequestId(stableRequestId);
    if (!requestId) {
      try { window.sessionStorage.setItem("root-introducer-budget-pending", JSON.stringify({ requestId: stableRequestId, incrementGbp, reason: reason.trim() })); } catch {}
    }
    setSaving(true);
    setError("");
    setNotice("");
    try {
      const accessToken = await token();
      if (!accessToken) throw new Error("Your Root administrator session has expired. Sign in again before confirming.");
      const response = await fetch("/api/admin/introducer-ai-budget", {
        method: "POST",
        headers: { Authorization: `Bearer ${accessToken}`, "Content-Type": "application/json" },
        body: JSON.stringify({ confirmed: true, requestId: stableRequestId, incrementGbp, reason: reason.trim() }),
        cache: "no-store",
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok || result?.ok !== true) throw new Error(result?.error || "The allowance increase was not confirmed.");
      setNotice(`Allowance increased to ${money(result.adjustment?.newMonthlyBudgetGbp)} for ${monthLabel(result.adjustment?.month)}. It returns to the £${report?.baseMonthlyBudgetGbp ?? 50} base at the next UK month.`);
      setConfirming(false);
      setReason("");
      setRequestId("");
      try { window.sessionStorage.removeItem("root-introducer-budget-pending"); } catch {}
      await load();
    } catch (saveError) {
      setError(saveError?.message || "The allowance increase was not confirmed.");
      // Keep the same idempotency key so a safe retry cannot apply a second top-up.
    } finally {
      setSaving(false);
    }
  }

  return (
    <section style={styles.section} aria-labelledby="introducer-ai-budget-heading">
      <div style={styles.header}>
        <div>
          <p style={styles.kicker}>INTRODUCER AI</p>
          <h2 id="introducer-ai-budget-heading" style={styles.title}>Shared allowance</h2>
          <p style={styles.intro}>One UK calendar-month reservation cap across all Introducers and the Written Coach, Voice Coach and Playbook.</p>
        </div>
        <button type="button" onClick={load} disabled={loading} style={styles.refresh}>Refresh</button>
      </div>

      {error ? <div role="alert" style={styles.error}>{error}</div> : null}
      {notice ? <div role="status" style={styles.success}>{notice}</div> : null}
      {warning ? <div role="status" style={warningStyle}>{warning}</div> : null}
      {loading && !report ? <p style={styles.muted}>Loading the isolated Introducer budget…</p> : null}

      {report ? <>
        <div style={styles.summaryGrid}>
          <Metric label="Current monthly limit" value={money(report.monthlyBudgetGbp)} note={`${money(report.baseMonthlyBudgetGbp)} base · ${monthLabel(report.month)}`} />
          <Metric label="Reserved usage" value={money(report.estimatedReservedGbp)} note={`${Number(report.estimatedUsagePercent || 0).toFixed(1)}% of current limit`} />
          <Metric label="Remaining" value={money(report.remainingGbp)} note="Available reservation headroom" />
        </div>

        <div style={styles.panelGrid}>
          <div style={styles.panel}>
            <h3 style={styles.subhead}>Reservations by service</h3>
            {CHANNELS.map(([key, label]) => <div key={key} style={styles.lineItem}><span>{label}</span><strong>{money(report.breakdown?.[key]?.reservedGbp)}</strong><small>{Number(report.breakdown?.[key]?.requests || 0)} requests</small></div>)}
            <p style={styles.disclaimer}>Reservations are conservative estimates used by the shared hard cap. Provider invoices are separate. Known provider actuals currently cover Voice only: {report.providerActualVoiceGbp == null ? "not reported" : money(report.providerActualVoiceGbp)}.</p>
          </div>
          <div style={styles.panel}>
            <div style={styles.panelTop}><h3 style={styles.subhead}>Usage by Introducer</h3>{usagePercent >= 70 ? <span style={styles.hotBadge}>Allowance attention</span> : null}</div>
            {rows.length ? <div style={styles.tableWrap}><table style={styles.table}><thead><tr>{["Introducer", "Written", "Voice", "Playbook", "Total reserved"].map((label) => <th key={label} scope="col" style={styles.tableHeading}>{label}</th>)}</tr></thead><tbody>{rows.map((row) => <tr key={row.userId}><td style={styles.tableCell}>{row.label}</td><td style={styles.tableCell}>{money(row.writtenCoachGbp)}</td><td style={styles.tableCell}>{money(row.voiceGbp)}</td><td style={styles.tableCell}>{money(row.playbookGbp)}</td><td style={styles.tableCell}><strong>{money(row.reservedGbp)}</strong></td></tr>)}</tbody></table></div> : <p style={styles.muted}>No reservation activity has been recorded this month.</p>}
          </div>
        </div>

        <div style={styles.panelGrid}>
          <div style={styles.panel}>
            <h3 style={styles.subhead}>Monthly history</h3>
            {(report.monthlyHistory || []).map((row) => <div key={row.month} style={styles.historyRow}><span>{monthLabel(row.month)}</span><span>{money(row.reservedGbp)} reserved</span><strong>{row.allowanceGbp == null ? "Limit not recorded" : `${money(row.allowanceGbp)} limit`}</strong></div>)}
          </div>
          <div style={styles.panel}>
            <h3 style={styles.subhead}>Allowance audit</h3>
            {(report.adjustmentHistory || []).length ? (report.adjustmentHistory || []).map((row) => <div key={row.id} style={styles.auditRow}><strong>+{money(row.incrementGbp)} · {monthLabel(row.month)}</strong><span>{row.actorEmail} · {new Date(row.createdAt).toLocaleString("en-GB", { timeZone: "Europe/London" })}</span><span>{row.reason}</span></div>) : <p style={styles.muted}>No approved increases recorded yet.</p>}
          </div>
        </div>

        <div style={styles.controls}>
          <div><strong style={styles.controlTitle}>Increase AI allowance</strong><p style={styles.muted}>A temporary, administrator-approved increase applies only to {monthLabel(month)} and does not carry forward.</p></div>
          <button type="button" onClick={() => { setConfirming(true); setError(""); setNotice(""); }} style={styles.increaseButton}>＋ Increase Allowance</button>
        </div>

        {confirming ? <div role="dialog" aria-modal="true" aria-labelledby="increase-dialog-title" style={styles.dialog}>
          <h3 id="increase-dialog-title" style={styles.subhead}>Confirm an allowance increase</h3>
          <p style={styles.muted}>This changes the shared reservation limit for {monthLabel(month)} only. The limit automatically returns to the {money(report.baseMonthlyBudgetGbp)} base next UK month.</p>
          <fieldset style={styles.fieldset} disabled={Boolean(requestId)}><legend style={styles.legend}>Increase by</legend><div style={styles.quickAmounts}>{INCREASES.map((value) => <button key={value} type="button" aria-pressed={incrementGbp === value} onClick={() => setIncrementGbp(value)} style={{ ...styles.quickButton, ...(incrementGbp === value ? styles.quickSelected : {}) }}>+{money(value)}</button>)}</div></fieldset>
          <label style={styles.label}>Reason for this increase<textarea value={reason} onChange={(event) => setReason(event.target.value)} disabled={Boolean(requestId)} maxLength={500} rows={3} style={styles.textarea} placeholder="Describe the authorised demonstration activity or other reason." /></label>
          <div style={styles.dialogActions}><button type="button" onClick={() => setConfirming(false)} disabled={saving || Boolean(requestId)} style={styles.cancelButton}>Cancel</button><button type="button" onClick={confirmIncrease} disabled={saving || reason.trim().length < 8} style={styles.confirmButton}>{saving ? "Applying…" : requestId ? "Retry same request" : `Confirm +${money(incrementGbp)} for ${monthLabel(month)}`}</button></div>
        </div> : null}
      </> : null}
    </section>
  );
}

function Metric({ label, value, note }) {
  return <div style={styles.metric}><span style={styles.metricLabel}>{label}</span><strong style={styles.metricValue}>{value}</strong><span style={styles.metricNote}>{note}</span></div>;
}

const styles = {
  section: { marginTop: 48, padding: 26, borderRadius: 28, background: "rgba(255,255,255,0.72)", border: "1px solid rgba(255,255,255,0.94)", boxShadow: "0 18px 48px rgba(38,59,43,0.065)", color: "#172018" },
  header: { display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 16, flexWrap: "wrap" },
  kicker: { margin: "0 0 8px", color: "#657264", fontSize: 10, fontWeight: 900, letterSpacing: "0.15em" },
  title: { margin: 0, fontFamily: "Georgia, serif", fontSize: 34, fontWeight: 500 },
  intro: { margin: "9px 0 0", maxWidth: 700, color: "#646D65", lineHeight: 1.6 },
  refresh: { border: "1px solid rgba(38,59,43,0.14)", borderRadius: 999, padding: "10px 15px", background: "#fff", color: "#263B2B", cursor: "pointer", fontWeight: 700 },
  summaryGrid: { display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(190px,1fr))", gap: 12, marginTop: 22 },
  metric: { padding: 18, borderRadius: 18, background: "#f3f5ef" }, metricLabel: { display: "block", fontSize: 11, fontWeight: 800, color: "#6d786f" }, metricValue: { display: "block", marginTop: 8, fontFamily: "Georgia,serif", fontSize: 28, fontWeight: 500 }, metricNote: { display: "block", marginTop: 5, color: "#747c73", fontSize: 12 },
  panelGrid: { display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(300px,1fr))", gap: 14, marginTop: 14 },
  panel: { minWidth: 0, padding: 20, borderRadius: 20, background: "#fff", border: "1px solid #e8ece5" }, subhead: { margin: "0 0 14px", fontFamily: "Georgia,serif", fontSize: 22, fontWeight: 500 },
  lineItem: { display: "grid", gridTemplateColumns: "1fr auto", gap: "4px 12px", padding: "10px 0", borderBottom: "1px solid #edf0eb" },
  disclaimer: { margin: "12px 0 0", color: "#747c73", fontSize: 12, lineHeight: 1.55 }, panelTop: { display: "flex", justifyContent: "space-between", gap: 12, alignItems: "center" }, hotBadge: { background: "#fff1d9", color: "#85521f", borderRadius: 999, padding: "6px 9px", fontSize: 10, fontWeight: 900 },
  tableWrap: { overflowX: "auto" }, table: { width: "100%", borderCollapse: "collapse", fontSize: 12, textAlign: "left" }, tableHeading: { padding: "8px 7px", borderBottom: "1px solid #dfe5dc", color: "#657264", fontSize: 10, whiteSpace: "nowrap" }, tableCell: { padding: "10px 7px", borderBottom: "1px solid #edf0eb", whiteSpace: "nowrap" },
  historyRow: { display: "grid", gridTemplateColumns: "1fr auto auto", gap: 10, padding: "10px 0", borderBottom: "1px solid #edf0eb", fontSize: 13 }, auditRow: { display: "grid", gap: 4, padding: "10px 0", borderBottom: "1px solid #edf0eb", fontSize: 12 },
  controls: { display: "flex", justifyContent: "space-between", alignItems: "center", gap: 18, flexWrap: "wrap", marginTop: 18, padding: 18, borderRadius: 20, background: "#edf2e8" }, controlTitle: { fontSize: 17 }, muted: { color: "#737c73", fontSize: 13, lineHeight: 1.55 }, increaseButton: { border: 0, borderRadius: 999, padding: "14px 20px", background: "#263b2b", color: "white", cursor: "pointer", fontWeight: 900, boxShadow: "0 8px 24px rgba(38,59,43,.18)" },
  alertWarning: { marginTop: 16, padding: 14, borderRadius: 14, background: "#fff4dc", color: "#80501e", fontWeight: 700 }, alertCritical: { marginTop: 16, padding: 14, borderRadius: 14, background: "#fde9e5", color: "#8b2d22", fontWeight: 800 }, error: { marginTop: 16, padding: 14, borderRadius: 14, background: "#fde9e5", color: "#8b2d22" }, success: { marginTop: 16, padding: 14, borderRadius: 14, background: "#e8f4e7", color: "#275332" },
  dialog: { marginTop: 18, padding: 20, borderRadius: 20, background: "#fbfaf6", border: "1px solid #dfe5dc" }, fieldset: { border: 0, padding: 0, margin: "12px 0" }, legend: { fontSize: 12, fontWeight: 800, marginBottom: 8 }, quickAmounts: { display: "flex", gap: 8, flexWrap: "wrap" }, quickButton: { border: "1px solid #cfd8cd", borderRadius: 999, padding: "10px 15px", background: "#fff", color: "#263b2b", fontWeight: 700, cursor: "pointer" }, quickSelected: { background: "#263b2b", color: "#fff", borderColor: "#263b2b" }, label: { display: "block", fontSize: 12, fontWeight: 800 }, textarea: { display: "block", width: "100%", boxSizing: "border-box", marginTop: 7, padding: 12, borderRadius: 12, border: "1px solid #ccd5cb", font: "inherit", resize: "vertical" }, dialogActions: { display: "flex", justifyContent: "flex-end", gap: 10, flexWrap: "wrap", marginTop: 14 }, cancelButton: { border: "1px solid #cfd8cd", borderRadius: 999, padding: "11px 15px", background: "#fff", cursor: "pointer" }, confirmButton: { border: 0, borderRadius: 999, padding: "12px 17px", background: "#9a5b22", color: "#fff", fontWeight: 800, cursor: "pointer" },
};
