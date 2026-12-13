const DAY = 24 * 60 * 60 * 1000;
export const PARTNER_SUCCESS_MIN_GROUP_SIZE = 5;
export const PARTNER_SUCCESS_FIXTURE_NOTICE =
  "Synthetic demonstration only. No live introducer, referral, Hub, employer or learning activity is connected.";

export const PARTNER_SUCCESS_ACTION_STATUSES = Object.freeze([
  { value: "follow_up", label: "Follow up" },
  { value: "offer_guidance", label: "Offer guidance" },
  { value: "training_discussion", label: "Training discussion" },
  { value: "conversation_arranged", label: "Conversation arranged" },
  { value: "support_completed", label: "Support completed" },
  { value: "no_action_required", label: "No action required" },
]);

function atDayOffset(now, offset) {
  return new Date(now.getTime() + offset * DAY).toISOString();
}

function makePartner(id, name, firm, now, options = {}) {
  const {
    lastHubDaysAgo = 4, referrals = [], supportRequests = [], actions = [],
    learningRequests = [], paidInterest = false, extraExploredTopics = [],
  } = options;
  return {
    id, source: "synthetic_fixture", name, firm, status: "active",
    identity: {
      v2IntroducerId: "fixture-v2-" + id,
      onboardingMapping: "verified_synthetic_mapping",
      demoAuthUserId: "fixture-auth-" + id,
      demoGrantId: "fixture-grant-" + id,
      demoGrantStatus: "active",
    },
    referralCode: "fixture-" + id,
    campaigns: [{ id: "campaign-" + id, name: "Spring wellbeing series (fictional)", status: "active" }],
    referrals,
    lastHubSessionAt: atDayOffset(now, -lastHubDaysAgo),
    learning: {
      topicsExplored: [
        { topicId: "hr-conversations", label: "Constructive HR conversations", exploredAt: atDayOffset(now, -Math.min(lastHubDaysAgo, 7)) },
        ...extraExploredTopics,
      ],
      guidanceRequests: learningRequests,
      formatInterests: paidInterest
        ? [{ format: "paid_webinar", topicId: "hr-conversations", expressedAt: atDayOffset(now, -8), explicit: true }]
        : [],
    },
    supportRequests, actions, relationshipHistory: [],
  };
}

export function createSyntheticPartnerRecords(now = new Date()) {
  const fixedNow = new Date(now);
  if (!Number.isFinite(fixedNow.getTime())) throw new TypeError("A valid fixture time is required.");
  const request = (id, topic, age = 3) => ({
    id, topicId: "hr-conversations", topic, requestedAt: atDayOffset(fixedNow, -age), status: "open", explicit: true,
  });
  const referral = (id, status, age = 20) => ({
    id, campaignName: "Spring wellbeing series (fictional)", status, lastUpdatedAt: atDayOffset(fixedNow, -age),
  });

  return [
    makePartner("partner-01", "Avery Quinn (fictional)", "Clearbrook Advisory (fictional)", fixedNow, {
      lastHubDaysAgo: 3,
      referrals: [referral("ref-01", "awaiting_progression", 21), referral("ref-02", "in_progress", 5)],
      supportRequests: [{ id: "support-01", category: "Guidance interpreting an aggregate signal", requestedAt: atDayOffset(fixedNow, -5), status: "open", explicit: true }],
      actions: [{ id: "action-01", status: "follow_up", summary: "Share the requested conversation guide", owner: "David (synthetic)", createdAt: atDayOffset(fixedNow, -8), dueAt: atDayOffset(fixedNow, -2) }],
      learningRequests: [request("learn-01", "Constructive HR conversations", 5)],
      paidInterest: true,
    }),
    makePartner("partner-02", "Rory Ellis (fictional)", "Moorland People Practice (fictional)", fixedNow, {
      lastHubDaysAgo: 7, referrals: [referral("ref-03", "awaiting_progression", 17)],
      learningRequests: [request("learn-02", "Constructive HR conversations", 6)], paidInterest: true,
    }),
    makePartner("partner-03", "Noor Vale (fictional)", "Kindred WorkWell (fictional)", fixedNow, {
      lastHubDaysAgo: 12,
      supportRequests: [{ id: "support-02", category: "Training topic request", requestedAt: atDayOffset(fixedNow, -2), status: "open", explicit: true }],
      learningRequests: [request("learn-03", "Constructive HR conversations", 2)], paidInterest: true,
    }),
    makePartner("partner-04", "Jamie North (fictional)", "Northbank Advisory (fictional)", fixedNow, {
      lastHubDaysAgo: 48, referrals: [referral("ref-04", "in_progress", 6)],
      learningRequests: [request("learn-04", "Constructive HR conversations", 9)], paidInterest: true,
    }),
    makePartner("partner-05", "Robin Shore (fictional)", "Tideway Consultancy (fictional)", fixedNow, {
      lastHubDaysAgo: 5, referrals: [referral("ref-05", "progressed", 3)],
      learningRequests: [request("learn-05", "Constructive HR conversations", 4)], paidInterest: true,
      extraExploredTopics: [{ topicId: "fatigue-support", label: "Fatigue and recovery conversations", exploredAt: atDayOffset(fixedNow, -10) }],
    }),
    makePartner("partner-06", "Ellis Moss (fictional)", "Mossbank Partnership (fictional)", fixedNow, {
      lastHubDaysAgo: 2, paidInterest: false,
      extraExploredTopics: [{ topicId: "fatigue-support", label: "Fatigue and recovery conversations", exploredAt: atDayOffset(fixedNow, -6) }],
    }),
  ];
}

function cloneRecords(records) {
  return JSON.parse(JSON.stringify(Array.isArray(records) ? records : []));
}

function updatePartner(records, partnerId, change) {
  const next = cloneRecords(records);
  const partner = next.find((item) => item.id === partnerId);
  if (partner) change(partner);
  return next;
}

function eventId(prefix, now) {
  return prefix + "-" + now.getTime().toString(36);
}

export function addSyntheticSupportRequest(records, partnerId, category, now = new Date()) {
  const time = new Date(now);
  return updatePartner(records, partnerId, (partner) => {
    const id = eventId("support", time);
    const safeCategory = String(category || "General guidance").slice(0, 100);
    partner.supportRequests.push({ id, category: safeCategory, requestedAt: time.toISOString(), status: "open", explicit: true });
    partner.relationshipHistory.unshift({ id: eventId("history", time), type: "support_request_received", summary: "Synthetic support request recorded: " + safeCategory, owner: "David (synthetic)", occurredAt: time.toISOString() });
  });
}

export function resolveSyntheticSupportRequest(records, partnerId, requestId, now = new Date()) {
  const time = new Date(now);
  return updatePartner(records, partnerId, (partner) => {
    const request = partner.supportRequests.find((item) => item.id === requestId);
    if (!request || request.status !== "open") return;
    request.status = "resolved";
    request.resolvedAt = time.toISOString();
    partner.relationshipHistory.unshift({ id: eventId("history", time), type: "support_request_resolved", summary: "Synthetic support request marked resolved.", owner: "David (synthetic)", occurredAt: time.toISOString() });
  });
}

export function addSyntheticLearningRequest(records, partnerId, topic, now = new Date()) {
  const time = new Date(now);
  return updatePartner(records, partnerId, (partner) => {
    partner.learning.guidanceRequests.push({ id: eventId("learning", time), topic: String(topic || "Professional guidance").slice(0, 100), topicId: "synthetic-topic", requestedAt: time.toISOString(), status: "open", explicit: true });
  });
}

export function addSyntheticTopicExploration(records, partnerId, topic, now = new Date()) {
  const time = new Date(now);
  return updatePartner(records, partnerId, (partner) => {
    partner.learning.topicsExplored.push({ topicId: "synthetic-topic", label: String(topic || "Professional topic").slice(0, 100), exploredAt: time.toISOString() });
  });
}

export function addSyntheticPaidWebinarInterest(records, partnerId, topic, now = new Date()) {
  const time = new Date(now);
  return updatePartner(records, partnerId, (partner) => {
    if (partner.learning.formatInterests.some((item) => item.format === "paid_webinar" && item.explicit === true)) return;
    partner.learning.formatInterests.push({ format: "paid_webinar", topicId: "synthetic-topic", topic: String(topic || "Professional topic").slice(0, 100), expressedAt: time.toISOString(), explicit: true });
  });
}

export function addSyntheticRelationshipAction(records, partnerId, { status, summary, owner, dueAt }, now = new Date()) {
  const time = new Date(now);
  if (!PARTNER_SUCCESS_ACTION_STATUSES.some((item) => item.value === status)) throw new TypeError("Choose a supported relationship action.");
  return updatePartner(records, partnerId, (partner) => {
    const id = eventId("action", time);
    const safeSummary = String(summary || "").trim().slice(0, 160);
    const safeOwner = String(owner || "David").trim().slice(0, 60);
    const due = dueAt ? new Date(dueAt).toISOString() : null;
    partner.actions.push({ id, status, summary: safeSummary, owner: safeOwner, dueAt: due, createdAt: time.toISOString() });
    partner.relationshipHistory.unshift({ id: eventId("history", time), type: status, summary: safeSummary || "Synthetic relationship action recorded.", owner: safeOwner, dueAt: due, occurredAt: time.toISOString() });
  });
}

export function completeSyntheticRelationshipAction(records, partnerId, actionId, now = new Date()) {
  const time = new Date(now);
  return updatePartner(records, partnerId, (partner) => {
    const action = partner.actions.find((item) => item.id === actionId);
    if (!action || ["support_completed", "no_action_required"].includes(action.status)) return;
    action.status = "support_completed";
    action.completedAt = time.toISOString();
    partner.relationshipHistory.unshift({ id: eventId("history", time), type: "support_completed", summary: "Synthetic follow-up completed.", owner: action.owner, occurredAt: time.toISOString() });
  });
}

function parseTime(value) {
  const parsed = new Date(value).getTime();
  return Number.isFinite(parsed) ? parsed : null;
}
function daysSince(value, now) {
  const time = parseTime(value);
  return time === null ? null : Math.floor((now.getTime() - time) / DAY);
}

export function buildPartnerSuccessRecommendations(partner, now = new Date()) {
  const time = new Date(now);
  const recommendations = [];
  for (const request of partner?.supportRequests || []) {
    if (request.status !== "open" || request.explicit !== true) continue;
    recommendations.push({
      id: "support:" + request.id, partnerId: partner.id, kind: "support_request", priority: 1,
      title: "Respond to an explicit support request",
      suggestedAction: "Consider contacting the consultant about the specific help they requested.",
      trigger: "A consultant explicitly requested: " + request.category,
      triggeredAt: request.requestedAt,
      whatRemainsUnknown: "The record does not show whether the consultant has already received help outside this Hub.",
    });
  }
  for (const action of partner?.actions || []) {
    if (!["follow_up", "offer_guidance", "training_discussion", "conversation_arranged"].includes(action.status)) continue;
    const due = parseTime(action.dueAt);
    if (due === null || due >= time.getTime()) continue;
    recommendations.push({
      id: "follow-up:" + action.id, partnerId: partner.id, kind: "overdue_follow_up", priority: 1,
      title: "Review a promised follow-up",
      suggestedAction: "Check whether the promised support is still useful and agree a new date if needed.",
      trigger: action.summary + " was due " + Math.abs(daysSince(action.dueAt, time)) + " day(s) ago; owner: " + action.owner + ".",
      triggeredAt: action.dueAt,
      whatRemainsUnknown: "This reminder is based on the recorded due date; it does not confirm that contact did or did not happen.",
    });
  }
  for (const referral of partner?.referrals || []) {
    const age = daysSince(referral.lastUpdatedAt, time);
    if (referral.status !== "awaiting_progression" || age === null || age < 14) continue;
    recommendations.push({
      id: "referral:" + referral.id, partnerId: partner.id, kind: "referral_check_in", priority: 2,
      title: "Consider a supportive referral check-in",
      suggestedAction: "Ask whether the consultant needs help with the referral's next step; do not assume it has stalled commercially.",
      trigger: "A synthetic attributed referral has been awaiting progression for " + age + " days.",
      triggeredAt: referral.lastUpdatedAt,
      whatRemainsUnknown: "The record does not explain the employer's decision or whether activity is continuing outside the recorded pipeline.",
    });
  }
  for (const request of partner?.learning?.guidanceRequests || []) {
    if (request.status !== "open" || request.explicit !== true) continue;
    recommendations.push({
      id: "learning:" + request.id, partnerId: partner.id, kind: "learning_request", priority: 2,
      title: "Offer the guidance that was requested",
      suggestedAction: "Share an appropriate existing resource or ask what format would help.",
      trigger: "The consultant explicitly requested guidance about " + request.topic + " on " + new Date(request.requestedAt).toLocaleDateString("en-GB") + ".",
      triggeredAt: request.requestedAt,
      whatRemainsUnknown: "A guidance request is not consent to a sales contact or evidence of paid-training demand.",
    });
  }
  return recommendations.sort((a, b) => a.priority - b.priority || String(a.triggeredAt).localeCompare(String(b.triggeredAt)));
}

function countDistinctPartners(items, predicate) {
  return new Set(items.filter(predicate).map((item) => item.partnerId)).size;
}

function groupedLearning(partners) {
  const topics = new Map();
  for (const partner of partners) {
    const seen = new Set();
    for (const item of partner.learning?.topicsExplored || []) {
      if (!item.topicId || seen.has(item.topicId)) continue;
      seen.add(item.topicId);
      const group = topics.get(item.topicId) || { topicId: item.topicId, label: item.label, explorers: new Set(), requesters: new Set() };
      group.explorers.add(partner.id);
      topics.set(item.topicId, group);
    }
    for (const request of partner.learning?.guidanceRequests || []) {
      if (request.explicit !== true || request.status === "withdrawn" || !request.topicId) continue;
      const group = topics.get(request.topicId) || { topicId: request.topicId, label: request.topic, explorers: new Set(), requesters: new Set() };
      group.requesters.add(partner.id);
      topics.set(request.topicId, group);
    }
  }
  const formats = new Map();
  for (const partner of partners) {
    for (const item of partner.learning?.formatInterests || []) {
      if (item.explicit !== true || !item.format) continue;
      const group = formats.get(item.format) || { format: item.format, label: item.format === "paid_webinar" ? "Paid webinar" : item.format, requesters: new Set() };
      group.requesters.add(partner.id);
      formats.set(item.format, group);
    }
  }
  const visibleCount = (count) => count >= PARTNER_SUCCESS_MIN_GROUP_SIZE ? count : null;
  return {
    privacyMinimum: PARTNER_SUCCESS_MIN_GROUP_SIZE,
    topics: [...topics.values()].map((group) => ({
      topicId: group.topicId, label: group.label,
      exploredBy: visibleCount(group.explorers.size),
      requestedBy: visibleCount(group.requesters.size),
      exploredSuppressed: group.explorers.size > 0 && group.explorers.size < PARTNER_SUCCESS_MIN_GROUP_SIZE,
      requestedSuppressed: group.requesters.size > 0 && group.requesters.size < PARTNER_SUCCESS_MIN_GROUP_SIZE,
    })).sort((a, b) => a.label.localeCompare(b.label)),
    formats: [...formats.values()].map((group) => ({
      format: group.format, label: group.label, explicitlyInterested: visibleCount(group.requesters.size),
      suppressed: group.requesters.size > 0 && group.requesters.size < PARTNER_SUCCESS_MIN_GROUP_SIZE,
    })),
    paidWebinarCount: visibleCount(countDistinctPartners(partners.flatMap((partner) =>
      (partner.learning?.formatInterests || []).map((item) => ({ ...item, partnerId: partner.id }))),
    (item) => item.format === "paid_webinar" && item.explicit === true)),
  };
}

export function buildPartnerSuccessOverview(partners = [], now = new Date()) {
  const time = new Date(now);
  if (!Number.isFinite(time.getTime())) throw new TypeError("A valid report time is required.");
  const records = Array.isArray(partners) ? partners.filter((item) => item?.source === "synthetic_fixture") : [];
  const recommendations = records.flatMap((partner) => buildPartnerSuccessRecommendations(partner, time))
    .map((item) => ({ ...item, partnerName: records.find((partner) => partner.id === item.partnerId)?.name || "Fictional partner" }))
    .sort((a, b) => a.priority - b.priority || String(a.triggeredAt).localeCompare(String(b.triggeredAt)));
  return {
    fictional: true, asOf: time.toISOString(),
    totalCurrentIntroducers: records.filter((item) => item.status === "active").length,
    recentlyEngaged: records.filter((item) => {
      const age = daysSince(item.lastHubSessionAt, time);
      return age !== null && age >= 0 && age <= 14;
    }).length,
    openSupportRequests: records.reduce((count, partner) => count + (partner.supportRequests || []).filter((item) => item.status === "open" && item.explicit === true).length, 0),
    outstandingFollowUps: records.reduce((count, partner) => count + (partner.actions || []).filter((item) => ["follow_up", "offer_guidance", "training_discussion", "conversation_arranged"].includes(item.status)).length, 0),
    referralsAwaitingProgression: records.reduce((count, partner) => count + (partner.referrals || []).filter((item) => item.status === "awaiting_progression").length, 0),
    learning: groupedLearning(records),
    recommendations, partners: records,
  };
}

export function describeHubRecency(partner, now = new Date()) {
  const age = daysSince(partner?.lastHubSessionAt, new Date(now));
  if (age === null) return { daysSince: null, message: "No Hub session is recorded." };
  if (age < 0) return { daysSince: age, message: "The recorded session time is in the future and needs review." };
  if (age > 30) return { daysSince: age, message: "No Hub session has been recorded for " + age + " days. This fact alone does not imply a support need." };
  return { daysSince: age, message: "Last recorded Hub session was " + age + " days ago." };
}
