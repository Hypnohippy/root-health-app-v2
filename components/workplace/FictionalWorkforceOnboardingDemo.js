"use client";

import { useMemo, useState } from "react";
import { mergeWorkforceSheets } from "../../lib/workforceWorkbookSheets";
import { buildSourceColumns, buildWorkforcePreview, proposeWorkforceMappings } from "../../lib/workforceImportPreview";

const sheets = [
  { name: "Operations", headers: ["Employee Name", "Work Email", "Dept", "Work Location", "Job Title"],
    rows: [
      ["Alex Morgan", "alex@example.org", "Operations", "London", "Coordinator"],
      ["Jordan Taylor", "jordan@example.org", "Operations", "London", "Team Lead"],
      ["Robin Ellis", "robin@example.org", "People", "Bristol", "Adviser"],
    ] },
  { name: "Other sites", headers: ["Full Name", "Business Email", "Department", "Site", "Position"],
    rows: [
      ["Casey Reed", "casey@example.org", "Customer Care", "Manchester", "Adviser"],
      ["Morgan Dale", "morgan@example.org", "Customer Care", "Manchester", "Supervisor"],
      ["Taylor Brooks", "", "Facilities", "Birmingham", "Technician"],
    ] },
];

export default function FictionalWorkforceOnboardingDemo({ onClose }) {
  const [selected, setSelected] = useState(sheets.map(s => s.name));
  const [step, setStep] = useState("review");
  const merged = useMemo(() => selected.length ? mergeWorkforceSheets(sheets, selected) : null, [selected]);
  const columns = useMemo(() => merged ? buildSourceColumns(merged.headings, merged.rows) : [], [merged]);
  const mappings = useMemo(() => proposeWorkforceMappings(columns), [columns]);
  const preview = useMemo(() => merged ? buildWorkforcePreview({ rows: merged.rows, columns, mappings }) : null, [merged, columns, mappings]);
  const invited = preview?.canonicalRows.filter((person) => person.email && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(person.email)) || [];
  const invalid = preview?.canonicalRows.length - invited.length || 0;

  return (
    <section className="fictionalOnboarding" aria-label="Fictional employee onboarding walkthrough">
      <header>
        <div>
          <strong>Root onboarding — fictional walkthrough</strong>
          <p>These are invented employee records, not Northstar Studio's stored workforce. This walkthrough does not upload data, write records, send email or create accounts.</p>
        </div>
        <button type="button" onClick={onClose}>Close</button>
      </header>
      <fieldset>
        <legend>1 / Choose sample HR worksheet tabs</legend>
        {sheets.map((sheet) => (
          <label key={sheet.name}>
            <input type="checkbox" checked={selected.includes(sheet.name)} onChange={(event) => {
              setSelected((current) => event.target.checked ? [...current, sheet.name] : current.filter((value) => value !== sheet.name));
              setStep("review");
            }} />
            {sheet.name} ({sheet.rows.length} fictional employees)
          </label>
        ))}
      </fieldset>
      {preview ? (
        <>
          <div className="fictionalStats">
            <div><strong>{preview.summary.people}</strong><span>Roster records</span></div>
            <div><strong>{preview.summary.departments}</strong><span>Departments</span></div>
            <div><strong>{preview.summary.locations}</strong><span>Locations</span></div>
            <div><strong>{invited.length}</strong><span>Invitable emails</span></div>
          </div>
          <h3>2 / How Root reads the different headings</h3>
          <div className="fictionalMappings">
            {columns.map((col) => (
              <span key={col.key}>{col.heading} <b>→</b> {mappings[col.key]?.field || "Ignore"}</span>
            ))}
          </div>
          <h3>3 / Review the proposed workforce</h3>
          <div className="fictionalTableScroll">
            <table><thead><tr><th>Employee</th><th>Department</th><th>Location</th><th>Invitation</th></tr></thead>
              <tbody>{preview.canonicalRows.map((person) => <tr key={person.source_row}>
                <td>{person.name || "Unidentified"}</td><td>{person.department || "—"}</td>
                <td>{person.location || "—"}</td><td>{person.email ? "Eligible after HR approval" : "Email required"}</td>
              </tr>)}</tbody>
            </table>
          </div>
          <p>{invalid ? `${invalid} fictional record(s) would need an approved email address before invitation.` : "All fictional records include approved email addresses."}</p>
          <div className="fictionalActions">
            <button type="button" onClick={() => setStep("ready")}>Preview bulk invitation</button>
          </div>
          {step === "ready" ? (
            <p className="fictionalSuccess" role="status">Illustrative result: {invited.length} fictional employees would be eligible for a reviewed invitation batch. <strong>No emails sent. No access created.</strong> In the real employer app, the HR administrator must approve the actual recipients.</p>
          ) : null}
        </>
      ) : <p>Select at least one sample worksheet.</p>}
      <style jsx>{`
        .fictionalOnboarding{background:#f8faf5;color:#1d3024;padding:22px;border-radius:22px;margin:20px 0;border:1px solid #cad9ca}
        header{display:flex;justify-content:space-between;gap:14px;align-items:start}header strong{font-size:20px}header p{font-size:14px;line-height:1.55}button{border:0;border-radius:999px;background:#254a3d;color:#fff;padding:11px 15px;font-weight:800;cursor:pointer}
        fieldset{margin-top:16px;border:1px solid #d5e0d4;border-radius:14px;padding:14px}legend{font-weight:800}fieldset label{display:inline-flex;align-items:center;gap:8px;margin:6px 16px 6px 0}
        .fictionalStats{display:grid;grid-template-columns:repeat(4,1fr);gap:10px;margin:18px 0}.fictionalStats div{background:#e8f0e5;border-radius:12px;padding:12px}.fictionalStats strong{display:block;font-size:23px}.fictionalStats span{font-size:11px}
        h3{margin:18px 0 10px}.fictionalMappings{display:flex;flex-wrap:wrap;gap:8px}.fictionalMappings span{background:#eaf1e9;border-radius:10px;padding:8px 10px;font-size:12px}
        .fictionalTableScroll{overflow-x:auto}table{width:100%;border-collapse:collapse;font-size:13px}th,td{text-align:left;padding:10px;border-bottom:1px solid #dce5db}.fictionalSuccess{padding:14px;background:#e2eee1;border-radius:12px}.fictionalActions{margin-top:14px}
        @media(max-width:700px){.fictionalStats{grid-template-columns:repeat(2,1fr)}}
      `}</style>
    </section>
  );
}
