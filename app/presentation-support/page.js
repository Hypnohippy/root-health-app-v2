"use client";

import { useEffect, useState } from "react";
import Nav from "../../components/Nav";
import OrganisationPriorityPanel from "../../components/OrganisationPriorityPanel";
import { getRootIdentity } from "../../lib/rootIdentity";
import { withWorkforceContext } from "../../lib/organisationWorkforceContext";
import { latestOrganisationReviews } from "../../lib/organisationLearningHistory";
import { buildOrganisationSnapshot } from "../../lib/rootOrganisationEngine";
import { OPS_BRIEF_OPTIONS } from "../../lib/interventionOpsBrief";
import { supabase } from "../../lib/supabase";

export default function PresentationSupportPage() {
  const [recommendation, setRecommendation] = useState(null);
  const [priorityFocus, setPriorityFocus] = useState([]);
  const canRequestWorkshop = recommendation && recommendation.key !== "baseline-participation";
  const [organisationName, setOrganisationName] = useState("");
  const [organisationId, setOrganisationId] = useState("");
  const [loadingRecommendation, setLoadingRecommendation] = useState(true);
  const [recommendationError, setRecommendationError] = useState("");

  useEffect(() => {
    let active = true;
    async function loadRecommendation() {
      try {
        const identity = await getRootIdentity();
        const membership = identity?.workplace?.activeOrganisation;
        if (!identity?.capabilities?.canUseWorkplace ||
            !membership?.organisation_id ||
            !["hr_admin", "organisation_admin"].includes(membership.role)) {
          throw new Error("Sign in as an authorised workplace administrator to request an intervention.");
        }


        const orgId = membership.organisation_id;
        const [{ data: org, error: orgError },
          { data: members, error: membersError },
          { data: assessments, error: assessmentsError },
          { data: mindEntries, error: mindError },
          { data: journalEntries, error: journalError },
          { data: voiceSessions, error: voiceError },
          reviewsResult] = await Promise.all([
          supabase.from("organisations").select("*").eq("id", orgId).maybeSingle(),
          supabase.from("organisation_members").select("*").eq("organisation_id", orgId),
          supabase.from("wellbeing_assessments")
            .select("id, organisation_id, profile_key, assessment_type, created_at, stress_score, burnout_score, sleep_score, recovery_score, mood_score, focus_score")
            .eq("organisation_id", orgId).order("created_at", { ascending: true }),
          supabase.from("mind_entries").select("id, organisation_id, profile_key, created_at").eq("organisation_id", orgId).limit(200),
          supabase.from("journal_entries").select("id, organisation_id, profile_key, created_at").eq("organisation_id", orgId).limit(200),
          supabase.from("voice_sessions").select("id, organisation_id, profile_key, created_at").eq("organisation_id", orgId).limit(200),
          latestOrganisationReviews(supabase, orgId),
        ]);
        if (orgError || !org || membersError || assessmentsError || mindError ||
            journalError || voiceError || reviewsResult.error) {
          throw new Error("Root could not verify the current workforce recommendation. Please try again.");
        }
        const organisation = await withWorkforceContext(supabase, org);
        const snapshot = buildOrganisationSnapshot({
          organisation,
          members: members || [],
          assessments: assessments || [],
          mindEntries: mindEntries || [],
          journalEntries: journalEntries || [],
          voiceSessions: voiceSessions || [],
          organisationReviews: reviewsResult.data || [],
        });
        if (!snapshot?.initiative?.key || !snapshot.initiative.workshopTitle) {
          throw new Error("Root has not established a workshop recommendation yet.");
        }
        if (active) {
          // The URL is navigation context, never evidence or authority. Recompute
          // from the active organisation and show the CURRENT recommendation.
          setRecommendation(snapshot.initiative);
          setPriorityFocus(snapshot.priorityFocus || []);
          setOrganisationName(org.name || "");
          setOrganisationId(orgId);
          setOpsTitle(snapshot.initiative.workshopTitle || "");
          setOpsGoal(snapshot.initiative.expectedOutcome || "");
          setOpsNotes([
            `ROOT RECOMMENDATION: ${snapshot.initiative.workshopTitle}`,
            `ROOT REASON: ${snapshot.initiative.reason}`,
            `INTENDED OUTCOME: ${snapshot.initiative.expectedOutcome}`,
            `ANONYMOUS OBSERVATION PRIORITIES: ${(snapshot.priorityFocus || []).map((item) => item.label).filter(Boolean).slice(0, 6).join(", ") || "None additionally supplied"}`,
            "EVIDENCE BOUNDARY: Use only the anonymous aggregate context shown here. Do not add individual findings or imply that an intervention caused an outcome.",
            "MEASUREMENT: Agree the intended anonymous wellbeing outcome and review date before delivery. Keep attendance and workshop feedback separate from wellbeing movement.",
          ].join("\n\n"));
        }
      } catch (error) {
        if (active) setRecommendationError(error?.message || "Recommendation unavailable.");
      } finally {
        if (active) setLoadingRecommendation(false);
      }
    }
    loadRecommendation();
    return () => { active = false; };
  }, []);
  const [audience, setAudience] = useState("Employees");
  const [duration, setDuration] = useState("45 minutes");
  const [delivery, setDelivery] = useState("Self-delivery pack");
  const [notes, setNotes] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState("");
  const [deliveryFormat, setDeliveryFormat] = useState("Online");
  const [location, setLocation] = useState("");
  const [contactName, setContactName] = useState("");
  const [contactEmail, setContactEmail] = useState("");
  const [contactPhone, setContactPhone] = useState("");
  const [wantsDiscussion, setWantsDiscussion] = useState(true);
  const [resourceType, setResourceType] = useState("presentation");
  const [fillLevel, setFillLevel] = useState("draft");
  const [opsTitle, setOpsTitle] = useState("");
  const [opsGoal, setOpsGoal] = useState("");
  const [opsDeliverer, setOpsDeliverer] = useState("workplace trainer");
  const [opsIntendedFor, setOpsIntendedFor] = useState("companies or workplace teams");
  const [opsDeliveryContext, setOpsDeliveryContext] = useState("workplace session");
  const [opsTone, setOpsTone] = useState("calm and professional");
  const [opsNotes, setOpsNotes] = useState("");
  // A trace label, not organisational authority.
  const [proposalReference] = useState(() => typeof globalThis.crypto?.randomUUID === "function"
    ? `ROOT-INT-${globalThis.crypto.randomUUID()}` : "");
  const [requestId] = useState(() => globalThis.crypto?.randomUUID?.() || "");

 async function submitRequest() {
  if (!canRequestWorkshop || !organisationId || !requestId || !contactName.trim() || !contactEmail.trim()) {
    setError("Please enter your contact name and work email.");
    return;
  }
  setSubmitting(true);
  setError("");

  try {
    const { data: sessionData, error: sessionError } = await supabase.auth.getSession();
    const accessToken = sessionData?.session?.access_token;
    if (sessionError || !accessToken) throw new Error("Your sign-in session has expired. Sign in again to send the request.");
    const response = await fetch("/api/intervention-proposal-email", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${accessToken}` },
      body: JSON.stringify({
        requestId,
        organisationId,
        input: {
          requestType: "root_recommended",
          contact: { name: contactName.trim(), email: contactEmail.trim(), phone: contactPhone.trim() },
          request: {
            subject: opsTitle,
            delivery: `${delivery}; ${deliveryFormat}; ${deliveryFormat === "In person" ? (location.trim() || "location to confirm") : "online"}; discussion requested: ${wantsDiscussion ? "yes" : "no"}`,
            requirements: notes.trim(),
          },
          fields: {
            resourceType, fillLevel, title: opsTitle, goal: opsGoal, audience,
            deliverer: opsDeliverer, intendedFor: opsIntendedFor,
            deliveryContext: opsDeliveryContext, tone: opsTone, duration,
            notes: [opsNotes, `PROPOSAL REFERENCE: ${proposalReference || "Not available"}`, `SUPPORT OPTION: ${delivery}`, `DELIVERY FORMAT: ${deliveryFormat}`, `LOCATION: ${deliveryFormat === "In person" ? (location.trim() || "To confirm") : "Online"}`, notes.trim() ? `HR ADDITIONAL REQUIREMENTS: ${notes.trim()}` : ""].filter(Boolean).join("\n\n"),
          },
          context: {
            recommendation: `${recommendation.workshopTitle}. ${recommendation.reason}. ${recommendation.workshopDescription || ""}`,
            employerConcern: "None supplied on the Root Recommended path.",
            intendedOutcomes: opsGoal,
          },
        },
      }),
    });
    const result = await response.json().catch(() => null);
    if (!response.ok || !result?.success) throw new Error(result?.error || "The proposal email could not be confirmed.");
    setSubmitted(true);
  } catch (e) {
    setError(e?.message || "The proposal email could not be confirmed. Check enquiries before retrying.");
  } finally {
    setSubmitting(false);
  }
}
  return (
    <>
      <Nav />
      <main style={styles.page}>
      <header style={styles.showcaseHero}>
        <p style={{...styles.kicker,color:"#d7e8c8"}}>ROOT HEALTH / WORKPLACE INTERVENTIONS</p>
        <h1 style={styles.showcaseTitle}>From workforce understanding to meaningful action.</h1>
        <p style={styles.showcaseIntro}>Explore what Root's anonymous workforce evidence recommends, or request a presentation on a subject your organisation already wants to address.</p>
      </header>
      <div style={styles.showcaseGrid}>
        <div style={styles.showcaseChoice}>
          <p style={styles.kicker}>01 / EVIDENCE-LED</p>
          <h2 style={styles.choiceTitle}>Root Recommended</h2>
          <p style={styles.text}>Root recommends targeted support once sufficient anonymous employee wellbeing evidence is available.</p>
          <a style={styles.choiceLink} href="#root-recommendation">See current recommendation →</a>
        </div>
        <div style={styles.showcaseChoice}>
          <p style={styles.kicker}>02 / EMPLOYER-REQUESTED</p>
          <h2 style={styles.choiceTitle}>Special Interest Presentations</h2>
          <p style={styles.text}>Choose a workplace subject now. No employee baseline is required, and no data-led recommendation is implied.</p>
          <a style={styles.choiceLink} href="/special-interest-presentations">Explore presentation subjects →</a>
        </div>
      </div>
      <section id="root-recommendation" style={styles.card}>
        <div style={{ display: "flex", justifyContent: "space-between", gap: 12, flexWrap: "wrap", alignItems: "center", marginBottom: 18 }}>
          <p style={{ ...styles.kicker, margin: 0 }}>Interventions</p>
          <a href="/org-insights" style={{ color: "#354b35", fontWeight: 700, textDecoration: "none", borderBottom: "1px solid currentColor" }} aria-label="Back to Workplace Dashboard">
            ← Back to Workplace Dashboard
          </a>
        </div>
        {loadingRecommendation ? <p style={styles.text}>Checking your organisation's current recommendation…</p> : null}
        {recommendationError ? <p style={styles.error} role="alert">{recommendationError}</p> : null}
        <OrganisationPriorityPanel priorities={priorityFocus} compact />
        {recommendation ? <>
        <h1 style={styles.title}>{recommendation.workshopTitle}</h1>

        <p style={styles.text}>
          {recommendation.introduction}
        </p>
        <p style={styles.text}>
          <strong>Why Root recommended this:</strong> {recommendation.reason}
        </p>

        <div style={{margin:"18px 0",padding:"18px",borderRadius:"16px",background:"rgba(224,238,222,.85)",border:"1px solid #cadece"}}>
          <strong>Know what changed after the intervention</strong>
          <p style={{...styles.text,margin:"8px 0 12px"}}>Agree a primary wellbeing outcome and review date now. Root can later compare protected, anonymous check-ins without asking employees to fill out another workshop questionnaire.</p>
          {canRequestWorkshop ? (
            <a style={{color:"#254a3d",fontWeight:800}} href={`/intervention-review?suggested_title=${encodeURIComponent(recommendation.workshopTitle)}`}>Plan intervention outcome review →</a>
          ) : (
            <p style={{...styles.text,margin:"8px 0 0"}}>
              Root has not established a targeted workshop yet. Continue gathering anonymous workforce evidence before naming or evaluating an intervention.
            </p>
          )}
        </div>

        <h2 style={styles.heading}>Expected Outcomes</h2>

        <ul style={styles.list}>
          <li>{recommendation.expectedOutcome}</li>
        </ul>

        {canRequestWorkshop ? <>
        <h2 style={styles.heading}>Request Workshop Proposal</h2>

        <p style={styles.text}>
          Submit the details below and Root will prepare a considered workshop
          proposal for review.
        </p>

        <label style={styles.label}>Audience</label>
        <select
          style={styles.input}
          value={audience}
          onChange={(e) => setAudience(e.target.value)}
        >
          <option>Employees</option>
          <option>Managers</option>
          <option>Leadership Team</option>
          <option>Employees and Managers</option>
        </select>

        <label style={styles.label}>Preferred duration</label>
        <select
          style={styles.input}
          value={duration}
          onChange={(e) => setDuration(e.target.value)}
        >
          <option>30 minutes</option>
          <option>45 minutes</option>
          <option>60 minutes</option>
          <option>90 minutes</option>
          <option>120 minutes</option>
          <option>To be agreed</option>
        </select>

        <label style={styles.label}>Support option</label>
        <select
          style={styles.input}
          value={delivery}
          onChange={(e) => setDelivery(e.target.value)}
        >
          <option>Self-delivery pack</option>
          <option>Bespoke presentation development</option>
          <option>Presentation development and delivery</option>
        </select>
            <label style={styles.label}>Delivery format</label>

<select
  style={styles.input}
  value={deliveryFormat}
  onChange={(e) => setDeliveryFormat(e.target.value)}
>
  <option>Online</option>
  <option>In person</option>
</select>

<label style={styles.label}>Location (if in person)</label>

<input
  style={styles.input}
  value={location}
  onChange={(e) => setLocation(e.target.value)}
  placeholder="Town, city or venue"
/>
        <label style={styles.label}>Contact name</label>
<input
  style={styles.input}
  value={contactName}
  onChange={(e) => setContactName(e.target.value)}
  placeholder="Who should we contact?"
/>

<label style={styles.label}>Work email</label>
<input
  style={styles.input}
  value={contactEmail}
  onChange={(e) => setContactEmail(e.target.value)}
  placeholder="name@company.com"
/>

<label style={styles.label}>Phone number (optional)</label>
<input
  style={styles.input}
  value={contactPhone}
  onChange={(e) => setContactPhone(e.target.value)}
  placeholder="Direct number"
/>

<label
  style={{
    display: "flex",
    alignItems: "center",
    gap: "10px",
    marginTop: "18px",
    color: "#181818",
    fontWeight: "700",
  }}
>
  <input
    type="checkbox"
    checked={wantsDiscussion}
    onChange={(e) => setWantsDiscussion(e.target.checked)}
  />
  I would like to discuss this proposal with a specialist
</label>
        <label style={styles.label}>Additional notes</label>
        <textarea
          style={{ ...styles.input, minHeight: "110px" }}
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          placeholder="Add anything useful about the audience, timing, tone, or internal priorities."
        />

        <section aria-labelledby="ops-brief-heading" style={{ marginTop: 26, padding: 20, borderRadius: 18, background: "rgba(235,241,230,.7)" }}>
          <h3 id="ops-brief-heading" style={{ marginTop: 0 }}>Copy-ready Root Health Ops brief</h3>
          <p style={styles.text}>Review and edit each proposed value before sending. These are the fields used by Ops Create Resource; the suggested defaults are not confirmed delivery commitments.</p>
          <label style={styles.label}>Resource type</label>
          <select style={styles.input} value={resourceType} onChange={(e) => setResourceType(e.target.value)}>{OPS_BRIEF_OPTIONS.resourceTypes.map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select>
          <label style={styles.label}>Fill level</label>
          <select style={styles.input} value={fillLevel} onChange={(e) => setFillLevel(e.target.value)}>{OPS_BRIEF_OPTIONS.fillLevels.map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select>
          <label style={styles.label}>Title / topic</label>
          <input style={styles.input} maxLength={200} value={opsTitle} onChange={(e) => setOpsTitle(e.target.value)} />
          <label style={styles.label}>Goal / intended outcome</label>
          <textarea style={{ ...styles.input, minHeight: 90 }} maxLength={1200} value={opsGoal} onChange={(e) => setOpsGoal(e.target.value)} />
          <label style={styles.label}>Audience</label>
          <input style={styles.input} maxLength={300} value={audience} onChange={(e) => setAudience(e.target.value)} />
          <label style={styles.label}>Who is delivering this? <span>(suggested; confirm)</span></label>
          <select style={styles.input} value={opsDeliverer} onChange={(e) => setOpsDeliverer(e.target.value)}>{OPS_BRIEF_OPTIONS.deliverers.map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select>
          <label style={styles.label}>Who is this for?</label>
          <select style={styles.input} value={opsIntendedFor} onChange={(e) => setOpsIntendedFor(e.target.value)}>{OPS_BRIEF_OPTIONS.intendedFor.map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select>
          <label style={styles.label}>How will this be used or delivered?</label>
          <select style={styles.input} value={opsDeliveryContext} onChange={(e) => setOpsDeliveryContext(e.target.value)}>{OPS_BRIEF_OPTIONS.deliveryContexts.map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select>
          <label style={styles.label}>Tone</label>
          <input style={styles.input} maxLength={200} value={opsTone} onChange={(e) => setOpsTone(e.target.value)} />
          <label style={styles.label}>Duration</label>
          <select style={styles.input} value={duration} onChange={(e) => setDuration(e.target.value)}><option>30 minutes</option><option>45 minutes</option><option>60 minutes</option><option>90 minutes</option><option>120 minutes</option><option>To be agreed</option></select>
          <label style={styles.label}>Notes — editable creative remit</label>
          <textarea style={{ ...styles.input, minHeight: 170 }} maxLength={5000} value={opsNotes} onChange={(e) => setOpsNotes(e.target.value)} placeholder="Root recommendation context, anonymous evidence boundaries, intended outcomes and delivery guidance." />
        </section>

        {error ? <p style={styles.error}>{error}</p> : null}

        {submitted ? (
  <div style={styles.success}>
    <h3 style={{ marginTop: 0 }}>
      Email request sent ✅
    </h3>

    <p>
      Thank you. Your edited request was emailed to enquiries@roothealth.app for manual entry into Root Health Ops.
    </p>

    <p>No separate Ops proposal record was created automatically.</p>

    <p>
      <strong>Your contact email has been recorded as:</strong>
      <br />
      {contactEmail || "your email address"}
    </p>
  </div>
) : (
          <button
            style={styles.button}
            onClick={submitRequest}
            disabled={submitting}
          >
            {submitting ? "Sending email…" : "Email intervention request"}
          </button>
        )}
        </> : <p style={styles.text}>A targeted workshop request will become available when Root has sufficient anonymous workforce evidence.</p>}
        </> : null}
      </section>
      </main>
    </>
  );
}

const styles = {
  page: {
    minHeight: "100vh",
    padding: "40px",
    background: "#EFE9DE",
  },

  showcaseHero: {
    maxWidth:"1100px",margin:"0 auto 22px",background:"#233e31",borderRadius:"34px",
    padding:"clamp(28px,5vw,58px)",boxSizing:"border-box",color:"#fff",
  },
  showcaseTitle:{fontSize:"clamp(34px,5vw,58px)",lineHeight:1.12,letterSpacing:"-0.045em",margin:"14px 0",maxWidth:"850px"},
  showcaseIntro:{fontSize:"18px",lineHeight:1.7,color:"#e4eee2",maxWidth:"760px"},
  showcaseGrid:{maxWidth:"1100px",margin:"0 auto 24px",display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(min(100%,320px),1fr))",gap:"20px"},
  showcaseChoice:{background:"rgba(255,255,255,.82)",padding:"28px",borderRadius:"26px",border:"1px solid #d6e0d5"},
  choiceTitle:{fontSize:"28px",color:"#233e31",margin:"12px 0"},
  choiceLink:{display:"inline-block",marginTop:"12px",color:"#244635",fontWeight:800,textDecoration:"underline"},
  card: {
    maxWidth: "1100px",
    margin: "0 auto",
    padding: "34px",
    borderRadius: "34px",
    background: "rgba(255,255,255,0.72)",
    border: "1px solid rgba(255,255,255,0.8)",
    boxShadow: "0 24px 80px rgba(20,18,15,0.12)",
  },

  kicker: {
    textTransform: "uppercase",
    letterSpacing: "0.14em",
    fontWeight: "800",
    color: "#776C5B",
    fontSize: "12px",
  },

  title: {
    margin: "0 0 14px",
    fontSize: "42px",
    color: "#181818",
    letterSpacing: "-0.04em",
  },

  heading: {
    marginTop: "28px",
    color: "#181818",
  },

  text: {
    color: "#4D463B",
    lineHeight: "1.8",
    fontSize: "16px",
  },

  list: {
    color: "#4D463B",
    lineHeight: "1.9",
  },

  label: {
    display: "block",
    marginTop: "18px",
    marginBottom: "8px",
    fontWeight: "800",
    color: "#181818",
  },

  input: {
    width: "100%",
    padding: "14px",
    borderRadius: "16px",
    border: "1px solid rgba(24,24,24,0.16)",
    fontSize: "15px",
    boxSizing: "border-box",
  },

  button: {
    marginTop: "24px",
    border: "none",
    borderRadius: "999px",
    padding: "14px 22px",
    background: "#181818",
    color: "#FFFFFF",
    cursor: "pointer",
    fontWeight: "800",
  },

  success: {
    marginTop: "24px",
    padding: "18px",
    borderRadius: "18px",
    background: "rgba(220,230,205,0.65)",
    color: "#181818",
    fontWeight: "800",
  },

  error: {
    marginTop: "16px",
    color: "#9F1D1D",
    fontWeight: "800",
  },
};
