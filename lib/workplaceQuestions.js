export function priorTurns(turns,limit=6,size=800){
  return (Array.isArray(turns)?turns:[]).filter(t=>t&&["user","assistant"].includes(t.role)&&
    !t.interrupted&&!t.transcriptionFailed&&typeof t.content==="string"&&t.content.trim())
    .slice(-limit).map(({role,content})=>({role,content:content.trim().slice(0,size)}));
}

export function outputKind(question="",previous="draft"){
  if(/\b(board|directors?|trustees?)\b/i.test(question))return "board";
  if(/\b(next steps?|decide what|what (should|could) we (do|prioritise)|action plan|recommend(?:ed|ations?)?|save as action|intervention plan)\b/i.test(question))return "action";
  if(/\b(evidence|findings|analyse|analysis|compare|comparison|trend[s]?|what changed)\b/i.test(question))return "evidence";
  return /^(please )?(refine|revise|shorten|expand|rewrite|make (it|this)|clarify)\b/i.test(question)?previous:"draft";
}
export const draftTitles={board:"Board briefing",evidence:"Evidence report",draft:"Organisation document draft"};
export const draftLabels={board:"Accept and create board briefing",evidence:"Create evidence report",draft:"Create Document Draft"};
