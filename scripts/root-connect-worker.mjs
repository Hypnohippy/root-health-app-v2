import {createClient} from "@supabase/supabase-js";
import {runDailyWorker} from "../lib/connect/daily.server.js";
import {reader} from "../lib/connect/google.server.js";

// Local process only. No public cron route. Never fall back to a hosted database.
const url=new URL(process.env.NEXT_PUBLIC_SUPABASE_URL);
if(!["127.0.0.1","localhost","[::1]"].includes(url.hostname)||process.env.VERCEL||
  process.env.NODE_ENV==="production"||!reader().shortLived)
  throw Error("Use an isolated local database and a temporary Google test reader.");
const db=createClient(url.origin,process.env.SUPABASE_SERVICE_ROLE_KEY,{
  auth:{autoRefreshToken:false,persistSession:false,detectSessionInUrl:false}
});
const stop=new AbortController();
for(const name of ["SIGINT","SIGTERM"])process.once(name,()=>stop.abort());
const remaining=Date.parse(process.env.ROOT_CONNECT_LOCAL_EXPIRES)-Date.now()-30000;
if(!Number.isFinite(remaining)||remaining<=0||remaining>3600000)
  throw Error("A valid short-lived token expiry is required.");
const expiry=setTimeout(()=>stop.abort(),remaining);
try{
  await runDailyWorker(db,{signal:stop.signal,report:result=>{
    console.log(result.ok?"Completed scheduled import.":"Scheduled sync requires review.");
  }});
}finally{clearTimeout(expiry)}
