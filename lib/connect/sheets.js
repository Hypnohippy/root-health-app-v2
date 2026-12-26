import {keys,measures,recordRows,validateBatch,validDate} from "../businessPeriods.js";

export class FeedError extends Error {}
export const dateFields=["period_start","period_end","measured_on"];
export const unitFor=k=>k==="reported_turnover"?"percentage points":measures[k][1];

export function sheetConfig(input){
  const file=String(input.file||"").trim().match(/^(?:https:\/\/docs\.google\.com\/spreadsheets\/d\/)?([A-Za-z0-9_-]{20,100})(?:\/edit(?:[?#].*)?)?$/)?.[1];
  const tab=String(input.tab||"").trim();
  if(!file||!/^[-a-zA-Z0-9_ ]{1,60}$/.test(tab))throw new FeedError("Check the Sheets link and tab name.");
  const columns={};
  for(const key of [...dateFields,...keys]){
    const value=input.columns?.[key];
    if(!value&&!dateFields.includes(key))continue;
    if(typeof value!=="string"||!/^[A-Z]$/.test(value)||Object.values(columns).includes(value))
      throw new FeedError("Choose distinct columns A to Z for all three dates and your measures.");
    columns[key]=value;
  }
  if(Object.keys(columns).length===3)throw new FeedError("Map at least one measure.");
  return {file,tab,columns};
}

function day(v){
  if(Number.isInteger(v)&&v>0&&v<100000)return new Date(Date.UTC(1899,11,30+v)).toISOString().slice(0,10);
  return typeof v==="string"?v.trim():"";
}

// Row 1 binds a dedicated aggregate sheet to its employer. Row 2 contains headings.
export function parseSheet(config,org,ranges){
  if(ranges?.[0]?.values?.[0]?.[0]!==org)throw new FeedError("Cell A1 must match this employer’s Root ID.");
  const names=Object.keys(config.columns);
  if(ranges.length!==names.length+1)throw new FeedError("Google returned an incomplete range.");
  const series=ranges.slice(1).map(x=>x.values?.[0]||[]);
  const count=Math.max(...series.map(s=>s.length));
  if(count>1000)throw new FeedError("The pilot supports up to 1,000 reporting rows. Use a smaller totals sheet.");
  const rows=[];
  for(let i=0;i<count;i++){
    const cells=Object.fromEntries(names.map((k,j)=>[k,series[j][i]]));
    const present=keys.filter(k=>cells[k]!=null&&cells[k]!=="");
    if(!present.length)continue;
    if(present.some(k=>typeof cells[k]!=="number"||cells[k]>99999999999999||!Number.isSafeInteger(Math.round(cells[k]*100))))
      throw new FeedError("Use numeric aggregate cells in row "+(i+3)+". Enter percentages as points, e.g. 5 for 5%.");
    try{
      const dates=dateFields.map(k=>day(cells[k]));
      if(!dates.every(validDate)||dates[0]>dates[1])throw Error("Check all three dates.");
      rows.push(...recordRows(cells,...dates,"spreadsheet"));
    }catch(error){throw new FeedError("Row "+(i+3)+". "+error.message)}
  }
  try{validateBatch([],rows)}catch(error){throw new FeedError(error.message)}
  return rows.sort((a,b)=>a.period_start.localeCompare(b.period_start)||a.measure.localeCompare(b.measure));
}
