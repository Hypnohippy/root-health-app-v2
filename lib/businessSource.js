import {recordRows,today} from './businessPeriods.js';
export const fictional=true;
// Rebuild a deterministic fictional series. No customer database or browser storage.
export function demoPeriods(){
  const rows=[];
  for(let i=0;i<34;i++){
    const date=day=>new Date(Date.UTC(2024,i,day)).toISOString().slice(0,10);
    const end=date(32).slice(0,7)+'-01';
    const last=new Date(Date.parse(end)-86400000).toISOString().slice(0,10);
    const stage=i<12?0:i<24?1:2;
    if(last>today())break;
    rows.push(...recordRows({sickness_days:100+i%5-12*stage,headcount:145+stage*5,departures:i%3+2-stage,
      overtime_hours:400+i%7-35*stage,agency_spend:8200+i%4*100-850*stage,vacancies:6-stage},date(1),last).map(r=>({...r,source:['departures','headcount','sickness_days'].includes(r.measure)?'Simulated HR':'Fictional spreadsheet',id:i+'-'+r.measure})));
  }
  return {revision:0,context:[{kind:"event",date:"2024-10-01",title:"Peak trading"},{kind:"initiative",date:"2025-04-01",title:"Manager training"}],rows:rows.reverse(),adoption:'2025-01-01',financial:4,events:[{title:'Recovery & Resilience Workshop',planned:'2026-02-28',date:'2026-03-15',status:'delivered',review:'2026-04-15'}],
    costs:[{id:1,effective_on:'2024-01-01',sickness:150,departure:4000,overtime:24}]};
}
async function request(client,body){
 const token=(await client.auth.getSession()).data.session?.access_token;
 if(!token)throw Error("Sign in to the demonstration.");
 const response=await fetch("/api/introducer/organisation-learning?periods=1",{method:body?"POST":"GET",cache:"no-store",headers:{"Content-Type":"application/json",Authorization:"Bearer "+token},body:body&&JSON.stringify(body)});
 if(!response.ok)throw Error("Check the fictional history and refresh before trying again.");
 return response.json();
}
export async function readPeriods(client){
 if(!client)return demoPeriods();
 const {periods}=await request(client);
 if(!periods)throw Error("Fictional history is unavailable.");
 return periods;
}
export async function savePeriods(client,org,entries,settings){
 return request(client,{entries,settings});
}
import {evidenceText} from "./businessPeriods.js";
export async function coachPeriods(client,org,selection) {
  try {
    const data=client?.grant?await (await import("./demoPeriodHistory.js")).history(client):demoPeriods();
    return evidenceText(data,selection);
  }catch{
    return " Dated business history is unavailable. Do not infer missing totals.";
  }
}
