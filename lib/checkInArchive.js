import {resolvePersonalRootContext} from "./personalRootContext.js";

export const coreHistory = ["stress","sleep","recovery","energy","mood","focus","burnout"];
export async function checkInPage(client,identity,page,resolve=resolvePersonalRootContext){
  const {ok,context}=await resolve({client});
  if(!ok||!context?.profileKey||context.profileKey!==identity.profileKey||
    !context.userId||context.userId!==identity.userId||!Number.isSafeInteger(page)||page<0)
    throw Error("Profile unavailable");
  const start=20*page;
  const {data,error}=await client.from("wellbeing_assessments")
    .select(["id","created_at","assessment_type","optional_scores",...coreHistory.map(k=>k+"_score")].join(","))
    .eq("profile_key",context.profileKey)
    .order("created_at",{ascending:false}).order("id",{ascending:false})
    .range(start,start+20);
  if(error||!data)throw Error("History unavailable");
  return {rows:data.slice(0,20),more:data.length>20,page};
}
