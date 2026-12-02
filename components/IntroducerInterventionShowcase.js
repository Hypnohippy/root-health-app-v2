"use client";

import { useMemo, useState } from "react";
import { useRoot } from "../context/RootContext";
import { buildFictionalInterventionScenario, INTERVENTION_SCENARIOS } from "../lib/introducerInterventionShowcase.js";
import { buildIntroducerOpsReadyBrief } from "../lib/introducerInterventionOpsBrief.js";

const fieldStyle = {
  width: "100%", boxSizing: "border-box", padding: "12px 14px", borderRadius: 13,
  border: "1px solid #cbd4c8", background: "#fff", color: "#222d22",
  fontSize: 15,
};
const sectionStyle = {
  borderRadius: 25, border: "1px solid rgba(108,126,104,.14)",
  background: "rgba(255,255,255,.82)", padding: "clamp(22px,4vw,36px)",
  boxShadow: "0 14px 40px rgba(37,49,32,.05)",
};

export default function IntroducerInterventionShowcase() {
  const { identity } = useRoot();
  const hasWorkplaceAccess = identity?.introducerDemo?.enabled === true && identity?.capabilities?.canUseWorkplace === true;
  const [selected, setSelected] = useState("recovery");
  const [otherConcern,setOtherConcern]=useState("");
  const [audience, setAudience] = useState("Employees");
  const [duration, setDuration] = useState("45 minutes");
  const [deliveryFormat, setDeliveryFormat] = useState("Online");
  const [support, setSupport] = useState("Self-delivery pack");
  const [notes, setNotes] = useState("");
  const [preview, setPreview] = useState(false);
  const [copied, setCopied] = useState(false);
  const [opsCopied, setOpsCopied] = useState(false);
  const [resourceType, setResourceType] = useState("presentation");
  const [fillLevel, setFillLevel] = useState("draft");
  const [opsTitle, setOpsTitle] = useState("");
  const [opsGoal, setOpsGoal] = useState("");
  const [opsDeliverer, setOpsDeliverer] = useState("workplace trainer");
  const [opsIntendedFor, setOpsIntendedFor] = useState("companies or workplace teams");
  const [opsDeliveryContext, setOpsDeliveryContext] = useState("workplace session");
  const [opsTone, setOpsTone] = useState("calm and professional");
  const [opsNotes, setOpsNotes] = useState("");
  const result = useMemo(() => buildFictionalInterventionScenario(selected), [selected]);
  const { initiative, scenario, privacy } = result;
  const suggestedOpsNotes = [
    `FICTIONAL ROOT INITIATIVE: ${initiative.title}`,
    `FICTIONAL WORKSHOP: ${initiative.workshopTitle}`,
    `WHY THE FICTIONAL ENGINE SELECTED IT: ${initiative.reason}`,
    `INTENDED OUTCOME (NOT A GUARANTEE): ${initiative.expectedOutcome}`,
    `FICTIONAL SCENARIO: ${scenario.label}. ${scenario.description}`,
    `HR-DESCRIBED CONTEXT (UNVERIFIED): ${scenario.reportedContext || "No additional HR circumstance is represented in this scenario."}`,
    `FICTIONAL EVIDENCE: ${privacy.baselineParticipants} synthetic baselines and ${privacy.matchedParticipants} synthetic matched follow-ups; these do not represent Northstar's stored records.`,
    `DELIVERY PREFERENCES: ${support}; ${deliveryFormat}; ${duration}.`,
    `ADDITIONAL FICTIONAL REQUIREMENTS: ${notes.trim() || "None supplied."}`,
    "GUARDRAIL: Do not present this scenario as actual workforce evidence, diagnosis, causal proof, or a guaranteed outcome. Serious workplace matters require appropriate organisational action beyond a presentation.",
  ].join("\n\n");
  const opsReadyBrief = buildIntroducerOpsReadyBrief({
    resourceType, fillLevel, title: opsTitle || initiative.workshopTitle,
    goal: opsGoal || initiative.expectedOutcome, audience, deliverer: opsDeliverer,
    intendedFor: opsIntendedFor, deliveryContext: opsDeliveryContext, tone: opsTone,
    duration, notes: opsNotes || suggestedOpsNotes,
  });

  const brief = [
    "ROOT HEALTH — FICTIONAL INTERVENTION PROPOSAL (NO SEND)",
    "Employer: Northstar Studio — illustrative scenario only",
    "Evidence source: synthetic workforce data; NOT actual employee measurements",
    `Anonymous baselines: ${privacy.baselineParticipants}; matched follow-ups: ${privacy.matchedParticipants}`,
    `Workforce pattern: ${scenario.label}`,
    ...(selected==="other" ? [`HR-DESCRIBED OTHER CONCERN: ${otherConcern.trim().slice(0,240)||"Not yet described"}`] : []),
    `Additional context: ${scenario.reportedContext || "No additional HR circumstances reported for this example"}`,
    `Root initiative: ${initiative.title}`,
    `Workshop: ${initiative.workshopTitle}`,
    `Why Root selected it: ${initiative.reason}`,
    `Expected outcome (not a guarantee): ${initiative.expectedOutcome}`,
    `Audience: ${audience}`,
    `Duration: ${duration}`,
    `Support: ${support}`,
    `Delivery: ${deliveryFormat}`,
    `Additional needs: ${notes.trim() || "To be discussed"}`,
    "Status: Demonstration only. Not sent to Root Health Ops or any recipient.",
  ].join("\n");

  return (
    <main style={{
      minHeight: "100vh", padding: "clamp(22px,5vw,62px) 20px 70px",
      background: "linear-gradient(145deg,#edf2e8,#f8f6f0 55%,#e9eee4)",
      color: "#222c21", fontFamily: '-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif',
    }}>
      <div style={{ maxWidth: 1050, margin: "0 auto" }}>
        <header style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 14, marginBottom: 26 }}>
          <div style={{ fontSize: 20, fontWeight: 800, letterSpacing: "-.04em" }}>Root Health <span style={{ color: "#6b8067", fontWeight: 500 }}> / Workplace Demo</span></div>
          <nav aria-label="Interventions exit" style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 14 }}>
            {hasWorkplaceAccess ? (
              <a style={{ color: "#3d5938", fontWeight: 800, textDecoration: "none", borderBottom: "1px solid currentColor" }} href="/org-insights">
                ← Back to Workplace Dashboard
              </a>
            ) : (
              <a style={{ color: "#3d5938", fontWeight: 800, textDecoration: "none", borderBottom: "1px solid currentColor" }} href="/welcome">
                ← Back to Root
              </a>
            )}
            <a style={{ color: "#3d5938", fontWeight: 700 }} href="/introducer">Introducer sign-in</a>
          </nav>
        </header>
        <section style={{ ...sectionStyle, marginBottom: 20, background: "#273c30", color: "#fff" }}>
          <div style={{ display: "inline-block", background: "#e5eecf", color: "#273c30", padding: "7px 12px", borderRadius: 999, fontWeight: 800, fontSize: 12, letterSpacing: ".07em" }}>
            PUBLIC ILLUSTRATIVE DEMO · NO LOGIN REQUIRED
          </div>
          <h1 style={{ fontSize: "clamp(32px,5vw,54px)", letterSpacing: "-.045em", lineHeight: 1.1, margin: "22px 0 15px" }}>
            From workforce evidence to targeted intervention.
          </h1>
          <p style={{ maxWidth: 760, lineHeight: 1.7, fontSize: 17, color: "#e0e9df" }}>
            Change the fictional workforce pattern and watch Root's real recommendation engine select a different workshop. These scenarios are synthetic and are not the Northstar Studio account's stored employee records.
          </p>
        </section>

        <div style={{ display: "grid", gap: 20 }}>
          <section style={sectionStyle}>
            <p style={{ color: "#657960", letterSpacing: ".1em", fontSize: 12, fontWeight: 800 }}>01 / EXPLORE THE EVIDENCE</p>
            <label htmlFor="scenario" style={{ display: "block", fontWeight: 800, marginBottom: 10 }}>Fictional workforce pattern</label>
            <select id="scenario" style={fieldStyle} value={selected} onChange={(event) => {
              setSelected(event.target.value); setPreview(false); setCopied(false); setOpsCopied(false); setOpsTitle(""); setOpsGoal(""); setOpsNotes("");
            }}>
              {Object.entries(INTERVENTION_SCENARIOS).map(([key, value]) => <option key={key} value={key}>{value.label}</option>)}
            </select>
            <p style={{ lineHeight: 1.7, color: "#586659" }}>{scenario.description}</p>
            {selected==="other"?<label style={{display:"grid",gap:8,margin:"14px 0",fontWeight:750}}>
              Describe the other workplace concern
              <textarea rows={3} maxLength={240} style={fieldStyle}
                placeholder="A general workplace concern not covered above — no employee names or personal information"
                value={otherConcern} onChange={event=>{setOtherConcern(event.target.value);setPreview(false);setCopied(false);}} />
              <span style={{fontWeight:400,color:"#667364",fontSize:13,lineHeight:1.55}}>
                HR-described context only, not inferred or verified from check-in data. Describe the organisational issue without identifying anyone.
              </span>
            </label>:null}
            {scenario.reportedContext ? <div role="note" style={{ background:"#f5f0e2",border:"1px solid #e8dfc7",borderRadius:13,padding:"13px 15px",lineHeight:1.55,color:"#4d4937" }}>
              <strong>Context requiring HR evidence:</strong> {scenario.reportedContext}
              <p style={{margin:"6px 0 0",fontSize:13}}>Root's recommendation below is generated from fictional wellbeing scores, not from verification of this circumstance. Serious workplace concerns may require immediate safeguarding, investigation and organisational action beyond a workshop.</p>
            </div> : null}
            <p style={{fontSize:13,color:"#667364",lineHeight:1.55}}>Explore a wider range of measured signals and illustrative workplace circumstances. These are fictional possibilities, not diagnoses or a claim that Root can detect the underlying cause.</p>
            <div style={{ display: "flex", gap: 12, flexWrap: "wrap", marginTop: 16 }}>
              <span style={{ background: "#edf4ea", padding: "11px 15px", borderRadius: 13 }}><strong>{privacy.baselineParticipants}</strong> fictional baselines</span>
              <span style={{ background: "#edf4ea", padding: "11px 15px", borderRadius: 13 }}><strong>{privacy.matchedParticipants}</strong> fictional follow-ups</span>
              <span style={{ background: "#edf4ea", padding: "11px 15px", borderRadius: 13 }}>Privacy minimum: <strong>{privacy.minimum}</strong></span>
            </div>
          </section>

          <section style={sectionStyle}>
            <p style={{ color: "#657960", letterSpacing: ".1em", fontSize: 12, fontWeight: 800 }}>02 / ROOT'S DATA-LED RECOMMENDATION</p>
            <h2 style={{ fontSize: "clamp(25px,3.8vw,36px)", letterSpacing: "-.03em", margin: "12px 0" }}>{initiative.workshopTitle}</h2>
            <p style={{ lineHeight: 1.7 }}>{initiative.introduction}</p>
            <div style={{ background: "#eef4e9", borderRadius: 17, padding: 20, marginTop: 16 }}>
              <strong>Why Root selected this</strong>
              <p style={{ lineHeight: 1.7, marginBottom: 0 }}>{initiative.reason}</p>
            </div>
            <h3 style={{ marginBottom: 7 }}>Intended outcome</h3>
            <p style={{ lineHeight: 1.7, marginTop: 0 }}>{initiative.expectedOutcome}</p>
            <p style={{ fontSize: 13, color: "#62705f" }}>Recommendation generated by the normal organisation engine from a privacy-eligible, fictional cohort. No outcome is guaranteed.</p>
            {scenario.reportedContext ? <p style={{fontSize:13,color:"#755c36",lineHeight:1.6}}>
              This is the current wellbeing recommendation, not a bespoke diagnosis of {scenario.label.toLowerCase()}.
              HR should consider the stated workplace context separately before agreeing an intervention.
            </p>:null}
          </section>

          <section style={sectionStyle}>
            <p style={{ color: "#657960", letterSpacing: ".1em", fontSize: 12, fontWeight: 800 }}>03 / BUILD THE FICTIONAL BRIEF</p>
            <h2 style={{ fontSize: 26, margin: "8px 0 12px" }}>Explore how Root helps prepare the intervention</h2>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(210px,1fr))", gap: 14 }}>
              {[
                ["Audience", audience, (value) => { setAudience(value); setOpsCopied(false); }, ["Employees", "Managers", "Leadership Team", "Employees and Managers"]],
                ["Preferred duration", duration, (value) => { setDuration(value); setOpsCopied(false); }, ["30 minutes", "45 minutes", "60 minutes", "90 minutes", "120 minutes", "To be agreed"]],
                ["Support option", support, (value) => { setSupport(value); setOpsCopied(false); }, ["Self-delivery pack", "Bespoke presentation development", "Presentation development and delivery"]],
                ["Delivery format", deliveryFormat, (value) => { setDeliveryFormat(value); setOpsCopied(false); }, ["Online", "In person"]],
              ].map(([label, value, setter, options]) => (
                <label key={label} style={{ display: "grid", gap: 8, fontWeight: 700 }}>{label}
                  <select style={fieldStyle} value={value} onChange={event => { setter(event.target.value); setPreview(false); }}>{options.map(option => <option key={option}>{option}</option>)}</select>
                </label>
              ))}
            </div>
            <label style={{ display: "grid", gap: 8, marginTop: 16, fontWeight: 700 }}>Additional fictional requirements
              <textarea rows={3} style={fieldStyle} value={notes} onChange={event => { setNotes(event.target.value); setPreview(false); setOpsCopied(false); }} placeholder="For example, focus on line managers and early warning signs" />
            </label>
            <section aria-labelledby="demo-ops-fields" style={{ marginTop: 22, padding: 20, borderRadius: 17, background: "#f0f3eb" }}>
              <h3 id="demo-ops-fields" style={{ marginTop: 0 }}>Editable Ops-compatible proposal fields</h3>
              <p style={{ lineHeight: 1.6, color: "#586659" }}>These editable values match the existing Ops Create Resource form. Defaults are illustrative and unconfirmed.</p>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(210px,1fr))", gap: 14 }}>
                <label style={{ display: "grid", gap: 8, fontWeight: 700 }}>Resource type<select style={fieldStyle} value={resourceType} onChange={event => { setResourceType(event.target.value); setOpsCopied(false); }}><option value="presentation">Presentation</option><option value="webinar_outline">Webinar</option><option value="course">Course</option><option value="guide">Guide</option><option value="worksheet">Worksheet</option></select></label>
                <label style={{ display: "grid", gap: 8, fontWeight: 700 }}>Fill level<select style={fieldStyle} value={fillLevel} onChange={event => { setFillLevel(event.target.value); setOpsCopied(false); }}><option value="skeleton">Skeleton</option><option value="draft">Draft</option><option value="ready">Ready</option></select></label>
                <label style={{ display: "grid", gap: 8, fontWeight: 700 }}>Title / topic<input style={fieldStyle} maxLength={200} value={opsTitle || initiative.workshopTitle} onChange={event => { setOpsTitle(event.target.value); setOpsCopied(false); }} /></label>
                <label style={{ display: "grid", gap: 8, fontWeight: 700 }}>Goal<textarea rows={2} style={fieldStyle} maxLength={1200} value={opsGoal || initiative.expectedOutcome} onChange={event => { setOpsGoal(event.target.value); setOpsCopied(false); }} /></label>
                <label style={{ display: "grid", gap: 8, fontWeight: 700 }}>Audience<select style={fieldStyle} value={audience} onChange={event => { setAudience(event.target.value); setOpsCopied(false); }}>{["Employees", "Managers", "Leadership Team", "Employees and Managers"].map(option => <option key={option}>{option}</option>)}</select></label>
                <label style={{ display: "grid", gap: 8, fontWeight: 700 }}>Who is delivering this?<select style={fieldStyle} value={opsDeliverer} onChange={event => { setOpsDeliverer(event.target.value); setOpsCopied(false); }}>{[["educator", "Educator / business expert"], ["therapist", "Therapist"], ["coach", "Coach"], ["lifestyle coach", "Lifestyle coach"], ["workplace trainer", "Workplace trainer"], ["peer facilitator", "Peer facilitator"]].map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
                <label style={{ display: "grid", gap: 8, fontWeight: 700 }}>Who is this for?<select style={fieldStyle} value={opsIntendedFor} onChange={event => { setOpsIntendedFor(event.target.value); setOpsCopied(false); }}>{[["members of the public", "Members of the public"], ["clients or sufferers", "Clients or sufferers"], ["peer group", "Peer group"], ["therapists or practitioners", "Therapists / practitioners"], ["companies or workplace teams", "Companies / workplace teams"], ["mixed audience", "Mixed audience"]].map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
                <label style={{ display: "grid", gap: 8, fontWeight: 700 }}>How will this be used or delivered?<select style={fieldStyle} value={opsDeliveryContext} onChange={event => { setOpsDeliveryContext(event.target.value); setOpsCopied(false); }}>{[["one-to-one", "One-to-one"], ["group session", "Group session"], ["workshop", "Workshop"], ["course", "Course"], ["cpd training", "CPD training"], ["workplace session", "Workplace session"], ["community session", "Community session"]].map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
                <label style={{ display: "grid", gap: 8, fontWeight: 700 }}>Tone<input style={fieldStyle} maxLength={200} value={opsTone} onChange={event => { setOpsTone(event.target.value); setOpsCopied(false); }} /></label>
              </div>
              <label style={{ display: "grid", gap: 8, marginTop: 14, fontWeight: 700 }}>Notes — editable creative remit<textarea rows={9} maxLength={5000} style={fieldStyle} value={opsNotes || suggestedOpsNotes} onChange={event => { setOpsNotes(event.target.value); setOpsCopied(false); }} /></label>
            </section>
            <button type="button" onClick={() => { setPreview(true); setCopied(false); }} style={{ background: "#263d30", color: "#fff", border: 0, borderRadius: 999, padding: "14px 22px", marginTop: 20, fontWeight: 800, cursor: "pointer", fontSize: 15 }}>
              Prepare example proposal · no send
            </button>
            {preview ? (
              <div style={{ marginTop: 22, padding: 20, borderRadius: 17, background: "#f0f3eb" }}>
                <h3 style={{ marginTop: 0 }}>Illustrative proposal brief</h3>
                <pre style={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere", lineHeight: 1.6, fontFamily: "inherit", fontSize: 14 }}>{brief}</pre>
                <button type="button" onClick={async () => {
                  try { await navigator.clipboard.writeText(brief); setCopied(true); }
                  catch { setCopied(false); }
                }} style={{ background: "#fff", border: "1px solid #becabd", borderRadius: 999, padding: "11px 18px", cursor: "pointer", fontWeight: 700 }}>
                  {copied ? "Copied" : "Copy fictional brief"}
                </button>
                <h3>Ops-ready copy preview</h3>
                <pre style={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere", lineHeight: 1.6, fontFamily: "inherit", fontSize: 14 }}>{opsReadyBrief}</pre>
                <button type="button" onClick={async () => {
                  try { await navigator.clipboard.writeText(opsReadyBrief); setOpsCopied(true); }
                  catch { setOpsCopied(false); }
                }} style={{ background: "#263d30", color: "#fff", border: 0, borderRadius: 999, padding: "11px 18px", marginLeft: 10, cursor: "pointer", fontWeight: 700 }}>
                  {opsCopied ? "Ops-ready brief copied" : "Copy Ops-ready brief"}
                </button>
              </div>
            ) : null}
            <p style={{ fontSize: 13, color: "#657260", lineHeight: 1.6 }}>
              This public page does not sign you in, query a workplace database, change organisation records, send email, create sales leads or submit anything to Root Health Ops.
            </p>
          </section>
        </div>
      </div>
    </main>
  );
}
