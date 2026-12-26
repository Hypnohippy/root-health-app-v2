import {workload,exchange} from "./workload.server.js";
import {createHash,sign,createDecipheriv} from "node:crypto";
import {FeedError,parseSheet} from "./sheets.js";
const tokenURL="https://oauth2.googleapis.com/token";
const encode=value=>Buffer.from(JSON.stringify(value)).toString("base64url");
export const fingerprint=value=>createHash("sha256").update(JSON.stringify(value)).digest("hex");

export function reader(env=process.env){
  if(env.VERCEL||env.ROOT_CONNECT_WIF_PROVIDER||env.ROOT_CONNECT_WIF_READER||env.NODE_ENV==="production")return workload(env);
  if(env.ROOT_CONNECT_LOCAL_SHEETS_TOKEN&&env.NODE_ENV!=="production"&&!env.VERCEL){
    return {client_email:"root-connect-sheets-reader@root-connect-test.iam.gserviceaccount.com",
      shortLived:true};
  }
  try{
    const [iv,tag,data]=env.ROOT_CONNECT_READER.split(".").map(x=>Buffer.from(x,"base64"));
    const cipher=createDecipheriv("aes-256-gcm",Buffer.from(env.ROOT_CONNECT_KEY,"base64"),iv);
    cipher.setAuthTag(tag);
    const account=JSON.parse(Buffer.concat([cipher.update(data),cipher.final()]).toString());
    if(account.type==="service_account"&&account.client_email.endsWith(".iam.gserviceaccount.com")&&account.private_key)return account;
  }catch{}
  throw new FeedError("The dedicated Google reader is not configured.");
}

async function google(url,options,request){
  try{
    const response=await request(url,{...options,signal:AbortSignal.timeout(15000),redirect:"error",cache:"no-store"});
    if(response.status===429)throw new FeedError("Google is rate limiting requests. Retry later.");
    if(!response.ok)throw new FeedError("Check the Google reader, Viewer sharing, sheet link and tab.");
    let size=0;const chunks=[];
    for await(const part of response.body){
      size+=part.length;
      if(size>2000000)throw new FeedError("Use a smaller aggregate sheet.");
      chunks.push(part);
    }
    return JSON.parse(Buffer.concat(chunks).toString());
  }catch(e){
    if(e instanceof FeedError)throw e;
    throw new FeedError("Google did not respond successfully. Retry later.");
  }
}

export async function readGoogle(config,org,account=reader(),request=fetch,identity=async options=>(await import("@vercel/oidc")).getVercelOidcToken(options)){
  if(account.audience){
    const access=await exchange(account,identity,(url,options)=>google(url,options,request));
    return readWithAccessToken(config,org,access,request);
  }
  if(account.shortLived){
    return readWithAccessToken(config,org,process.env.ROOT_CONNECT_LOCAL_SHEETS_TOKEN,request);
  }
  const now=Math.floor(Date.now()/1000);
  const claims={iss:account.client_email,scope:"https://www.googleapis.com/auth/spreadsheets.readonly",aud:tokenURL,iat:now,exp:now+600};
  const payload=encode({alg:"RS256",typ:"JWT"})+"."+encode(claims);
  const assertion=payload+"."+sign("RSA-SHA256",Buffer.from(payload),account.private_key).toString("base64url");
  const token=await google(tokenURL,{method:"POST",body:new URLSearchParams({grant_type:"urn:ietf:params:oauth:grant-type:jwt-bearer",assertion})},request);
  return readWithAccessToken(config,org,token.access_token,request);
}

// Server-only. The caller supplies a fresh, Sheets-readonly token, never a browser credential.
export async function readWithAccessToken(config,org,accessToken,request=fetch){
  if(!accessToken)throw new FeedError("Google could not authorise the reader.");
  const url=new URL("https://sheets.googleapis.com/v4/spreadsheets/"+config.file+"/values:batchGet");
  url.search=new URLSearchParams({majorDimension:"COLUMNS",valueRenderOption:"UNFORMATTED_VALUE",dateTimeRenderOption:"SERIAL_NUMBER"}).toString();
  for(const range of ["A1",...Object.values(config.columns).map(c=>c+"2:"+c)])
    url.searchParams.append("ranges","'"+config.tab+"'!"+range);
  const {valueRanges}=await google(url,{headers:{Authorization:"Bearer "+accessToken}},request);
  if(!Array.isArray(valueRanges))throw new FeedError("Google returned no ranges.");
  const headers=valueRanges.slice(1).map(r=>r.values?.[0]?.[0]);
  if(headers.some(x=>typeof x!=="string"||!x.trim())||new Set(headers).size!==headers.length)
    throw new FeedError("Use distinct column headings on row 2.");
  const rows=parseSheet(config,org,[valueRanges[0],...valueRanges.slice(1).map(r=>({values:[r.values[0].slice(1)]}))]);
  return {schema:fingerprint(headers),rows};
}
