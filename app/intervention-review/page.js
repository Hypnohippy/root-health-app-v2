"use client";
import BusinessPerformance from "../../components/BusinessPerformance";
import { useEffect, useState } from "react";
import Nav from "../../components/Nav";
import RootAtmosphere from "../../components/RootAtmosphere";
import { supabase } from "../../lib/supabase";
import { getRootIdentity } from "../../lib/rootIdentity";
import { INTERVENTION_TARGETS, outcomeContract } from "../../lib/organisationInterventionOutcomes";

const today=()=>new Date().toISOString().slice(0,10);
const initial=()=>({title:"",target:"",start_date:today(),completed_date:"",review_date:"",expected_outcome:"",owner:""});
const labels={encouraging_improvement:"Encouraging improvement",no_clear_improvement:"No clear improvement",deterioration_observed:"Deterioration observed",inconclusive:"Inconclusive"};

export default function InterventionReviewsPage(){
  const [organisationId,setOrganisationId]=useState("");
  const [reviews,setReviews]=useState([]);
  const [loading,setLoading]=useState(true);
  const [error,setError]=useState("");
  const [message,setMessage]=useState("");
  const [editing,setEditing]=useState(false);
  const [draft,setDraft]=useState(initial());
  const [busy,setBusy]=useState(false);
  const [completion,setCompletion]=useState(null);
  const [feedbackDraft,setFeedbackDraft]=useState(null);

  async function getAccess(){
    const identity=await getRootIdentity();
    const membership=identity?.workplace?.activeOrganisation;
    if(!membership || !["organisation_admin","hr_admin"].includes(membership.role))throw new Error("An authorised HR or organisation administrator account is required.");
    const {data:{session}}=await supabase.auth.getSession();
    if(!session?.access_token)throw new Error("Please sign in again.");
    return {organisationId:membership.organisation_id,token:session.access_token};
  }
  async function load(){
    setLoading(true);setError("");setMessage("");
    try{
      const access=await getAccess();setOrganisationId(access.organisationId);
      const response=await fetch(`/api/organisation/intervention-reviews?organisation_id=${encodeURIComponent(access.organisationId)}`,{headers:{authorization:`Bearer ${access.token}`},cache:"no-store"});
      const body=await response.json();
      if(!response.ok)throw new Error(body.error||"Could not load intervention reviews.");
      setReviews(body.reviews||[]);
      if(body.partial)setMessage("More intervention records exist than this first review page displays.");
    }catch(e){setError(e.message||"Unable to load reviews.");}
    finally{setLoading(false);}
  }
  useEffect(()=>{
    // Navigation hints are only editable draft text, never trusted measurement evidence.
    const suggestedTitle=new URLSearchParams(window.location.search).get("suggested_title");
    if(suggestedTitle && suggestedTitle.trim() &&
       !/^(?:no targeted workshop recommended yet|no workshop recommended|workshop not available)$/i.test(suggestedTitle.trim())){
      setDraft(current=>({...current,title:suggestedTitle.slice(0,200).trim()}));
      setEditing(true);
    }
    load();
  },[]);

  async function save(){
    if(busy)return;
    setBusy(true);setError("");setMessage("");
    try{
      const access=await getAccess();
      if(!draft.title.trim()||!draft.start_date||!draft.review_date)throw new Error("Provide a title, start date and planned review date.");
      if(/^(?:no targeted workshop recommended yet|no workshop recommended|workshop not available)$/i.test(draft.title.trim()))
        throw new Error("Enter the name of a real, agreed intervention, not the placeholder recommendation.");
      if(!Object.hasOwn(INTERVENTION_TARGETS,draft.target))
        throw new Error("Choose a measurable wellbeing outcome before saving.");
      if(draft.start_date<today())throw new Error("A new outcome plan must be recorded before the intervention begins. Historical actions cannot be labelled pre-planned.");
      if(draft.review_date<=draft.start_date)throw new Error("The evidence review must take place after the planned start.");
      const action={
        title:draft.title.trim(),type:"intervention",source:"manual",
        status:"planned",
        start_date:draft.start_date,completed_date:null,
        review_date:draft.review_date,success_measure:outcomeContract(draft.target),
        expected_outcome:draft.expected_outcome.trim()||null,owner:draft.owner.trim()||null,
        outcome_status:"not_reviewed",
      };
      const response=await fetch(`/api/organisation/actions?organisation_id=${encodeURIComponent(access.organisationId)}`,{
        method:"POST",headers:{"content-type":"application/json",authorization:`Bearer ${access.token}`},
        body:JSON.stringify({confirmed:true,action}),
      });
      const result=await response.json();
      if(!response.ok)throw new Error(result.error||"Root could not save the intervention.");
      setEditing(false);setDraft(initial());await load();setMessage("Intervention record saved. No employee was contacted and no score was fabricated.");
    }catch(e){setError(e.message||"Root could not save the record.");}
    finally{setBusy(false);}
  }
  async function recordCompletion(){
    if(!completion||busy)return;
    setBusy(true);setError("");setMessage("");
    try{
      const access=await getAccess();
      if(!completion.date || completion.date>today() || completion.date<completion.startDate)throw new Error("Enter the actual completion date (not before the planned start or in the future).");
      if(!completion.reviewDate || completion.reviewDate<=completion.date)throw new Error("The observation review date must be after delivery.");
      const response=await fetch("/api/organisation/intervention-delivery",{
        method:"POST",headers:{"content-type":"application/json",authorization:`Bearer ${access.token}`},
        body:JSON.stringify({
          confirmed:true,organisation_id:access.organisationId,action_id:completion.id,
          completion_date:completion.date,review_date:completion.reviewDate,
          delivery_format:completion.format,delivered_by:completion.provider,
          delivery_status:completion.status,
          attendance_count:completion.status==="not_delivered"?null:Number(completion.attendance),
          coverage:completion.status==="not_delivered"?"not_confirmed":completion.coverage,
        }),
      });
      const result=await response.json();
      if(!response.ok)throw new Error(result.error||"Could not record delivery.");
      setCompletion(null);await load();setMessage("Delivery confirmation recorded. Root Health owns this evidence independent of Root Health Ops.");
    }catch(e){setError(e.message||"Unable to record delivery.");}
    finally{setBusy(false);}
  }
  function beginFeedback(review){
    setFeedbackDraft({
      id:review.id,
      useful:String(review.workshopFeedback?.useful_and_applicable??""),
      future:String(review.workshopFeedback?.would_use_later??""),
      notRelevant:String(review.workshopFeedback?.not_relevant??""),
      unsure:String(review.workshopFeedback?.unsure??""),
    });
  }
  async function saveFeedback(){
    if(!feedbackDraft||busy)return;
    const values=[feedbackDraft.useful,feedbackDraft.future,feedbackDraft.notRelevant,feedbackDraft.unsure];
    const numbers=values.map(value=>value.trim()!=="" && /^\\d+$/.test(value) ? Number(value) : NaN);
    const review=reviews.find(item=>item.id===feedbackDraft.id);
    const attendance=review?.delivery?.attendance_count;
    if(!numbers.every(value=>Number.isSafeInteger(value)&&value>=0&&value<=100000) ||
       !Number.isSafeInteger(attendance)||attendance<0 ||
       numbers.reduce((a,b)=>a+b,0)>attendance){
      setError("Enter four non-negative whole-number totals that do not exceed confirmed attendance.");
      return;
    }
    setBusy(true);setError("");setMessage("");
    try{
      const access=await getAccess();
      const response=await fetch("/api/organisation/intervention-feedback",{
        method:"POST",headers:{"content-type":"application/json",authorization:`Bearer ${access.token}`},
        body:JSON.stringify({
          confirmed:true,organisation_id:access.organisationId,action_id:feedbackDraft.id,
          useful_and_applicable:numbers[0],would_use_later:numbers[1],
          not_relevant:numbers[2],unsure:numbers[3],
        }),
      });
      const result=await response.json();
      if(!response.ok)throw new Error(result.error||"Could not save aggregate workshop feedback.");
      setFeedbackDraft(null);await load();
      setMessage("Workshop feedback totals saved as HR-reported evidence, separate from employee check-ins.");
    }catch(error){setError(error.message||"Unable to save workshop feedback.");}
    finally{setBusy(false);}
  }
  const change=(key,value)=>setDraft(current=>({...current,[key]:value}));
  return <RootAtmosphere type="coach"><Nav/><main className="shell">
    <a className="back" href="/org-insights">← Workplace Dashboard</a>
    <header className="hero"><p className="eyebrow">Root Health · Organisational learning</p><h1>Intervention Review</h1>
      <p>Observe what changed after targeted support, using protected wellbeing evidence already in Root. Delivery, outcome movement and evidence confidence are distinct; a coinciding improvement is not proof of cause.</p>
      <div className="actions"><button onClick={()=>setEditing(value=>!value)} type="button">＋ Record intervention</button><button type="button" className="secondary" onClick={load} disabled={loading}>↻ Refresh evidence</button></div>
    </header>
      <BusinessPerformance key={organisationId} org={organisationId} refresh={reviews} />
    {error?<p role="alert" className="error">{error}</p>:null}
    {message?<p role="status" className="notice">{message}</p>:null}
    {editing?<section className="card"><p className="eyebrow">01 · Name the agreed intervention</p><h2>Plan how you'll assess the outcome</h2>
      <p className="support">The wider workplace concern (such as workload, bullying or family pressures) is recorded in <a href="/organisation-learning">Organisation Learning</a>. That is different from the anonymous wellbeing measure Root can actually compare. The name here is the <strong>actual planned intervention</strong>, not the issue being investigated.</p>
      <div className="evidenceGuide" role="note">
        <div><strong>Workplace concern · HR context</strong><p>What is happening, or what needs investigating? Choose from the broader priorities or describe an unusual concern in Organisation Learning.</p><a href="/organisation-learning">Review workplace concerns →</a></div>
        <div><strong>Primary measure · Root evidence</strong><p>Which existing anonymous check-in measure should change if the intervention helps? Choose one below before delivery.</p></div>
      </div>
      <p className="support">Root measures observational change, not proof of cause. Recording a plan does not send an employee survey or assume the workshop has happened.</p>
      <div className="fields">
        <label>Agreed intervention name<input maxLength={200} value={draft.title} onChange={event=>change("title",event.target.value)} placeholder="e.g. Recovery & Resilience Workshop"/></label>
        <label>Primary wellbeing measure (for later comparison)<select value={draft.target} onChange={event=>change("target",event.target.value)}>
          <option value="">Select a measurable outcome…</option>
          {Object.entries(INTERVENTION_TARGETS).map(([key,label])=><option key={key} value={key}>{label}</option>)}
        </select></label>
        <label>Planned start date<input type="date" value={draft.start_date} onChange={event=>change("start_date",event.target.value)}/></label>
        <label>Evidence review date<input type="date" value={draft.review_date} onChange={event=>change("review_date",event.target.value)}/></label>
        <label>Owner (optional)<input maxLength={200} value={draft.owner} onChange={event=>change("owner",event.target.value)} placeholder="HR or project lead"/></label>
        <label className="wide">Intended outcome (optional)<textarea value={draft.expected_outcome} maxLength={4000} onChange={event=>change("expected_outcome",event.target.value)} placeholder="What specifically should improve?"/></label>
      </div>
      <p className="support">Root will only compare dated, matched organisational check-ins when there are at least five eligible participants. It cannot establish that these respondents attended the intervention.</p>
      <div className="actions"><button type="button" disabled={busy} onClick={save}>{busy?"Saving…":"Confirm and save record"}</button><button type="button" className="secondary" onClick={()=>setEditing(false)}>Cancel</button></div>
    </section>:null}
    <section className="card"><div className="sectionHead"><div><p className="eyebrow">Protected, organisation-level evidence</p><h2>Recorded interventions</h2></div><span>{reviews.length} shown</span></div>
      {loading?<p>Checking authorised intervention records and dated evidence…</p>:reviews.length?(
        <div className="list">{reviews.map(review=><article key={review.id} className="review">
          <div className="sectionHead"><div><h3>{review.title}</h3><span>{review.targetLabel||"Primary outcome not recorded"}</span></div><strong className="status">{labels[review.status]||"Inconclusive"}</strong></div>
          <div className="mini"><span>Delivery: {review.deliveryDate||"Not recorded"}</span><span>Review: {review.reviewDate||"Not scheduled"}</span><span>Record: {review.actionStatus||"Unknown"}</span></div>
          {review.count!==null?<div className="measures"><div><small>Before</small><strong>{review.before}/10</strong></div><div><small>Follow-up</small><strong>{review.after}/10</strong></div><div><small>Movement</small><strong>{review.change>0?"+":""}{review.change}</strong></div><div><small>Paired check-ins</small><strong>{review.count}</strong></div></div>:null}
          {review.delivery?<div className="mini" aria-label="HR-reported intervention delivery">
            <span>Format: {review.delivery.delivery_format==="in_person"?"In person":"Online"}</span>
            <span>Presenter: {review.delivery.delivered_by==="company"?"Company-led":"Root/external"}</span>
            <span>Delivered: {review.delivery.delivery_status.replaceAll("_"," ")}</span>
            <span>Attendance: {review.delivery.attendance_count??"Not reported"}</span>
            <span>Material: {review.delivery.coverage.replaceAll("_"," ")}</span>
          </div>:null}
          {review.delivery && ["delivered","partially_delivered"].includes(review.delivery.delivery_status) ? (
            <section className="feedbackPanel">
              <h4>Post-workshop feedback · HR-reported</h4>
              <p className="disclaimer">One mutually exclusive response per attendee. These figures are distinct from private employee reflections and from independently measured wellbeing change.</p>
              {review.workshopFeedback ? (() => {
                const f=review.workshopFeedback;
                const answered=f.useful_and_applicable+f.would_use_later+f.not_relevant+f.unsure;
                const attendance=review.delivery.attendance_count;
                return <div className="mini">
                  <span>Attended: {attendance}</span>
                  <span>Found useful / something to apply: {f.useful_and_applicable}</span>
                  <span>Would use later: {f.would_use_later}</span>
                  <span>Not relevant: {f.not_relevant}</span>
                  <span>Unsure: {f.unsure}</span>
                  <span>Did not respond: {Math.max(0,attendance-answered)}</span>
                  <span>Responded: {answered} of {attendance}</span>
                </div>;
              })() : <p className="disclaimer">No HR workshop feedback has been recorded yet.</p>}
              <button type="button" className="secondary" onClick={()=>beginFeedback(review)}>
                {review.workshopFeedback?"Correct aggregate counts":"Record aggregate feedback"}
              </button>
              {feedbackDraft?.id===review.id ? <div className="completion">
                <label>How many found it useful and something to apply?
                  <input type="number" min="0" max={review.delivery.attendance_count} value={feedbackDraft.useful}
                    onChange={event=>setFeedbackDraft(current=>({...current,useful:event.target.value}))}/>
                </label>
                <label>How many would use this knowledge later?
                  <input type="number" min="0" max={review.delivery.attendance_count} value={feedbackDraft.future}
                    onChange={event=>setFeedbackDraft(current=>({...current,future:event.target.value}))}/>
                </label>
                <label>How many felt it was not for them?
                  <input type="number" min="0" max={review.delivery.attendance_count} value={feedbackDraft.notRelevant}
                    onChange={event=>setFeedbackDraft(current=>({...current,notRelevant:event.target.value}))}/>
                </label>
                <label>How many were unsure?
                  <input type="number" min="0" max={review.delivery.attendance_count} value={feedbackDraft.unsure}
                    onChange={event=>setFeedbackDraft(current=>({...current,unsure:event.target.value}))}/>
                </label>
                <p className="wide disclaimer">These are HR-reported totals gathered from workshop feedback. The system calculates nonresponses from attendance, and the database rejects over-counting. Do not enter individual employee answers.</p>
                <button type="button" disabled={busy} onClick={saveFeedback}>{busy?"Saving…":"Confirm aggregate feedback"}</button>
                <button type="button" className="secondary" onClick={()=>setFeedbackDraft(null)}>Cancel</button>
              </div> : null}
            </section>
          ):null}
          <p>{review.summary}</p><p className="disclaimer">{review.comparison}</p>
          {review.reflectionSummary?<p className="support">
             Optional employee reflections (privacy-qualified): {review.reflectionSummary.total} responses;
             {review.reflectionSummary.used} reported using something from the workshop,
             {review.reflectionSummary.not_yet} not yet,
             {review.reflectionSummary.not_useful} not useful,
             {review.reflectionSummary.did_not_attend} reported not attending.
             Self-reported reflections are not verification of attendance or proof of effect.
          </p>:<p className="disclaimer">Optional application feedback is unavailable or below privacy thresholds; no individual responses are shown.</p>}
          {!review.deliveryDate && review.actionStatus!=="cancelled" ? (
            <button type="button" className="secondary" onClick={()=>setCompletion({
              id:review.id,date:today(),reviewDate:review.reviewDate||"",startDate:review.startDate||"",
              format:"online",provider:"company",status:"delivered",attendance:"",coverage:"not_confirmed"
            })}>Confirm workshop delivery</button>
          ):null}
          {completion?.id===review.id?<div className="completion">
            <label>Delivery method<select value={completion.format} onChange={event=>setCompletion(current=>({...current,format:event.target.value}))}>
              <option value="online">Online</option><option value="in_person">In person</option>
            </select></label>
            <label>Delivered by<select value={completion.provider} onChange={event=>setCompletion(current=>({...current,provider:event.target.value}))}>
              <option value="company">Company's own team</option><option value="root_or_external">Root Health or external presenter</option>
            </select></label>
            <label>Was it delivered?<select value={completion.status} onChange={event=>setCompletion(current=>({...current,status:event.target.value,attendance:event.target.value==="not_delivered"?"":current.attendance}))}>
              <option value="delivered">Yes, delivered</option><option value="partially_delivered">Partially delivered</option><option value="not_delivered">Not delivered</option>
            </select></label>
            {completion.status!=="not_delivered"?<>
              <label>Actual attendance count<input type="number" min="0" max="100000" value={completion.attendance} onChange={event=>setCompletion(current=>({...current,attendance:event.target.value}))}/></label>
              <label>Intended material covered<select value={completion.coverage} onChange={event=>setCompletion(current=>({...current,coverage:event.target.value}))}>
                <option value="full">Yes, fully</option><option value="partial">Partially</option><option value="not_confirmed">Not confirmed</option>
              </select></label>
            </>:null}
            <label>Actual delivery date<input type="date" max={today()} value={completion.date} onChange={event=>setCompletion(current=>({...current,date:event.target.value}))}/></label>
            <label>Evidence review date<input type="date" value={completion.reviewDate} onChange={event=>setCompletion(current=>({...current,reviewDate:event.target.value}))}/></label>
            <p className="wide support">Attendance is an HR-reported total. No employee attendance list is collected. Root Health checks later wellbeing movement separately; it never assumes check-in respondents attended.</p>
            <button type="button" disabled={busy||(completion.status!=="not_delivered"&&completion.attendance==="")} onClick={recordCompletion}>Confirm and save delivery</button>
            <button type="button" className="secondary" onClick={()=>setCompletion(null)}>Cancel</button>
          </div>:null}
          {review.recordedOutcome&&review.recordedOutcome!=="not_reviewed"?<p className="disclaimer">HR-recorded outcome: {review.recordedOutcome.replaceAll("_"," ")} (not independent proof)</p>:null}
        </article>)}</div>
      ):<p>No intervention records yet. Record the first planned intervention and its intended outcome before delivery; Root will then observe the normal check-in evidence when a valid review window is available.</p>}
    </section>
    <style jsx>{`
      .shell{min-height:100vh;padding:115px 24px 70px;max-width:1180px;margin:auto;color:#20392e}.back{display:inline-block;margin-bottom:16px;color:#23483a;font-weight:700;text-decoration:none}
      .hero,.card{background:rgba(255,255,255,.82);border:1px solid #dfe9df;box-shadow:0 20px 70px rgba(30,55,40,.07);border-radius:26px;padding:30px;margin-bottom:20px}
      .hero{background:linear-gradient(115deg,#edf5ed,#f8f6ef)}.eyebrow{text-transform:uppercase;letter-spacing:.13em;font-size:11px;font-weight:850;color:#637c6c}.hero h1{font:500 clamp(36px,6vw,57px)/1.1 Georgia,serif;margin:8px 0 15px}.hero p:not(.eyebrow){max-width:730px;line-height:1.65}
      .actions{display:flex;flex-wrap:wrap;gap:12px;margin-top:18px}button{border:0;border-radius:999px;padding:13px 20px;background:#254b3b;color:white;cursor:pointer;font-weight:800}button.secondary{color:#254b3b;background:#e6eee6}button:disabled{opacity:.5}
      .card h2{font:500 27px Georgia,serif;margin:5px 0 13px}.fields{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:15px;margin-top:20px}.fields label{display:grid;gap:7px;font-size:13px;font-weight:750}.fields input,.fields select,.fields textarea{font:inherit;padding:12px;border:1px solid #b7cbbb;border-radius:12px;background:white;color:#20392e}.wide{grid-column:1/-1}.fields textarea{min-height:82px}
      .completion{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px;padding:18px;background:#eef5ed;border-radius:16px;margin-top:12px}.completion label{display:grid;gap:5px;font-size:12px}.completion input,.completion select{padding:10px;border:1px solid #b7cbbb;border-radius:10px;max-width:100%;background:#fff;color:#20392e}.completion .wide{grid-column:1/-1}
      .feedbackPanel{background:#edf5ed;border:1px solid #d6e5d7;border-radius:16px;padding:17px;margin:17px 0}.feedbackPanel h4{font:500 19px Georgia,serif;margin:0 0 8px}
      .evidenceGuide{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:13px;margin:17px 0}.evidenceGuide>div{background:#edf4ed;border:1px solid #d5e5d7;border-radius:15px;padding:17px;line-height:1.55}.evidenceGuide p{margin:8px 0;color:#586c60;font-size:13px}.evidenceGuide a{font-size:13px;color:#245642;font-weight:800}
      .support,.disclaimer{font-size:13px;line-height:1.6;color:#67766a}.sectionHead{display:flex;align-items:flex-start;justify-content:space-between;gap:12px;flex-wrap:wrap}.list{display:grid;gap:14px}.review{border:1px solid #dae7dc;background:#f8faf7;border-radius:18px;padding:20px}.review h3{margin:0 0 5px;font:500 21px Georgia,serif}.review p{line-height:1.6}.status{border-radius:50px;background:#e4efe5;padding:8px 12px;color:#315b41;font-size:12px}.mini{display:flex;flex-wrap:wrap;gap:16px;margin-top:12px;color:#617366;font-size:12px}.measures{display:grid;grid-template-columns:repeat(4,1fr);gap:10px;margin-top:16px}.measures div{padding:13px;background:#e8f1e7;border-radius:12px}.measures small{display:block;color:#637568;font-size:11px}.measures strong{font-size:20px}.error{padding:14px;border-radius:12px;background:#ffebe7;color:#82372e}.notice{padding:14px;border-radius:12px;background:#e7f2e7}
      @media(max-width:680px){.evidenceGuide{grid-template-columns:1fr}.completion{grid-template-columns:1fr}.fields{grid-template-columns:1fr}.measures{grid-template-columns:repeat(2,1fr)}.hero,.card{padding:19px}}
    `}</style>
  </main></RootAtmosphere>;
}
