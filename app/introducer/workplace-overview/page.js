"use client";

import { useEffect, useState } from "react";
import Nav from "../../../components/Nav";
import RootAtmosphere from "../../../components/RootAtmosphere";
import { getRootIdentity } from "../../../lib/rootIdentity";

const FEATURES = {
  "organisation-learning": {
    heading: "Organisation Learning",
    eyebrow: "Evidence and business context",
    lead: "In Root Workplace, Organisation Learning brings business measures, organisational changes and current initiatives alongside anonymous workforce evidence.",
    points: [
      ["Organisational context", "Record relevant business measures, major events and initiatives so leadership can interpret trends in context."],
      ["Evidence over time", "Compare later wellbeing results with the organisation's earlier learning and review periods."],
      ["Demonstration restriction", "The Introducer Preview keeps the fictional Northstar Studio employer read-only here: no new organisation, uploads or business records are created."],
    ],
    link: "/org-insights",
    linkText: "Explore Northstar Studio's fictional insights",
  },
  "ask-root": {
    heading: "Ask Root",
    eyebrow: "Workplace evidence and questions",
    lead: "The complete Workplace experience includes an AI-assisted conversation that helps HR teams explore aggregate trends, leadership questions and intervention possibilities.",
    points: [
      ["Questions in context", "Ask about patterns in anonymous workforce wellbeing information and how these relate to business measures."],
      ["Responsible interpretation", "Understand evidence gaps and distinguish measured changes from possible explanations."],
      ["Demonstration restriction", "Live Workplace Ask Root is paused in the Introducer Preview until its separate AI requests are included in the shared demonstration budget. This overview makes no AI calls."],
    ],
    link: "/executive-review",
    linkText: "Explore the fictional Executive Review",
  },
  interventions: {
    heading: "Interventions",
    eyebrow: "From insight to practical action",
    lead: "Root connects emerging workplace needs with practical wellbeing initiatives, supported presentations and opportunities to measure whether action helped.",
    points: [
      ["Select an area of need", "Use anonymous trends and organisational context to identify a suitable wellbeing priority."],
      ["Plan and communicate", "Review initiative rationale, possible support activities, and communication materials."],
      ["Demonstration restriction", "Sending a real presentation or proposal request is disabled in this demo. The Launch Kit shows safe, fictional communication materials."],
    ],
    link: "/launch-kit",
    linkText: "Open the fictional Launch Kit",
  },
  pricing: {
    heading: "Pricing",
    eyebrow: "Root Workplace membership",
    lead: "The live Root Workplace offering presents workforce-size-based membership options for the complete platform, including personal support and organisational intelligence.",
    points: [
      ["Platform coverage", "The live pricing experience explains what employers and their people receive within Root Workplace."],
      ["Commercial discussion", "Workforce size and delivery requirements shape the appropriate proposal."],
      ["Demonstration restriction", "This preview does not show a live quote, accept payments or create employer subscriptions. Current commercial terms should be confirmed directly with Root Health."],
    ],
    link: "/org-insights",
    linkText: "Return to the fictional employer dashboard",
  },
};

export default function IntroducerWorkplaceOverview() {
  const [status, setStatus] = useState("checking");
  const [section, setSection] = useState("organisation-learning");

  useEffect(() => {
    const requested = new URLSearchParams(window.location.search).get("section");
    setSection(Object.prototype.hasOwnProperty.call(FEATURES, requested)
      ? requested : "organisation-learning");
    let cancelled = false;
    getRootIdentity().then((identity) => {
      if (!cancelled) setStatus(identity?.introducerDemo?.enabled === true &&
        identity?.capabilities?.canUseWorkplace === true ? "authorised" : "denied");
    }).catch(() => { if (!cancelled) setStatus("denied"); });
    return () => { cancelled = true; };
  }, []);

  const feature = FEATURES[section];

  return (
    <main style={styles.page}>
      <RootAtmosphere />
      <Nav />
      <div style={styles.container}>
        {status === "checking" ? (
          <section style={styles.panel}><p>Checking your authorised Introducer Preview access…</p></section>
        ) : status === "denied" ? (
          <section style={styles.panel}>
            <h1>Introducer Preview access required</h1>
            <p>This overview is for authorised introducers using the isolated fictional employer demonstration.</p>
            <a href="/login">Return to sign in</a>
          </section>
        ) : (
          <>
            <section style={styles.hero}>
              <p style={styles.kicker}>ROOT WORKPLACE · INTRODUCER PREVIEW · FICTIONAL EMPLOYER DATA</p>
              <h1 style={styles.heading}>{feature.heading}</h1>
              <p style={styles.lead}>{feature.lead}</p>
            </section>
            <div style={styles.tabs}>
              {Object.entries(FEATURES).map(([key, item]) => (
                <a key={key} href={`/introducer/workplace-overview?section=${key}`}
                  aria-current={key === section ? "page" : undefined}
                  style={{...styles.tab, ...(key === section ? styles.selected : {})}}>
                  {item.heading}
                </a>
              ))}
            </div>
            <section style={styles.panel}>
              <p style={styles.kicker}>{feature.eyebrow}</p>
              {feature.points.map(([heading, detail]) => (
                <div key={heading} style={styles.detail}>
                  <h2 style={styles.smallTitle}>{heading}</h2>
                  <p>{detail}</p>
                </div>
              ))}
              <a style={styles.cta} href={feature.link}>{feature.linkText}</a>
            </section>
            <p style={styles.footer}>This is an explanatory demonstration view, not the live management screen. No real employer data, subscriptions, outreach or unbudgeted AI requests are accessible here.</p>
          </>
        )}
      </div>
    </main>
  );
}

const styles = {
  page: { minHeight: "100vh", padding: "132px 20px 70px", position: "relative", color: "#25251e" },
  container: { maxWidth: 1050, margin: "0 auto", position: "relative", zIndex: 1 },
  hero: { padding: "42px 38px", background: "rgba(255,255,255,.68)", border: "1px solid rgba(255,255,255,.6)", borderRadius: 30, backdropFilter: "blur(18px)", marginBottom: 16 },
  heading: { fontFamily: "Georgia,serif", fontSize: "clamp(34px,5vw,55px)", margin: "12px 0 16px" },
  kicker: { fontSize: 12, fontWeight: 800, letterSpacing: ".12em", textTransform: "uppercase", color: "#455545" },
  lead: { fontFamily: "Georgia,serif", fontSize: 20, lineHeight: 1.65, maxWidth: 800 },
  tabs: { display: "flex", flexWrap: "wrap", gap: 10, marginBottom: 16 },
  tab: { padding: "12px 16px", borderRadius: 30, color: "#223c2c", textDecoration: "none", background: "rgba(255,255,255,.76)", border: "1px solid rgba(50,65,48,.15)", fontWeight: 700 },
  selected: { background: "#243d2b", color: "white" },
  panel: { padding: "28px 36px", borderRadius: 28, background: "rgba(255,255,255,.78)", border: "1px solid rgba(255,255,255,.72)", backdropFilter: "blur(15px)" },
  detail: { padding: "13px 0", borderBottom: "1px solid rgba(60,70,55,.14)" },
  smallTitle: { fontSize: 21, fontFamily: "Georgia,serif", margin: "3px 0 7px" },
  cta: { display: "inline-block", marginTop: 24, padding: "14px 22px", background: "#243d2b", color: "white", fontWeight: 700, textDecoration: "none", borderRadius: 40 },
  footer: { padding: "12px 8px", fontSize: 13, lineHeight: 1.7, color: "#394d3e" },
};
