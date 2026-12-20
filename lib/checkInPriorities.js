// Difficulty only. Never include optional responses in the core wellbeing index.
export const optionalMeasures = [
  ["work_output","Productivity","Getting my intended work done","Review interruptions and competing priorities"],
  ["managing","Manager confidence","Feeling confident managing others","Offer managers coaching and peer support"],
  ["workload","Workload and time pressure","Managing workload and deadlines","Review workload and deadlines"],
  ["mistreatment","Workplace bullying and harassment","Impact of bullying or harassment at work","Review confidential support and safe reporting routes"],
  ["conflict","Workplace conflict","Dealing with conflict at work","Offer independent conflict support"],
  ["caring","Family and caring pressures","Balancing work and caring responsibilities","Review flexible working options"],
  ["change","Organisational change","Adapting to changes at work","Review change communication and support"],
  ["support","Management support","Getting support from my manager","Review access to manager check-ins"],
  ["belonging","Isolation and belonging","Feeling included and connected","Offer inclusive team connection opportunities"],
  ["money","Financial pressure","Coping with financial pressure","Offer confidential money guidance"],
  ["access","Accessibility and adjustments","Getting the adjustments I need","Review access to workplace adjustments"],
].map(([key,priority,question,action])=>({key:key+"_difficulty",priority,question,action,
  label:priority==="Productivity"?"Perceived productivity difficulty":priority==="Workplace bullying and harassment"?"Reported impact of bullying or harassment":priority+" difficulty"}));

export function optionalScore(row,key){
  const n=row?.optional_scores?.[key];
  return Number.isInteger(n)&&n>=0&&n<=10?n:null;
}

export function optionalEvidence(histories){
  const groups=Array.from(histories);
  const mean=values=>Number((values.reduce((a,b)=>a+b,0)/values.length).toFixed(1));
  return optionalMeasures.flatMap(({key,label,action})=>{
    const answers=groups.map(rows=>rows.filter(row=>optionalScore(row,key)!==null && Number.isFinite(Date.parse(row.created_at)))
      .sort((a,b)=>Date.parse(a.created_at)-Date.parse(b.created_at))).filter(rows=>rows.length);
    if(answers.length<5)return [];
    const pairs=answers.filter(rows=>Date.parse(rows.at(-1).created_at)>Date.parse(rows[0].created_at));
    const current=mean(answers.map(rows=>optionalScore(rows.at(-1),key)));
    const change=pairs.length<5?null:mean(pairs.map(rows=>optionalScore(rows.at(-1),key)-optionalScore(rows[0],key)));
    return [{key,label,current,change,recommendation:current>=7||change>0?action+". Review the same difficulty after delivery.":null}];
  });
}
export const interpretation="Optional scores describe reported difficulty only. They cannot establish incidents, causes, actual productivity or customer satisfaction. Only employer figures can establish business output or customer satisfaction.";
