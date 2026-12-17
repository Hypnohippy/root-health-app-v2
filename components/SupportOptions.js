"use client";

import { useState } from "react";
import { nations, supportFor, topics } from "../lib/supportDirectory.js";

const field = { maxWidth: "100%", padding: "9px", borderRadius: 12, background: "#fff", color: "#284635", border: "1px solid #acbdb2", font: "inherit" };
const box = { boxSizing:"border-box", width:"100%", minWidth:0, textAlign: "left", color: "#263e34", fontSize: 16, lineHeight: 1.55, margin: "12px 0", padding: "12px 16px", borderRadius: 18, background: "rgba(255,255,255,.84)", overflowWrap: "anywhere" };

export default function SupportOptions({ topic = "", directory = false, onSelection }) {
  const [chosen, choose] = useState(topic);
  const [nation, setNation] = useState("");
  const items = supportFor(chosen, nation);
  const emergency = topic === "emergency";
  return <section aria-label="UK support options" style={box}>
    {emergency ? <strong>Immediate help in the UK</strong> : <>
      <label style={{display:"block"}}>
        {directory ? "Find human support in the UK" : "If you’d like to talk to someone"}
        <select style={{...field,display:"block",width:"100%",margin:"6px 0"}} value={chosen} onChange={e=>{choose(e.target.value); onSelection?.(e.target.value, nation);}}>
          <option value="">Choose a topic</option>
          {Object.entries(topics).map(([id,[label]])=><option key={id} value={id}>{label}</option>)}
        </select>
      </label>
      {chosen && chosen !== "emergency" && <label>Where in the UK?{" "}
        <select style={field} value={nation} onChange={e=>{setNation(e.target.value); onSelection?.(chosen, e.target.value);}}>
          <option value="">Choose an area</option>
          {nations.map(n=><option key={n}>{n}</option>)}
        </select>
      </label>}
    </>}
    {chosen === "abuse" && <p>Choose your area for local support, or select support for men or LGBT+ people above. Only use links or call if it feels safe. Visits and calls may appear in your history.</p>}
    <div aria-live="polite">
      {chosen && !items.length && <p>Choose your area to see the right service.</p>}
      {items.map(item=><div key={item.name} style={{marginTop:10}}>
        <strong>{item.name}</strong> · {item.purpose}<br/>
        {item.phone && <><a style={{color:"inherit",fontWeight:700}} href={"tel:"+item.phone.replaceAll(" ","")} aria-label={"Call "+item.name+" on "+item.phone}>{item.phone}</a>{" · "}</>}
        <a style={{color:"inherit"}} href={item.website} rel="noopener noreferrer" target="_blank">{item.phone ? "Website" : "Find your local service"} ↗</a><br/>
        <small style={{fontSize:15}}>{item.regions.length === nations.length ? "UK" : item.regions.join(", ")} · {item.hours}</small>
        {directory && <small style={{display:"block",fontSize:15}}>Checked {item.verified} · Holiday hours can vary.</small>}
      </div>)}
    </div>
  </section>;
}
