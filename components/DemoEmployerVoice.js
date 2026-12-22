"use client";
import {useEffect,useRef,useState} from "react";
import {supabase} from "../lib/supabase";
import {createHRRealtimeTranscript,realtimeHistory} from "../lib/hrRealtimeTranscript.js";

export default function DemoEmployerVoice({conversation,setConversation,businessRange,asking,active,setActive,style}){
  const current=useRef(null);
  const [notice,report]=useState("");
  useEffect(()=>{
    const leave=()=>stop();
    window.addEventListener("pagehide",leave);
    const {data}=supabase.auth.onAuthStateChange((event,session)=>{
      if(current.current?.user&&(event==="SIGNED_OUT"||session?.user?.id!==current.current.user))stop();
    });
    return ()=>{window.removeEventListener("pagehide",leave);data.subscription.unsubscribe();stop()};
  },[]);

  function stop(s=current.current,message=""){
    if(!s)return;
    if(current.current===s){current.current=null;setActive(false);report(message)}
    clearTimeout(s.warning);clearTimeout(s.expiry);
    s.mic?.getTracks().forEach(t=>t.stop());
    s.pc?.close();
    if(s.audio){s.audio.pause();s.audio.srcObject=null}
    if(s.reservation&&!s.ending){
      s.ending=true;
      fetch("/api/introducer/voice-session/end",{
        method:"POST",keepalive:true,headers:s.headers,body:JSON.stringify({reservationId:s.reservation})
      }).then(r=>{if(!r.ok)throw Error()}).catch(()=>{
        if(!current.current)report("Microphone stopped. We couldn’t confirm that the conversation ended. Please wait before reconnecting.");
      });
    }
  }

  async function start(){
    if(current.current||asking)return;
    const s={id:crypto.randomUUID()};
    current.current=s;setActive(true);report("Connecting…");
    try{
      const {data:{session}}=await supabase.auth.getSession();
      if(!session?.access_token||current.current!==s)return stop(s,"Sign in again to start Voice.");
      s.user=session.user.id;
      s.headers={Authorization:"Bearer "+session.access_token,"Content-Type":"application/json"};
      s.mic=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:true,noiseSuppression:true,autoGainControl:false}});
      if(current.current!==s)return stop(s);
      const pc=s.pc=new RTCPeerConnection();
      s.audio=new Audio();
      pc.ontrack=({streams})=>{
        if(current.current!==s)return;
        s.audio.srcObject=streams[0];
        s.audio.play().catch(()=>stop(s,"Audio unavailable. Please reconnect."));
      };
      pc.onconnectionstatechange=()=>{
        if(current.current===s&&["failed","closed","disconnected"].includes(pc.connectionState))stop(s,"Voice disconnected. You can reconnect.");
      };
      s.mic.getTracks().forEach(track=>pc.addTrack(track,s.mic));
      const channel=pc.createDataChannel("oai-events");
      const transcript=createHRRealtimeTranscript(s.id);
      channel.onopen=()=>{
        if(current.current!==s)return;
        for(const item of realtimeHistory(conversation.slice(-6)))channel.send(JSON.stringify(item));
        report("Listening. You can interrupt Root at any time.");
      };
      channel.onclose=()=>{if(current.current===s)stop(s,"Voice session ended.")};
      channel.onmessage=({data})=>{
        if(current.current!==s)return;
        const event=JSON.parse(data);
        if(event.type==="error")return stop(s,"Voice could not continue. Please reconnect.");
        const entries=transcript.consume(event).filter(e=>e.final&&!e.interrupted&&e.content);
        setConversation(old=>[...old.filter(e=>e.voiceSessionId!==s.id),...entries].slice(-12));
      };
      const offer=await pc.createOffer();
      await pc.setLocalDescription(offer);
      if(current.current!==s)return stop(s);
      const response=await fetch("/api/realtime-session",{
        method:"POST",headers:s.headers,cache:"no-store",
        body:JSON.stringify({experience:"fictional-employer",sdp:offer.sdp,businessRange})
      });
      if(!response.ok){
        const reason=({403:"Voice is unavailable for this account.",429:"End any open Voice session and try again later."})[response.status];
        return stop(s,reason||"Could not start employer Voice. Please try again.");
      }
      s.reservation=response.headers.get("X-Root-Voice-Reservation");
      const planned=Number(response.headers.get("X-Root-Voice-Planned-Seconds"));
      const warning=Number(response.headers.get("X-Root-Voice-Warning-Before-Seconds"));
      if(current.current!==s||!s.reservation||!Number.isInteger(planned)||planned<=0)return stop(s,"Voice could not start. Please try again later.");
      s.warning=setTimeout(()=>report("Voice will end shortly."),Math.max(0,planned-warning)*1000);
      s.expiry=setTimeout(()=>stop(s,"Session time reached."),planned*1000);
      await pc.setRemoteDescription({type:"answer",sdp:await response.text()});
    }catch{stop(s,"Unable to connect. Check microphone access and try again.")}
  }
  return <div>
    <button type="button" disabled={asking} style={style} onClick={()=>active?stop():start()}>
      {active?"End voice conversation":"🎤 Start a voice conversation"}
    </button>
    <p role="status">{notice}</p>
  </div>;
}
