import {measures,keys,recordRows,validDate,today} from "./businessPeriods.js";
import {BUSINESS_EVENT_OPTIONS,INITIATIVE_OPTIONS} from "./learningCategories.js";
export {BUSINESS_EVENT_OPTIONS,INITIATIVE_OPTIONS};
export const columns={start:"Period start",end:"Period end",date:"Measurement date",
 ...Object.fromEntries(keys.map(k=>[k,measures[k][0]])),event:"Organisation event",initiative:"Initiative",when:"Event / initiative date"};
const normal=s=>String(s).toLowerCase().replace(/[^a-z]/g,"");
export function suggestMapping(headers){
 const names={agencyspend:"agency_spend",turnoverpercentage:"reported_turnover",staffdepartures:"departures",averageheadcount:"headcount",headcount:"headcount",agencyexpenditure:"agency_spend",turnover:"reported_turnover",employeeturnover:"reported_turnover",event:"event",eventdate:"when",measuredon:"date"};
 for(const [k,v] of Object.entries(columns)){names[normal(v)]=k;names[normal(k)]=k}
 return headers.map(h=>Object.hasOwn(names,normal(h))?names[normal(h)]:"");
}
const present=v=>v!=null&&String(v).trim()!=="";
const asDate=v=>v instanceof Date?new Date(Date.UTC(v.getFullYear(),v.getMonth(),v.getDate())).toISOString().slice(0,10):String(v??"").trim();
export function mapFile(lines,mapping,range,choices={}){
 const selected=mapping.filter(Boolean);
 if(new Set(selected).size!==selected.length)throw Error("Map each field only once.");
 const rows=[],context=[],unknown=new Map();
 for(const [i,line] of lines.entries()){
  const f={};
  mapping.forEach((k,j)=>{if(k&&present(line[j]))f[k]=line[j]});
  const start=asDate(f.start??(selected.includes("start")?null:range[0]));
  const end=asDate(f.end??(selected.includes("end")?null:range[1]));
  if(keys.some(k=>present(f[k]))){
   try{rows.push(...recordRows(f,start,end,asDate(f.date??end),"spreadsheet"))}
   catch(e){throw Error("Row "+(i+2)+". "+e.message)}
  }
  for(const kind of ["event","initiative"]){
   if(!present(f[kind]))continue;
   const options=kind==="event"?BUSINESS_EVENT_OPTIONS:INITIATIVE_OPTIONS;
   const id=kind+":"+String(f[kind]).trim();
   const title=choices[id]||options.find(x=>x.toLowerCase()===String(f[kind]).trim().toLowerCase());
   if(title==="skip")continue;
   if(!options.includes(title)){unknown.set(id,options);continue}
   const date=asDate(f.when??end);
   if(!validDate(date)||date>today())throw Error("Check event date on row "+(i+2));
   if(!context.some(x=>x.date===date&&x.kind===kind&&x.title===title))context.push({date,kind,title});
  }
 }
 if(!rows.length&&!context.length&&!unknown.size)throw Error("Map at least one measure or event.");
 return {rows,context,unknown:[...unknown]};
}
