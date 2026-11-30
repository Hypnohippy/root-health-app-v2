"use client";

import { useEffect, useState } from "react";
import Nav from "../../components/Nav";
import OrganisationPriorityPanel from "../../components/OrganisationPriorityPanel";
import { getRootIdentity } from "../../lib/rootIdentity";
import { withWorkforceContext } from "../../lib/organisationWorkforceContext";
import { latestOrganisationReviews } from "../../lib/organisationLearningHistory";
import { buildOrganisationSnapshot } from "../../lib/rootOrganisationEngine";
import { supabase } from "../../lib/supabase";

export default function PresentationSupportPage() {
  const [recommendation, setRecommendation] = useState(null);
  const [priorityFocus, setPriorityFocus] = useState([]);
  const canRequestWorkshop = recommendation && recommendation.key !== "baseline-participation";
  const [organisationName, setOrganisationName] = useState("");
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
  // A trace label, not organisational authority.
  const [proposalReference] = useState(() => typeof globalThis.crypto?.randomUUID === "function"
    ? `ROOT-INT-${globalThis.crypto.randomUUID()}` : "");
  function buildOpsBrief() {
    const priorities=(Array.isArray(priorityFocus)?priorityFocus:[])
      .filter(item=>typeof item?.label==="string").slice(0,6)
      .map(item=>item.label.trim().slice(0,100)).filter(Boolean);
    return [
      `RECOMMENDED INTERVENTION: ${recommendation.workshopTitle}`,
      `PROPOSAL REFERENCE: ${proposalReference || "Not available"}`,
      `ROOT REASON: ${recommendation.reason}`,
      `INTENDED OUTCOME: ${recommendation.expectedOutcome}`,
      `WORKSHOP CONTEXT: ${recommendation.workshopDescription||"To confirm with HR"}`,
      `CURRENT OBSERVATION PRIORITIES: ${priorities.join(", ")||"None additionally supplied"}`,
      `AUDIENCE: ${audience}`, `DURATION: ${duration}`,
      `SUPPORT OPTION: ${delivery}`,`DELIVERY FORMAT: ${deliveryFormat}`,
      `LOCATION: ${deliveryFormat==="In person"?(location.trim()||"To confirm"):"Online"}`,
      "MEASUREMENT: Agree the primary anonymous wellbeing outcome before delivery; compare privacy-safe follow-up check-ins after confirmed delivery. Workshop feedback is separate evidence, not proof of cause.",
      "CONTENT GUARDRAIL: Do not invent workforce statistics, individual health findings, attendance or proven outcomes.",
      notes.trim()?`HR ADDITIONAL NOTES: ${notes.trim().slice(0,1200)}`:"",
    ].filter(Boolean).join("\n\n").slice(0,5800);
  }

 async function submitRequest() {
  if (!canRequestWorkshop || !contactName.trim() || !contactEmail.trim()) {
    setError("Please enter your contact name and work email.");
    return;
  }
  setSubmitting(true);
  setError("");

  try {
    const preparedBrief = buildOpsBrief();
    const response = await fetch(
      "https://roothealthops.com/api/proposal-requests",
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          initiative: recommendation.title,
          initiative_key: recommendation.key,
          intervention_name: recommendation.workshopTitle,
          intervention_reference: proposalReference,
          workshop_title: recommendation.workshopTitle,
          recommendation_reason: recommendation.reason,
          recommendation_description: recommendation.workshopDescription,
          priority_summary: (Array.isArray(priorityFocus)?priorityFocus:[])
            .filter(item=>typeof item?.label==="string").slice(0,6)
            .map(item=>item.label.trim().slice(0,100)).filter(Boolean).join(", "),
          measurement_requirements: "Agree primary anonymous outcome before intervention, evaluate protected paired check-ins after confirmed delivery; record workshop feedback separately.",
          expected_outcome: recommendation.expectedOutcome,
          desired_outcomes: recommendation.expectedOutcome,
          client_organisation: organisationName,
          audience,
          duration,
          delivery_preference: delivery,
          delivery_format: deliveryFormat,
          location,
          estimated_investment:
            delivery === "Self-delivery pack"
              ? "Included with subscription"
              : delivery === "Bespoke presentation development"
              ? "£395"
              : deliveryFormat === "Online"
              ? "From £1,500, no travel expenses"
              : "From £1,500 plus travel/accommodation expenses",
         notify_email: "david@fuelgeist.co.uk",
contact_name: contactName,
contact_email: contactEmail,
contact_phone: contactPhone,
wants_discussion: wantsDiscussion,
notes: preparedBrief,
hr_additional_notes: notes,
source: "root-health-v2",
        }),
      }
    );

    const result = await response.json().catch(() => null);

    if (!response.ok || !result?.success) {
      throw new Error(
        result?.error || "The proposal request could not be sent."
      );
    }
    await fetch("https://formspree.io/f/xkgvgnkw", {
  method: "POST",
  headers: {
    "Content-Type": "application/json",
    Accept: "application/json",
  },
  body: JSON.stringify({
    subject: "New Root Health proposal request",
    contact_name: contactName,
    contact_email: contactEmail,
    contact_phone: contactPhone,
    initiative: recommendation.title,
    initiative_key: recommendation.key,
    workshop: recommendation.workshopTitle,
    recommendation_reason: recommendation.reason,
    expected_outcome: recommendation.expectedOutcome,
    desired_outcomes: recommendation.expectedOutcome,
    client_organisation: organisationName,
    audience,
    duration,
    support_option: delivery,
    delivery_format: deliveryFormat,
    location,
    wants_discussion: wantsDiscussion ? "Yes" : "No",
    notes,
  }),
});
    setSubmitted(true);
  } catch (e) {
    console.error("Proposal request failed:", e);
    setError(e?.message || "The proposal request could not be sent.");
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

        {error ? <p style={styles.error}>{error}</p> : null}

        {submitted ? (
  <div style={styles.success}>
    <h3 style={{ marginTop: 0 }}>
      Proposal request received ✅
    </h3>

    <p>
      Thank you. Your request has been received and is now under review.
    </p>

    <p>We'll assess the workforce pattern identified by Root and prepare a tailored proposal based on your organisation's needs.</p>

    <p><strong>Expected response:</strong> Within 2 working days.</p>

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
            {submitting ? "Submitting..." : "Submit Proposal Request"}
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
