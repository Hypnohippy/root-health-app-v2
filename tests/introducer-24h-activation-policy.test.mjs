import assert from "node:assert/strict";
import test from "node:test";
import { readFile } from "node:fs/promises";
import {
  signOnboardingAssertion, verifyOnboardingAssertion, validatePreviewActivationLink,
  INTRODUCER_PREVIEW_SUPABASE_REF,
} from "../lib/professionalIntroducerOnboarding.server.js";

const start=Date.parse("2026-11-29T10:00:00.000Z");
const expiry=new Date(start + 24*60*60*1000).toISOString();
const secret="synthetic-test-secret-that-meets-the-minimum-size";
const payload={
  action:"prepare",
  introducerId:"11111111-1111-4111-8111-111111111111",
  agreementId:"22222222-2222-4222-8222-222222222222",
  agreementVersion:2,
  acceptanceId:"33333333-3333-4333-8333-333333333333",
  requestId:"44444444-4444-4444-8444-444444444444",
  recipientEmail:"invited@example.test",
  acceptedTermsHash:"a".repeat(64),
  activationExpiresAt:expiry,
};

test("human deadline is 24h but signed transport proof stops at 15m",()=>{
  const token=signOnboardingAssertion(payload,secret,start);
  assert.ok(verifyOnboardingAssertion(token,secret,start+14*60*1000));
  assert.equal(verifyOnboardingAssertion(token,secret,start+16*60*1000),null);
  const stored=verifyOnboardingAssertion(token,secret,start+16*60*1000,{storedForCompletion:true});
  assert.equal(stored?.activationExpiresAt,expiry);
  assert.equal(verifyOnboardingAssertion(token,secret,start+24*60*60*1000,{storedForCompletion:true}),null);
  assert.equal(verifyOnboardingAssertion(token,secret+"incorrect",start+16*60*1000,{storedForCompletion:true}),null);
});

test("stored token scope never authorises arbitrary action",()=>{
  const token=signOnboardingAssertion({...payload,action:"preflight"},secret,start);
  assert.equal(verifyOnboardingAssertion(token,secret,start+16*60*1000,{storedForCompletion:true}),null);
});

test("activation deadline beyond 24h is rejected, even if freshly signed",()=>{
  const token=signOnboardingAssertion({...payload,activationExpiresAt:new Date(start+25*60*60*1000).toISOString()},secret,start);
  assert.equal(verifyOnboardingAssertion(token,secret,start),null);
});

test("recovery link must have exact isolated Supabase origin and customer redirect",()=>{
  const origin="https://introducers.roothealth.app";
  const redirect=encodeURIComponent(origin+"/reset-password?next=%2Fintroducer");
  const url=`https://${INTRODUCER_PREVIEW_SUPABASE_REF}.supabase.co/auth/v1/verify?token=example&type=recovery&redirect_to=${redirect}`;
  const args={previewOrigin:"https://root-health-introducer-demo-abc.vercel.app",
    activationOrigin:origin,previewSupabaseRef:INTRODUCER_PREVIEW_SUPABASE_REF,expectedType:"recovery"};
  assert.equal(validatePreviewActivationLink(url,args),true);
  assert.equal(validatePreviewActivationLink(url,{...args,expectedType:"invite"}),false);
  assert.equal(validatePreviewActivationLink(url.replace("type=recovery","type=signup"),args),false);
  assert.equal(validatePreviewActivationLink(url.replace("introducers.roothealth.app","evil.example"),args),false);
});

test("expired confirmed identities are preserved on replacement",async()=>{
  const preview=await readFile(new URL("../app/api/internal/introducer-onboarding/route.js",import.meta.url),"utf8");
  assert.match(preview,/if\(userData\.user\.email_confirmed_at\) \{/);
  assert.match(preview,/preserveVerifiedIdentity=true/);
  assert.match(preview,/if\(!preserveVerifiedIdentity\) await db\.auth\.admin\.deleteUser/);
  assert.match(preview,/const linkType=preserveVerifiedIdentity \? "recovery" : "invite"/);
});
