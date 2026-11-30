import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { buildLaunchOrganisationContext, buildLaunchManagerContext } from "../lib/rootLaunchOrganisationContext.js";
import { buildLaunchMaterial } from "../lib/rootLaunchMaterialEngine.js";

const organisation = { name: "Fictional employer" };
const initiative = { key: "pressure", title: "Healthy Pressure Month", workshopTitle: "Healthy Pressure Workshop", introduction: "Practical support", expectedOutcome: "Better awareness" };
const makeSnapshot = (sickness, overtime, priorities = ["Stress", "Sickness absence", "Recovery"]) => ({
 initiative,
 primaryConcern: "Workplace pressure",
 recommendedFocus: "workload",
 organisationLearning: {
   watchItems: priorities,
   measures: [
     { key: "sickness_days", label: "Sickness days", previous: 122, current: sickness },
     { key: "overtime_hours", label: "Overtime hours", previous: 505, current: overtime },
     { key: "agency_spend", label: "Agency spend", previous: 16900, current: 16900 },
   ],
   businessEvents: ["Seasonal demand"],
   initiatives: ["Manager training"],
 },
 priorityFocus: [
  { label: "Stress", availability: "measured" },
  { label: "Sickness absence", availability: "recorded_context" },
  { label: "Recovery", availability: "measured" },
 ],
});
const generated = (type, snapshot) => buildLaunchMaterial({ type, snapshot, organisation, initiative }).content;
test("manager briefing updates with changed business figures and selected priorities", () => {
 const earlier = generated("manager-briefing", makeSnapshot(122,505));
 const later = generated("manager-briefing", makeSnapshot(110,480));
 assert.notEqual(earlier, later);
 assert.match(later, /Sickness days: 122 → 110 \(decreased by 12\)/);
 assert.match(later, /Overtime hours: 505 → 480 \(decreased by 25\)/);
 assert.match(later, /Stress — anonymous workforce evidence available/);
 assert.match(later, /Sickness absence — employer-reported figure available/);
 assert.match(later, /Seasonal demand/);
 assert.match(later, /Manager training/);
 assert.match(later, /not established that an initiative or wellbeing change caused a business outcome/);
});
test("priorities update the document when HR changes their selections", () => {
 const a=generated("manager-briefing",makeSnapshot(110,480,["Stress"]));
 const b=generated("manager-briefing",makeSnapshot(110,480,["Recovery"]));
 assert.notEqual(a,b);
 assert.match(b,/Recovery — anonymous workforce evidence available/);
 assert.doesNotMatch(b,/Stress — anonymous workforce evidence available/);
});
test("leadership talking points acknowledge actual employer data without making claims of causation",()=>{
 const content=generated("leadership-talking-points",makeSnapshot(110,480));
 assert.match(content,/Employer observation priorities and business movements/);
 assert.match(content,/Sickness days: 122 → 110/);
 assert.match(content,/These figures and events were reported by the employer/);
});
test("employee email and posters never expose employer internal metrics, names of priority selections or events",()=>{
 for(const type of ["employee-email","launch-poster"]){
  const content=generated(type,makeSnapshot(110,480));
  assert.doesNotMatch(content,/Sickness days|Overtime hours|Seasonal demand|Manager training|122 → 110/);
 }
});
test("missing and zero values are not mistaken for fabricated business movements",()=>{
 const result=buildLaunchOrganisationContext({organisationLearning:{measures:[{key:"sickness_days",label:"Sickness days",current:null,previous:122},{key:"vacancies",label:"Current vacancies",current:0,previous:0}]}});
 assert.equal(result.movements.length,1);
 assert.match(result.movements[0],/unchanged/);
});
test("live and demo Launch Kit expose explicitly refreshed and timestamped data",()=>{
 const source=readFileSync(new URL("../app/launch-kit/page.js",import.meta.url),"utf8");
 assert.match(source,/setLastRefreshedAt\(new Date\(\)\.toISOString\(\)\)/);
 assert.match(source,/Refresh latest data/);
 assert.match(source,/buildLaunchMaterial/);
});
