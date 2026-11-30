"use client";
import { useEffect, useState } from "react";
import Nav from "../../components/Nav";
import { getRootIdentity } from "../../lib/rootIdentity";
import { supabase } from "../../lib/supabase";

const TOPICS = [
  "Workload, pressure and sustainable performance",
  "Bullying, harassment and respectful workplaces",
  "Workplace conflict and healthier conversations",
  "Supporting employees with caring responsibilities",
  "Financial wellbeing and insecurity",
  "Organisational change and uncertainty",
  "Menopause awareness and workplace support",
  "Leadership wellbeing and psychological safety",
  "Isolation, belonging and connection",
  "Sleep, fatigue and sustainable recovery",
  "Accessibility and workplace adjustments",
  "Other — describe the subject",
];
const sensitive = /bullying|harassment|accessibility|adjustments|safeguard/i;
export default function SpecialInterestPresentationsPage() {
  const [organisation, setOrganisation] = useState(null);
  const [loading,setLoading] = useState(true);
  const [accessError,setAccessError] = useState("");
  const [topic,setTopic] = useState(TOPICS[0]);
  const [other,setOther] = useState("");
  const [outcomes,setOutcomes] = useState("");
  const [audience,setAudience] = useState("Employees");
  const [duration,setDuration] = useState("45 minutes");
  const [delivery,setDelivery] = useState("Self-delivery pack");
  const [format,setFormat] = useState("Online");
  const [location,setLocation] = useState("");
  const [contactName,setContactName] = useState("");
  const [email,setEmail] = useState("");
  const [phone,setPhone] = useState("");
  const [notes,setNotes] = useState("");
  const [discussion,setDiscussion] = useState(true);
  const [error,setError] = useState("");
  const [busy,setBusy] = useState(false);
  const [sent,setSent] = useState(false);
  useEffect(()=>{
    let active=true;
    async function init(){
      try {
        const identity=await getRootIdentity();
        const membership=identity?.workplace?.activeOrganisation;
        if(!identity?.capabilities?.canUseWorkplace || !membership?.organisation_id || !["hr_admin","organisation_admin"].includes(membership.role)){
          throw new Error("Please sign in as an authorised workplace administrator.");
        }
        const {data,error:orgError}=await supabase.from("organisations").select("id,name").eq("id",membership.organisation_id).maybeSingle();
        if(orgError || !data?.id) throw new Error("Could not verify the active organisation.");
        if(active) setOrganisation(data);
      } catch(e){if(active)setAccessError(e?.message||"Unable to verify workplace access.");}
      finally{if(active)setLoading(false);}
    }
    init();return()=>{active=false;};
  },[]);
  const requestedTitle=topic===TOPICS[TOPICS.length-1]?other.trim():topic;
  const needsOrganisationalReview=sensitive.test(requestedTitle);
  async function submit(event){
    event.preventDefault();
    if(!organisation?.id || busy || sent)return;
    if(requestedTitle.length<4 || requestedTitle.length>160 || !contactName.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())){
      setError("Enter a presentation subject, contact name and valid work email.");return;
    }
    if(format==="In person"&&!location.trim()){setError("Please enter a location for in-person delivery.");return;}
    setBusy(true);setError("");
    const description=needsOrganisationalReview
      ?"Employer-requested subject requiring HR assessment where applicable. Educational presentation must not substitute for investigation, safeguarding, adjustments or other organisational responsibilities."
      :"Employer-requested educational presentation; no evidence-derived Root recommendation is claimed.";
    const brief=[
      "REQUEST TYPE: EMPLOYER-REQUESTED SPECIAL INTEREST PRESENTATION — NOT A ROOT DATA-LED RECOMMENDATION",
      "SUBJECT: "+requestedTitle,
      "CLIENT ORGANISATION: "+organisation.name,
      "EMPLOYER DESIRED OUTCOMES: "+(outcomes.trim()||"To discuss"),
      "EVIDENCE: No anonymous workforce wellbeing findings are claimed or supplied.",
      "ORGANISATIONAL ACTION: "+description,
      "AUDIENCE: "+audience,
      "DURATION: "+duration,
      "SUPPORT OPTION: "+delivery,
      "DELIVERY FORMAT: "+format,
      "LOCATION: "+(format==="In person"?location.trim():"Online"),
      "MEASUREMENT: Workshop feedback can be recorded separately; anonymous wellbeing outcome evaluation requires appropriate planned baseline and eligible matched follow-ups.",
      "CONTENT GUARDRAIL: Do not invent workforce results, proof of causation, attendance or outcomes.",
      notes.trim()?"HR NOTES: "+notes.trim().slice(0,1200):"",
    ].filter(Boolean).join("\n\n");
    try {
      const response=await fetch("https://roothealthops.com/api/proposal-requests",{
        method:"POST",headers:{"Content-Type":"application/json"},
        body:JSON.stringify({
          initiative:"Employer-requested Special Interest Presentation",
          initiative_key:"employer-special-interest",
          intervention_name:requestedTitle,
          workshop_title:requestedTitle,
          recommendation_reason:"Employer request; not a Root workforce-data recommendation.",
          recommendation_description:description,
          priority_summary:"Employer-requested subject: "+requestedTitle,
          measurement_requirements:"Workshop feedback is separate; anonymous wellbeing comparisons require planned, privacy-safe matched data.",
          expected_outcome:outcomes.trim()||"To be agreed with HR",
          desired_outcomes:outcomes.trim()||"To be agreed with HR",
          client_organisation:organisation.name,
          audience,duration,delivery_preference:delivery,delivery_format:format,location:format==="In person"?location.trim():"",
          estimated_investment:delivery==="Self-delivery pack"?"Included with subscription":delivery==="Bespoke presentation development"?"£395":format==="Online"?"From £1,500, no travel expenses":"From £1,500 plus travel/accommodation expenses",
          notify_email:"david@fuelgeist.co.uk",
          contact_name:contactName.trim(),contact_email:email.trim(),contact_phone:phone.trim(),
          wants_discussion:discussion,notes:brief,hr_additional_notes:notes.trim(),source:"root-health-v2-special-interest",
        }),
      });
      const result=await response.json().catch(()=>null);
      if(!response.ok||!result?.success)throw new Error(result?.error||"The request could not be submitted.");
      setSent(true);
    }catch(e){setError(e?.message||"The request could not be submitted.");}
    finally{setBusy(false);}
  }
  return <><Nav/><main className="specialPage">
    <div className="specialWrap">
      <a className="specialBack" href="/presentation-support">← Back to interventions</a>
      <header className="specialHero">
        <p className="specialEyebrow">ROOT HEALTH / WORKPLACE PRESENTATIONS</p>
        <h1>A subject worth exploring.<br/>A conversation worth starting.</h1>
        <p>Request a presentation your organisation wants to explore, without waiting for Root's anonymous workforce baseline. This is an employer choice, not a data-led Root recommendation.</p>
      </header>
      {loading?<section className="specialCard">Verifying your workplace access…</section>:accessError?<section className="specialCard" role="alert">{accessError}</section>:null}
      {organisation && !sent?<form className="specialCard" onSubmit={submit}>
        <p className="specialEyebrow">01 / EXPLORE THE SUBJECT</p>
        <h2>What would you like your workforce to explore?</h2>
        <label>Presentation subject<select value={topic} onChange={event=>setTopic(event.target.value)}>{TOPICS.map(item=><option key={item}>{item}</option>)}</select></label>
        {topic===TOPICS[TOPICS.length-1]?<label>Describe the subject<input value={other} maxLength={160} onChange={event=>setOther(event.target.value)} placeholder="The topic your organisation wants to explore" required/></label>:null}
        {needsOrganisationalReview?<p className="specialCaution">This subject may require an appropriate HR or specialist response. A presentation can support awareness, but must never replace a fair investigation, protective action or an employer's responsibilities.</p>:null}
        <label>What would you like people to take away? (optional)<textarea value={outcomes} maxLength={1200} onChange={event=>setOutcomes(event.target.value)} placeholder="For example, better awareness, healthier conversations, practical strategies…"/></label>
        <p className="specialEyebrow">02 / SHAPE THE PRESENTATION</p>
        <div className="specialGrid">
          <label>Audience<select value={audience} onChange={event=>setAudience(event.target.value)}>{["Employees","Managers","Leadership Team","Employees and Managers"].map(item=><option key={item}>{item}</option>)}</select></label>
          <label>Preferred duration<select value={duration} onChange={event=>setDuration(event.target.value)}>{["30 minutes","45 minutes","60 minutes","To be agreed"].map(item=><option key={item}>{item}</option>)}</select></label>
          <label>Support option<select value={delivery} onChange={event=>setDelivery(event.target.value)}>{["Self-delivery pack","Bespoke presentation development","Presentation development and delivery"].map(item=><option key={item}>{item}</option>)}</select></label>
          <label>Delivery format<select value={format} onChange={event=>setFormat(event.target.value)}>{["Online","In person"].map(item=><option key={item}>{item}</option>)}</select></label>
        </div>
        {format==="In person"?<label>Location<input value={location} onChange={event=>setLocation(event.target.value)} maxLength={200} required placeholder="Town, city or venue"/></label>:null}
        <p className="specialEyebrow">03 / REQUEST A PROPOSAL</p>
        <div className="specialGrid">
          <label>Contact name<input value={contactName} onChange={event=>setContactName(event.target.value)} maxLength={160} required/></label>
          <label>Work email<input type="email" value={email} onChange={event=>setEmail(event.target.value)} maxLength={254} required/></label>
          <label>Phone (optional)<input value={phone} onChange={event=>setPhone(event.target.value)} maxLength={80}/></label>
        </div>
        <label>Additional requirements (optional)<textarea value={notes} onChange={event=>setNotes(event.target.value)} maxLength={1200} placeholder="Timing, audience needs or preferences"/></label>
        <label className="specialCheck"><input type="checkbox" checked={discussion} onChange={event=>setDiscussion(event.target.checked)}/> I'd like to discuss this with a specialist.</label>
        <p className="specialInfo">This request will be sent to Root Health Ops for review. It does not analyse employee records, claim a measured cause or create an intervention outcome automatically.</p>
        {error?<p role="alert" className="specialError">{error}</p>:null}
        <button className="specialButton" type="submit" disabled={busy}>{busy?"Submitting…":"Request presentation proposal"}</button>
      </form>:null}
      {sent?<section className="specialCard" role="status"><h2>Proposal request received</h2><p>Your employer-requested presentation has been sent for review. Root has not described it as an evidence-led recommendation.</p><a href="/presentation-support">Back to interventions →</a></section>:null}
    </div>
    <style jsx>{`
      .specialPage{min-height:100vh;background:#f0f3e9;color:#233c31;padding:32px 22px 80px;font-family:Arial,sans-serif}
      .specialWrap{max-width:1100px;margin:auto}.specialBack{display:inline-block;margin:12px 0 25px;color:#294936;font-weight:700}
      .specialHero{border-radius:34px;background:#233e31;color:white;padding:clamp(28px,6vw,65px);margin-bottom:25px}
      .specialHero h1{font-size:clamp(32px,5vw,58px);letter-spacing:-.045em;line-height:1.13;margin:17px 0}
      .specialHero p:last-child{font-size:18px;line-height:1.65;color:#e3eddf;max-width:820px}
      .specialEyebrow{font-size:12px;letter-spacing:.13em;text-transform:uppercase;font-weight:800;color:#6b816e;margin:29px 0 15px}
      .specialHero .specialEyebrow{color:#d9e8c8;margin:0}
      .specialCard{background:white;border-radius:32px;padding:clamp(24px,5vw,50px);box-shadow:0 12px 45px #1633240b}
      .specialCard h2{font-size:clamp(23px,3vw,31px);letter-spacing:-.025em;margin:8px 0 24px}
      label{display:block;font-weight:700;margin:18px 0;color:#233c31}
      input:not([type=checkbox]),select,textarea{width:100%;margin-top:9px;display:block;padding:15px 16px;border:1px solid #cbd9ce;border-radius:14px;background:white;color:#243b31;font:inherit;box-sizing:border-box}
      textarea{min-height:100px;resize:vertical}
      .specialGrid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:0 22px}
      .specialCaution{padding:17px;border-radius:14px;background:#fbf4df;line-height:1.65}
      .specialInfo{font-size:14px;color:#54685b;line-height:1.65}
      .specialCheck{display:flex;align-items:center;gap:12px}
      .specialButton{background:#233e31;color:#fff;border:0;border-radius:30px;font-weight:800;padding:17px 25px;cursor:pointer;font-size:16px}
      .specialButton:disabled{opacity:.6;cursor:default}
      .specialError{color:#a32222;font-weight:700}
      @media(max-width:650px){.specialGrid{grid-template-columns:1fr}}
    `}</style>
  </main></>;
}
