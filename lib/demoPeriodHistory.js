import {demoPeriods} from "./businessSource.js";
import {recordRows,validDate,today,validateBatch} from "./businessPeriods.js";
import {INITIATIVE_OPTIONS,BUSINESS_EVENT_OPTIONS} from "./learningColumns.js";

function apply(data,delta){
 for(const row of delta.rows){
   if(row.supersedes)data.rows.find(x=>x.id===row.supersedes).replaced_at=row.measured_on;
   data.rows.unshift(row);
 }
 data.context.push(...delta.context);
 if(delta.cost)data.costs.unshift(delta.cost);
 if(delta.calendar)Object.assign(data,delta.calendar);
 data.revision++;
}

export async function history(access){
 const state=demoPeriods();
 for(;;){
  const {data,error}=await access.admin.from("organisation_learning_reviews").select("demo_periods,demo_revision")
   .eq("organisation_id",access.grant.demoOrganisationId).eq("created_by",access.userId)
   .gt("demo_revision",state.revision).order("demo_revision").limit(50);
  if(error)throw Error("Fictional history unavailable.");
  for(const entry of data){
    if(entry.demo_revision!==state.revision+1)throw Error("Incomplete fictional history.");
    apply(state,entry.demo_periods);
  }
  if(data.length<50)return state;
 }
}
export function demoDelta(state,entries,settings={},review={}){
 const rows=entries.map((r,i)=>{
   const [row]=recordRows({[r.measure]:r.amount},r.period_start,r.period_end,r.measured_on,r.source==="spreadsheet"?"spreadsheet":"manual");
   if(r.supersedes){
    if(!state.rows.some(x=>x.id===r.supersedes&&!x.replaced_at&&x.measure===row.measure)||!r.reason?.trim()||entries.length!==1)throw Error("Invalid correction.");
    Object.assign(row,{source:"correction",reason:r.reason.slice(0,240),supersedes:r.supersedes});
   }
   return {...row,id:"demo-"+state.revision+"-"+i};
 });
 if(rows.length)validateBatch(state.rows,rows);
 const context=[...(settings.context||[])].map(({date,kind,title})=>{
   if(!validDate(date)||date>today()||!(kind==="event"?BUSINESS_EVENT_OPTIONS:kind==="initiative"?INITIATIVE_OPTIONS:[]).includes(title))throw Error("Check the fictional milestone.");
   return {kind,date,title};
 });
 for(const [kind,titles] of [["event",review.business_events],["initiative",review.initiatives]]){
   for(const title of titles||[])context.push({kind,date:today(),title});
 }
 const delta={rows,context};
 if("adoption" in settings){
   if(settings.adoption!==null&&(!validDate(settings.adoption)||settings.adoption>today())||!Number.isInteger(settings.financial_month)||settings.financial_month<1||settings.financial_month>12)throw Error("Invalid calendar.");
   delta.calendar={adoption:settings.adoption,financial:settings.financial_month};
 }
 if(settings.effective_on){
   if(!validDate(settings.effective_on)||settings.effective_on>today())throw Error("Invalid cost date.");
   delta.cost={effective_on:settings.effective_on,id:state.revision+2};
   for(const k of ["sickness","departure","overtime"]){
     if(settings[k]!=null&&(!Number.isFinite(+settings[k])||+settings[k]<0))throw Error("Invalid price.");
     delta.cost[k]=settings[k]==null?null:+settings[k];
   }
 }
 return {demo_revision:state.revision+1,demo_periods:delta};
}
