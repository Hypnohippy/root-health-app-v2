import {recordRows,today} from './businessPeriods.js';
export const fictional=true;
// Rebuild a deterministic fictional series. No customer database or browser storage.
export function demoPeriods(){
  const rows=[];
  for(let i=0;i<36;i++){
    const date=day=>new Date(Date.UTC(2024,i,day)).toISOString().slice(0,10);
    const end=date(32).slice(0,7)+'-01';
    const last=new Date(Date.parse(end)-86400000).toISOString().slice(0,10);
    const stage=i<12?0:i<24?1:2;
    if(last>today())break;
    rows.push(...recordRows({sickness_days:100+i%5-12*stage,headcount:145+stage*5,departures:i%3+2-stage,
      overtime_hours:400+i%7-35*stage,agency_spend:8200+i%4*100-850*stage,vacancies:6-stage},date(1),last).map(r=>({...r,id:i+'-'+r.measure})));
  }
  return {rows:rows.reverse(),adoption:'2025-01-01',financial:4,events:[{title:'Fictional workload workshop',planned:'2025-12-18',date:'2026-01-01',status:'delivered',review:'2026-04-01'}],
    costs:[{id:1,effective_on:'2024-01-01',sickness:150,departure:4000,overtime:24}]};
}
export async function readPeriods(){return demoPeriods()}
export async function savePeriods(){throw Error("Fictional history is read-only.")}

import {evidenceText} from "./businessPeriods.js";
export async function coachPeriods(client,org,selection) {
  try {
    const data=await readPeriods(client,org);
    return evidenceText(data,selection);
  }catch{
    return " Dated business history is unavailable. Do not infer missing totals.";
  }
}
