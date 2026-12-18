"use client";

import { useRoot } from "../context/RootContext";

export default function WorkplaceLabel() {
  const member = useRoot().identity?.workplace?.activeOrganisation;
  if (!member?.covered) return null;
  return <span style={{ display: "inline-grid", gap: 2, maxWidth: "58vw", overflowWrap: "anywhere", lineHeight: 1.25 }}>
    <strong>{member.organisationName}</strong>
    <span style={{ fontSize: 13, fontWeight: 500 }}>
      {member.role === "organisation_admin" ? "Organisation administrator" : "HR administrator"}
    </span>
  </span>;
}
