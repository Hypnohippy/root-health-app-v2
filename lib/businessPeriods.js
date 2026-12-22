import {BUSINESS_EVENT_OPTIONS,INITIATIVE_OPTIONS} from "./learningCategories.js";
// Date-only reporting. Inclusive ranges, never prorate event totals.
export const measures = {
  sickness_days: ["Sickness days","days"], departures: ["Staff departures","people"],
  agency_spend: ["Agency expenditure","GBP"], overtime_hours: ["Overtime","hours"],
  vacancies: ["Vacancies","posts"], headcount: ["Average workforce","people"], reported_turnover:["Reported turnover","%"]
};
export const keys = Object.keys(measures);
export const today = () => new Date().toISOString().slice(0,10);
const iso = d => d.toISOString().slice(0,10);
export const validDate = s => typeof s === "string" && /^\d{4}-\d\d-\d\d$/.test(s) &&
  Number.isFinite(Date.parse(s)) && iso(new Date(s)) === s;
export const shift = (s,n) => iso(new Date(Date.parse(s)+n*86400000));
const days = (a,b) => (Date.parse(b)-Date.parse(a))/86400000+1;
const month = (s,n=0) => iso(new Date(Date.UTC(+s.slice(0,4), +s.slice(5,7)-1+n,1)));
export function windowFor(kind,anchor,financial=4) {
  if (!validDate(anchor)) return null;
  if (kind==="week") {
    const start=shift(anchor,-((new Date(anchor).getUTCDay()+6)%7));
    return [start,shift(start,6)];
  }
  if(kind==="rolling") {
    const next=shift(anchor,1);
    const first=month(next,-12);
    return [shift(first,Math.min(+next.slice(8),+shift(month(first,1),-1).slice(8))-1),anchor];
  }
  const m=+anchor.slice(5,7);
  const count=kind==="quarter"?3:kind==="month"?1:12;
  const start=month(anchor,-((m-(kind==="financial"?Number(financial):1)+12)%count));
  return [start,shift(month(start,count),-1)];
}
export function preceding([a,b],kind,financial) {
  return kind==="custom"?[shift(a,-days(a,b)),shift(a,-1)]:windowFor(kind,shift(a,-1),financial);
}
export function around(date,length) {
  if(typeof length==="string" && length.endsWith("m")){
    const n=Number(length.slice(0,-1));
    const first=month(date),post=first===date?first:month(date,1);
    return [[month(first,-n),shift(first,-1)],[post,shift(month(post,n),-1)]];
  }
  return [[shift(date,-length),shift(date,-1)],[date,shift(date,length-1)]];
}
const blank = x=>x==null || String(x).trim()==="";
export function recordRows(values,start,end,measured=end,source="manual") {
  const out=[];
  for (const measure of keys) {
    if(blank(values[measure]))continue;
    const amount=String(values[measure]).trim();
    if(!/^\d{1,14}(\.\d{1,2})?$/.test(amount) || (["vacancies","departures"].includes(measure)&&!Number.isInteger(+amount)))
      throw Error("Check the value for "+measures[measure][0]+". Use non-negative numbers and whole counts.");
    const from=measure==="vacancies"?end:start;
    if(![from,end,measured].every(validDate)||from>end||end>measured||measured>today())
      throw Error("Check the reporting dates. Measurement must be on or after the period end and no later than today.");
    out.push({measure,period_start:from,period_end:end,measured_on:measured,amount:+amount,source});
  }
  if(!out.length)throw Error("Enter at least one measurement.");
  return out;
}
export function importHistory(records) {
  const aliases={periodstart:"start",periodend:"end",measurementdate:"date",measuredon:"date",
    sicknessdays:"sickness_days",staffdepartures:"departures",departures:"departures",agencyspend:"agency_spend",
    agencyexpenditure:"agency_spend",overtimehours:"overtime_hours",vacancies:"vacancies",
    averageworkforce:"headcount",averageheadcount:"headcount",headcount:"headcount"};
  return records.flatMap((row,i)=>{
    const fields={};
    for(const [key,val] of Object.entries(row)){
      const col=aliases[key.toLowerCase().replace(/[^a-z]/g,"")];
      if(!col)continue;
      fields[col]=val instanceof Date ? iso(new Date(Date.UTC(val.getFullYear(),val.getMonth(),val.getDate()))):val;
    }
    try{return recordRows(fields,fields.start,fields.end,blank(fields.date)?fields.end:fields.date,"spreadsheet");}
    catch(e){throw Error("Row "+(i+2)+". "+e.message);}
  });
}
export function validateBatch(existing,entries){
  if(!entries.length || entries.length>3000)throw Error("Choose between 1 and 3,000 measurements.");
  const active=existing.filter(r=>!r.replaced_at&&!entries.some(e=>e.supersedes===r.id));
  for(const r of entries){
    if(active.some(x=>x.measure===r.measure&&x.period_start<=r.period_end&&x.period_end>=r.period_start))
      throw Error(measures[r.measure][0]+" overlaps existing coverage ending or including "+r.period_start+". Use Correct in history.");
    active.push(r);
  }
}
const round=n=>n==null?null:Math.round(n*10000)/10000;
const compare=(x,y)=>x==null||y==null?null:{difference:round(y-x),percent:x===0?null:round((y-x)*100/x)};
function equalMonths(a,b){
  const months=([start,end])=>{
    const next=shift(end,1);
    if(!start.endsWith("-01")||!next.endsWith("-01"))return null;
    return 12*(+next.slice(0,4)- +start.slice(0,4))+(+next.slice(5,7)- +start.slice(5,7));
  };
  return months(a)!=null&&months(a)===months(b);
}
export function performance(data,before,after){
  const rows=data.rows.filter(r=>!r.replaced_at).sort((a,b)=>b.period_end.localeCompare(a.period_end));
  const latest={};
  function period([from,to]){
    const length=days(from,to), items={};
    for(const key of keys){
      const all=rows.filter(r=>r.measure===key);
      latest[key]??=all.length?{value:all[0].amount,date:all[0].measured_on,end:all[0].period_end}:null;
      if(key==="reported_turnover"){const match=all.find(r=>r.period_start===from&&r.period_end===to);items[key]={value:match?.amount??null,complete:!!match};continue;}
      if(key==="vacancies"){
        const snapshot=all.find(r=>r.period_end<=to);
        items[key]={value:snapshot?.amount??null,date:snapshot?.period_end,complete:!!snapshot&&snapshot.period_end>=from};
        continue;
      }
      let sum=0,covered=0,split=false;
      for(const r of all){
        if(r.period_end<from||r.period_start>to)continue;
        if(key!=="headcount"&&(r.period_start<from||r.period_end>to)){split=true;continue;}
        const d=days(r.period_start<from?from:r.period_start,r.period_end>to?to:r.period_end);
        sum+=r.amount*(key==="headcount"?d:1);
        covered+=d;
      }
      items[key]={value:covered?round(key==="headcount"?sum/covered:sum):null,
        covered,complete:covered===length,split};
    }
    const staff=items.headcount;
    const exposure=staff.complete&&staff.value>0?staff.value*length:null;
    for(const key of keys.slice(0,4)){
      const item=items[key];
      item.per100Per30Days=item.complete&&exposure?round(item.value*3000/exposure):null;
    }
    items.turnover={value:items.departures.complete&&exposure?round(items.departures.value*100/staff.value):null};
    items.turnover.basis=items.turnover.value!=null?"Calculated":items.reported_turnover.complete?"Reported":null;
    items.turnover.value??=items.reported_turnover.value;
    items.turnover.complete=items.turnover.value!=null;
    return {from,to,length,items};
  }
  const a=period(before), b=period(after);
  const changes={},estimates={};
  const separate=a.to<b.from;
  const cost=(data.costs||[]).filter(c=>c.effective_on<=b.from).sort((x,y)=>y.effective_on.localeCompare(x.effective_on)||y.id-x.id)[0];
  for(const key of [...keys,"turnover"]){
    const x=a.items[key],y=b.items[key];
    if(x.basis!==y.basis||!separate||!x.complete||!y.complete)continue;
    const raw=compare(x.value,y.value);
    const normalised=compare(x.per100Per30Days,y.per100Per30Days);
    changes[key]={...raw,normalised};
    const field={sickness_days:"sickness",departures:"departure",overtime_hours:"overtime"}[key];
    // Apply one dated price to both windows. Do not add overlapping cost drivers.
    if(field && cost?.[field]!=null && (a.length===b.length||equalMonths(before,after)))
      estimates[key]={gbp:round(-raw.difference*cost[field]),price:cost[field],effective:cost.effective_on};
  }
  return {latest,before:a,after:b,changes,estimates};
}
export function evidenceText(data,selection){
  if(!data?.rows?.length&&!data?.context?.length)return "";
  const end=today(),recent=windowFor("rolling",end);
  const compareRange=(a,b)=>performance(data,a,b);
  const current=compareRange(preceding(recent,"rolling"),recent);
  const event=data.events?.find(e=>e.date&&e.date<=end);
  const markers={adoption:data.adoption,delivery:event?.date};
  const comparisons={};
  if(selection&&[...keys,"turnover"].includes(selection.measure)&&validDate(selection.date)&&selection.date<=end){
    const choices=[
      ...(data.events||[]).filter(e=>!e.status||["delivered","partially_delivered"].includes(e.status)).map(e=>({...e,kind:"Intervention"})),
      ...(data.context||[]).filter(e=>e.kind==="initiative"),
      {kind:"Adoption",title:"Root",date:data.adoption}
    ];
    const marker=choices.find(e=>e.kind===selection.kind&&e.date===selection.date&&e.title===selection.title);
    if(marker){
      const {kind,date,title}=marker;
      comparisons.selected={kind,date,title,measure:selection.measure,...performance(data,...around(date,"3m"))};
    }
  }
  if(Array.isArray(selection)&&selection.length===4&&selection.every(validDate)&&
      selection[0]<=selection[1]&&selection[1]<selection[2]&&selection[2]<=selection[3]){
    comparisons.selected=performance(data,selection.slice(0,2),selection.slice(2));
  }
  for(const [name,d] of Object.entries(markers)){
    if(!validDate(d))continue;
    const {before,after,changes,estimates}=compareRange(...around(d,"3m"));
    comparisons[name]={date:d,fullMonthsEachSide:3,changes,estimates,coverage:[before.items,after.items]};
  }
  return "\nEmployer business periods (authoritative for dated figures, supersede undated review figures). "+
    "Only compare complete coverage. Vacancies are snapshots. Turnover is a period percentage, differences in percentage points. "+
    "Use per100Per30Days for different durations or headcounts. Estimates use one employer price per driver. Never sum estimates or infer causation. "+
    "Missing values are unknown. Do not infer unprovided periods. "+JSON.stringify({latestRecorded:latestFigures(data),current,comparisons,context:(data.context||[]).filter(x=>validDate(x.date)&&["initiative","event"].includes(x.kind)).sort((a,b)=>b.date.localeCompare(a.date)).slice(0,30).map(({kind,date,title})=>({kind,date,title:(kind==="event"?BUSINESS_EVENT_OPTIONS:INITIATIVE_OPTIONS).includes(title)?title:undefined}))});
}

export function latestComparison(data,key){
  if(!data?.rows?.length)return null;
  const relevant=data.rows.filter(r=>!r.replaced_at&&(key==="turnover"?["reported_turnover","departures"].includes(r.measure):r.measure===key))
    .sort((a,b)=>b.period_end.localeCompare(a.period_end));
  if(!relevant.length)return null;
  const last=relevant[0],end=last.period_end;
  const later=[last.period_start,end];
  const earlier=preceding(later,["month","quarter","year","week"].find(f=>windowFor(f,end).join()===later.join())||"custom");
  const result=performance(data,earlier,later);
  const now=result.after.items[key],prior=result.before.items[key],delta=result.changes[key];
  return {now,prior,delta,later,earlier,end,result};
}

export function latestFigures(data){
  const figures={};
  for(const key of [...keys,"turnover"]){
    const pair=latestComparison(data,key);
    if(!pair)continue;
    const {now,prior,delta,later,earlier,end}=pair;
    figures[key]={date:end,period:later,current:now.complete?now.value:null,
      previous:delta?prior.value:null,previousPeriod:delta?earlier:null,
      basis:now.basis,change:delta?.difference??null};
  }
  return figures;
}
