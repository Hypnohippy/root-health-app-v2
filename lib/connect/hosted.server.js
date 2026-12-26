import {timingSafeEqual} from "node:crypto";
import {syncDue} from "./daily.server.js";
import {workload} from "./workload.server.js";

function result(status){
  return new Response(null,{status,headers:{"Cache-Control":"private, no-store"}});
}

export function scheduledHandler({client,env=process.env,run=syncDue,clock=Date.now}){
  return async request=>{
    if(request.method!=="GET")return result(405);
    const secret=env.CRON_SECRET;
    if(!secret||secret.length<32||env.ROOT_CONNECT_SCHEDULE_ENABLED!=="1")return result(404);
    const expected=Buffer.from("Bearer "+secret);
    const supplied=Buffer.from(request.headers.get("authorization")||"");
    if(expected.length!==supplied.length||!timingSafeEqual(expected,supplied))return result(401);
    try{
      workload(env);
      if(env.NEXT_PUBLIC_SUPABASE_URL!=="https://witkwlgldxjwwxmpcyva.supabase.co")return result(503);
      const db=client();
      const until=clock()+60000;
      let failed=false;
      // Leave time for the final provider exchange, read and ledger transaction.
      for(let i=0;i<20&&clock()<until;i++){
        const job=await run(db);
        if(!job)break;
        if(!job.ok)failed=true;
      }
      return result(failed?503:204);
    }catch{return result(503)}
  };
}
