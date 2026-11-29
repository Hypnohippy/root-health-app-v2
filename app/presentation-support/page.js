"use client";

import { useEffect, useState } from "react";
import { getRootIdentity } from "../../lib/rootIdentity";
import { withWorkforceContext } from "../../lib/organisationWorkforceContext";
import { latestOrganisationReviews } from "../../lib/organisationLearningHistory";
import { buildOrganisationSnapshot } from "../../lib/rootOrganisationEngine";
import { buildIllustrativeInterventionSnapshot, DEMO_SCENARIOS } from "../../lib/rootIllustrativeInterventionDemo";
import { supabase } from "../../lib/supabase";

export default function PresentationSupportPage() {
  const [recommendation, setRecommendation] = useState(null);
  const [demoMode, setDemoMode] = useState(false);
  const [demoScenario, setDemoScenario] = useState("recovery");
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


        // Demonstration is strictly opt-in and illustrative, never a substitute
        // for real workforce evidence. Never persist these records.
        const isDemo = typeof window !== "undefined" &&
          window.location.hostname.endsWith(".vercel.app") &&
          new URLSearchParams(window.location.search).get("demo") === "1";
        if (isDemo) {
          const snapshot = buildIllustrativeInterventionSnapshot(demoScenario);
          if (active) {
            setDemoMode(true);
            setRecommendation(snapshot.initiative);
            setOrganisationName("Root Health illustrative workforce demo");
            setSubmitted(false);
          }
          return;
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
  }, [demoScenario]);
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

 async function submitRequest() {
  if (!canRequestWorkshop || !contactName.trim() || !contactEmail.trim()) {
    setError("Please enter your contact name and work email.");
    return;
  }
  if (demoMode) {
    // Synthetic input must never create a live Ops lead or email notification.
    setSubmitted(true);
    return;
  }
  setSubmitting(true);
  setError("");

  try {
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
          workshop_title: recommendation.workshopTitle,
          recommendation_reason: recommendation.reason,
          recommendation_description: recommendation.workshopDescription,
          expected_outcome: recommendation.expectedOutcome,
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
notes,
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
    <main style={styles.page}>
      <section style={styles.card}>
        <p style={styles.kicker}>Presentation Support</p>
        {demoMode ? (
          <div style={{ padding: "16px", borderRadius: "14px", background: "#FFF1C7", color: "#33260A", marginBottom: "20px" }}>
            <strong>ILLUSTRATIVE DEMO — NOT REAL EMPLOYEE DATA</strong>
            <p>This preview uses five synthetic employees through Root's standard recommendation engine. It does not change live assessments or send proposal requests.</p>
            <label style={styles.label}>Demonstrate a different workforce pattern</label>
            <select style={styles.input} value={demoScenario} onChange={(e) => setDemoScenario(e.target.value)}>
              {Object.entries(DEMO_SCENARIOS).map(([key, scenario]) => (
                <option key={key} value={key}>{scenario.label}</option>
              ))}
            </select>
          </div>
        ) : null}

        {loadingRecommendation ? <p style={styles.text}>Checking your organisation's current recommendation…</p> : null}
        {recommendationError ? <p style={styles.error} role="alert">{recommendationError}</p> : null}
        {recommendation ? <>
        <h1 style={styles.title}>{recommendation.workshopTitle}</h1>

        <p style={styles.text}>
          {recommendation.introduction}
        </p>
        <p style={styles.text}>
          <strong>Why Root recommended this:</strong> {recommendation.reason}
        </p>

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
      {demoMode ? "Illustrative proposal preview ✅" : "Proposal request received ✅"}
    </h3>

    <p>
      {demoMode ? "This is a simulated request. Nothing was sent or recorded in Root Health Ops." : "Thank you. Your request has been received and is now under review."}
    </p>

    <p>{demoMode
      ? `Example: ${recommendation.workshopTitle} — ${recommendation.reason}`
      : "We'll assess the workforce pattern identified by Root and prepare a tailored proposal based on your organisation's needs."}</p>

    {!demoMode ? <p><strong>Expected response:</strong> Within 2 working days.</p> : null}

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
            {submitting ? "Submitting..." : demoMode ? "Preview illustrative request (no send)" : "Submit Proposal Request"}
          </button>
        )}
        </> : <p style={styles.text}>A targeted workshop request will become available when Root has sufficient anonymous workforce evidence.</p>}
        </> : null}
      </section>
    </main>
  );
}

const styles = {
  page: {
    minHeight: "100vh",
    padding: "40px",
    background: "#EFE9DE",
  },

  card: {
    maxWidth: "900px",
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
