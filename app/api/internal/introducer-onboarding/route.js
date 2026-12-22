import { NextResponse } from "next/server";
import { isIntroducerDeployment } from "../../../../lib/introducerRestrictedActions.server.js";
import { getSupabaseServerKeyIfConfigured } from "../../../../lib/supabaseServerKey.server.js";
import { createSupabaseKeyCompatibleClient } from "../../../../lib/supabaseKeyCompatibleClient.js";
import { INTRODUCER_PREVIEW_PROJECT_ID, INTRODUCER_PREVIEW_SUPABASE_REF, introducerCustomerOrigin, introducerInternalRequestHostAllowed, openActivationLink, parseExactHttpsOrigins, replacementDisposition, sealActivationLink, validatePreviewActivationLink, validatePreviewDeployment, verifyOnboardingAssertion, verifyPartnerSuccessAssertion } from "../../../../lib/professionalIntroducerOnboarding.server.js";
import { familyHubActivityCaptureEnabled, familyHubEnabled, familyHubPilotUserIds } from "../../../../lib/familyHubSession.server.js";

export const runtime="nodejs";
const reply=(body,status=200)=>NextResponse.json(body,{status,headers:{"Cache-Control":"no-store"}});

function clients() {
  if(!isIntroducerDeployment() || process.env.PROFESSIONAL_INTRODUCER_DEMO_ENABLED!=="true") throw new Error("Introducer Preview is not verified.");
  validatePreviewDeployment(process.env);
  const url=String(process.env.NEXT_PUBLIC_SUPABASE_URL || "");
  const key=getSupabaseServerKeyIfConfigured();
  if(!url || !key) throw new Error("Introducer Preview credentials are unavailable.");
  return createSupabaseKeyCompatibleClient(url,key,{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}});
}

async function event(db,onboardingId,eventType,actorUserId=null) {
  const {error}=await db.from("professional_introducer_onboarding_events").insert({onboarding_id:onboardingId,event_type:eventType,actor_user_id:actorUserId,details:{}});
  if(error) throw new Error("Onboarding audit event could not be recorded.");
}

export async function POST(request) {
  if(!introducerInternalRequestHostAllowed(request,process.env)) return reply({error:"Not found."},404);
  const raw=await request.text();
  if(raw.length>20000) return reply({error:"Request too large."},413);
  let body; try { body=JSON.parse(raw); } catch { body={}; }
  const bearer=request.headers.get("authorization")?.match(/^Bearer (.+)$/)?.[1];
  if(!bearer || bearer!==body.assertion) return reply({error:"Signed Root onboarding assertion required."},401);
  const secret=String(process.env.ROOT_INTRODUCER_ONBOARDING_SHARED_SECRET || "");
  const readOnlyPartnerAction=["partner_success_summary","partner_success_learning_aggregate"].includes(body.action);
  const assertion=readOnlyPartnerAction
    ? verifyPartnerSuccessAssertion(bearer,secret)
    : verifyOnboardingAssertion(bearer,secret);
  if(!assertion || assertion.action!==body.action || !["preflight","prepare","replace","sent","revoke","partner_success_summary","partner_success_learning_aggregate"].includes(body.action)) return reply({error:"Invalid or expired Root onboarding assertion."},401);
  let db;
  try { db=clients(); } catch { return reply({error:"Introducer onboarding service is unavailable."},503); }
  try {
    if(readOnlyPartnerAction) {
      if(!familyHubEnabled(process.env) || !familyHubActivityCaptureEnabled(process.env)) return reply({error:"Partner activity reporting is not enabled."},404);

      if(body.action==="partner_success_learning_aggregate") {
        const now=new Date();
        const permittedHubUsers=familyHubPilotUserIds(process.env);
        const {data:grants,error:grantError}=await db.from("professional_introducer_demo_access")
          .select("id,user_id,commercial_introducer_id").is("revoked_at",null).gt("expires_at",now.toISOString())
          .not("commercial_introducer_id","is",null).not("demo_organisation_id","is",null).limit(5001);
        if(grantError || !Array.isArray(grants) || grants.length>5000) return reply({error:"The learning interest summary is unavailable."},503);
        const {data:mappings,error:mappingError}=await db.from("professional_introducer_onboarding")
          .select("commercial_introducer_id,user_id,access_grant_id,state").eq("state","activated").limit(5001);
        if(mappingError || !Array.isArray(mappings) || mappings.length>5000) return reply({error:"The learning interest summary is unavailable."},503);
        const mappingByGrant=new Map(mappings.map(mapping=>[mapping.access_grant_id,mapping]));
        const activeByGrant=new Map(grants.filter(grant=>{
          const mapping=mappingByGrant.get(grant.id);
          return mapping && mapping.state==="activated" && mapping.commercial_introducer_id===grant.commercial_introducer_id &&
            mapping.user_id===grant.user_id && permittedHubUsers.has(String(grant.user_id||"").toLowerCase());
        }).map(grant=>[grant.id,grant.user_id]));
        const {data:events,error:eventError}=await db.from("professional_introducer_hub_activity_events")
          .select("user_id,access_grant_id,event_type,topic_id,format_id,created_at")
          .gte("created_at",new Date(now.getTime()-365*24*60*60*1000).toISOString())
          .in("event_type",["topic_explored","guidance_requested","learning_interest","paid_webinar_interest"])
          .order("created_at",{ascending:false}).limit(5001);
        if(eventError || !Array.isArray(events) || events.length>5000) return reply({error:"The learning interest summary is unavailable."},503);
        const groups=new Map();
        for(const item of events) {
          if(activeByGrant.get(item.access_grant_id)!==item.user_id) continue;
          const key=[item.event_type,item.topic_id||"",item.format_id||""].join("|");
          if(!groups.has(key)) groups.set(key,{signal:item.event_type,topicId:item.topic_id||null,formatId:item.format_id||null,consultantIds:new Set()});
          groups.get(key).consultantIds.add(item.user_id);
        }
        const minimumDistinctConsultants=5;
        const signals=[...groups.values()].filter(group=>group.consultantIds.size>=minimumDistinctConsultants).map(group=>({
          signal:group.signal,topicId:group.topicId,formatId:group.formatId,distinctConsultants:group.consultantIds.size,
        }));
        return reply({readOnly:true,asOf:now.toISOString(),windowDays:365,minimumDistinctConsultants,
          groupsSuppressed:[...groups.values()].some(group=>group.consultantIds.size<minimumDistinctConsultants),signals});
      }

      const {data:existing,error:lookupError}=await db.from("professional_introducer_onboarding").select("commercial_introducer_id,user_id,access_grant_id,state")
        .eq("commercial_introducer_id",assertion.introducerId).maybeSingle();
      if(lookupError || !existing || existing.commercial_introducer_id!==assertion.introducerId ||
         existing.user_id!==assertion.demoUserId || existing.access_grant_id!==assertion.demoGrantId || existing.state!=="activated" ||
         !familyHubPilotUserIds(process.env).has(String(existing.user_id||"").toLowerCase())) {
        return reply({error:"The verified introducer identity mapping is unavailable."},404);
      }
      const now=new Date();
      const {data:grant,error:grantError}=await db.from("professional_introducer_demo_access").select("id,user_id,expires_at,revoked_at,demo_organisation_id")
        .eq("id",assertion.demoGrantId).eq("user_id",assertion.demoUserId).is("revoked_at",null).gt("expires_at",now.toISOString()).maybeSingle();
      if(grantError || !grant || grant.demo_organisation_id===null) return reply({error:"The active demonstration grant could not be verified."},403);
      const {data:events,error:eventError}=await db.from("professional_introducer_hub_activity_events")
        .select("id,event_type,topic_id,format_id,request_category,request_text,created_at")
        .eq("user_id",assertion.demoUserId).eq("access_grant_id",assertion.demoGrantId)
        .gte("created_at",new Date(now.getTime()-365*24*60*60*1000).toISOString())
        .order("created_at",{ascending:false}).limit(200);
      if(eventError || !Array.isArray(events)) return reply({error:"Partner activity is unavailable."},503);
      const lastSessionAt=events.find(item=>item.event_type==="session_started")?.created_at||null;
      return reply({readOnly:true,asOf:now.toISOString(),windowDays:365,lastSessionAt,events:events.map(item=>({
        id:item.id,type:item.event_type,topicId:item.topic_id,formatId:item.format_id,requestCategory:item.request_category,
        requestText:item.request_text,occurredAt:item.created_at,
      }))});
    }

    const {data:existing,error:lookupError}=await db.from("professional_introducer_onboarding").select("*")
      .eq("commercial_introducer_id",assertion.introducerId).maybeSingle();
    if(lookupError) throw lookupError;

    // Read-only collision check before Root creates an in-progress invitation.
    // Requires the same signed, short-lived Root assertion as actual prepare.
    // Never create a user, link an existing user, or send an email here.
    if(body.action==="preflight") {
      const signedOrigin=assertion.activationOrigin || assertion.customerOrigin;
      let expectedOrigin;
      try { expectedOrigin=introducerCustomerOrigin(process.env); }
      catch { return reply({error:"Introducer customer activation domain is not configured."},503); }
      if(signedOrigin!==expectedOrigin ||
         assertion.customerVercelProjectId!==INTRODUCER_PREVIEW_PROJECT_ID ||
         assertion.customerSupabaseProjectRef!==INTRODUCER_PREVIEW_SUPABASE_REF) {
        return reply({error:"Signed activation destination does not match the isolated Introducer project."},403);
      }
      // A replacement may reuse ONLY the same verified invitation identity,
      // with the exact Root-signed introducer and email, no grant, and expired state.
      if(assertion.replacement===true && existing) {
        const eligible=["sent","delivery_uncertain","link_prepared"].includes(existing.state) &&
          !existing.access_grant_id && Date.parse(existing.activation_expires_at || "")<=Date.now() &&
          existing.contact_email?.toLowerCase()===assertion.recipientEmail.toLowerCase();
        if(!eligible || !existing.user_id) return reply({code:"onboarding_exists",error:"Existing invitation requires review before replacement."},409);
        const {data:known,error:knownError}=await db.auth.admin.getUserById(existing.user_id);
        if(knownError || known?.user?.email?.toLowerCase()!==assertion.recipientEmail.toLowerCase() ||
           known.user.user_metadata?.professional_introducer_invite!==true ||
           known.user.user_metadata?.commercial_introducer_id!==assertion.introducerId)
          return reply({code:"existing_account",error:"Existing Preview identity is not verified for this introducer."},409);
        return reply({eligible:true,existingInvitedUser:true,verified:!!known.user.email_confirmed_at});
      }
      if(existing) return reply({code:"onboarding_exists",error:"Introducer onboarding already exists in Preview."},409);
      for(let page=1;page<=50;page++) {
        const {data:users,error:userError}=await db.auth.admin.listUsers({page,perPage:1000});
        if(userError || !Array.isArray(users?.users)) return reply({error:"Preview identities could not be verified."},503);
        if(users.users.some(user=>user.email?.toLowerCase()===assertion.recipientEmail.toLowerCase())) {
          return reply({code:"existing_account",error:"This recipient already has a verified or existing Preview account. Existing-account linking requires separate consent."},409);
        }
        if(users.users.length<1000) return reply({eligible:true});
      }
      return reply({error:"Preview identity search could not confirm uniqueness."},503);
    }

    if(body.action==="prepare" || body.action==="replace") {
      let activationOrigin;
      const signedActivationOrigin=assertion.activationOrigin || assertion.customerOrigin;
      const previewUrl=new URL(String(process.env.ROOT_AUTH_PREVIEW_URL || ""));
      const previewOrigins=parseExactHttpsOrigins(process.env.ROOT_INTRODUCER_PREVIEW_ALLOWED_ORIGINS);
      if(signedActivationOrigin===previewUrl.origin && previewOrigins.has(previewUrl.origin)) activationOrigin=previewUrl.origin;
      else {
        try { activationOrigin=introducerCustomerOrigin(process.env); }
        catch { return reply({error:"Introducer customer activation domain is not configured."},503); }
      }
      if(signedActivationOrigin!==activationOrigin ||
          assertion.customerVercelProjectId!==INTRODUCER_PREVIEW_PROJECT_ID ||
          assertion.customerSupabaseProjectRef!==INTRODUCER_PREVIEW_SUPABASE_REF) {
        return reply({error:"Signed activation destination does not match the isolated Introducer project."},403);
      }
      const matching=existing?.activation_request_id===assertion.requestId;
      const replacement=body.action==="replace" ? (existing ? replacementDisposition(existing,{requestId:assertion.requestId}) : "begin") : null;
      const replacementRetry=replacement==="resume";
      if(body.action==="replace" && replacement==="reject") return reply({error:"Only an expired, not-yet-activated invitation can be replaced."},409);
      if(existing && !matching && body.action!=="replace" && !["replaced","failed"].includes(existing.state)) return reply({error:"This introducer already has an onboarding request."},409);
      if(replacementRetry && new Date(assertion.activationExpiresAt).getTime()<=Date.now()) return reply({error:"Replacement authorization expired; Root must issue a fresh request."},410);

      // Persist the replacement intent before invalidating the prior unconfirmed
      // identity. A retry with this same signed request resumes safely.
      let replacementUserId=existing?.user_id || null;
      let preserveVerifiedIdentity=false;
      if(body.action==="replace" && existing && !replacementRetry) {
        const replacementValues={commercial_introducer_id:assertion.introducerId,activation_request_id:assertion.requestId,
          assertion_jti:assertion.requestId,signed_assertion:bearer,activation_link_ciphertext:null,
          contact_email:assertion.recipientEmail,contact_name:assertion.contactName,agreement_id:assertion.agreementId,
          agreement_version:assertion.agreementVersion,accepted_terms_hash:assertion.acceptedTermsHash,
          acceptance_id:assertion.acceptanceId,accepted_at:assertion.acceptedAt,user_id:replacementUserId,
          access_grant_id:null,state:"replacement_pending",link_prepared_at:null,invite_sent_at:null,
          activation_expires_at:assertion.activationExpiresAt,updated_at:new Date().toISOString()};
        const {data:pending,error:pendingError}=await db.from("professional_introducer_onboarding").update(replacementValues)
          .eq("id",existing.id).eq("state",existing.state).select("*").maybeSingle();
        if(pendingError || !pending) return reply({error:"Replacement could not be durably recorded; the previous invite remains unchanged."},503);
        Object.assign(existing,pending);
        await event(db,existing.id,"activation_replacement_pending");
      }
      if(body.action==="replace" && replacementUserId) {
        const {data:userData,error:userError}=await db.auth.admin.getUserById(replacementUserId);
        if(!userError && userData?.user) {
          if(userData.user.email?.toLowerCase()!==existing.contact_email ||
             userData.user.user_metadata?.professional_introducer_invite!==true ||
             userData.user.user_metadata?.commercial_introducer_id!==assertion.introducerId)
            return reply({error:"The previous invited identity cannot be safely replaced."},409);
          if(userData.user.email_confirmed_at) {
            // Verified user is NEVER deleted. Reissue recovery for this exact
            // pre-existing identity instead of inviting a duplicate.
            preserveVerifiedIdentity=true;
          } else {
            const {error:deleteError}=await db.auth.admin.deleteUser(replacementUserId,false);
            if(deleteError) return reply({error:"Replacement intent is saved; removal of the expired unconfirmed identity will retry safely."},503);
          }
        } else {
          const {data:page,error:listError}=await db.auth.admin.listUsers({page:1,perPage:1000});
          if(listError || page?.users?.some(user=>user.id===replacementUserId || user.email?.toLowerCase()===existing.contact_email))
            return reply({error:"Replacement identity state is ambiguous; Root review is required."},503);
        }
        if(!preserveVerifiedIdentity) {
          replacementUserId=null;
          await db.from("professional_introducer_onboarding").update({user_id:null,updated_at:new Date().toISOString()})
            .eq("id",existing.id).eq("state","replacement_pending");
          existing.user_id=null;
        }
      }
      let row=existing;
      let actionLink=null;
      if(matching && existing.activation_link_ciphertext && existing.state==="link_prepared") {
        actionLink=openActivationLink(existing.activation_link_ciphertext,secret);
      } else if(matching && !(body.action==="replace" && existing.state==="replacement_pending")) return reply({error:"The activation link is no longer available for this request."},409);
      else {
        if(existing?.state==="activated" || existing?.state==="revoked" || existing?.state==="sent" || existing?.state==="delivery_uncertain") return reply({error:"Existing onboarding must be explicitly resolved before replacement."},409);
        const previewUrl=new URL(String(process.env.ROOT_AUTH_PREVIEW_URL || ""));
        const previewOrigins=parseExactHttpsOrigins(process.env.ROOT_INTRODUCER_PREVIEW_ALLOWED_ORIGINS);
        if(previewUrl.protocol!=="https:" || previewUrl.pathname!=="/" || previewUrl.search || previewUrl.hash ||
            !previewOrigins.has(previewUrl.origin) || process.env.ROOT_INTRODUCER_VERCEL_PROJECT_ID!==INTRODUCER_PREVIEW_PROJECT_ID ||
            process.env.ROOT_INTRODUCER_SUPABASE_PROJECT_REF!==INTRODUCER_PREVIEW_SUPABASE_REF) throw new Error("Preview authentication URL is not configured.");
        for(let page=1;page<=50;page++) {
          const {data:userPage,error:userListError}=await db.auth.admin.listUsers({page,perPage:1000});
          if(userListError || !Array.isArray(userPage?.users)) throw new Error("Preview Auth identities could not be checked.");
          if(userPage.users.some(user=>user.email?.toLowerCase()===assertion.recipientEmail &&
               !(preserveVerifiedIdentity && user.id===replacementUserId)))
            return reply({error:"This email already has an account in the isolated Preview. Root must resolve the identity collision before inviting."},409);
          if(userPage.users.length<1000) break;
          if(page===50) throw new Error("Preview Auth identity search could not confirm uniqueness.");
        }
        const linkType=preserveVerifiedIdentity ? "recovery" : "invite";
        const options={redirectTo:`${activationOrigin}/reset-password?next=%2Fintroducer`};
        if(!preserveVerifiedIdentity) options.data={professional_introducer_invite:true,commercial_introducer_id:assertion.introducerId};
        const {data:linkData,error:linkError}=await db.auth.admin.generateLink({
          type:linkType,email:assertion.recipientEmail,options,
        });
        if(linkError || !linkData?.user?.id || !linkData?.properties?.action_link ||
           linkData.user.email?.toLowerCase()!==assertion.recipientEmail ||
           (preserveVerifiedIdentity && linkData.user.id!==replacementUserId))
          throw new Error("A unique verified-email invitation could not be prepared.");
        actionLink=linkData.properties.action_link;
        if(!validatePreviewActivationLink(actionLink,{previewOrigin:previewUrl.origin,activationOrigin,
            previewSupabaseRef:INTRODUCER_PREVIEW_SUPABASE_REF,expectedType:linkType}) ||
           new URL(actionLink).origin!==new URL(String(process.env.NEXT_PUBLIC_SUPABASE_URL || "")).origin) {
          if(!preserveVerifiedIdentity) await db.auth.admin.deleteUser(linkData.user.id,false).catch(()=>{});
          throw new Error("Supabase generated an invitation with an unexpected redirect.");
        }
        const rowValues={commercial_introducer_id:assertion.introducerId,activation_request_id:assertion.requestId,assertion_jti:assertion.requestId,
          signed_assertion:bearer,activation_link_ciphertext:sealActivationLink(actionLink,secret),contact_email:assertion.recipientEmail,
          contact_name:assertion.contactName,agreement_id:assertion.agreementId,agreement_version:assertion.agreementVersion,
          accepted_terms_hash:assertion.acceptedTermsHash,acceptance_id:assertion.acceptanceId,accepted_at:assertion.acceptedAt,
          user_id:linkData.user.id,state:"link_prepared",link_prepared_at:new Date().toISOString(),activation_expires_at:assertion.activationExpiresAt,updated_at:new Date().toISOString()};
        try {
          if(existing) {
            const expectedState=body.action==="replace"?"replacement_pending":existing.state;
            const {data,error}=await db.from("professional_introducer_onboarding").update(rowValues).eq("id",existing.id).eq("state",expectedState).select("*").maybeSingle();
            if(error || !data) throw new Error("Onboarding changed concurrently.");
            row=data;
          } else {
            const {data,error}=await db.from("professional_introducer_onboarding").insert(rowValues).select("*").single();
            if(error || !data) throw new Error("Onboarding record could not be stored.");
            row=data;
          }
        } catch {
          // generateLink creates an Auth identity but sends no email. If its
          // durable onboarding record cannot be committed, remove only this
          // just-created, still-unconfirmed identity carrying our exact marker.
          const {data:userData}=await db.auth.admin.getUserById(linkData.user.id).catch(()=>({data:null}));
          if(!preserveVerifiedIdentity && userData?.user?.email_confirmed_at==null &&
             userData?.user?.user_metadata?.professional_introducer_invite===true &&
             userData?.user?.user_metadata?.commercial_introducer_id===assertion.introducerId) {
            await db.auth.admin.deleteUser(linkData.user.id,false).catch(()=>{});
          }
          throw new Error("Onboarding record could not be stored.");
        }
        await event(db,row.id,body.action==="replace"?"activation_replaced":"activation_link_created");
      }
      return reply({actionLink,expiresAt:assertion.activationExpiresAt});
    }

    if(body.action==="sent") {
      const original=existing && verifyOnboardingAssertion(existing.signed_assertion,secret);
      if(!existing || existing.activation_request_id!==assertion.requestId || !original || original.nonce!==assertion.nonce || original.agreementId!==assertion.agreementId || original.acceptedTermsHash!==assertion.acceptedTermsHash) return reply({error:"Onboarding request does not match."},409);
      if(existing.state==="sent") return reply({success:true,state:"sent"});
      if(existing.state!=="link_prepared") return reply({error:"Activation invitation is not prepared."},409);
      const {error}=await db.from("professional_introducer_onboarding").update({state:"sent",invite_sent_at:new Date().toISOString(),activation_link_ciphertext:null,updated_at:new Date().toISOString()}).eq("id",existing.id).eq("state","link_prepared");
      if(error) throw error;
      await event(db,existing.id,"activation_sent");
      return reply({success:true,state:"sent"});
    }
    if(!existing || existing.commercial_introducer_id!==assertion.introducerId || existing.agreement_id!==assertion.agreementId || existing.accepted_terms_hash!==assertion.acceptedTermsHash || existing.contact_email!==assertion.recipientEmail) return reply({error:"Onboarding request does not match."},409);
    if(existing.state==="revoked") return reply({success:true,state:"revoked"});
    if(!["link_prepared","sent","delivery_uncertain","activated"].includes(existing.state)) return reply({error:"No active grant is available to revoke."},409);
    const {data:revoked,error}=await db.rpc("revoke_professional_introducer_onboarding",{
      p_onboarding_id:existing.id,p_introducer_id:assertion.introducerId,
    });
    if(error || revoked!==true) throw new Error("Preview access could not be atomically revoked.");
    await event(db,existing.id,"access_revoked");
    return reply({success:true,state:"revoked"});
  } catch {
    return reply({error:"Introducer Preview onboarding action failed closed. Check the service state before retrying."},503);
  }
}
