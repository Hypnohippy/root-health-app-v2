"use client";
import OrganisationPriorityPanel from "../../components/OrganisationPriorityPanel";
import ExecutiveBusinessEvidence from "../../components/ExecutiveBusinessEvidence";
import { withOrganisationActionContext } from "../../lib/organisationActions.js";
import { withWorkforceContext } from "../../lib/organisationWorkforceContext.js";
import { latestOrganisationReviews } from "../../lib/organisationLearningHistory.js";

import { getRootIdentity } from "../../lib/rootIdentity";
import { useEffect, useState } from "react";
import { supabase } from "../../lib/supabase";
import { buildOrganisationSnapshot } from "../../lib/rootOrganisationEngine";

function average(items, key) {
  const values = items
    .map((item) => Number(item[key]))
    .filter((value) => !Number.isNaN(value));

  if (!values.length) return null;
  return values.reduce((sum, value) => sum + value, 0) / values.length;
}

function format(value) {
  if (value === null || value === undefined || Number.isNaN(value)) return "—";
  return Number(value).toFixed(1);
}

function scoreFromAssessments(items) {
  if (!items.length) return null;

  const keys = [
    "stress_score",
    "burnout_score",
    "sleep_score",
    "recovery_score",
    "mood_score",
    "focus_score",
  ];

  const values = keys
    .map((key) => average(items, key))
    .filter((value) => value !== null);

  if (!values.length) return null;

  const avg = values.reduce((sum, value) => sum + value, 0) / values.length;
  return Math.round(100 - avg * 10);
}

function mapChallengeTheme(theme = "") {
  const value = String(theme).toLowerCase();

  if (
    value.includes("bullying") ||
    value.includes("job security") ||
    value.includes("work")
  ) {
    return "Workplace Pressure";
  }

  if (
    value.includes("relationship") ||
    value.includes("trust") ||
    value.includes("commitment")
  ) {
    return "Relationship Stress";
  }

  if (
    value.includes("failure") ||
    value.includes("performance") ||
    value.includes("perfect")
  ) {
    return "Performance Pressure";
  }

  if (value.includes("shame") || value.includes("self")) return "Self-Criticism";
  if (value.includes("unclear")) return "Emotional Uncertainty";

  return theme || "Other";
}

function countBy(items, key) {
  const counts = {};

  items.forEach((item) => {
    const value = item[key];
    if (!value) return;
    counts[value] = (counts[value] || 0) + 1;
  });

  return Object.entries(counts).sort((a, b) => b[1] - a[1]).slice(0, 6);
}

function change(start, current) {
  if (start === null || current === null) return null;
  return current - start;
}

function describeMovement(metric) {
  const start = Number(metric?.start);
  const current = Number(metric?.current);

  if (
    Number.isNaN(start) ||
    Number.isNaN(current)
  ) {
    return {
      value: "Awaiting comparison",
      detail: "Further review data is required",
    };
  }

  const difference = current - start;
  const absoluteDifference = Math.abs(difference).toFixed(1);

  if (difference < 0) {
    return {
      value: "Improved",
      detail: `${format(start)} → ${format(
        current
      )} · ${absoluteDifference} point reduction`,
    };
  }

  if (difference > 0) {
    return {
      value: "Increased difficulty",
      detail: `${format(start)} → ${format(
        current
      )} · ${absoluteDifference} point increase`,
    };
  }

  return {
    value: "Stable",
    detail: `${format(start)} → ${format(
      current
    )} · No measured change`,
  };
}

function buildExecutiveIntelligence({
  stressMetric,
  burnoutMetric,
  sleepMetric,
  recoveryMetric,
  mostCommonTheme,
}) {
  const stressChange = change(stressMetric?.start, stressMetric?.current);
  const burnoutChange = change(burnoutMetric?.start, burnoutMetric?.current);
  const sleepChange = change(sleepMetric?.start, sleepMetric?.current);
  const recoveryChange = change(recoveryMetric?.start, recoveryMetric?.current);

  if (stressChange < 0 && recoveryChange >= 0) {
    return {
      title: "Pressure is reducing faster than recovery",
      pattern:
        "Stress has improved, but recovery has not yet followed at the same pace.",
      meaning:
        "This can suggest employees are coping better with pressure, while still needing support to rebuild sustainable recovery habits.",
      recommendation:
        "Focus the next review period on recovery, sleep quality and energy management.",
      pathway:
        "Recommended pathway: Recovery Foundations, Sleep and Energy, Burnout Prevention.",
      expected:
        "If recovery improves next, Root would expect burnout to reduce further and wellbeing scores to become more stable.",
    };
  }

  if (stressChange < 0 && burnoutChange < 0) {
    return {
      title: "Early recovery pattern emerging",
      pattern:
        "Stress and burnout both moved in a positive direction during the review period.",
      meaning:
        "This may indicate employees are beginning to experience both reduced pressure and improved emotional capacity.",
      recommendation:
        "Maintain current engagement while strengthening recovery-focused habits.",
      pathway:
        "Recommended pathway: Workplace Resilience, Recovery Habits, Practical Lifestyle Coaching.",
      expected:
        "If engagement continues, Root would expect further improvement in recovery and focus during the next review period.",
    };
  }

  if (sleepChange > 0) {
    return {
      title: "Sleep may be limiting further progress",
      pattern:
        "Sleep difficulty increased during the review period and may be affecting wider wellbeing movement.",
      meaning:
        "Poor sleep can slow recovery, reduce emotional regulation and limit the impact of stress-focused interventions.",
      recommendation:
        "Prioritise sleep education and recovery routines before increasing wider programme demands.",
      pathway:
        "Recommended pathway: Sleep and Energy, Recovery Foundations, Evening Reset Habits.",
      expected:
        "If sleep improves, Root would expect stronger recovery and more stable mood and focus scores.",
    };
  }

  return {
    title: "Positive movement with more data needed",
    pattern:
      "Current wellbeing indicators show early movement, but more review points are needed to confirm the strongest pattern.",
    meaning:
      "The organisation appears to be building useful early data. Continued participation will make future recommendations more precise.",
    recommendation:
      "Keep check-ins regular and encourage employees to use support tools between formal review points.",
    pathway:
      "Recommended pathway: Stress Management, Burnout Prevention, Recovery Foundations.",
    expected:
      "If participation increases, Root would expect stronger confidence in future workforce wellbeing trends.",
  };
}
function buildNarrative({
  metricResults,
  currentScore,
  mostCommonTheme,
  supportInteractions,
}) {
  const improved = metricResults
    .filter((item) => item.change !== null && item.change < 0)
    .sort((a, b) => a.change - b.change);

  const worsened = metricResults
    .filter((item) => item.change !== null && item.change > 0)
    .sort((a, b) => b.change - a.change);

  const strongest = improved[0];
  const watch = worsened[0];

  return {
    insight: strongest
      ? `${strongest.label} showed the strongest improvement during the review period, moving from ${format(
          strongest.start
        )} to ${format(strongest.current)}. ${
          watch
            ? `${watch.label} increased during the same period and should be monitored during the next review period.`
            : "Several indicators are beginning to show a healthier direction of travel."
        } Overall, current data suggests early positive movement, although a longer review period will give greater confidence.`
      : "Root is still gathering enough follow-up data to identify reliable workforce movement.",

    summary: `Early workforce wellbeing data indicates a current Workforce Wellbeing Index of ${
      currentScore ?? "—"
    } / 100. ${
      strongest
        ? `${strongest.label} is currently the strongest area of improvement.`
        : "More follow-up data is needed before improvement patterns can be confirmed."
    } The most common anonymous workforce challenge is ${mostCommonTheme}. Support engagement currently stands at ${supportInteractions} recorded interactions.`,

    actions: [
      "Encourage weekly wellbeing check-ins so movement can be tracked more reliably.",
      "Promote Voice Coach and Thought Work as practical support routes between formal reviews.",
      "Use team conversations to normalise recovery, sleep, stress and burnout awareness.",
    ],

    learning: [
      "Stress Management and Workplace Resilience",
      "Burnout Prevention and Recovery Habits",
      "Sleep, Energy and Recovery Foundations",
      "Practical Lifestyle Coaching Principles",
    ],

    development: [
      "Lifestyle Coaching",
      "Wellbeing Workshops",
      "Manager Awareness Training",
      "Resilience Programmes",
    ],
  };
}

function buildExecutiveReasoning({
  snapshot,
  currentScore,
  highRiskMetric,
  mostCommonTheme,
  supportInteractions,
  participation,
  hasComparison,
  hasWorkforceBaseline,
}) {
  if (!hasWorkforceBaseline) {
  const activatedEmployees = Number(
    participation?.activated ??
      snapshot?.activated ??
      0
  );

  const baselineParticipants = Number(
    participation?.baselineCompleted ??
      snapshot?.baselineCompleted ??
      0
  );

  const privacyMinimum = Number(
    participation?.privacyMinimum ??
      snapshot?.privacyMinimum ??
      5
  );

  const remainingBaselineParticipants =
    Math.max(
      privacyMinimum - baselineParticipants,
      0
    );

  return {
    knows: [
      `${activatedEmployees} employee account${
        activatedEmployees === 1
          ? " has"
          : "s have"
      } been activated.`,

      `${baselineParticipants} employee baseline${
        baselineParticipants === 1
          ? " has"
          : "s have"
      } been completed.`,

      `${supportInteractions} anonymous support interaction${
        supportInteractions === 1
          ? " has"
          : "s have"
      } been recorded.`,

      `Root requires at least ${privacyMinimum} completed employee baselines before releasing an anonymous organisation-level wellbeing picture.`,
    ],

    suspects: [
      "Root is deliberately withholding an organisational wellbeing hypothesis until the anonymous baseline threshold is reached.",
    ],

    unknowns: [
      "Root cannot yet release the organisation's main wellbeing pressures because the anonymous workforce baseline threshold has not been reached.",
      "Root cannot yet describe organisation-level improvement, deterioration or stability.",
      "Root cannot yet determine whether any wellbeing pattern is concentrated within particular teams, roles or working conditions.",
    ],

    alternatives: [
      "There is not yet enough anonymous workforce evidence to compare alternative explanations safely.",
    ],

    confidenceBuilders: [
      remainingBaselineParticipants > 0
        ? `${remainingBaselineParticipants} more employee baseline${
            remainingBaselineParticipants === 1
              ? ""
              : "s"
          } needed to reach the anonymous reporting threshold.`
        : "The anonymous baseline reporting threshold has been reached.",
      "Broader participation across teams and roles.",
      "Continued anonymous support engagement as the evidence base develops.",
      "Later matched check-ins that allow Root to measure genuine movement.",
    ],

    priority:
      "Establish the workforce baseline",

    recommendedAction:
      "Invite and support sufficient employee participation to establish the organisation's first anonymous wellbeing baseline before selecting a targeted wellbeing initiative.",
  };
}
  const initiative =
    snapshot?.initiative || {};

  const narrative =
    snapshot?.executiveNarrative || {};

  const matchedParticipants = Number(
    participation?.matchedParticipants || 0
  );

  const privacyMinimum = Number(
    snapshot?.privacyMinimum || 5
  );

  const primaryConcern =
    highRiskMetric?.label ||
    snapshot?.primaryConcern ||
    "Workforce wellbeing";

  const knows = [];

  if (
    currentScore !== null &&
    currentScore !== undefined
  ) {
    knows.push(
      `The current Workforce Wellbeing Index is ${currentScore} out of 100.`
    );
  }

  if (
    highRiskMetric?.current !== null &&
    highRiskMetric?.current !== undefined
  ) {
    knows.push(
      `${primaryConcern} is currently the highest measured difficulty at ${format(
        highRiskMetric.current
      )} out of 10.`
    );
  }

  if (
    mostCommonTheme &&
    mostCommonTheme !==
      "No challenge data yet"
  ) {
    knows.push(
      `${mostCommonTheme} is the most visible anonymous workforce theme.`
    );
  }

  knows.push(
    `${supportInteractions} anonymous support interaction${
      supportInteractions === 1
        ? " has"
        : "s have"
    } been recorded during the current evidence period.`
  );

  const suspects = [
    narrative.meaning ||
      snapshot?.rootHypothesis ||
      initiative.reason ||
      "Current evidence suggests that the organisation would benefit from a focused response to its highest measured difficulty.",
  ].filter(Boolean);

  const unknowns = [];

  if (!hasComparison) {
    unknowns.push(
      "Root cannot yet confirm whether the current position represents improvement, deterioration or stability because a reliable matched comparison is not yet available."
    );
  } else if (
    matchedParticipants > 0 &&
    matchedParticipants < privacyMinimum
  ) {
    unknowns.push(
      `Root has received ${matchedParticipants} matched follow-up check-in${
        matchedParticipants === 1
          ? ""
          : "s"
      }, but movement remains suppressed until the anonymous reporting threshold of ${privacyMinimum} participants is reached.`
    );
  } else {
    unknowns.push(
      "Root cannot yet confirm whether the current movement will remain stable across future review periods."
    );
  }

  unknowns.push(
    "The current evidence does not by itself establish whether the main drivers sit within workload, leadership, organisational change, external pressure or individual circumstances."
  );

  const alternatives = [
    "Seasonal workload or temporary operational pressure.",
    "Recent organisational or leadership change.",
    "External financial, family or social pressure affecting employees.",
    "Greater willingness to report difficulty as trust in Root develops.",
    "Normal variation within an early or still-developing evidence base.",
  ];

  const confidenceBuilders = [];

  if (
    matchedParticipants < privacyMinimum
  ) {
    const remaining = Math.max(
      privacyMinimum -
        matchedParticipants,
      0
    );

    confidenceBuilders.push(
      `${remaining} more matched follow-up check-in${
        remaining === 1 ? "" : "s"
      } to reach the anonymous movement threshold.`
    );
  } else {
    confidenceBuilders.push(
      "Another matched review period showing whether the current movement continues."
    );
  }

  confidenceBuilders.push(
    "Broader participation across teams and roles."
  );

  confidenceBuilders.push(
    "Continued anonymous support engagement between formal review points."
  );

  confidenceBuilders.push(
  `Consistent evidence that ${primaryConcern.toLowerCase()} is reducing across future review periods.`
);

  return {
    knows,
    suspects,
    unknowns,
    alternatives,
    confidenceBuilders,

    priority:
      initiative.title ||
      snapshot?.recommendedFocus ||
      primaryConcern,

    recommendedAction:
      narrative.recommendation ||
      initiative.reason ||
      "Continue gathering evidence while responding to the highest current difficulty.",
  };
}

function LineChart({ rows }) {
  const width = 920;
  const height = 360;
  const pad = 58;

  const series = [
    { key: "stress", label: "Stress", color: "#C43C3C" },
    { key: "burnout", label: "Burnout", color: "#D97706" },
    { key: "sleep", label: "Sleep difficulty", color: "#2563EB" },
    { key: "recovery", label: "Recovery difficulty", color: "#15803D" },
  ];

  const safeRows = rows || [];

  const xFor = (index) =>
    pad + (index / Math.max(safeRows.length - 1, 1)) * (width - pad * 2);

  const yFor = (value) =>
    height - pad - (Number(value || 0) / 10) * (height - pad * 2);

  const pathFor = (key) => {
  if (safeRows.length === 1) {
    const x = xFor(0);
    const y = yFor(safeRows[0][key]);

    return `M ${x} ${y} L ${x + 0.01} ${y}`;
  }

  return safeRows
    .map(
      (row, index) =>
        `${index === 0 ? "M" : "L"} ${xFor(index)} ${yFor(row[key])}`
    )
    .join(" ");
};

  if (!safeRows.length) {
    return <p style={styles.bodyText}>No trend data is available yet.</p>;
  }

  return (
    <div>
      <svg viewBox={`0 0 ${width} ${height}`} style={styles.chart}>
        {[0, 2, 4, 6, 8, 10].map((tick) => (
          <g key={tick}>
            <line
              x1={pad}
              x2={width - pad}
              y1={yFor(tick)}
              y2={yFor(tick)}
              stroke="#E5E7EB"
              strokeWidth="1"
            />
            <text x={pad - 28} y={yFor(tick) + 4} fontSize="12" fill="#374151">
              {tick}
            </text>
          </g>
        ))}

        {series.map((item) => (
          <path
            key={item.key}
            d={pathFor(item.key)}
            fill="none"
            stroke={item.color}
            strokeWidth="3.2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        ))}

        {safeRows.map((row, rowIndex) =>
          series.map((item) => (
            <circle
              key={`${item.key}-${rowIndex}`}
              cx={xFor(rowIndex)}
              cy={yFor(row[item.key])}
              r="4.5"
              fill="#ffffff"
              stroke={item.color}
              strokeWidth="3"
            />
          ))
        )}

        {safeRows.map((row, index) => (
          <text
            key={row.label}
            x={xFor(index)}
            y={height - 18}
            textAnchor="middle"
            fontSize="12"
            fill="#374151"
          >
            {row.label}
          </text>
        ))}
      </svg>

      <div style={styles.legend}>
        {series.map((item) => (
          <span key={item.key}>
            <b style={{ color: item.color }}>●</b> {item.label}
          </span>
        ))}
      </div>
    </div>
  );
}

function SnapshotCard({ label, value, detail }) {
  return (
    <div style={styles.snapshotCard}>
      <span>{label}</span>
      <strong>{value}</strong>
      <small>{detail}</small>
    </div>
  );
}

function PageHeader({ kicker, title, subtitle }) {
  return (
    <div style={styles.pageHeader}>
      <p style={styles.kicker}>{kicker}</p>
      <h2 style={styles.pageTitle}>{title}</h2>
      {subtitle ? <p style={styles.subtitle}>{subtitle}</p> : null}
    </div>
  );
}

function MiniMetric({ label, value, detail }) {
  return (
    <div style={styles.miniMetric}>
      <span>{label}</span>
      <strong>{value}</strong>
      <small>{detail}</small>
    </div>
  );
}

export default function ExecutiveReviewPage() {
  const [loading, setLoading] = useState(true);
  const [organisation, setOrganisation] = useState(null);
  const [organisationReviews, setOrganisationReviews] = useState([]);
  const [assessments, setAssessments] = useState([]);
  const [mindEntries, setMindEntries] = useState([]);
  const [journalEntries, setJournalEntries] = useState([]);
  const [voiceSessions, setVoiceSessions] = useState([]);
  const [members, setMembers] = useState([]);

  useEffect(() => {
    loadData();
  }, []);

  useEffect(() => {
    if (!loading) {
      const params = new URLSearchParams(window.location.search);
      const shouldPrint = params.get("print") === "1";

      if (shouldPrint) {
        const timer = setTimeout(() => {
          window.print();
        }, 900);

        return () => clearTimeout(timer);
      }
    }
  }, [loading]);

  const loadData = async () => {
    setLoading(true);

    const identity = await getRootIdentity();

if (!identity) {
  window.location.href = "/login";
  return;
}

if (!identity.capabilities?.canUseWorkplace) {
  window.location.href = "/";
  return;
}

const membership =
  identity.workplace?.activeOrganisation || null;

if (!membership) {
  console.error(
    "Root Executive Review could not find an active organisation membership."
  );

  window.location.href = "/choose-experience";
  return;
}

const allowedRoles = [
  "hr_admin",
  "organisation_admin",
];

if (!allowedRoles.includes(membership.role)) {
  window.location.href = "/";
  return;
}

localStorage.setItem(
  "root_hr_org_v1",
  JSON.stringify({
    organisation_id: membership.organisation_id,
    role: membership.role,
  })
);

localStorage.setItem(
  "root_profile_key_v1",
  membership.profile_key
);

const orgId = membership.organisation_id;

const { data: org } = await supabase
  .from("organisations")
  .select("*")
  .eq("id", orgId)
  .single();
    if (!orgId) {
  setOrganisation(null);
  setAssessments([]);
  setMindEntries([]);
  setJournalEntries([]);
  setVoiceSessions([]);
  setMembers([]);
  setLoading(false);
  return;
}

    const orgFilter = orgId
      ? `organisation_id.eq.${orgId},organisation_id.is.null`
      : "organisation_id.is.null";

   const { data: assessmentData } = await supabase
  .from("wellbeing_assessments")
  .select("id, organisation_id, profile_key, assessment_type, created_at, stress_score, burnout_score, sleep_score, recovery_score, mood_score, focus_score")
  .eq("organisation_id", orgId)
  .order("created_at", { ascending: true });

const { data: mindData } = await supabase
  .from("mind_entries")
  .select("id, organisation_id, profile_key, created_at")
  .eq("organisation_id", orgId)
  .order("created_at", { ascending: false })
  .limit(200);

const { data: journalData } = await supabase
  .from("journal_entries")
  .select("id, organisation_id, profile_key, created_at")
  .eq("organisation_id", orgId)
  .order("created_at", { ascending: false })
  .limit(200);

const { data: voiceData } = await supabase
  .from("voice_sessions")
  .select("id, organisation_id, profile_key, created_at")
  .eq("organisation_id", orgId)
  .order("created_at", { ascending: false })
  .limit(200);

const { data: memberData } = await supabase
  .from("organisation_members")
  .select("*")
  .eq("organisation_id", orgId)
  .order("created_at", { ascending: false });

  
    setOrganisation(await withOrganisationActionContext(supabase, await withWorkforceContext(supabase, org)));
    const { data: reviews, error: reviewError } = await latestOrganisationReviews(supabase, orgId);
    if (reviewError) throw reviewError;
    setOrganisationReviews(reviews || []);
    setAssessments(Array.isArray(assessmentData) ? assessmentData : []);
    setMindEntries(Array.isArray(mindData) ? mindData : []);
    setJournalEntries(Array.isArray(journalData) ? journalData : []);
    setVoiceSessions(Array.isArray(voiceData) ? voiceData : []);
    setMembers(Array.isArray(memberData) ? memberData : []);

    setLoading(false);
  };

 if (loading) {
  return <main style={styles.page}>Loading executive review...</main>;
}

const snapshot = buildOrganisationSnapshot({
  organisationReviews,
  organisation,
  members,
  assessments,
  mindEntries,
  journalEntries,
  voiceSessions,
});
const organisationName =
  snapshot?.organisation?.name ||
  organisation?.name ||
  "Enrolled Organisation";

const today = new Date().toLocaleDateString("en-GB", {
  day: "numeric",
  month: "long",
  year: "numeric",
});

const {
  analysisStage = {
    level: 1,
    title: "Baseline Established",
    description:
      "Root has established the organisation's starting wellbeing profile. Recommendations are based on the current workforce picture rather than measured change.",
  },

  executiveNarrative = {
    overview:
      "Root is establishing the organisation's current wellbeing picture.",
    numbersSuggest:
      "Further assessment data is needed before Root can provide a detailed interpretation.",
    stressCommentary:
      "Stress information is still being reviewed.",
    burnoutCommentary:
      "Burnout information is still being reviewed.",
    recoverySleepCommentary:
      "Sleep and recovery information is still being reviewed.",
    additionalCommentary:
      "Mood and focus information is still being reviewed.",
    detected:
      "Root is still establishing the organisation's initial wellbeing profile.",
    meaning:
      "Further evidence is needed before a stronger organisational interpretation can be supported.",
    watchingNext:
      "Root will review future check-ins for genuine movement.",
    typicalNextStep:
      "Continue regular check-ins and communicate available support.",
    forecast:
      "Future check-ins will allow Root to compare results with the baseline.",
    recommendation:
      "Continue gathering evidence while responding to the highest current difficulty areas.",
    closingSummary:
      "This report establishes the organisation's initial wellbeing position.",
  },

  communication = {},
} = snapshot;

const executive =
  communication.executive || {};

const currentPicture =
  communication.currentPicture || "";

const movement =
  communication.movement || {};

const interpretation =
  communication.interpretation || {};

const recommendation =
  communication.recommendation || {};

const maturity =
  communication.maturity || {};

const {
  participation = {},
  baselineScore = null,
  currentScore = null,
  metricResults = [],
  trendRows = [],
  mostImproved = null,
  highRiskMetric = null,
  mostCommonTheme = "No challenge data yet",
  supportInteractions = 0,
  confidenceScore = 0,
  confidenceLabel = "Early",
} = snapshot;

const activated =
  Number(
    participation.activated ??
      snapshot.activated ??
      members.filter((member) => member.activated_at).length
  ) || 0;

const stressMetric = metricResults.find(
  (item) => item.label === "Stress"
);

const burnoutMetric = metricResults.find(
  (item) => item.label === "Burnout"
);

const sleepMetric = metricResults.find(
  (item) => item.label === "Sleep difficulty"
);

const recoveryMetric = metricResults.find(
  (item) => item.label === "Recovery difficulty"
);

const stressMovement = describeMovement(stressMetric);
const burnoutMovement = describeMovement(burnoutMetric);

const highestMeasured =
  highRiskMetric ||
  [...metricResults]
    .filter(
      (item) =>
        item.current !== null &&
        item.current !== undefined &&
        !Number.isNaN(Number(item.current))
    )
    .sort(
      (a, b) =>
        Number(b.current) - Number(a.current)
    )[0] ||
  null;

  const matchedParticipants = Number(
  participation.matchedParticipants || 0
 );

  const privacyMinimum = Number(
  participation.privacyMinimum ||
  snapshot?.privacyMinimum ||
  5
 );

  const baselineParticipants = Number(
  participation.baselineCompleted || 0
 );

  const hasWorkforceBaseline =
  baselineParticipants >= privacyMinimum;

  const reportNarrative =
  hasWorkforceBaseline
    ? executiveNarrative
    : {
        ...executiveNarrative,

        stressCommentary:
          "No employee stress baseline has been completed yet. Root will describe the organisation's starting stress position once sufficient anonymous baseline evidence is available.",

        burnoutCommentary:
          "No employee burnout baseline has been completed yet. Root is not inferring burnout severity without workforce evidence.",

        recoverySleepCommentary:
          "Root does not yet have employee sleep or recovery baseline evidence. These measures will become available as employees complete their starting assessments.",

        additionalCommentary:
          "Root does not yet have employee mood or focus baseline evidence.",

        detected:
          "No workforce wellbeing pattern has been established yet. Root is currently building the organisation's evidence base.",

        meaning:
          "There is not yet enough employee wellbeing evidence to support an organisational interpretation.",

        watchingNext:
          "Root will first watch participation and baseline completion. Once sufficient anonymous evidence exists, it will begin identifying the areas that genuinely deserve leadership attention.",

        typicalNextStep:
          "At this stage, organisations normally focus on participation, clear communication and establishing a trustworthy anonymous baseline before selecting targeted wellbeing interventions.",

        forecast:
          "As employees complete baseline assessments, Root will establish the organisation's starting wellbeing position. Later matched check-ins will then allow Root to identify genuine movement.",

        recommendationReason:
          "Root is deliberately withholding a targeted wellbeing recommendation because no completed employee baseline is currently available.",

        businessImpact:
          "Root does not yet have sufficient workforce wellbeing evidence to estimate the organisational significance of any specific wellbeing issue.",

        expectedOutcome:
          "The immediate objective is a sufficiently representative anonymous workforce baseline that can support proportionate future decisions.",

        boardApproval:
          "No targeted wellbeing initiative requires board approval at this stage. Leadership should support participation and allow Root to establish a reliable baseline first.",

        successMeasures: [
          "Increase baseline participation.",
          "Reach the anonymous reporting threshold.",
          "Establish a reliable starting wellbeing position.",
          "Create sufficient evidence for the next Executive Review.",
        ],

        closingSummary:
          "This report does not yet establish a workforce wellbeing baseline. Root currently has organisation context and participation information, but it is waiting for completed employee assessments before drawing conclusions about workforce wellbeing.",
      };


const hasComparison =
  matchedParticipants >= privacyMinimum;

const executiveReasoning =
  buildExecutiveReasoning({
    snapshot,
    currentScore,
    highRiskMetric: highestMeasured,
    mostCommonTheme,
    supportInteractions,
    participation,
    hasComparison,
    hasWorkforceBaseline,
  });

const confidenceDisplay = `${confidenceLabel}${
  confidenceScore
    ? ` (${confidenceScore}%)`
    : ""
}`;

const executiveDecision = String(
  executiveReasoning.recommendedAction || ""
)
  .replace(/^Root recommends\s+/i, "")
  .replace(/^progressing\s+/i, "Proceed with ")
  .replace(/^preparing and launching\s+/i, "Prepare and launch ")
  .replace(/^preparing and implementing\s+/i, "Prepare and implement ")
  .replace(/^launching\s+/i, "Launch ")
  .replace(/^implementing\s+/i, "Implement ")
  .replace(/^considering\s+/i, "Consider ")
  .replace(/^\w/, (letter) => letter.toUpperCase());

const visibleTrendRows = trendRows;

return (
  <main style={styles.page}>
    <style>{`
      @page {
        size: A4;
        margin: 10mm;
      }

      .root-report-body { width: min(100%, 210mm); margin: 0 auto; }
      .root-report-body .report-page { margin: 0 auto 20px; max-width: 210mm; width: 100%; box-sizing: border-box; }
      .root-report-body h2, .root-report-body h3 { line-height: 1.24; overflow-wrap: anywhere; }
      .root-report-body p, .root-report-body li { overflow-wrap: anywhere; }
      .business-evidence-report { max-width: 100%; color: #1c2824; }
      .business-evidence-heading { border-bottom: 1px solid #d6dfd7; padding-bottom: 17px; margin-bottom: 20px; }
      .business-evidence-kicker { font-size: 11px; letter-spacing: .14em; text-transform: uppercase; font-weight: 800; color: #527060; margin: 0 0 9px; }
      .business-evidence-heading h2 { font-size: 30px; letter-spacing: -.035em; margin: 0 0 10px; }
      .business-evidence-heading p { font-size: 15px; line-height: 1.6; color: #4a5a51; max-width: 680px; margin: 0; }
      .business-evidence-table-wrap { width: 100%; overflow-x: auto; }
      .business-evidence-table { width: 100%; border-collapse: collapse; font-variant-numeric: tabular-nums; font-size: 14px; }
      .business-evidence-table th, .business-evidence-table td { padding: 15px 12px; text-align: left; border-bottom: 1px solid #dce5dd; vertical-align: middle; }
      .business-evidence-table thead th { color: #4f6256; background: #edf2ed; font-size: 12px; text-transform: uppercase; letter-spacing: .05em; }
      .business-evidence-table td:not(:first-child) { white-space: nowrap; }
      .business-evidence-table td span { font-size: 12px; color: #536358; display: block; margin-top: 5px; white-space: normal; }
      .business-evidence-interpretation { background: #f2f5f0; border: 1px solid #dfe7de; border-radius: 12px; padding: 20px 24px; margin-top: 25px; font-size: 14px; line-height: 1.65; }
      .business-evidence-interpretation h3 { font-size: 16px; margin: 0 0 7px; }
      .business-evidence-interpretation p { margin: 0 0 18px; }
      .business-evidence-interpretation p:last-child { margin-bottom: 0; }
      .business-evidence-empty { padding: 20px; background: #f2f5f0; line-height: 1.6; }
      @media print {
        .business-evidence-table-wrap { overflow: visible; }
        .business-evidence-table tr { break-inside: avoid; page-break-inside: avoid; }
        .business-evidence-heading, .business-evidence-interpretation { break-inside: avoid; }
        .root-report-body { width: 100%; margin: 0; }
        html,
        body {
          background: #ffffff !important;
          -webkit-print-color-adjust: exact;
          print-color-adjust: exact;
        }

        .report-page {
          break-after: page;
          page-break-after: always;
          height: auto !important;
          min-height: 0 !important;
          max-height: none !important;
          overflow: visible !important;
          max-width: none !important;
          border: 0 !important;
          margin: 0 !important;
          padding: 8mm 6mm !important;
        }

        .report-page.report-page-flexible {
  height: auto;
  max-height: none;
  min-height: 257mm;
  overflow: visible;
}

        .report-page:last-of-type {
          break-after: auto;
          page-break-after: auto;
        }

        .no-print {
          display: none !important;
        }
      }
    `}</style>

        <div className="root-report-body">
    {/* PAGE 1 — EXECUTIVE BRIEF */}
    <section
      className="report-page"
      style={styles.executiveBriefPage}
    >
      <div style={styles.briefTop}>
        <div>
          <img
            src="/root-logo.png"
            alt="Root Health"
            style={styles.briefLogo}
          />

          <p style={styles.brand}>
            ROOT
          </p>

          <h1 style={styles.briefTitle}>
            Organisational Intelligence
            Review
          </h1>

          <p
            style={
              styles.briefPreparedFor
            }
          >
            Prepared for{" "}
            <strong>
              {organisationName}
            </strong>
          </p>
        </div>

        <div style={styles.briefDate}>
          <span>Review date</span>
          <strong>{today}</strong>
        </div>
      </div>

      <div style={styles.briefSummary}>
        <p>
          Root has analysed the
          organisation&apos;s current
          evidence to identify what is
          known, what is emerging, where
          confidence is strongest and
          where leadership attention is
          most likely to have the greatest
          impact.
        </p>
      </div>

      <div style={styles.glanceGrid}>
        <div style={styles.glanceCard}>
          <span>
            Workforce Wellbeing Index
          </span>

          <strong>
            {currentScore ?? "—"} / 100
          </strong>
        </div>

        <div style={styles.glanceCard}>
  <span>
    Evidence Maturity
  </span>

  <strong>
  {hasWorkforceBaseline
    ? `Stage ${maturity.level} – ${maturity.label}`
    : "Stage 0 – Awaiting Workforce Baseline"}
</strong>

  <small>
    Organisational learning stage, not released trend confidence
  </small>
</div>

        <div style={styles.glanceCard}>
  <span>
    Current Priority
  </span>

  <strong>
    {executiveReasoning.priority}
  </strong>
</div>

<div style={styles.glanceCardWide}>
  <span>
    Recommended Action
  </span>

  <strong>
    {executiveDecision}
  </strong>
</div>
</div>

      <div
        style={styles.positionSection}
      >
        <p style={styles.kicker}>
          Root&apos;s Position
        </p>

        <div
          style={styles.positionGrid}
        >
          <div
            style={styles.positionCard}
          >
            <span
              style={
                styles.positionSymbol
              }
            >
              ✓
            </span>

            <div>
              <strong>
                Root Knows
              </strong>

              <p>
                {executiveReasoning
                  .knows[1] ||
                  executiveReasoning
                    .knows[0]}
              </p>
            </div>
          </div>

          <div
            style={styles.positionCard}
          >
            <span
              style={
                styles.positionSymbol
              }
            >
              ?
            </span>

            <div>
              <strong>
                Root Suspects
              </strong>

              <p>
                {
                  executiveReasoning
                    .suspects[0]
                }
              </p>
            </div>
          </div>

          <div
            style={styles.positionCard}
          >
            <span
              style={
                styles.positionSymbol
              }
            >
              ○
            </span>

            <div>
              <strong>
                Root Is Still Learning
              </strong>

              <p>
                {
                  executiveReasoning
                    .unknowns[0]
                }
              </p>
            </div>
          </div>
        </div>
      </div>

      <div style={styles.briefFooter}>
        <span>Confidential</span>

        <span>
          Built from anonymous,
          aggregated organisational
          evidence
        </span>
      </div>
    </section>

    {/* PAGE 2 — WHAT ROOT KNOWS */}
    <section
      className="report-page"
      style={styles.reportPage}
    >
      <PageHeader
        kicker="Organisational Intelligence"
        title="What Root knows today"
        subtitle="Measured facts are separated from interpretation, alternative explanations and the evidence still required."
      />

      <div style={styles.reasoningGrid}>
        <div
          style={styles.reasoningCard}
        >
          <p
            style={
              styles.reasoningLabel
            }
          >
            Measured Facts
          </p>

          <ul
            style={styles.reasoningList}
          >
            {executiveReasoning.knows.map(
              (item) => (
                <li key={item}>
                  {item}
                </li>
              )
            )}
          </ul>
        </div>

        <div
          style={styles.reasoningCard}
        >
          <p
            style={
              styles.reasoningLabel
            }
          >
            Root&apos;s Interpretation
          </p>

          {executiveReasoning.suspects.map(
            (item) => (
              <p
                key={item}
                style={
                  styles.reasoningText
                }
              >
                {item}
              </p>
            )
          )}
        </div>

        <div
          style={styles.reasoningCard}
        >
          <p
            style={
              styles.reasoningLabel
            }
          >
            What Root Cannot Yet Confirm
          </p>

          <ul
            style={styles.reasoningList}
          >
            {executiveReasoning.unknowns.map(
              (item) => (
                <li key={item}>
                  {item}
                </li>
              )
            )}
          </ul>
        </div>

        <div
          style={styles.reasoningCard}
        >
          <p
            style={
              styles.reasoningLabel
            }
          >
            Alternative Explanations
          </p>

          <p
            style={
              styles.reasoningText
            }
          >
            The same evidence could also
            reflect:
          </p>

          <ul
            style={styles.reasoningList}
          >
            {executiveReasoning.alternatives.map(
              (item) => (
                <li key={item}>
                  {item}
                </li>
              )
            )}
          </ul>
        </div>
      </div>

      <div
        style={
          styles.confidenceBuilderCard
        }
      >
        <div>
          <p
            style={
              styles.reasoningLabel
            }
          >
            What Would Increase
            Confidence?
          </p>

          <h3
            style={
              styles.confidenceBuilderTitle
            }
          >
            Root would become more
            confident with:
          </h3>
        </div>

        <ul
          style={
            styles.confidenceBuilderList
          }
        >
          {executiveReasoning.confidenceBuilders.map(
            (item) => (
              <li key={item}>
                ✓ {item}
              </li>
            )
          )}
        </ul>
      </div>

      <div
        style={
          styles.positioningStatement
        }
      >
        Root does not simply measure
        wellbeing. It learns how your
        organisation changes over time
        and adjusts its recommendations
        as confidence grows.
      </div>
    </section>
    {/* PAGE 3 — HOW TO READ THE EVIDENCE */}
    <section className="report-page" style={styles.reportPage}>
      <PageHeader
        kicker="Report Guidance"
        title="How to read this report"
        subtitle="Every score is explained so the report can be used confidently without specialist training."
      />

      <div style={styles.guideGrid}>
        <div style={styles.guideItem}>
          <strong>Difficulty scores: 0–10</strong>
          <p>
            Lower scores indicate fewer reported difficulties. Higher scores
            indicate greater difficulty and may require closer attention.
          </p>
        </div>

        <div style={styles.guideItem}>
          <strong>Workforce Wellbeing Index: 0–100</strong>
          <p>
            Higher scores indicate a healthier overall wellbeing position. The
            index combines stress, burnout, sleep, recovery, mood and focus.
          </p>
        </div>

        <div style={styles.guideItem}>
          <strong>Baseline</strong>
          <p>
            A baseline is the organisation&apos;s starting position. It does
            not represent improvement or deterioration.
          </p>
        </div>

        <div style={styles.guideItem}>
          <strong>Movement</strong>
          <p>
            Improvement, stability or deterioration is only reported when a
            later assessment can be compared with the baseline.
          </p>
        </div>

        <div style={styles.guideItem}>
          <strong>Severity and movement are different</strong>
          <p>
            A score may improve but remain elevated. Root considers both its
            current severity and the direction in which it is moving.
          </p>
        </div>

        <div style={styles.guideItem}>
          <strong>Recommendations</strong>
          <p>
            Root considers severity, measured movement, participation,
            anonymous themes and support engagement before recommending action.
          </p>
        </div>
      </div>

      <div style={styles.confidenceBox}>
        <h3>Evidence strength</h3>

        <div style={styles.confidenceTrack}>
          <div
            style={{
              ...styles.confidenceFill,
              width: `${confidenceScore}%`,
            }}
          />
        </div>

        <p>
          Based on {assessments.length} assessment
          {assessments.length === 1 ? "" : "s"},{" "}
          {supportInteractions} support interaction
          {supportInteractions === 1 ? "" : "s"} and {activated} activated
          employee{activated === 1 ? "" : "s"}.
        </p>

        <p>
  {!hasWorkforceBaseline
    ? "Root does not yet have a completed workforce wellbeing baseline. Confidence will begin to develop as employees complete their starting assessments."
    : confidenceScore >= 75
    ? "The current confidence rating indicates that the findings are supported by repeated evidence. Continued participation will help confirm whether these patterns remain stable over time."
    : confidenceScore >= 50
    ? "The current confidence rating indicates that useful patterns are emerging, although further participation and follow-up comparisons are needed before wider organisational trends can be confirmed."
    : "The current confidence rating reflects an early evidence base. Further participation and follow-up comparisons are needed before wider organisational trends can be confirmed."}
</p>
      </div>
    </section>

    {/* PAGE 4 — MEASURED EVIDENCE */}
    <section className="report-page" style={styles.reportPage}>
      <PageHeader
        kicker={
  hasComparison
    ? "Trend Analysis"
    : hasWorkforceBaseline
    ? "Baseline Evidence"
    : "Awaiting Evidence"
}

title={
  hasComparison
    ? "Wellbeing movement over time"
    : hasWorkforceBaseline
    ? "Current wellbeing baseline"
    : "Awaiting workforce wellbeing baseline"
}

subtitle={
  hasComparison
    ? "Lower difficulty scores indicate improvement. Current severity remains important even where movement is positive."
    : hasWorkforceBaseline
    ? "Difficulty scores run from 0–10. Lower scores indicate fewer reported difficulties."
    : "No employee wellbeing scores are reported until completed baseline assessments are available."
}
      />

     <LineChart rows={visibleTrendRows} />

{!hasComparison && (
  <p style={styles.baselineChartNote}>
    Trend interpretation is withheld until the anonymous reporting threshold of{" "}
    {privacyMinimum} matched participants is reached. The chart shows the evidence collected so far.
  </p>
)}
      <div style={styles.trendSummaryGrid}>
        <MiniMetric
  label={hasComparison ? "Stress movement" : "Stress baseline"}
  value={
    hasComparison
      ? stressMovement.value
      : `${format(stressMetric?.current)} / 10`
  }
  detail={
    hasComparison
      ? stressMovement.detail
      : "Lower scores indicate fewer stress difficulties"
  }
/>

        <MiniMetric
  label={hasComparison ? "Burnout movement" : "Burnout baseline"}
  value={
    hasComparison
      ? burnoutMovement.value
      : `${format(burnoutMetric?.current)} / 10`
  }
  detail={
    hasComparison
      ? burnoutMovement.detail
      : Number(burnoutMetric?.current) >= 8
      ? "High-concern current result"
      : "Lower scores indicate fewer burnout difficulties"
  }
/>

        <MiniMetric
          label="Sleep difficulty"
          value={`${format(sleepMetric?.current)} / 10`}
          detail="Lower scores indicate fewer sleep difficulties"
        />

        <MiniMetric
          label="Recovery difficulty"
          value={`${format(recoveryMetric?.current)} / 10`}
          detail="Lower scores indicate fewer recovery difficulties"
        />
      </div>
    </section>

    {/* PAGE 5 — INTERPRETATION */}
<section
  className="report-page report-page-flexible"
  style={{
    ...styles.reportPage,
    height: "auto",
    maxHeight: "none",
    minHeight: "257mm",
    overflow: "visible",
  }}
>
      <PageHeader
        kicker="Executive Interpretation"
        title="What the evidence may mean"
        subtitle="Root separates measured facts from interpretation and clearly identifies what still needs to be tested."
      />

      <div style={styles.executiveNarrative}>
        <h3>Stress</h3>
        <p>{reportNarrative.stressCommentary}</p>

        <h3>Burnout</h3>
        <p>{reportNarrative.burnoutCommentary}</p>

        <h3>Recovery &amp; Sleep</h3>
        <p>{reportNarrative.recoverySleepCommentary}</p>

        <h3>Mood &amp; Focus</h3>
        <p>{reportNarrative.additionalCommentary}</p>
      </div>

      <div style={styles.insightPanel}>
       <h3>Emerging pattern</h3>
<p>{reportNarrative.detected}</p>

<h3>Potential organisational impact</h3>
<p>{reportNarrative.meaning}</p>

<h3>Next review focus</h3>
<p>{reportNarrative.watchingNext}</p>
      </div>
    </section>

    {/* BUSINESS PERFORMANCE & WELLBEING — factual employer measures */}
    <section className="report-page report-page-flexible" style={{
      ...styles.reportPage, height: "auto", maxHeight: "none", minHeight: "257mm", overflow: "visible",
    }}>
      <ExecutiveBusinessEvidence measures={snapshot.organisationLearning?.measures || []} />
    </section>
    {/* PAGE 6 — RECOMMENDATION */}
<section
  className="report-page report-page-flexible"
  style={{
    ...styles.reportPage,
    height: "auto",
    maxHeight: "none",
    minHeight: "257mm",
    overflow: "visible",
  }}
>
      <PageHeader
        kicker="Forecast & Recommendations"
        title="Recommended next action"
        subtitle="The recommended response based on the current workforce evidence."
      />

      <OrganisationPriorityPanel priorities={snapshot.priorityFocus || []} compact />
      <div style={styles.executiveNarrative}>
        <h3>What organisations typically do next</h3>
        <p>{reportNarrative.typicalNextStep}</p>

        <h3>Root&apos;s forecast</h3>
        <p>{reportNarrative.forecast}</p>

        <div style={styles.recommendationFeature}>
          <p style={styles.recommendationLabel}>
          Recommended Executive Decision
          </p>

         <h2 style={styles.recommendationTitle}>
  {executiveDecision}
</h2>
        </div>

        <div style={styles.decisionCard}>
          <h3>Why Root recommends this</h3>
          <p>{reportNarrative.recommendationReason}</p>
        </div>

        <div style={styles.decisionCard}>
          <h3>Potential business impact if unchanged</h3>
          <p>{reportNarrative.businessImpact}</p>
        </div>
      </div>
    </section>

    {/* PAGE 7 — BOARD DECISION SUPPORT */}
    <section className="report-page" style={styles.reportPage}>
      <PageHeader
        kicker="Board Decision Support"
        title="The case for action"
        subtitle="The proposed outcome, approval rationale and objective measures the board can use to judge success."
      />

      <div style={styles.decisionPageContent}>
        <div style={styles.decisionCard}>
          <h3>Expected outcome</h3>
          <p>{reportNarrative.expectedOutcome}</p>
        </div>

        <div style={styles.decisionCard}>
          <h3>Why board approval is recommended</h3>
          <p>{reportNarrative.boardApproval}</p>
        </div>

        <div style={styles.decisionCard}>
          <h3>How success will be measured</h3>

          <ul style={styles.decisionList}>
            {(reportNarrative.successMeasures || []).map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
        </div>

        <div style={styles.closingCard}>
          <h3>Executive Closing Summary</h3>
          <p>
  {String(reportNarrative.closingSummary || "").replace(
    /The strongest anonymous workforce theme is No challenge data yet\.\s*/i,
    "No reliable anonymous workforce theme has yet been established. "
  )}
</p>
        </div>

        <div style={styles.reportEnd}>
          <strong>
            Root Health Executive Wellbeing &amp; Decision Review
          </strong>

          <span>Generated from anonymised workforce wellbeing data.</span>
          <span>Confidential — for internal organisational use.</span>
          <span>End of Report.</span>
        </div>
      </div>
    </section>
    </div>
    </main>
);
}

const styles = {
  page: {
    background: "#f3f4f6",
    color: "#111827",
    padding: "24px 12px",
    fontFamily:
      '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Arial, sans-serif',
},
  executiveBriefPage: {
    // The opening evidence cards can be longer than a nominal A4 page.
    // Grow the section instead of clipping the contents of the three cards.
    height: "auto",
    minHeight: "257mm",
    maxHeight: "none",
    boxSizing: "border-box",
    padding: "34px",
    display: "flex",
    flexDirection: "column",
    background: "#ffffff",
    border: "1px solid #E5E7EB",
    overflow: "visible",
  },

  briefTop: {
    display: "flex",
    justifyContent: "space-between",
    gap: "32px",
    alignItems: "flex-start",
    paddingBottom: "20px",
    borderBottom:
      "2px solid #111827",
  },

  briefLogo: {
    width: "72px",
    height: "72px",
    objectFit: "contain",
    marginBottom: "12px",
  },

  briefTitle: {
    margin: "0",
    maxWidth: "650px",
    fontSize: "42px",
    lineHeight: "1.02",
    letterSpacing: "-0.05em",
  },

  briefPreparedFor: {
    margin: "14px 0 0",
    fontSize: "16px",
    color: "#4B5563",
  },

  briefDate: {
    minWidth: "160px",
    display: "grid",
    gap: "5px",
    textAlign: "right",
    fontSize: "13px",
    color: "#6B7280",
  },

  briefSummary: {
    marginTop: "18px",
    padding: "18px 20px",
    background: "#F9FAFB",
    border: "1px solid #E5E7EB",
    fontSize: "16px",
    lineHeight: "1.65",
    color: "#1F2937",
  },

  glanceGrid: {
    display: "grid",
    gridTemplateColumns:
      "repeat(2, 1fr)",
    gap: "10px",
    marginTop: "16px",
  },

  glanceCard: {
    minHeight: "76px",
    padding: "14px",
    border: "1px solid #D1D5DB",
    display: "grid",
    gap: "8px",
    alignContent: "space-between",
    background: "#FFFFFF",
  },

  glanceCardWide: {
    gridColumn: "1 / -1",
    minHeight: "70px",
    padding: "14px",
    border: "2px solid #111827",
    display: "grid",
    gap: "8px",
    background: "#F9FAFB",
  },

  positionSection: {
    marginTop: "18px",
  },

  positionGrid: {
    display: "grid",
    gridTemplateColumns:
      "repeat(3, 1fr)",
    gap: "10px",
  },

  positionCard: {
    minHeight: "126px",
    display: "grid",
    gridTemplateColumns:
      "28px 1fr",
    gap: "10px",
    padding: "14px",
    border: "1px solid #E5E7EB",
    background: "#FAFAF8",
    fontSize: "13px",
    lineHeight: "1.5",
  },

  positionSymbol: {
    fontSize: "20px",
    fontWeight: "900",
  },

  briefFooter: {
    marginTop: "24px",
    paddingTop: "14px",
    borderTop:
      "1px solid #E5E7EB",
    display: "flex",
    justifyContent: "space-between",
    color: "#6B7280",
    fontSize: "12px",
  },

  reasoningGrid: {
    display: "grid",
    gridTemplateColumns:
      "repeat(2, 1fr)",
    gap: "14px",
  },

  reasoningCard: {
    minHeight: "190px",
    padding: "18px",
    border: "1px solid #D1D5DB",
    background: "#F9FAFB",
    fontSize: "14px",
    lineHeight: "1.6",
  },

  reasoningLabel: {
    margin: "0 0 12px",
    fontSize: "11px",
    fontWeight: "900",
    textTransform: "uppercase",
    letterSpacing: "0.14em",
    color: "#6B7280",
  },

  reasoningList: {
    margin: "0",
    paddingLeft: "20px",
    display: "grid",
    gap: "8px",
  },

  reasoningText: {
    margin: "0 0 10px",
  },

  confidenceBuilderCard: {
    marginTop: "16px",
    padding: "18px",
    border: "2px solid #111827",
    display: "grid",
    gridTemplateColumns:
      "0.8fr 1.2fr",
    gap: "22px",
    background: "#FFFFFF",
  },

  confidenceBuilderTitle: {
    margin: 0,
    fontSize: "20px",
    lineHeight: "1.35",
  },

  confidenceBuilderList: {
    margin: 0,
    padding: 0,
    listStyle: "none",
    display: "grid",
    gap: "8px",
    fontSize: "14px",
    lineHeight: "1.5",
  },

  positioningStatement: {
    marginTop: "16px",
    padding: "16px 18px",
    textAlign: "center",
    background: "#111827",
    color: "#FFFFFF",
    fontSize: "15px",
    fontWeight: "700",
    lineHeight: "1.55",
  },

  coverDetailRow: {
  display: "flex",
  justifyContent: "space-between",
  alignItems: "center",
  gap: "18px",
  padding: "12px 0",
  borderBottom: "1px solid #E5E7EB",
},

  coverPage: {
    height: "auto",
    minHeight: "257mm",
    maxHeight: "none",
    boxSizing: "border-box",
    padding: "34px",
    display: "flex",
    flexDirection: "column",
    justifyContent: "space-between",
    background: "#ffffff",
    border: "1px solid #E5E7EB",
    overflow: "visible",
  },

  reportPage: {
    height: "auto",
    minHeight: "257mm",
    maxHeight: "none",
    boxSizing: "border-box",
    padding: "34px",
    background: "#ffffff",
    border: "1px solid #E5E7EB",
    overflow: "visible",
  },

  finalPage: {
    height: "auto",
    minHeight: "257mm",
    maxHeight: "none",
    boxSizing: "border-box",
    padding: "34px",
    background: "#ffffff",
    border: "1px solid #E5E7EB",
    overflow: "visible",
  },

  coverTopLine: {
    width: "100%",
    height: "8px",
    background: "#111827",
    marginBottom: "30px",
  },

  brand: {
    margin: "0 0 34px",
    fontSize: "13px",
    letterSpacing: "0.18em",
    fontWeight: "900",
  },

  coverTitle: {
    margin: "0",
    maxWidth: "690px",
    fontSize: "56px",
    lineHeight: "0.98",
    letterSpacing: "-0.055em",
  },

  coverSubtitle: {
    marginTop: "22px",
    maxWidth: "650px",
    fontSize: "18px",
    lineHeight: "1.65",
    color: "#4B5563",
  },

  coverDetails: {
    display: "grid",
    gridTemplateColumns: "repeat(2, 1fr)",
    gap: "18px",
    marginTop: "44px",
  },

  coverFooter: {
    display: "flex",
    justifyContent: "space-between",
    borderTop: "1px solid #E5E7EB",
    paddingTop: "18px",
    color: "#4B5563",
    fontSize: "13px",
  },

  pageHeader: {
    marginBottom: "22px",
    paddingBottom: "15px",
    borderBottom: "1px solid #E5E7EB",
  },

  kicker: {
    margin: "0 0 10px",
    fontSize: "11px",
    fontWeight: "900",
    textTransform: "uppercase",
    letterSpacing: "0.15em",
    color: "#6B7280",
  },

  pageTitle: {
    margin: "0",
    fontSize: "30px",
    lineHeight: "1.2",
    letterSpacing: "-0.035em",
  },

  subtitle: {
    margin: "12px 0 0",
    color: "#4B5563",
    lineHeight: "1.6",
  },

  indexFeature: {
    display: "grid",
    gridTemplateColumns: "1fr",
    gap: "14px",
    padding: "24px",
    background: "#F9FAFB",
    border: "1px solid #E5E7EB",
    marginBottom: "18px",
  },

  indexGauge: {
    height: "16px",
    background: "#E5E7EB",
    overflow: "hidden",
  },

  indexGaugeFill: {
    height: "100%",
    background: "#111827",
  },

  snapshotGrid: {
    display: "grid",
    gridTemplateColumns: "repeat(4, 1fr)",
    gap: "12px",
  },

  snapshotCard: {
    border: "1px solid #E5E7EB",
    padding: "16px",
    minHeight: "118px",
    display: "flex",
    flexDirection: "column",
    justifyContent: "space-between",
    background: "#ffffff",
  },

  chart: {
    width: "100%",
    height: "auto",
    marginTop: "16px",
  },

  legend: {
    display: "flex",
    justifyContent: "center",
    gap: "22px",
    fontSize: "13px",
    marginTop: "12px",
  },

  trendSummaryGrid: {
    display: "grid",
    gridTemplateColumns: "repeat(4, 1fr)",
    gap: "12px",
    marginTop: "24px",
  },

  miniMetric: {
    padding: "16px",
    border: "1px solid #E5E7EB",
    background: "#F9FAFB",
    display: "grid",
    gap: "6px",
  },

  confidenceBox: {
    marginTop: "26px",
    padding: "20px",
    border: "1px solid #E5E7EB",
    background: "#F9FAFB",
  },

  confidenceTrack: {
    height: "14px",
    background: "#E5E7EB",
    overflow: "hidden",
    margin: "14px 0",
  },

  confidenceFill: {
    height: "100%",
    background: "#111827",
  },

  bodyText: {
    fontSize: "18px",
    lineHeight: "1.75",
    color: "#1F2937",
  },

  finalText: {
    fontSize: "16px",
    lineHeight: "1.68",
    color: "#1F2937",
  },

  divider: {
    height: "1px",
    background: "#E5E7EB",
    margin: "30px 0",
  },

  actionList: {
    display: "grid",
    gap: "14px",
    marginBottom: "30px",
  },

  actionItem: {
    display: "grid",
    gridTemplateColumns: "38px 1fr",
    gap: "16px",
    alignItems: "start",
    padding: "16px",
    border: "1px solid #E5E7EB",
    background: "#ffffff",
  },

  twoColumn: {
    display: "grid",
    gridTemplateColumns: "1fr 1fr",
    gap: "30px",
  },

  list: {
    lineHeight: "1.8",
    fontSize: "15px",
    paddingLeft: "20px",
  },

  orderedList: {
    fontSize: "15px",
    lineHeight: "1.85",
    paddingLeft: "22px",
  },

  conclusionBox: {
    marginTop: "20px",
    padding: "20px",
    background: "#F9FAFB",
    border: "1px solid #E5E7EB",
  },

  footer: {
    marginTop: "26px",
    paddingTop: "16px",
    borderTop: "1px solid #E5E7EB",
    display: "flex",
    justifyContent: "space-between",
    color: "#4B5563",
    fontSize: "13px",
  },
  intelligenceBlock: {
  padding: "18px 0",
  borderBottom: "1px solid #E5E7EB",
  lineHeight: "1.7",
},
 executiveNarrative: {
  maxWidth: "850px",
  margin: "0 auto",
  fontSize: "17px",
  lineHeight: "1.9",
  color: "#1F2937",
}, 
  coverLogo: {
  width: "150px",
  height: "150px",
  objectFit: "contain",
  marginBottom: "30px",
},
insightPanel: {
  marginTop: "30px",
  padding: "24px",
  border: "1px solid #E5E7EB",
  background: "#FAFAF8",
  lineHeight: "1.8",
},

guidePanel: {
  marginTop: "18px",
  marginBottom: "18px",
  padding: "22px",
  border: "1px solid #D1D5DB",
  background: "#FFFFFF",
},

guideGrid: {
  display: "grid",
  gridTemplateColumns: "repeat(2, 1fr)",
  gap: "14px",
  marginTop: "16px",
},

guideItem: {
  padding: "15px",
  border: "1px solid #E5E7EB",
  background: "#F9FAFB",
  fontSize: "13px",
  lineHeight: "1.55",
},

recommendationFeature: {
  margin: "26px 0",
  padding: "24px",
  border: "2px solid #111827",
  background: "#F9FAFB",
  breakInside: "avoid",
  pageBreakInside: "avoid",
},

recommendationLabel: {
  margin: "0 0 10px",
  fontSize: "11px",
  fontWeight: "900",
  textTransform: "uppercase",
  letterSpacing: "0.14em",
  color: "#6B7280",
},

recommendationTitle: {
  margin: 0,
  fontSize: "23px",
  lineHeight: 1.42,
  letterSpacing: "-0.025em",
},

decisionPageContent: {
  display: "grid",
  gap: "16px",
  fontSize: "15px",
  lineHeight: 1.65,
},

decisionCard: {
  padding: "20px",
  border: "1px solid #D1D5DB",
  background: "#F9FAFB",
  breakInside: "avoid",
  pageBreakInside: "avoid",
},

decisionList: {
  margin: "10px 0 0",
  paddingLeft: "22px",
  lineHeight: 1.75,
},

closingCard: {
  padding: "20px",
  border: "2px solid #111827",
  background: "#FFFFFF",
  breakInside: "avoid",
  pageBreakInside: "avoid",
},

reportEnd: {
  marginTop: "18px",
  paddingTop: "16px",
  borderTop: "1px solid #D1D5DB",
  display: "grid",
  gap: "5px",
  textAlign: "center",
  color: "#6B7280",
  fontSize: "12px",
},

baselineChartNote: {
  margin: "12px auto 0",
  maxWidth: "720px",
  textAlign: "center",
  fontSize: "12px",
  lineHeight: "1.55",
  color: "#6B7280",
},

baselineHoldingPanel: {
  marginTop: "28px",
  minHeight: "300px",
  padding: "38px",
  display: "flex",
  flexDirection: "column",
  alignItems: "center",
  justifyContent: "center",
  textAlign: "center",
  border: "1px solid #D1D5DB",
  background: "#F9FAFB",
  color: "#1F2937",
},

};
