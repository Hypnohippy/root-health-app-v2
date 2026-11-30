"use client";
import { buildExecutiveBusinessMovement } from "../lib/rootExecutiveBusinessMovement.js";

export default function ExecutiveBusinessEvidence({ measures = [], title = "Business Performance & Wellbeing" }) {
  const rows = buildExecutiveBusinessMovement(measures);
  const recorded = rows.filter(row => row.current !== "—");
  return (
    <section aria-label={title} className="business-evidence-report">
      <div className="business-evidence-heading">
        <p className="business-evidence-kicker">Employer-reported business evidence</p>
        <h2>{title}</h2>
        <p>Changes in organisation figures recorded through Organisation Learning, shown alongside—but not attributed to—anonymous workforce wellbeing findings.</p>
      </div>
      {recorded.length ? (
        <div className="business-evidence-table-wrap">
          <table className="business-evidence-table">
            <thead><tr><th scope="col">Business measure</th><th scope="col">Previous</th><th scope="col">Current</th><th scope="col">Movement</th></tr></thead>
            <tbody>{rows.map(row => (
              <tr key={row.key}>
                <th scope="row">{row.label}</th>
                <td>{row.previous}</td>
                <td><strong>{row.current}</strong></td>
                <td><strong>{row.movement}</strong><span>{row.status}</span></td>
              </tr>
            ))}</tbody>
          </table>
        </div>
      ) : <p className="business-evidence-empty">No business figures have been recorded for the current review. Root will show comparisons when the employer provides measurements.</p>}
      <div className="business-evidence-interpretation">
        <h3>What Root can responsibly conclude</h3>
        <p>{rows.some(row => row.direction === "down" || row.direction === "up")
          ? "The organisation has reported changes in business measures between recorded review periods. These may be worth examining alongside wellbeing trends, but the figures alone do not establish an association or cause."
          : "These organisation-level measures provide context. Further comparable review periods are needed to establish business movement."}</p>
        <h3>What would strengthen the evidence?</h3>
        <p>Consistent reporting periods, clear measure definitions, comparable workforce participation and repeated wellbeing assessments. Root should not claim a particular intervention caused these business changes without stronger evidence.</p>
      </div>
    </section>
  );
}
