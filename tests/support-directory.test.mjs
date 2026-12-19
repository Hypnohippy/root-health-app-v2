import assert from "node:assert/strict";
import test from "node:test";
import { readFile } from "node:fs/promises";
import { runInNewContext } from "node:vm";
import { getRootDestination } from "../lib/rootNavigator.js";
import { voiceContact, contacts, nations, supportFor, supportTopic, topics, asksForContact } from "../lib/supportDirectory.js";
import { classifyWorkplaceSupportSafety, buildWorkplaceSupportSafetyReply, safeCoachText } from "../lib/workplaceSupportSafety.js";

const page = (path) => readFile(new URL("../app/" + path + "/page.js", import.meta.url), "utf8");
test("every UK topic has one or two eligible services per nation with source and hours", () => {
  for (const topic of Object.keys(topics)) {
    for (const nation of nations) {
      const services = supportFor(topic, nation);
      assert.ok(services.length > 0 && services.length <= 2);
      for (const s of services) {
        assert.ok(s.name && s.purpose && s.hours && s.regions.includes(nation));
        assert.equal(new URL(s.website).protocol, "https:");
        assert.match(s.verified, /^\d{4}-\d{2}-\d{2}$/);
        if (s.phone) assert.match(s.phone, /^[\d ]+$/);
      }
    }
    assert.deepEqual(supportFor(topic, "outside UK"), []);
  }
  assert.deepEqual(supportFor("medical"), []);
  assert.deepEqual(supportFor("medical","Northern Ireland"), [contacts.gp]);
  assert.deepEqual(supportFor("urgent","Northern Ireland"), [contacts.lifeline]);
  assert.deepEqual(supportFor("work","Northern Ireland"), [contacts.lra]);
  assert.deepEqual(supportFor("grief","Scotland"), [contacts.cruseScot]);
  assert.equal(supportFor("urgent","Wales")[0].phone,"111");
  assert.equal(supportFor("emergency")[0].phone,"999");
});

test("routine conversation stays routine, including repeated tiredness and clear denials", () => {
  for (const message of ["I’m not suicidal, just annoyed", "I don’t want to be here at work today", "Suicide prevention training at work", "I’m exhausted", "My manager is frustrating me"]) {
    assert.equal(classifyWorkplaceSupportSafety({message,recentUserMessages:["Exhausted","Exhausted"]}).level,"routine",message);
    assert.equal(supportTopic(message,"routine"),"");
  }
  assert.equal(classifyWorkplaceSupportSafety({message:"I’m thinking of harming myself"}).level,"check");
  assert.equal(classifyWorkplaceSupportSafety({message:"I’m going to end my life"}).level,"urgent");
  assert.equal(supportTopic("Debt and abuse","urgent"),"emergency");
});

test("specific voluntary routes, no generated contact information", () => {
  for (const [text,key] of [["Bullying at work","work"],["My partner hit me","abuse"],["Men’s Advice Line","men"],["LGBT+ abuse","lgbt"],["I’m in arrears","money"],["Grieving","grief"],["Alcohol","alcohol"],["Drug addiction","drugs"]]) {
    assert.equal(supportTopic(text,"routine"),key);
  }
  for (const text of ["Call 01234 567890","dial 911","Ring nine nine nine","https://example.invalid"]) {
    assert.doesNotMatch(safeCoachText(text),/01234|911|nine|https/);
  }
  assert.equal(safeCoachText("Try 3 gentle breaths."),"Try 3 gentle breaths.");
});

test("Journal provides a voluntary link only and Mind checks on an explicit reframe",async()=>{
  const journal=await page("journal"), mind=await page("mind");
  assert.match(journal,/href="\/safety#support"/);
  assert.doesNotMatch(journal,/classifyWorkplaceSupportSafety|supportTopic|supportDirectory/);
  assert.match(mind,/const generateReframe = \(\) => \{[^]*?classifyWorkplaceSupportSafety/);
  assert.match(mind,/<MindJourney/);
});

test("only the exact safety route is public and emergency help precedes the directory", async () => {
  for (const identity of [null, {capabilities:{canUsePersonal:false}}, {personal:{subscription:null}}]) {
    assert.equal(getRootDestination(identity,"/safety"), null);
  }
  for (const route of ["/safety/profile","/mind","/coach","/journal","/profile"]) {
    assert.equal(getRootDestination(null,route),"/welcome");
  }
  const nav = await readFile(new URL("../components/Nav.js", import.meta.url),"utf8");
  assert.match(nav.slice(nav.indexOf("const personalLinks"),nav.indexOf("const workplaceLinks")), /href: "\/safety", label: "Safety & Support"/);
  for (const route of ["mind", "coach", "journal"]) assert.match(await page(route), /href="\/safety(#support)?"/);
  const safety = await page("safety");
  assert.match(safety, /<Nav \/>/);
  assert.doesNotMatch(safety, /useRoot|supabase|ExperienceSwitcher/);
  assert.match(safety, /id="support"[^]*?topic="emergency"[^]*?Talk to someone[^]*?SupportOptions directory/);
  assert.equal(supportFor("emergency")[0].phone,"999");
});

test("Mind is non-crisis support for England and Wales only", () => {
  for (const nation of nations) {
    assert.equal(supportFor("mental",nation).includes(contacts.mind), ["England","Wales"].includes(nation));
    assert.ok(!supportFor("urgent",nation).includes(contacts.mind));
  }
  assert.equal(contacts.mind.phone,"0300 102 1234");
  assert.match(contacts.mind.hours,/9am–6pm except bank holidays/);
  assert.equal(supportTopic("Mind Support line","urgent"),"emergency");
});

test("follow-ups never guess between services, use supplied digits or override regional choice", () => {
  assert.equal(voiceContact("Read out their number",null).service,null);
  assert.equal(voiceContact("Read out their number",{topic:"work"}).service,null);
  assert.equal(voiceContact("Read out their number",{topic:"work",nation:"Northern Ireland"}).service,contacts.lra);
  assert.equal(voiceContact("Read out their number 01234 567890",{topic:"money"}).service,contacts.debt);
  assert.equal(voiceContact("What’s Mind’s number?",{topic:"mental",nation:"Scotland"}).service,null);
  assert.equal(asksForContact("I feel like a number at work"),false);
});

// Run the actual page's Voice handlers with in-memory device, provider and Auth doubles.
test("interrupted Voice keeps guidance, releases the mic and ignores stale events after restart", async () => {
  const source=await page("coach");
  const handlers=source.slice(source.indexOf("const cancelSupportSpeech ="),source.indexOf("  useEffect(() => () => {",source.indexOf("const cancelSupportSpeech ="))) +
    source.slice(source.indexOf("const startVoiceSession ="),source.indexOf("const latestSignal = history"));
  const sent=[], messages=[], spoken=[];
  let stopped=0, state, notice, support;
  const ctx={
    classifyWorkplaceSupportSafety, buildWorkplaceSupportSafetyReply, supportTopic, asksForContact, safeCoachText, voiceContact,
    document:{createElement:()=>({})},clearTimeout(){},
    window:{speechSynthesis:{getVoices:()=>[{localService:true,lang:"en-GB"}],speak:u=>spoken.push(u.text),cancel(){}}},
    SpeechSynthesisUtterance:class {constructor(text){this.text=text}},
    navigator:{mediaDevices:{getUserMedia:async()=>({getTracks:()=>[{stop(){stopped++}}]})}},
    RTCPeerConnection:class {
      addTrack(track){this.track=track}
      getSenders(){return [{track:this.track}]}
      createDataChannel(){return {readyState:"open",send:data=>sent.push(JSON.parse(data)),close(){}}}
      createOffer(){return {sdp:"fictional"}}
      setLocalDescription(){} setRemoteDescription(){} close(){}
    },
    supabase:{auth:{getSession:async()=>({data:{session:{access_token:"test"}}})}},
    fetch:async()=>({ok:true,text:async()=>"fictional"}),
    setVoiceEnergy(){},setEmotionalState(){},setVoiceTranscript(){},
    setVoiceState:v=>{state=v},setVoiceSupport:v=>{support=v},
    setVoiceNotice:v=>{notice=typeof v==="function"?v(notice):v},
    setMessages:fn=>messages.push(...fn([])),
    profileKey:"fictional",coachMode:"",name:"",journey:null,personalKnowledge:null,profile:{},history:[],mindEntries:[],journalEntries:[],
  };
  for(const key of handlers.match(/\b\w+(?=\.current)/g)) ctx[key]={current:null};
  const start=runInNewContext(handlers+"\nstartVoiceSession",ctx);
  const turn=(dc,transcript,type="conversation.item.input_audio_transcription.completed")=>dc.onmessage({data:JSON.stringify({type,transcript})});
  await start();
  const first=ctx.dataChannelRef.current;
  assert.ok(first);
  await turn(first,"I can’t keep myself safe");
  assert.equal(support,"emergency");
  assert.match(notice,/999/);
  await turn(first,"","response.done");
  assert.equal(state,"listening");
  first.onclose();
  assert.equal(stopped,1);
  assert.equal(state,"ready");
  assert.match(notice,/999/);
  assert.match(messages.at(-1).content,/999/);
  await start();
  const next=ctx.dataChannelRef.current;
  assert.notEqual(first,next);
  const before=sent.length;
  await turn(first,"I need a debt helpline");
  await turn(next,"","conversation.item.input_audio_transcription.failed");
  assert.equal(sent.length,before);
  assert.match(notice,/repeat/);
  await turn(next,"I need a debt helpline");
  assert.equal(support,"money");
  assert.equal(sent.length,0);
  assert.equal(spoken.length,2);
  assert.doesNotMatch(spoken.join(" "),/\d|debt|myself/);
  for (const phrase of ["Read out their number", "What's that number again?", "Can you repeat the helpline number?"]) {
    await turn(next,phrase);
    assert.equal(spoken.at(-1).replace(/\D/g,""),contacts.debt.phone.replace(/\D/g,""));
    assert.equal(support,"money");
  }
  await turn(next,"How do I reach Mind?");
  await turn(next,"What’s that number again?");
  assert.equal(spoken.at(-1).replace(/\D/g,""),"03001021234");
  assert.equal(sent.length,0);
  next.onerror();
  assert.equal(stopped,2);
});
