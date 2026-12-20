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
export async function coachPeriods(client,org,selection) {
  try {
    const data=await readPeriods(client,org);
    return evidenceText(data,selection);
  }catch{
    return " Dated business history is unavailable. Do not infer missing totals.";
  }
}
