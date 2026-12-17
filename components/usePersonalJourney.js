"use client";

import { useRef, useState } from "react";
import { useRoot } from "../context/RootContext";
import { supabase } from "../lib/supabase";
import { guidedStep, personalSteps } from "../lib/rootNavigator";
import { advancePersonalJourney } from "../lib/personalJourney";

const exercises = {
  assessment: "Take a moment to rate your energy quietly to yourself. You don’t have to record a score.",
  body: "Notice where your body feels supported. Pause for one comfortable breath.",
  coach: "Try this Root Coach prompt privately. What is one small thing that could make today a little easier?",
  journal: "Finish this sentence silently: Today I noticed… You don’t need to write it down.",
};
const card = { position: "relative", zIndex: 1, margin: "16px auto", maxWidth: 640, padding: 18, borderRadius: 22,
  background: "rgba(250,252,246,.94)", color: "#254437", lineHeight: 1.6 };
const button = { background: "#284736", color: "white", border: 0, borderRadius: 28,
  padding: "12px 18px", font: "inherit", cursor: "pointer" };

export default function usePersonalJourney(step) {
  const { identity } = useRoot();
  const active = guidedStep(identity) === step;
  const [status, setStatus] = useState("");
  const lock = useRef(false);
  const next = personalSteps[personalSteps.indexOf(step) + 1];
  const blocked = active && Boolean(status);

  async function advance() {
    if (!active || lock.current) return;
    lock.current = true;
    setStatus("saving");
    try {
      if (await advancePersonalJourney(supabase, identity, step)) {
        setStatus("done");
        if (step === "orientation" || !next) window.location.assign(next ? "/" + next : "/");
        return;
      }
    } catch { /* Keep the completed activity separate from its progress retry. */ }
    lock.current = false;
    setStatus("retry");
  }

  const panel = active && (status || exercises[step]) ? (
    <section style={card} aria-label="Your guided Root journey">
      <strong>Step {personalSteps.indexOf(step) + 1} of {personalSteps.length} · Your Root journey</strong>
      {status === "retry" ? <>
        <p role="alert">Root couldn’t confirm your progress. Retry this step without repeating the activity, or reopen Root to resume.</p>
        <button type="button" style={button} onClick={advance}>Retry progress</button>
      </> : status === "saving" ? <p role="status">Saving progress…</p> :
        status === "done" ? <p role="status">Step complete. <a href={next ? "/" + next : "/"}>Continue to {({body:"Body Signals",coach:"Root Coach",journal:"Journal",insights:"Insights"})[next] || "Root" } →</a></p> :
        <details><summary style={{cursor:"pointer"}}>Try this step privately without saving personal details</summary>
          <p>{exercises[step]}</p>
          <button type="button" style={button} onClick={advance}>I’ve completed this exercise</button>
        </details>}
    </section>
  ) : null;
  return { active, advance, blocked, panel, done: status === "done", identity };
}
