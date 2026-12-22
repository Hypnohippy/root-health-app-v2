import {optionalMeasures, optionalScore} from "./checkInPriorities.js";
// Organisation-only descriptive intervention review. No employee-level result leaves this module.
// The assessment windows are prespecified relative to actual delivery and review dates.
// This is an observational comparison, NOT a causal-effect estimate.
export const INTERVENTION_TARGETS = Object.freeze({
  stress_score: "Stress difficulty",
  burnout_score: "Burnout difficulty",
  sleep_score: "Sleep difficulty",
  recovery_score: "Recovery difficulty",
  mood_score: "Mood difficulty",
  ...Object.fromEntries(optionalMeasures.map(m=>[m.key,m.label])),
  focus_score: "Focus difficulty",
});
export const MIN_PRIVATE_COHORT = 5;
const DAY_MS = 86400000;
const TARGET_PREFIX = "ROOT_PRIMARY_OUTCOME:";
const dateMs = value => /^\d{4}-\d{2}-\d{2}$/.test(String(value||"")) ? Date.parse(value + "T00:00:00Z") : NaN;
const numeric = value => value !== null && value !== undefined && value !== "" && Number.isFinite(Number(value)) ? Number(value) : null;
const round = value => Math.round(value * 10) / 10;

export function outcomeContract(target) {
  if (!Object.hasOwn(INTERVENTION_TARGETS,target)) throw new Error("Choose a supported outcome before delivery.");
  return `${TARGET_PREFIX}${target}`;
}
export function readOutcomeContract(text) {
  const key=String(text||"").slice(TARGET_PREFIX.length);
  return String(text||"").startsWith(TARGET_PREFIX)&&Object.hasOwn(INTERVENTION_TARGETS,key)?key:null;
}
export function evaluateInterventionOutcome({action,assessments=[],memberProfileKeys=[],now=new Date()}={}) {
  const target=readOutcomeContract(action?.success_measure);
  const base={ id:action?.id||null,title:action?.title||"Intervention", target,
    targetLabel: INTERVENTION_TARGETS[target]||null,reviewDate:action?.review_date||null,
    deliveryDate:action?.completed_date||null, status:"inconclusive", confidence:"insufficient",
    summary:"Root does not yet have sufficient dated, comparable evidence to assess this intervention.",
    comparison:"A descriptive, organisation-level observation only; not evidence of causation.",
    count:null,before:null,after:null,change:null,
  };
  if(action?.type!=="intervention" || !target)return {...base,summary:"Select a primary wellbeing outcome before delivery to enable a measured review."};
  if(action.status==="cancelled")return {...base,summary:"The intervention was cancelled, so Root cannot score its outcome."};
  const delivered=dateMs(action.completed_date);
  const reviewed=dateMs(action.review_date);
  const planned=dateMs(action.start_date);
  const recordedAt=action.created_at ? Date.parse(action.created_at) : NaN;
  if(Number.isFinite(recordedAt)&&Number.isFinite(planned)&&recordedAt>=planned+DAY_MS){
    return {...base,summary:"This outcome was registered after the planned intervention start. Root cannot treat the target as prespecified; review the timing and classify any trend as exploratory."};
  }
  const observedNow=now.getTime();
  if(!Number.isFinite(delivered)||!Number.isFinite(reviewed)||reviewed<=delivered||reviewed>observedNow){
    return {...base,summary:"Record the actual delivery completion and a future review date. The review period must finish before Root can assess it."};
  }
  // 28 days immediately preceding delivery, and the interval beginning AFTER delivery
  // up to (and including) the scheduled review day.
  const preStart=delivered-28*DAY_MS;
  const postEnd=reviewed+DAY_MS;
  const keys=new Set(memberProfileKeys.filter(Boolean).map(String));
  const grouped=new Map();
  for(const a of assessments){
    if(!a || !keys.has(String(a.profile_key||"")))continue;
    const time=Date.parse(a.created_at);
    const value=optionalMeasures.some(m=>m.key===target)?optionalScore(a,target):numeric(a[target]);
    if(!Number.isFinite(time)||value===null||value<0||value>10)continue;
    if(time<preStart||time>=postEnd)continue;
    const key=String(a.profile_key);
    const pair=grouped.get(key)||{pre:null,post:null};
    if(time<delivered){
      // Use closest pre-delivery score; never reinterpret an unrecorded value as zero.
      if(!pair.pre||time>pair.pre.time)pair.pre={time,value};
    }else if(time>delivered){
      // One latest post-delivery check-in per participant.
      if(!pair.post||time>pair.post.time)pair.post={time,value};
    }
    grouped.set(key,pair);
  }
  const pairs=[...grouped.values()].filter(p=>p.pre&&p.post);
  if(pairs.length<MIN_PRIVATE_COHORT){
    return {...base,summary:"Insufficient paired check-ins during the dated review window. No individual data or small-cohort results are released."};
  }
  const before=round(pairs.reduce((sum,p)=>sum+p.pre.value,0)/pairs.length);
  const after=round(pairs.reduce((sum,p)=>sum+p.post.value,0)/pairs.length);
  const change=round(after-before);
  // A descriptive movement threshold prevents tiny measurement fluctuations
  // becoming a claimed success. It is not a validated clinical significance threshold.
  const status=change<=-0.5?"encouraging_improvement":change>=0.5?"deterioration_observed":"no_clear_improvement";
  const summary=status==="encouraging_improvement"
    ?"The targeted difficulty decreased among eligible paired check-ins during the observation window."
    :status==="deterioration_observed"
      ?"The targeted difficulty increased among eligible paired check-ins. Investigate context before judging delivery."
      :"The targeted difficulty did not change meaningfully by this descriptive rule.";
  return {...base,status,confidence:"observational",summary,
    count:pairs.length,before,after,change,
    comparison:"Anonymous paired organisation check-ins from the 28 days before completion to the recorded review date. Attendance is not linked to check-ins. Change cannot be attributed to this intervention.",
  };
}
