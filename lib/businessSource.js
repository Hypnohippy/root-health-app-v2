export const fictional = false;
export async function readPeriods(client,org) {
  if (!org) throw Error("Choose an organisation.");
  const {data,error}=await client.rpc('business_periods',{org});
  if(error||!data)throw Error("Business history is unavailable. Refresh to check your Workplace access.");
  return data;
}
export async function savePeriods(client,org,entries,settings=null) {
  const {error}=await client.rpc('record_business_periods',{org,entries,settings});
  if(error)throw Error(error.code==='23P01'?"This measure already covers part of that period. Check history.":error.code==='40001'?"Another administrator updated the record or priorities. Refresh before continuing.":"Could not save. Check your dates, values and Workplace access.");
}

import {evidenceText} from "./businessPeriods.js";
export async function coachBusiness(client,org,selection,reviews=[]){
  let data=null;
  try {data=await readPeriods(client,org)} catch { /* keep context only if unavailable */ }
  const covered=new Set(data?.rows?.filter(r=>!r.replaced_at).map(r=>r.measure));
  if(covered.has("departures")||covered.has("reported_turnover"))covered.add("turnover");
  const organisationReviews=reviews.map(review=>{
    const copy={...review};
    for(const key of ["sickness_days","turnover","agency_spend","overtime_hours","vacancies"])
      if(!data||covered.has(key))delete copy[key];
    return copy;
  });
  return {organisationReviews,text:data?evidenceText(data,selection):
    " Dated business history is unavailable. Do not infer missing totals."};
}

export async function coachPeriods(client,org,selection){
  return (await coachBusiness(client,org,selection)).text;
}
