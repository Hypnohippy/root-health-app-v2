import {optionalMeasures} from "./checkInPriorities.js";
import {performance,preceding,windowFor} from "./businessPeriods.js";
// Employer-selected observation priorities are requests to focus analysis,
// not employee-derived evidence or a licence to override measured risks.
// Stable measurement keys, not display labels. Root calls these
// "Recovery difficulty" and "Sleep difficulty" in its aggregate model.
const WELLBEING = Object.freeze({
  "Concentration and focus": "focus_score",
  Stress: "stress_score",
  Burnout: "burnout_score",
  Recovery: "recovery_score",
  Sleep: "sleep_score",
});
const BUSINESS = Object.freeze({
  "Retention": "turnover", "Sickness absence": "sickness_days",
  "Agency spend": "agency_spend",
});
export const WATCH_PRIORITIES = Object.freeze([
  "Stress", "Burnout", "Recovery", "Sleep", "Retention", "Sickness absence",
  "Productivity", "Customer satisfaction", "Agency spend", "Manager confidence",
  "Workload and time pressure", "Workplace bullying and harassment", "Workplace conflict",
  "Family and caring pressures", "Organisational change", "Management support",
  "Isolation and belonging", "Financial pressure", "Accessibility and adjustments",
  "Concentration and focus",
]);
export const CUSTOM_WATCH_PREFIX = "Other: ";
export function normaliseWatchPriorities(value) {
  if (!Array.isArray(value)) return [];
  const selected = value.slice(0, 30).flatMap(item => {
    if (typeof item !== "string") return [];
    if (WATCH_PRIORITIES.includes(item)) return [item];
    // Free text is employer-reported context, not a measured wellbeing field.
    if (!item.startsWith(CUSTOM_WATCH_PREFIX)) return [];
    const detail = item.slice(CUSTOM_WATCH_PREFIX.length).replace(/[\r\n\t]+/g, " ").replace(/\\s+/g," ").trim().slice(0, 120);
    return detail.length >= 4 ? [CUSTOM_WATCH_PREFIX + detail] : [];
  });
  return [...new Set(selected)];
}
export function buildOrganisationPriorityFocus({ selected = [], metricResults = [], businessMeasures = [], periods, baselineSuppressed = true } = {}) {
  const requested = normaliseWatchPriorities(selected);
  return requested.map((label) => {
    const optional=optionalMeasures.find(item=>item.priority===label);
    if(optional){
      const result=!baselineSuppressed && metricResults.find(row=>row.key===optional.key);
      const measured=Number.isFinite(result?.current);
      const limit=label==="Productivity"?" Actual productivity requires employer figures.":label==="Workplace bullying and harassment"?" No incident or prevalence can be established.":"";
      return {label,source:"anonymous_workforce",availability:measured?"measured":"awaiting_evidence",
        detail:(measured?optional.label+" (self-reported), latest responses "+result.current.toFixed(1)+"/10. "+movement(result,Boolean(result.recommendation))+(result.recommendation?" "+result.recommendation:""):"Insufficient optional responses to report this difficulty.")+limit};
    }
    if (WELLBEING[label]) {
      const metric = !baselineSuppressed
        ? metricResults.find((entry) => entry?.key === WELLBEING[label])
        : null;
      const measured = metric && Number.isFinite(metric.current);
      return {
        label,
        source: "anonymous_workforce",
        availability: measured ? "measured" : "awaiting_evidence",
        detail: measured
          ? `Root will review ${label.toLowerCase()} alongside the organisation's other wellbeing measures. The current anonymous difficulty is ${Number(metric.current).toFixed(1)} out of 10. ${movement(metric)} The strongest risk still determines the primary recommendation.`
          : `Root will watch ${label.toLowerCase()} once there are enough matched observations. No trend can be reported for this priority yet.`,
      };
    }
    if (label==="Customer satisfaction") return {label,source:"employer_reported",availability:"awaiting_context",detail:"Customer satisfaction requires employer-supplied evidence."};
    if (label.startsWith(CUSTOM_WATCH_PREFIX) || !BUSINESS[label]) {
      return {
        label, source: "employer_reported", availability: "awaiting_context",
        detail: `${label} is an employer-selected concern, not a diagnosed or measured cause. No direct measure is available. Agree a relevant aggregate indicator and review date before describing a trend or recommending action.`,
      };
    }
    const key = BUSINESS[label];
    const detail=periodDetail(periods,key);
    if(detail)return {label,source:"employer_reported",availability:"recorded_context",detail};
    const record = key && businessMeasures.find((entry) => entry?.key === key);
    const recorded = record && Number.isFinite(record.current);
    return {
      label,
      source: "employer_reported",
      availability: recorded ? "recorded_context" : "needs_business_measure",
      detail: recorded
        ? `${label} is an employer-selected observation priority. Earlier review figures lack verified period coverage. Record dated measurements before drawing conclusions.`
        : `${label} was selected for observation. Record a comparable business measure in a future Organisation Learning review before Root describes movement.`,
    };
  });
}

// Only compare complete recorded periods. A reported rate is never added across months.
function periodDetail(data,key){
  if(!data?.rows?.length)return "";
  const relevant=data.rows.filter(r=>!r.replaced_at&&(key==="turnover"?["reported_turnover","departures"].includes(r.measure):r.measure===key))
    .sort((a,b)=>b.period_end.localeCompare(a.period_end));
  if(!relevant.length)return "";
  const last=relevant[0],end=last.period_end;
  const later=[last.period_start,end];
  const earlier=preceding(later,["month","quarter","year","week"].find(f=>windowFor(f,end).join()===later.join())||"custom");
  const result=performance(data,earlier,later);
  const now=result.after.items[key],prior=result.before.items[key],delta=result.changes[key];
  if(!now.complete)return "Departures recorded through "+end+". Turnover needs matching workforce coverage or an exact reported percentage.";
  const format=n=> (key==="agency_spend"?"£":"")+n.toLocaleString("en-GB",{maximumFractionDigits:2})+(key==="turnover"?"%":key==="sickness_days"?" days":"");
  const current=(now.basis?now.basis+" turnover":"Recorded total")+" · "+later.join(" to ")+" · "+format(now.value)+". ";
  if(!delta)return current+"No comparable preceding period. Check missing dates and measurement basis.";
  const adjusted=delta.normalised;
  const comparison="Previous "+earlier.join(" to ")+" · "+format(prior.value)+". ";
  if(key!=="turnover"&&!adjusted)return current+comparison+"Workforce-adjusted movement is unavailable.";
  const diff=adjusted?.difference??delta.difference;
  return current+comparison+(adjusted?"Per 100 staff per 30 days, the measure ":"The turnover rate ")+(diff===0?"was unchanged.":diff>0?"increased. Check context and coverage.":"decreased. Check whether this continues.")+" No cause established.";
}
function movement(metric,hasAction=false){
 if(!Number.isFinite(metric.change))return "A matched change is unavailable.";
 const n=Number(metric.change.toFixed(2));
 if(!n)return "No clear movement in matched difficulty. Continue monitoring.";
 return "Matched difficulty "+(n>0?"rose":"fell")+" by "+Math.abs(n)+(Math.abs(n)===1?" point.":" points.")+(hasAction?"":n>0?" Review the context before selecting support.":" Check whether improvement continues.");
}
