"use client";

// A factual preference receipt: selections guide attention, not conclusions.
// Evidence is supplied by the normal privacy-gated organisation snapshot.
export default function OrganisationPriorityPanel({ priorities = [], compact = false }) {
  if (!Array.isArray(priorities) || priorities.length === 0) return null;
  return (
    <section aria-label="Your organisation observation priorities" style={{
      margin: compact ? "14px 0" : "22px 0", padding: compact ? "15px 18px" : "20px 24px",
      border: "1px solid #d5ddd1", borderRadius: 18, background: "#f0f5ed", color: "#243329"
    }}>
      <h3 style={{ margin: "0 0 8px", fontSize: compact ? 17 : 20 }}>
        Your organisation's observation priorities
      </h3>
      <p style={{ margin: "0 0 14px", lineHeight: 1.55, fontSize: 14 }}>
        Selected in Organisation Learning. Root uses these to focus future
        reviews and questions, while reporting all material risks and keeping
        measurements separate from employer preferences.
      </p>
      <ul style={{ margin: 0, paddingLeft: 21, display: "grid", gap: 10 }}>
        {priorities.map((item) => (
          <li key={item.label} style={{ lineHeight: 1.45 }}>
            <strong>{item.label}</strong>{" "}
            <span style={{ fontSize: 12, color: "#50604e" }}>
              {item.availability === "measured" ? "· Anonymous evidence available" :
               item.availability === "recorded_context" ? "· Employer measure recorded" :
               "· Further evidence needed"}
            </span>
            <div style={{ fontSize: 13, marginTop: 2, color: "#4b5a4a" }}>{item.detail}</div>
          </li>
        ))}
      </ul>
    </section>
  );
}
