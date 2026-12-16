"use client";

import { useEffect, useRef, useState } from "react";
import { findPractice, loadMindDetail, loadMindHistory, mindMoment } from "../../lib/mindHistory.js";
import styles from "./journey.module.css";

const dates = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "long", year: "numeric" });
function dateOf(row) {
  const date = Date.parse(row.created_at || row.started_at);
  return Number.isFinite(date) ? dates.format(date) : "Date unavailable";
}

function Motif({ kind }) {
  const lines = {
    Reflection: "M8 26Q10 10 28 8Q27 25 8 26L22 14",
    Intensity: "M5 19H11L15 10L20 26L24 17H31",
    Recovery: "M6 23Q18 6 30 23M7 27H29",
    "Measured session": "M9 25V16M18 25V9M27 25V19",
  };
  return <svg aria-hidden="true" viewBox="0 0 36 36" width="38" height="38" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
    <path d={lines[kind] || "M5 15H21C29 15 25 6 21 10M5 20H26C32 20 29 28 25 25M8 25H17"} />
  </svg>;
}

function Reading({ moment }) {
  const { before, after, intensity, feedback } = moment;
  if (before != null && after != null) return <span>Before {before}/10 · After {after}/10</span>;
  if (before != null) return <span>Starting intensity · {before}/10</span>;
  if (after != null) return <span>Afterwards · {after}/10</span>;
  if (feedback) return <span>{feedback}</span>;
  if (moment.change != null) return <span>Recorded change · {moment.change > 0 ? "+" : ""}{moment.change}</span>;
  if (intensity != null) return <span>Intensity · {intensity}/10</span>;
  return null;
}

function PracticeAudio({ practice }) {
  const [state, setState] = useState("loading");
  useEffect(() => {
    if (state !== "loading") return;
    const timeout = setTimeout(() => setState("unavailable"), 15000);
    return () => clearTimeout(timeout);
  }, [state]);

  if (state === "unavailable") {
    return <p role="status">Audio replay is unavailable right now. Your saved entry is still here.</p>;
  }
  const ready = state === "ready";
  return <>
    {!ready && <p role="status">Loading your guided audio…</p>}
    <audio aria-label={practice.title} controls={ready} hidden={!ready}
      preload="auto" src={practice.audio}
      onCanPlay={({ currentTarget }) => {
        const duration = currentTarget.duration;
        setState(Number.isFinite(duration) && duration > 0 ? "ready" : "unavailable");
      }}
      onError={() => setState("unavailable")}
    />
  </>;
}

function SavedDetails({ row, tools, panic, emotions }) {
  const moment = mindMoment(row);
  const practice = findPractice(row, tools, panic);
  const feeling = row.emotion || row.emotional_state;
  const fields = [
    ["How you felt", emotions.find(item => item.id === feeling)?.title || feeling],
    [row.tool === "Values & behaviour change" ? "What mattered" : row.tool === "Journaling prompts" ? "Your reflection" : "What was happening", row.situation],
    ["Your thought", row.automatic_thought],
    ["Another perspective", row.reframe],
    ["What Root noticed", row.thought_notice],
    ["A question to revisit", row.thought_question],
    ["Your next step", row.next_step],
    ["A suggestion from Root", row.thought_next_step],
    ["Your feedback", row.user_observation],
  ];
  const seen = new Set();
  const saved = fields.filter(([label, raw]) => {
    const value = raw?.trim();
    if (!value || seen.has(value) || (label === "Your next step" && moment.panic && moment.after != null)) return false;
    if (practice && /^The user completed (a |the ).*\.$/.test(value)) return false;
    seen.add(value);
    return true;
  });
  return <>
    <div className={styles.reading}>
      <Reading moment={moment} />
      {moment.before != null && moment.after == null && <p>Only a starting reading is linked to this entry.</p>}
      {moment.after != null && moment.before == null && <p>No starting reading is linked to this entry.</p>}
    </div>
    {saved.map(([label, value]) => (
      <div key={label} className={styles.field}><strong>{label}</strong><p>{value}</p></div>
    ))}
    {!saved.length && !practice && <p>No additional notes were saved with this entry.</p>}
    {!practice && ["Guided practice", "Measured session"].includes(moment.kind) && (
      <p role="status">Replay is unavailable for this saved practice. The original recording couldn’t be matched.</p>
    )}
    {practice && <section className={styles.practice}>
      <h3>Revisit {practice.title}</h3>
      {practice.body && <p>{practice.body}</p>}
      {practice.steps && <ol>{practice.steps.map(step => <li key={step.title}><strong>{step.title}</strong><p>{step.text}</p></li>)}</ol>}
      {practice.audio ? <PracticeAudio key={practice.audio} practice={practice} /> : !practice.steps?.length && <p role="status">Audio replay is unavailable for this practice.</p>}
      <small>Revisiting this practice won’t record a new session.</small>
    </section>}
  </>;
}

function incomplete(moment) {
  return moment.kind === "Measured session" && (moment.before == null || moment.after == null);
}

function EntryDialog({ client, context, entry, sessions, close, ...resources }) {
  const dialog = useRef(null);
  const [detail, setDetail] = useState(null);
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    const node = dialog.current;
    node.showModal();
    node.scrollTop = 0;
    return () => node.close();
  }, []);
  useEffect(() => {
    let active = true;
    loadMindDetail(client, context, entry.id, sessions)
      .then(row => { if (active) setDetail(row); })
      .catch(() => { if (active) setDetail(false); });
    return () => { active = false; };
  }, [client, context, entry, sessions, retry]);
  return <dialog ref={dialog} className={styles.dialog} aria-labelledby="journey-detail-title"
    onCancel={event => { event.preventDefault(); dialog.current.close(); close(); }}>
    <div className={styles.top}>
      <span className={styles.label}>{dateOf(entry)}{incomplete(mindMoment(entry)) && " · Incomplete session"}</span>
      <button type="button" onClick={() => { dialog.current.close(); close(); }}>Close ×</button>
    </div>
    <h2 id="journey-detail-title">{mindMoment(entry).title}</h2>
    {detail === null ? <p role="status">Opening your entry…</p> : detail === false ?
      <div role="alert">This entry couldn’t be opened. <button type="button" onClick={() => { setDetail(null); setRetry(n => n + 1); }}>Try again</button></div> :
      <SavedDetails row={detail} {...resources} />}
  </dialog>;
}

export default function MindJourney({ client, context, ...resources }) {
  const [sessions, setSessions] = useState(false);
  const [page, setPage] = useState(0);
  const [result, setResult] = useState(null);
  const [entry, setEntry] = useState(null);
  const [retry, setRetry] = useState(0);
  const [expanded, setExpanded] = useState(false);
  const heading = useRef(null);
  useEffect(() => {
    let active = true;
    loadMindHistory(client, context, page, sessions)
      .then(data => { if (active) setResult(data); })
      .catch(() => { if (active) setResult(false); });
    return () => { active = false; };
  }, [client, context, page, sessions, retry]);

  function navigate(nextPage, nextSessions) {
    setResult(null);
    setExpanded(false);
    setSessions(nextSessions);
    setPage(nextPage);
    heading.current.focus();
  }

  return <section className={styles.journey} aria-labelledby="mind-journey">
    <div className={styles.top}>
      <div>
        <span className={styles.label}>Personal history</span>
        <h2 ref={heading} tabIndex={-1} id="mind-journey">Your Mind Journey</h2>
      </div>
      <div className={styles.switcher} role="group" aria-label="History view">
        {[false, true].map(mode => <button key={String(mode)} type="button" aria-pressed={sessions === mode}
          onClick={() => { if (sessions !== mode) navigate(0, mode); }}>
          {mode ? "Measured sessions" : "Saved moments"}
        </button>)}
      </div>
    </div>
    <p className={styles.hint}>{sessions ? "See readings recorded together during a single practice." : "Open a moment to revisit your notes, feelings or practice."}</p>
    {result === null ? <p role="status">Loading your journey…</p> : result === false ?
      <div role="alert">Your history couldn’t be loaded. <button type="button" onClick={() => { setResult(null); setRetry(n => n + 1); }}>Try again</button></div> :
      <>
        {!result.rows.length && <p role="status">{sessions ? "No measured sessions yet. Your individual readings stay in Saved moments." : "Your saved check-ins, reflections and practices will appear here."}</p>}
        <div className={styles.grid}>
          {result.rows.slice(0, expanded ? result.rows.length : 3).map(row => {
            const moment = mindMoment(row);
            return <button key={row.id} type="button" aria-haspopup="dialog" className={styles.card} onClick={() => setEntry(row)}>
              <span className={styles.meta}><Motif kind={moment.kind} />{dateOf(row)}</span>
              <span className={styles.label}>{incomplete(moment) ? "Incomplete session" : moment.kind}</span>
              <strong>{moment.title}</strong>
              <Reading moment={moment} />
              <span className={styles.open}>View entry <span aria-hidden="true">↗</span></span>
            </button>;
          })}
        </div>
        <div className={styles.pages}>
          {page > 0 && <button type="button" onClick={() => navigate(page - 1, sessions)}>Newer entries</button>}
          {result.rows.length > 3 && <button type="button" aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>{expanded ? "Show fewer" : "Show " + (result.rows.length - 3) + " more"}</button>}
          {result.hasOlder && expanded && <button type="button" onClick={() => navigate(page + 1, sessions)}>Older entries</button>}
        </div>
      </>}
    {entry && <EntryDialog client={client} context={context} entry={entry} sessions={sessions} close={() => setEntry(null)} {...resources} />}
  </section>;
}
