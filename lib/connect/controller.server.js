import {createHmac,timingSafeEqual} from "node:crypto";
import {activationQuote} from "../rootConnect.js";
import {FeedError,sheetConfig} from "./sheets.js";
import {readGoogle,reader} from "./google.server.js";

const messages={
  "Missing prior periods":"Previously imported periods are missing. Restore them in Sheets before syncing. Root retained the original figures.",
  "Coverage conflict":"An existing measurement owns part of this period. Review history first.",
  "File already assigned":"This spreadsheet is already assigned. Use a separate employer file.",
  "Mapping changed":"Mapped headings changed. Restore the original headings or review the source.",
  "Stale connection":"Connection changed. Refresh the list and preview again.",
  "Coverage required":"Active employer coverage is required."
};
const uuid=value=>typeof value==="string"&&/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/.test(value);
export function createConnectHandler({authorise,client,read=readGoogle,getReader=reader,secret=()=>process.env.ROOT_CONNECT_KEY}){
  return async request=>{
    const reply=(body,status=200)=>Response.json(body,{status,headers:{"Cache-Control":"private, no-store"}});
    try{
      const access=await authorise(request);
      if(!access.authorised||!access.user?.email_confirmed_at||!uuid(access.user.id))return reply({error:"Verified Root administrator required."},403);
      const actor=access.user.id;
      const raw=await request.text();
      if(raw.length>8192)return reply({error:"Reduce the mapping size."},413);
      const input=JSON.parse(raw);
      const {org,op,cid=null}=input;
      const db=client();
      if(op==="employers"){
        const {data,error}=await db.from("organisations").select("id,name").order("name");
        if(error)throw error;
        let email=null;
        try{email=getReader().client_email}catch{}
        return reply({employers:data,email});
      }
      if(!uuid(org)||(cid!==null&&!uuid(cid)))throw new FeedError("Select an employer and connection.");
      const {data,error}=await db.from("root_connections")
        .select("id,config,revision,through_date,last_success,last_error,disconnected_at,daily_zone,next_run,last_attempt")
        .eq("organisation_id",org).order("approved_at",{ascending:false});
      if(error)throw error;
      if(op==="list")return reply({connections:data});
      const current=data.find(x=>x.id===cid&&!x.disconnected_at);
      if((cid&&!current)||!["disconnect","preview","apply","schedule","pause"].includes(op)||(!cid&&!["preview","apply"].includes(op)))
        throw new FeedError("Refresh and select an active connection.");
      async function run(operation,extra={}){
        const result=await db.rpc("root_connect_run",{org,actor,op:operation,cid,expected:current?.revision??null,
          cfg:null,header:null,entries:null,fee:null,...extra});
        if(result.error)throw new FeedError(Object.hasOwn(messages,result.error.message)?messages[result.error.message]:
          "The connection could not be updated. Refresh and check its status.");
        return result.data;
      }
      if(op==="disconnect"||op==="pause")return reply(await run(op));
      if(input.authorised!==true)throw new FeedError("Confirm employer permission to read these aggregates.");
      if(op==="schedule"){
        if(input.dailyConsent!==true||typeof input.zone!=="string"||input.zone.length>80)
          throw new FeedError("Confirm automatic updates and the employer time zone.");
        return reply(await run(op,{cfg:{zone:input.zone}}));
      }
      if(!current&&input.commercial!==true)throw new FeedError("Confirm commercial approval first.");
      const cfg=sheetConfig(current?.config||input);
      const fee=activationQuote("spreadsheet").pence;
      const key=secret();
      if(!key)throw new FeedError("The secure reader is not configured.");
      const expires=op==="preview"?Date.now()+600000:input.expires;
      let feed;
      try{
        feed=await read(cfg,org);
        const args={cfg,fee,entries:feed.rows,header:feed.schema};
        const summary=await run("preview",args);
        const digest=createHmac("sha256",key).update(JSON.stringify(["preview-v1",actor,org,cid,current?.revision,expires,args,summary])).digest();
        if(op==="preview")return reply({summary,rows:feed.rows,expires,proof:digest.toString("hex")});
        if(!Number.isSafeInteger(expires)||expires<=Date.now()||typeof input.proof!=="string"||
          !/^[a-f0-9]{64}$/.test(input.proof)||!timingSafeEqual(digest,Buffer.from(input.proof,"hex")))
          throw new FeedError("Preview expired or data changed. Preview the sheet again.");
        return reply({summary:await run("apply",args)});
      }catch(e){
        if(current)await run("failed").catch(()=>{});
        throw e;
      }
    }catch(error){
      return error instanceof FeedError?reply({error:error.message},409):reply({error:"Unable to confirm the operation. Refresh before retrying."},503);
    }
  };
}
