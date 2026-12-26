import {FeedError} from "./sheets.js";

const failure=()=>new FeedError("Google workload authentication unavailable. Check the authorised deployment.");
export function workload(env){
  const audience=env.ROOT_CONNECT_WIF_PROVIDER;
  const client_email=env.ROOT_CONNECT_WIF_READER;
  if(env.VERCEL!=="1"||env.VERCEL_ENV!=="production"||env.NODE_ENV!=="production"||
     audience!=="//iam.googleapis.com/projects/225742660426/locations/global/workloadIdentityPools/root-connect/providers/root-v2"||
     client_email!=="root-connect-sheets-reader@root-connect-prod-1092451795.iam.gserviceaccount.com")throw failure();
  return {audience,client_email};
}

// Google validates the signed issuer, audience and deployment claims against the pool policy.
export async function exchange(account,getIdentity,post){
  try{
    const subjectToken=await getIdentity({audience:"https:"+account.audience});
    if(!subjectToken)throw failure();
    const grant=await post("https://sts.googleapis.com/v1/token",{
      method:"POST",headers:{"Content-Type":"application/json"},
      body:JSON.stringify({audience:account.audience,subjectToken,
        grantType:"urn:ietf:params:oauth:grant-type:token-exchange",
        requestedTokenType:"urn:ietf:params:oauth:token-type:access_token",
        subjectTokenType:"urn:ietf:params:oauth:token-type:jwt",
        scope:"https://www.googleapis.com/auth/cloud-platform"})
    });
    if(!grant.access_token)throw failure();
    const reader=await post("https://iamcredentials.googleapis.com/v1/projects/-/serviceAccounts/"+account.client_email+":generateAccessToken",{
      method:"POST",headers:{"Content-Type":"application/json",Authorization:"Bearer "+grant.access_token},
      body:JSON.stringify({scope:["https://www.googleapis.com/auth/spreadsheets.readonly"],lifetime:"600s"})
    });
    if(!reader.accessToken||!(Date.parse(reader.expireTime)>Date.now()+30000))throw failure();
    return reader.accessToken;
  }catch{throw failure()}
}
