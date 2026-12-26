import {sheetConfig} from "./sheets.js";
import {readGoogle} from "./google.server.js";

// One claim per transaction. Network activity never holds a database lock.
export async function syncDue(db,read=readGoogle){
  const {data:job,error}=await db.rpc("root_connect_due",{});
  if(error)throw Error("Unable to claim scheduled connections.");
  if(!job)return null;
  const args={org:job.organisation_id,actor:job.daily_by,cid:job.id,expected:job.revision,fee:null};
  try{
    const cfg=sheetConfig(job.config);
    const feed=await read(cfg,args.org);
    const result=await db.rpc("root_connect_run",{...args,op:"daily",cfg,header:feed.schema,entries:feed.rows});
    if(result.error)throw Error("Review required");
    return {ok:true,...result.data};
  }catch{
    // Do not write provider responses, file links, credentials or cell values into logs.
    await db.rpc("root_connect_run",{...args,op:"failed",cfg:null,header:null,entries:null});
    return {ok:false};
  }
}

// Private worker only. Polling observes the durable due time even after a restart.
export async function runDailyWorker(db,{read=readGoogle,signal,interval=60000,report=()=>{}}={}){
  const {setTimeout:wait}=await import("node:timers/promises");
  while(!signal?.aborted){
    try{
      for(let i=0;i<20&&!signal?.aborted;i++){
        const result=await syncDue(db,read);
        if(!result)break;
        report(result);
      }
    }catch{report({ok:false,worker:true})}
    if(!signal?.aborted)await wait(interval,null,{signal}).catch(e=>{if(e.name!=="AbortError")throw e});
  }
}
