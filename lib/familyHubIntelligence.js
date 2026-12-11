export const FAMILY_HUB_RULE_CONFIG = Object.freeze({
  minimumContributors: 5,
  maximumEvidenceAgeDays: 60,
  minimumMaterialRepeatUseDecline: 0.15,
  lowActivationReviewThreshold: 0.5,
  lowLearningFollowThroughThreshold: 0.5,
  positiveRepeatUseThreshold: 0.7,
  maximumOrganisationChangeAgeDays: 90,
});

const DAY = 24 * 60 * 60 * 1000;

function toIso(date) {
  return new Date(date).toISOString();
}

function periodFrom(now, label, daysAgo, respondents, values = {}) {
  const end = new Date(now.getTime() - daysAgo * DAY);
  const start = new Date(end.getTime() - 27 * DAY);
  return {
    label,
    start: toIso(start),
    end: toIso(end),
    respondents,
    ...values,
  };
}

function clientFixture(id, name, periods, extra = {}) {
  return {
    id,
    name,
    fictional: true,
    source: "fictional_test_fixture",
    periods,
    ...extra,
  };
}

/** Explicit, replaceable fictional inputs for deterministic Hub walkthroughs. */
export const FAMILY_HUB_FIXTURE_SCENARIOS = Object.freeze([
  { id: "healthy", label: "Healthy repeat use", description: "One fictional client with steady repeat use across comparable periods." },
  { id: "declining", label: "Declining repeat use", description: "The same fictional client shows a material fall in repeat use." },
  { id: "improving", label: "Recovery after support", description: "The earlier repeat-use concern improves and is resolved." },
  { id: "new-client", label: "Add a fictional client", description: "A second, distinct fictional client is introduced and recalculated." },
  { id: "insufficient", label: "Stale or insufficient evidence", description: "Old or sub-threshold evidence should not create a recommendation." },
  { id: "mixed", label: "Two clients, different signals", description: "A positive client and a declining client remain separate." },
  { id: "learning-follow-through", label: "Low learning follow-through", description: "The rule recommends an implementation review, not automatically another workshop." },
  { id: "organisational-change", label: "Confirmed organisational change", description: "Recent verified context prompts a proportionate support-route review." },
].map((item) => Object.freeze(item)));

function healthyClient(now) {
  return clientFixture("client-acorn", "Acorn Field Services (fictional)", [
    periodFrom(now, "28 days to 8 weeks ago", 29, 12, { initialActivationRate: 0.72, repeatUseRate: 0.75 }),
    periodFrom(now, "Most recent 28 days", 1, 13, { initialActivationRate: 0.76, repeatUseRate: 0.78 }),
  ]);
}

function decliningClient(now, id = "client-acorn", name = "Acorn Field Services (fictional)") {
  return clientFixture(id, name, [
    periodFrom(now, "56 to 29 days ago", 29, 12, { initialActivationRate: 0.72, repeatUseRate: 0.76 }),
    periodFrom(now, "28 to 1 day ago", 1, 11, { initialActivationRate: 0.74, repeatUseRate: 0.43 }),
  ]);
}

function improvingClient(now) {
  return clientFixture("client-acorn", "Acorn Field Services (fictional)", [
    periodFrom(now, "84 to 57 days ago", 57, 12, { initialActivationRate: 0.72, repeatUseRate: 0.77 }),
    periodFrom(now, "56 to 29 days ago", 29, 11, { initialActivationRate: 0.72, repeatUseRate: 0.43 }),
    periodFrom(now, "Most recent 28 days", 1, 11, { initialActivationRate: 0.75, repeatUseRate: 0.71 }),
  ]);
}

function lowActivationClient(now) {
  return clientFixture("client-vale", "Vale Workshop Co. (fictional)", [
    periodFrom(now, "Most recent 28 days", 1, 9, { initialActivationRate: 0.36, repeatUseRate: null }),
  ]);
}

function followThroughClient(now) {
  return clientFixture("client-moss", "Mossbank Services (fictional)", [
    periodFrom(now, "Most recent 28 days", 1, 8, { initialActivationRate: 0.67, repeatUseRate: 0.58, learningCompleted: true, learningFollowThroughRate: 0.32 }),
  ]);
}

function changeClient(now) {
  return clientFixture("client-lark", "Larkwell Distribution (fictional)", [
    periodFrom(now, "Most recent 28 days", 1, 10, { initialActivationRate: 0.68, repeatUseRate: 0.63 }),
  ], { organisationalChange: { verified: true, summary: "A confirmed shift-pattern change", date: toIso(new Date(now.getTime() - 12 * DAY)) } });
}

function staleClient(now) {
  return clientFixture("client-willow", "Willow & Hart Studio (fictional)", [
    periodFrom(now, "Older review period", 112, 14, { initialActivationRate: 0.35, repeatUseRate: 0.22 }),
    periodFrom(now, "Later review period", 82, 13, { initialActivationRate: 0.32, repeatUseRate: 0.19 }),
  ]);
}

function smallClient(now) {
  return clientFixture("client-brook", "Brookline Design (fictional)", [
    periodFrom(now, "Most recent 28 days", 1, 4, { initialActivationRate: 0.2, repeatUseRate: 0.1 }),
  ]);
}

/** Build scenario inputs without writing to the demo database or any account. */
export function buildFamilyHubFixtureSet(scenarioId = "healthy", now = new Date()) {
  const fixedNow = new Date(now);
  if (!Number.isFinite(fixedNow.getTime())) throw new TypeError("A valid fixture reference time is required.");
  switch (scenarioId) {
    case "declining": return [decliningClient(fixedNow)];
    case "improving": return [improvingClient(fixedNow)];
    case "new-client": return [healthyClient(fixedNow), lowActivationClient(fixedNow)];
    case "insufficient": return [staleClient(fixedNow), smallClient(fixedNow)];
    case "mixed": return [healthyClient(fixedNow), decliningClient(fixedNow, "client-fern", "Fernline Care (fictional)")];
    case "learning-follow-through": return [followThroughClient(fixedNow)];
    case "organisational-change": return [changeClient(fixedNow)];
    case "healthy":
    default: return [healthyClient(fixedNow)];
  }
}

function parseTime(value) {
  const timestamp = new Date(value).getTime();
  return Number.isFinite(timestamp) ? timestamp : null;
}

function currentPeriod(client) {
  const periods = Array.isArray(client?.periods) ? client.periods : [];
  return periods.at(-1) || null;
}

function isPeriodStale(period, now) {
  const end = parseTime(period?.end);
  return end === null || end > now.getTime() || (now.getTime() - end) / DAY > FAMILY_HUB_RULE_CONFIG.maximumEvidenceAgeDays;
}

function validRate(value) {
  return typeof value === "number" && Number.isFinite(value) && value >= 0 && value <= 1;
}

function periodDays(period) {
  const start = parseTime(period?.start);
  const end = parseTime(period?.end);
  if (start === null || end === null || end < start) return null;
  return (end - start + DAY) / DAY;
}

function periodsComparable(previous, current) {
  if (!previous || !current) return false;
  const previousDays = periodDays(previous);
  const currentDays = periodDays(current);
  const previousEnd = parseTime(previous.end);
  const currentStart = parseTime(current.start);
  const currentEnd = parseTime(current.end);
  if (!previousDays || !currentDays || previousEnd === null || currentStart === null || currentEnd === null) return false;
  const durationDifference = Math.abs(previousDays - currentDays) / Math.max(previousDays, currentDays);
  const gapDays = (currentStart - previousEnd) / DAY;
  return durationDifference <= 0.2 && gapDays >= 0 && gapDays <= 14;
}

function percentage(value) {
  return Number.isFinite(value) ? `${Math.round(value * 100)}%` : "not available";
}

function makeOpportunity(client, rule) {
  const period = rule.period;
  return {
    id: `${client.id}:${rule.id}`,
    clientId: client.id,
    clientName: client.name,
    ruleId: rule.id,
    priority: rule.priority,
    title: rule.title,
    observedSignal: rule.observedSignal,
    reportingPeriod: period?.label || "Current review period",
    contributors: Number(period?.respondents) || 0,
    comparison: rule.comparison || null,
    why: rule.why,
    cannotConclude: rule.cannotConclude,
    service: rule.service,
    questions: rule.questions,
    actions: rule.actions,
    followUp: rule.followUp,
    improvement: rule.improvement,
    evidenceLabel: "Fictional training scenario; aggregate only",
  };
}

function evaluateClient(client, now) {
  const periods = Array.isArray(client?.periods) ? client.periods : [];
  const current = currentPeriod(client);
  const previous = periods.at(-2) || null;
  const twoBack = periods.at(-3) || null;
  const output = { clientId: client?.id, clientName: client?.name, opportunities: [], resolved: [], limitations: [], status: "neutral" };
  if (client?.fictional !== true || !client?.id || !client?.name) {
    output.status = "insufficient";
    output.limitations.push("The source is not a verified fictional scenario fixture.");
    return output;
  }
  if (!current) {
    output.status = "insufficient";
    output.limitations.push("No current reporting period is available.");
    return output;
  }
  if (isPeriodStale(current, now)) {
    output.status = "insufficient";
    output.limitations.push("The latest period is older than 60 days or has invalid dates; no current recommendation is shown.");
    return output;
  }
  const currentRespondents = Number(current.respondents);
  if (!Number.isInteger(currentRespondents) || currentRespondents < FAMILY_HUB_RULE_CONFIG.minimumContributors) {
    output.status = "insufficient";
    output.limitations.push(`Current evidence is below the minimum of ${FAMILY_HUB_RULE_CONFIG.minimumContributors} contributors; no opportunity is inferred.`);
    return output;
  }

  if (!validRate(current.initialActivationRate)) output.limitations.push("Initial activation is missing or invalid; no activation conclusion is made.");
  if (periods.length < 2) output.limitations.push("A prior period is not available to assess repeat-use change.");
  else if (!validRate(previous?.repeatUseRate) || !validRate(current.repeatUseRate)) output.limitations.push("A valid repeat-use measure is missing from one or more periods.");
  if (current.learningCompleted === true && !validRate(current.learningFollowThroughRate)) output.limitations.push("Learning follow-through is missing or invalid; no implementation conclusion is made.");

  const opportunity = (rule) => output.opportunities.push(makeOpportunity(client, rule));
  if (validRate(current.initialActivationRate) && current.initialActivationRate < FAMILY_HUB_RULE_CONFIG.lowActivationReviewThreshold) {
    opportunity({
      id: "low-initial-activation", priority: 2, period: current, title: "Review launch access and first-step support",
      observedSignal: `Fictional initial activation is ${percentage(current.initialActivationRate)} in ${current.label}.`,
      why: "The current aggregate activation rate is below the 50% review threshold set for this training rule.",
      cannotConclude: "This does not explain why people have not activated. Do not identify or pursue individual non-users.",
      service: "A short launch-access and communications review with the employer’s people team.",
      questions: ["Can people find the invitation and a suitable device?", "Do shift and remote teams have equal access?", "What support route is available if activation fails?"],
      actions: ["Check the reporting denominator and delivery dates with HR.", "Review accessible communication and support routes.", "Agree one voluntary, non-targeted access improvement and an owner."],
      followUp: "Review the same activation definition over a comparable period after the agreed support is delivered.",
      improvement: "A higher aggregate activation rate and completion of agreed access steps would be encouraging; neither explains individual choices or proves impact.",
    });
  }

  if (previous && validRate(previous.repeatUseRate) && validRate(current.repeatUseRate)) {
    const previousRespondents = Number(previous.respondents);
    const enoughMatched = Number.isInteger(previousRespondents) && previousRespondents >= FAMILY_HUB_RULE_CONFIG.minimumContributors && currentRespondents >= FAMILY_HUB_RULE_CONFIG.minimumContributors;
    if (!enoughMatched) {
      output.limitations.push(`Repeat-use comparison is suppressed because both periods need at least ${FAMILY_HUB_RULE_CONFIG.minimumContributors} contributors.`);
    } else if (!periodsComparable(previous, current)) {
      output.limitations.push("Repeat-use periods are not comparable in length or timing; no change recommendation is shown.");
    } else {
      const change = current.repeatUseRate - previous.repeatUseRate;
      if (change <= -FAMILY_HUB_RULE_CONFIG.minimumMaterialRepeatUseDecline) {
        opportunity({
          id: "declining-repeat-use", priority: 1, period: current, title: "Explore a decline in repeat use",
          observedSignal: `Fictional repeat use moved from ${percentage(previous.repeatUseRate)} to ${percentage(current.repeatUseRate)} across comparable 28-day periods.`,
          comparison: `${previous.label} → ${current.label}`,
          why: `The measured change is ${Math.round(Math.abs(change) * 100)} percentage points, meeting the configured decline threshold of ${Math.round(FAMILY_HUB_RULE_CONFIG.minimumMaterialRepeatUseDecline * 100)} points.`,
          cannotConclude: "A usage decline does not show why it happened or mean that training is needed. Operational context, access and communication should be explored first.",
          service: "A structured engagement review and a co-designed re-engagement plan with HR.",
          questions: ["Were the planned follow-ups delivered?", "Did access, work patterns or priorities change?", "What would make continued use useful to the teams involved?"],
          actions: ["Confirm definitions, dates and comparable coverage.", "Ask HR about communication delivery and operational changes.", "Agree one proportionate support action; offer learning only if the employer identifies a learning need."],
          followUp: "Review comparable aggregate repeat-use data after the agreed support action, alongside delivery evidence.",
          improvement: "The action is delivered and repeat use stabilises or rises in the next comparable period. This remains association, not proof of cause.",
        });
      } else if (twoBack && validRate(twoBack.repeatUseRate) && periodsComparable(twoBack, previous) && periodsComparable(previous, current) && twoBack.repeatUseRate - previous.repeatUseRate >= FAMILY_HUB_RULE_CONFIG.minimumMaterialRepeatUseDecline && current.repeatUseRate >= twoBack.repeatUseRate - 0.1) {
        output.resolved.push({
          id: `${client.id}:declining-repeat-use`, title: "Earlier repeat-use concern resolved",
          summary: `Repeat use returned close to its earlier level (${percentage(current.repeatUseRate)} versus ${percentage(twoBack.repeatUseRate)}). The decline recommendation is withdrawn and can be reviewed again next period.`,
          clientId: client.id,
        });
      }
      if (previous.repeatUseRate >= FAMILY_HUB_RULE_CONFIG.positiveRepeatUseThreshold && current.repeatUseRate >= FAMILY_HUB_RULE_CONFIG.positiveRepeatUseThreshold && change > -FAMILY_HUB_RULE_CONFIG.minimumMaterialRepeatUseDecline) {
        output.status = "doing_well";
        opportunity({
          id: "sustained-positive-engagement", priority: 5, period: current, title: "Learn from sustained repeat engagement",
          observedSignal: `Fictional repeat use remained at ${percentage(previous.repeatUseRate)} and ${percentage(current.repeatUseRate)} across comparable periods.`,
          comparison: `${previous.label} → ${current.label}`,
          why: "Two recent, comparable aggregate periods are both above the configured 70% positive-pattern threshold.",
          cannotConclude: "A positive pattern does not prove which activity caused it or that it will transfer unchanged to another team.",
          service: "A facilitated practice review and a carefully adapted expansion discussion with HR.",
          questions: ["What did the employer do that made participation practical?", "Which access routes or communications were useful?", "What would need to change before another team tried the approach?"],
          actions: ["Ask HR which practices were delivered during both periods.", "Record the context and limits of the approach.", "Agree a small, reversible adaptation before any expansion."],
          followUp: "Review delivery and participation separately in the next setting; do not assume transferability.",
          improvement: "The practice is documented, adapted with the new group, delivered and reviewed using comparable measures.",
        });
      }
    }
  }

  if (current.learningCompleted === true && Number.isFinite(current.learningFollowThroughRate)) {
    if (currentRespondents < FAMILY_HUB_RULE_CONFIG.minimumContributors) {
      output.limitations.push("Learning follow-through is below the privacy minimum.");
    } else if (validRate(current.learningFollowThroughRate) && current.learningFollowThroughRate < FAMILY_HUB_RULE_CONFIG.lowLearningFollowThroughThreshold) {
      opportunity({
        id: "low-learning-follow-through", priority: 2, period: current, title: "Review implementation after learning",
        observedSignal: `Fictional follow-through after a completed learning activity is ${percentage(current.learningFollowThroughRate)} in ${current.label}.`,
        why: "A low recorded follow-through measure points to an implementation review, not automatically another workshop.",
        cannotConclude: "This does not establish whether learning occurred, why actions were not completed, or whether outcomes changed.",
        service: "A short implementation review with HR, action owners and relevant managers.",
        questions: ["Was one practical action agreed and assigned?", "Did people have time and authority to try it?", "What barrier or support would help next?"],
        actions: ["Confirm how follow-through was defined and recorded.", "Check the action owner, time and operational barriers.", "Revise the implementation plan before considering new learning."],
        followUp: "Review delivery of the agreed action and collect group-level feedback on barriers.",
        improvement: "A named action owner, practical opportunity to act and documented review would indicate stronger implementation.",
      });
    }
  }

  const changeDate = parseTime(client?.organisationalChange?.date);
  const verifiedChangeIsCurrent = client?.organisationalChange?.verified === true && typeof client?.organisationalChange?.summary === "string" && changeDate !== null && changeDate <= now.getTime() && (now.getTime() - changeDate) / DAY <= FAMILY_HUB_RULE_CONFIG.maximumOrganisationChangeAgeDays;
  if (verifiedChangeIsCurrent) {
    opportunity({
      id: "verified-organisational-change", priority: 3, period: current, title: "Review support after confirmed organisational change",
      observedSignal: `Fictional employer context: ${client.organisationalChange.summary}, dated within the last 90 days.`,
      why: "A confirmed recent change can make it useful to check whether induction, communication and support routes still fit.",
      cannotConclude: "The change itself is not evidence that wellbeing has worsened or that an intervention is required.",
      service: "A change-aware stakeholder conversation and access-plan review.",
      questions: ["Which work patterns or responsibilities changed?", "How are people being kept informed?", "Do existing support routes remain practical?"],
      actions: ["Confirm the change and its scope with an authorised HR contact.", "Review communication, induction and support routes.", "Adapt existing provision before adding a new activity."],
      followUp: "Check delivery of agreed adjustments and review relevant aggregate measures separately.",
      improvement: "Agreed routes are delivered and reviewed across the affected work patterns; this is implementation evidence, not proof of impact.",
    });
  }
  if (output.opportunities.some((item) => item.ruleId === "declining-repeat-use" || item.ruleId === "low-initial-activation" || item.ruleId === "low-learning-follow-through")) output.status = "needs_support";
  else if (output.opportunities.length === 0 && output.status !== "doing_well" && !output.resolved.length) output.status = output.limitations.length ? "insufficient" : "neutral";
  return output;
}

/** Deterministic engine: every home metric and card comes from this same report. */
export function buildFamilyHubIntelligence(clients = [], { now = new Date() } = {}) {
  const reference = new Date(now);
  if (!Number.isFinite(reference.getTime())) throw new TypeError("A valid report reference time is required.");
  const unique = new Map();
  for (const client of Array.isArray(clients) ? clients : []) {
    if (client?.id && !unique.has(client.id)) unique.set(client.id, client);
  }
  const clientResults = [...unique.values()].map((client) => evaluateClient(client, reference));
  const opportunities = clientResults.flatMap((client) => client.opportunities)
    .sort((a, b) => a.priority - b.priority || a.clientName.localeCompare(b.clientName));
  return {
    reportingAsOf: reference.toISOString(),
    fictional: true,
    sourceLabel: "Separate fictional test fixtures — not connected employer accounts",
    clients: clientResults,
    opportunities,
    resolved: clientResults.flatMap((client) => client.resolved),
    summary: {
      fictionalClientCount: unique.size,
      engagingWell: clientResults.filter((client) => client.status === "doing_well").length,
      potentiallyNeedsSupport: clientResults.filter((client) => client.status === "needs_support").length,
      insufficientEvidence: clientResults.filter((client) => client.status === "insufficient").length,
      leadingOpportunity: opportunities[0] || null,
      suggestedNextAction: opportunities[0]?.actions?.[0] || "Confirm what information the employer has approved and choose a comparable review period.",
    },
  };
}
