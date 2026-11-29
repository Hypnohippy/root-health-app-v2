"use client";

import { useEffect, useState } from "react";
import { supabase } from "../../lib/supabase";

export default function PresentationSupportPage() {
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
  const [previewMode, setPreviewMode] = useState("checking");

  // Discover the server-verified restricted demo grant before enabling
  // any action that might contact the live proposal services.
  useEffect(() => {
    let active = true;
    async function checkDemoGrant() {
      try {
        const { data: { session } = {} } = await supabase.auth.getSession();
        const response = await fetch("/api/introducer/access", {
          cache: "no-store",
          headers: session?.access_token
            ? { Authorization: `Bearer ${session.access_token}` }
            : {},
        });
        if (!active) return;
        const isDemoHost = window.location.hostname === "introducers.roothealth.app" ||
          window.location.hostname.startsWith("root-health-introducer-demo");
        if (response.status === 404 && !isDemoHost) {
          setPreviewMode("live");
          return;
        }
        if (!response.ok) {
          setPreviewMode("blocked");
          return;
        }
        const access = await response.json();
        if (!active) return;
        setPreviewMode(
          access?.userId === session?.user?.id &&
          access?.employerAdminAvailable === true &&
          access?.organisation?.id
            ? "fictional" : "blocked"
        );
      } catch {
        if (active) setPreviewMode("blocked");
      }
    }
    void checkDemoGrant();
    return () => { active = false; };
  }, []);

 async function submitRequest() {
   if (previewMode === "checking" || previewMode === "blocked") {
     setError("The proposal mode could not be verified. No request was sent.");
     return;
   }
   if (previewMode === "fictional") {
     // Local-only preview; never call Ops, Formspree or other recipients.
     setError("");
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
          initiative: "Recovery Reset Month",
          workshop_title: "Recovery & Resilience Workshop",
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
    initiative: "Recovery Reset Month",
    workshop: "Recovery & Resilience Workshop",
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
        <p style={styles.kicker}>Presentation Support{previewMode === "fictional" ? " · Fictional Employer Preview" : ""}</p>

        <h1 style={styles.title}>Recovery & Resilience Workshop</h1>

        <p style={styles.text}>
          Root has recommended this workshop because workforce data suggests
          recovery difficulty and burnout remain elevated despite improving
          stress levels.
        </p>

        <h2 style={styles.heading}>Expected Outcomes</h2>

        <ul style={styles.list}>
          <li>Improved recovery awareness</li>
          <li>Reduced burnout risk</li>
          <li>Greater workforce resilience</li>
          <li>Improved support engagement</li>
        </ul>

        <h2 style={styles.heading}>Request Workshop Proposal</h2>
        {previewMode === "fictional" ? <p style={styles.text}>Demonstration only: preview the proposal choices below. No proposal is sent and no contact will be made.</p> : null}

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

        {submitted && previewMode === "fictional" ? (
          <div style={styles.success}>
            <h3 style={{ marginTop: 0 }}>Fictional workshop proposal preview</h3>
            <p>No proposal has been submitted and nobody will be contacted.</p>
            <p><strong>Audience:</strong> {audience}</p>
            <p><strong>Duration:</strong> {duration}</p>
            <p><strong>Support option:</strong> {delivery}</p>
            <p><strong>Delivery format:</strong> {deliveryFormat}</p>
            {deliveryFormat === "In person" ? <p><strong>Location:</strong> {location || "To be agreed"}</p> : null}
            <p><strong>Specialist discussion:</strong> {wantsDiscussion ? "Requested in preview" : "Not selected"}</p>
            <p><strong>Additional notes:</strong> {notes || "None provided"}</p>
            <button type="button" style={styles.button} onClick={() => setSubmitted(false)}>Edit fictional proposal</button>
          </div>
        ) : submitted ? (
  <div style={styles.success}>
    <h3 style={{ marginTop: 0 }}>
      Proposal request received ✅
    </h3>

    <p>
      Thank you. Your request has been received and is now under review.
    </p>

    <p>
      We'll assess the workforce pattern identified by Root and prepare a
      tailored proposal based on your organisation's needs.
    </p>

    <p>
      <strong>Expected response:</strong>
      <br />
      Within 2 working days.
    </p>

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
            disabled={submitting || previewMode === "checking" || previewMode === "blocked"}
          >
            {previewMode === "fictional" ? "Preview Proposal — no request sent" : 
             previewMode === "checking" ? "Checking proposal access..." :
             previewMode === "blocked" ? "Proposal access unavailable" :
             submitting ? "Submitting..." : "Submit Proposal Request"}
          </button>
        )}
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
