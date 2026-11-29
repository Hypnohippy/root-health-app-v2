"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { supabase } from "../../lib/supabase";
import Nav from "../../components/Nav";
import RootEnso from "../../components/RootEnso";
import RootAtmosphere from "../../components/RootAtmosphere";
import PlaybookTracker from "../../components/playbook/PlaybookTracker";
import { useRoot } from "../../context/RootContext";
import {
  createRootDictation,
  transcribeRootAudio,
} from "../../lib/rootDictation";


const categories = [
  "Nutrition",
  "Gut Health",
  "Stress & Anxiety",
  "Sleep",
  "Movement",
  "Recovery",
  "Mind & Mood",
  "Routines",
  "General",
];

function renderInlineFormatting(text) {
  return String(text || "")
    .split(/(\*\*[^*]+\*\*)/g)
    .filter(Boolean)
    .map((part, index) =>
      part.startsWith("**") && part.endsWith("**") ? (
        <strong key={index}>{part.slice(2, -2)}</strong>
      ) : (
        part
      )
    );
}

function isTableDivider(line) {
  return /^\s*\|?\s*:?-{3,}:?\s*(\|\s*:?-{3,}:?\s*)+\|?\s*$/.test(line);
}

function tableCells(line) {
  return line
    .trim()
    .replace(/^\||\|$/g, "")
    .split("|")
    .map((cell) => cell.trim());
}

function playbookDisplay(entry) {
  // Root-generated plans can contain a generic record title followed by
  // a more useful 'Title: ...' within their text. Display that specific
  // name but never alter the saved content or its revision history.
  const source = String(entry?.content || "").replace(/\r\n/g, "\n");
  const lines = source.split("\n");
  const first = lines.slice(0, 12);
  const titleIndex = first.findIndex((line) => /^\s*(?:\*\*)?Title\s*:\s*/i.test(line));
  const embeddedTitle = titleIndex >= 0
    ? first[titleIndex]
        .replace(/^\s*(?:\*\*)?Title\s*:\s*/i, "")
        .replace(/^(?:\s*\*\*\s*)+/, "")
        .replace(/(?:\s*\*\*)+\s*$/, "")
        .trim()
    : "";
  const recordTitle = String(entry?.title || "").trim();
  const useEmbedded = embeddedTitle && embeddedTitle.length <= 160 &&
    (/\b(?:support plan|plan)\b/i.test(recordTitle) || embeddedTitle.toLowerCase() === recordTitle.toLowerCase());
  const displayTitle = useEmbedded ? embeddedTitle : recordTitle;
  let content = source;
  if (useEmbedded) {
    // Drop repeated title/category preamble only from the displayed copy.
    // The full unmodified content is still passed to review, save and history.
    const normalized = (s) => s.replace(/^[\s#*]+|[\s#*]+$/g, "").trim().toLowerCase();
    const clean = [...lines];
    let removed = 0;
    for (let i = 0; i < clean.length && i < 12 && removed < 4; i += 1) {
      const current = normalized(clean[i]);
      if (current === normalized(recordTitle) ||
          current === normalized(displayTitle) ||
          /^category\s*:/i.test(current) ||
          /^title\s*:/i.test(current)) {
        clean[i] = "";
        removed += 1;
      }
    }
    content = clean.join("\n").trimStart();
  }
  return { title: displayTitle, content };
}

function PlaybookContent({ content }) {
  const lines = String(content || "").replace(/\r\n/g, "\n").split("\n");
  const blocks = [];

  for (let index = 0; index < lines.length; ) {
    const line = lines[index];
    const trimmed = line.trim();

    if (!trimmed) {
      index += 1;
      continue;
    }

    if (
      trimmed.includes("|") &&
      index + 1 < lines.length &&
      isTableDivider(lines[index + 1])
    ) {
      const header = tableCells(trimmed);
      const rows = [];
      index += 2;

      while (index < lines.length && lines[index].trim().includes("|")) {
        rows.push(tableCells(lines[index]));
        index += 1;
      }

      blocks.push(
        <div key={`table-${index}`} style={styles.markdownTableScroll}>
          <table className="root-playbook-markdown-table" style={styles.markdownTable}>
            <thead>
              <tr>
                {header.map((cell, cellIndex) => (
                  <th key={cellIndex} style={styles.markdownTh}>
                    {renderInlineFormatting(cell)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((row, rowIndex) => (
                <tr key={rowIndex}>
                  {row.map((cell, cellIndex) => (
                    <td key={cellIndex} style={styles.markdownTd}>
                      {renderInlineFormatting(cell)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
      continue;
    }

    const heading = trimmed.match(/^(#{1,3})\s+(.+)$/);
    if (heading) {
      blocks.push(
        <h3 key={`heading-${index}`} style={styles.markdownHeading}>
          {renderInlineFormatting(heading[2])}
        </h3>
      );
      index += 1;
      continue;
    }

    if (/^[-*]\s+/.test(trimmed)) {
      const items = [];
      while (index < lines.length && /^[-*]\s+/.test(lines[index].trim())) {
        items.push(lines[index].trim().replace(/^[-*]\s+/, ""));
        index += 1;
      }
      blocks.push(
        <ul key={`list-${index}`} style={styles.markdownList}>
          {items.map((item, itemIndex) => (
            <li key={itemIndex}>{renderInlineFormatting(item)}</li>
          ))}
        </ul>
      );
      continue;
    }

    blocks.push(
      <p key={`paragraph-${index}`} style={styles.markdownParagraph}>
        {renderInlineFormatting(trimmed)}
      </p>
    );
    index += 1;
  }

  return <div style={styles.markdownContent}>{blocks}</div>;
}

export default function PlaybookPage() {
  const { identity } = useRoot();
  const profileKey = identity?.personal?.profileKey;
  const [entries, setEntries] = useState([]);
  const [selectedCategory, setSelectedCategory] = useState("All");
  const [searchTerm, setSearchTerm] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState(null);
  const [reviewEntry, setReviewEntry] = useState(null);
  const [reviewInstruction, setReviewInstruction] = useState("");
  const [reviewPreview, setReviewPreview] = useState("");
  const [reviewing, setReviewing] = useState(false);
  const [reviewStatus, setReviewStatus] = useState("");
  const [reviewRecording, setReviewRecording] = useState(false);
  const [reviewTranscribing, setReviewTranscribing] = useState(false);
  const [reviewVoiceError, setReviewVoiceError] = useState("");

const reviewRef = useRef(null);
const dictationRef = useRef(null);

const [openEntryId, setOpenEntryId] = useState(null);
const [versionHistoryByEntry, setVersionHistoryByEntry] = useState({});

  const [title, setTitle] = useState("");
  const [category, setCategory] = useState("General");
  const [content, setContent] = useState("");

  useEffect(() => {
    if (profileKey) loadEntries();
  }, [profileKey]);

  const loadEntries = async () => {
 if (!profileKey) return;

    setLoading(true);

    const { data, error } = await supabase
      .from("playbook_entries")
      .select("*")
      .eq("profile_key", profileKey)
      .order("created_at", { ascending: false });

    if (!error) {
      setEntries(Array.isArray(data) ? data : []);
    } else {
      console.error("PLAYBOOK LOAD ERROR:", error);
    }

    setLoading(false);
  };

  const filteredEntries = useMemo(() => {
    const cleanSearch = searchTerm.trim().toLowerCase();

    let nextEntries =
      selectedCategory === "All"
        ? entries
        : entries.filter((entry) => entry.category === selectedCategory);

    if (selectedCategory === "All" && cleanSearch) {
      nextEntries = nextEntries.filter((entry) => {
        const searchableText = [
          entry.title,
          entry.category,
          entry.content,
          entry.source,
        ]
          .filter(Boolean)
          .join(" ")
          .toLowerCase();

        return searchableText.includes(cleanSearch);
      });
    }

    return nextEntries;
  }, [entries, selectedCategory, searchTerm]);

  const runPlaybookReview = async (instructionText, entryForReview = reviewEntry) => {
  if (!entryForReview || !instructionText.trim()) return;

  setReviewStatus("");
  setReviewing(true);

  const res = await fetch("/api/playbook-review", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${(await supabase.auth.getSession()).data.session?.access_token || ""}`,
    },
    body: JSON.stringify({
     profileKey,
     title: entryForReview.title,
    category: entryForReview.category,
    currentContent: entryForReview.content,
      instruction: instructionText,
    }),
  });

  const json = await res.json();

  if (json.ok) {
  setReviewPreview(json.updatedContent);
  setReviewStatus("updated");
} else {
  setReviewStatus("");
  alert(json.error || "Root could not review this entry.");
}

  setReviewing(false);
};
  const startReviewVoiceInput = async () => {
  setReviewVoiceError("");
  setReviewStatus("");

  try {
    if (!dictationRef.current) {
      dictationRef.current =
        createRootDictation();
    }

    const dictation =
      dictationRef.current;

    if (!dictation.isSupported()) {
      setReviewVoiceError(
        "Audio recording is not supported in this browser."
      );
      return;
    }

    /*
     * Begin a genuine audio recording.
     *
     * Unlike browser SpeechRecognition,
     * Root will keep recording until the
     * user decides they have finished.
     */

    await dictation.start();

    setReviewRecording(true);
  } catch (error) {
    console.error(
      "Could not start Playbook dictation:",
      error
    );

    setReviewRecording(false);

    setReviewVoiceError(
      error?.message ||
        "Root could not start the microphone."
    );
  }
};

const stopReviewVoiceInput = async (
  entryForReview = reviewEntry
) => {
  if (!dictationRef.current) return;

  setReviewRecording(false);
  setReviewTranscribing(true);
  setReviewVoiceError("");

  try {
    /*
     * Stop the recording only because
     * the USER has chosen to stop.
     */

    const audioFile =
      await dictationRef.current.stop();

    /*
     * Send the completed recording through
     * Root's new transcription route.
     */

    const transcript =
      await transcribeRootAudio(
        audioFile,
        identity?.introducerDemo?.enabled === true
          ? { accessToken: (await supabase.auth.getSession()).data.session?.access_token || "", purpose: "playbook_review" }
          : {}
      );

    setReviewInstruction(transcript);

    /*
     * Playbook differs from Journal here:
     *
     * Journal leaves the transcript for the
     * user to edit.
     *
     * Playbook immediately uses the spoken
     * instruction to revise the selected plan.
     */

    await runPlaybookReview(
      transcript,
      entryForReview
    );
  } catch (error) {
    console.error(
      "Playbook dictation failed:",
      error
    );

    setReviewVoiceError(
      error?.message ||
        "Root could not transcribe that recording."
    );
  } finally {
    setReviewTranscribing(false);
  }
};
  const saveEntry = async () => {
  if (!profileKey) {
    alert(
      "Root could not find your profile. Please refresh the page and try again."
    );
    return;
  }
    const cleanTitle = title.trim();
    const cleanContent = content.trim();

    if (!cleanTitle || !cleanContent || saving) return;

    setSaving(true);

    const { data: sessionData } = await supabase.auth.getSession();
    const response = await fetch("/api/personal-playbook", {
      method: "POST",
      headers: { Authorization: `Bearer ${sessionData?.session?.access_token || ""}`, "Content-Type": "application/json" },
      body: JSON.stringify({ profileKey, title: cleanTitle, category, content: cleanContent }),
    });
    const result = await response.json();

    if (response.ok && result.ok) {
      setTitle("");
      setCategory("General");
      setContent("");
      setSearchTerm("");
      await loadEntries();
    } else {
      console.error("PLAYBOOK SAVE ERROR:", result.error);
      alert(result.error || "Something went wrong saving this playbook entry.");
    }

    setSaving(false);
  };

  const deleteEntry = async (entry) => {
    if (!entry?.id || deletingId) return;

    const confirmed = window.confirm(
      `Delete "${entry.title}" from your playbook? This cannot be undone.`
    );

    if (!confirmed) return;

    setDeletingId(entry.id);

    const { error } = await supabase
      .from("playbook_entries")
      .delete()
      .eq("id", entry.id)
      .eq("profile_key", profileKey);

    if (!error) {
      setEntries((current) => current.filter((item) => item.id !== entry.id));

      if (openEntryId === entry.id) {
        setOpenEntryId(null);
      }
    } else {
      console.error("PLAYBOOK DELETE ERROR:", error);
      alert(error.message || "Something went wrong deleting this playbook entry.");
    }

    setDeletingId(null);
  };

  const getPreview = (text, length = 180) => {
    if (!text) return "";
    const clean = text.trim();
    if (clean.length <= length) return clean;
    return `${clean.slice(0, length)}...`;
  };

  const countLines = (text) => {
    if (!text) return 0;
    return text
      .split("\n")
      .map((line) => line.trim())
      .filter(Boolean).length;
  };

  const formatDate = (date) => {
    if (!date) return "No date";
    return new Date(date).toLocaleDateString("en-GB");
  };

  const loadVersionHistory = async (entryId) => {
    if (!entryId || !profileKey) return [];

    const { data: sessionData } = await supabase.auth.getSession();
    const response = await fetch(
      `/api/playbook-versions?entryId=${encodeURIComponent(entryId)}&profileKey=${encodeURIComponent(profileKey)}`,
      {
        headers: {
          Authorization: `Bearer ${sessionData?.session?.access_token || ""}`,
        },
      }
    );

    const result = await response.json().catch(() => ({}));
    const versions = response.ok && result.ok && Array.isArray(result.versions)
      ? result.versions
      : [];

    setVersionHistoryByEntry((current) => ({
      ...current,
      [entryId]: versions,
    }));

    return versions;
  };

  const restoreLatestVersion = async (entry) => {
    const versions =
      versionHistoryByEntry[entry.id] ||
      (await loadVersionHistory(entry.id));

    const latestVersion = versions?.[0];
    if (!latestVersion) {
      alert("There is no earlier version to restore.");
      return;
    }

    if (!window.confirm(`Restore the previous version of "${entry.title}"? The current version will also be kept in history.`)) {
      return;
    }

    const { data: sessionData } = await supabase.auth.getSession();
    const response = await fetch("/api/playbook-versions", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${sessionData?.session?.access_token || ""}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        profileKey,
        entryId: entry.id,
        versionId: latestVersion.id,
      }),
    });

    const result = await response.json().catch(() => ({}));
    if (!response.ok || !result.ok || !result.entry) {
      alert(result.error || "Root could not restore the previous version.");
      return;
    }

    setEntries((current) =>
      current.map((item) =>
        item.id === entry.id ? { ...item, ...result.entry } : item
      )
    );

    if (reviewEntry?.id === entry.id) {
      setReviewEntry(result.entry);
      setReviewPreview(result.entry.content || "");
    }

    await loadVersionHistory(entry.id);
  };

  return (
  <RootAtmosphere type="reflection">
    <main style={styles.page}>
      <Nav />

      <section style={styles.shell}>
        <div style={styles.header}>
          <RootEnso size={84} />

          <p style={styles.kicker}>Root Health</p>

          <h1 style={styles.title}>My Recovery Playbook</h1>

<p style={styles.welcomeLine}>
  Root remembered these because they mattered to you.
</p>

          <p style={styles.subtitle}>
            A personal place for the plans, strategies, foods, routines and
            recovery ideas Root helps you collect over time.
          </p>
        </div>

        <section style={styles.introCard}>
          <p style={styles.introLabel}>Root remembers what may help</p>

          <p style={styles.introText}>
            Your journal records how life feels. Your playbook keeps the things
            that may help — meal plans, calming routines, movement ideas,
            recovery strategies and notes worth coming back to.
          </p>
        </section>

        <section style={styles.formCard}>
          <p style={styles.formLabel}>Add to your playbook</p>

          <input
            style={styles.input}
            value={title}
            onChange={(event) => setTitle(event.target.value)}
            placeholder="Title, for example: 7 Day IBS Meal Plan"
          />

          <select
            style={styles.input}
            value={category}
            onChange={(event) => setCategory(event.target.value)}
          >
            {categories.map((item) => (
              <option key={item} value={item}>
                {item}
              </option>
            ))}
          </select>

          <textarea
            style={styles.textarea}
            value={content}
            onChange={(event) => setContent(event.target.value)}
            placeholder="Write or paste the plan, list, routine or strategy here..."
          />

          <button
            style={{
              ...styles.saveButton,
              opacity: saving ? 0.7 : 1,
            }}
            onClick={saveEntry}
            disabled={saving}
          >
            {saving ? "Saving..." : "Save to Playbook"}
          </button>
        </section>

        <div style={styles.filterRow}>
          {["All", ...categories].map((item) => (
            <button
              key={item}
              style={{
                ...styles.filterButton,
                ...(selectedCategory === item
                  ? styles.filterButtonActive
                  : {}),
              }}
              onClick={() => {
                setSelectedCategory(item);
                setOpenEntryId(null);
              }}
            >
              {item}
            </button>
          ))}
        </div>

        {selectedCategory === "All" && (
          <section style={styles.searchCard}>
            <input
              style={styles.searchInput}
              value={searchTerm}
              onChange={(event) => setSearchTerm(event.target.value)}
              placeholder="Search your playbook, for example: IBS, sleep, breathing, bloating..."
            />

            {searchTerm.trim() && (
              <button
                style={styles.clearSearchButton}
                onClick={() => setSearchTerm("")}
              >
                Clear
              </button>
            )}
          </section>
        )}

        {loading ? (
          <p style={styles.emptyText}>Loading your playbook...</p>
        ) : filteredEntries.length === 0 ? (
          <section style={styles.emptyCard}>
            <h2 style={styles.emptyTitle}>Nothing found yet.</h2>

            <p style={styles.emptyText}>
              Try another search, choose a different category, or save a new
              plan to your playbook.
            </p>
          </section>
        ) : selectedCategory === "All" ? (
          <section style={styles.listCard}>
            <div className="playbook-list-header" style={styles.listHeader}>
              <span>Title</span>
              <span>Category</span>
              <span>Size</span>
              <span>Date</span>
              <span>Actions</span>
            </div>

            {filteredEntries.map((entry) => {
              const isOpen = openEntryId === entry.id;
              const lineCount = countLines(entry.content);
              const isTracker = entry.item_type === "tracker";
              const display = isTracker ? { title: entry.title, content: entry.content } : playbookDisplay(entry);

              return (
                <div key={entry.id} className="playbook-list-item" style={styles.listItem}>
                  <div
                    style={{
                      ...styles.listMain,
                      ...(isOpen ? styles.listMainExpanded : {}),
                    }}
                  >
                    <strong style={styles.listTitle}>{display.title}</strong>

                    {isOpen ? (
                      isTracker ? <PlaybookTracker entry={entry} profileKey={profileKey} /> : <PlaybookContent content={display.content} />
                    ) : (
                      <p style={styles.listPreview}>
                        {isTracker ? "Interactive tracker" : getPreview(display.content, 90)}
                      </p>
                    )}
                  </div>

                  <span style={styles.listCategory}>{entry.category}</span>

                  <span style={styles.listMeta}>
                    {lineCount > 0 ? `${lineCount} items` : "Saved"}
                  </span>

                  <span style={styles.listMeta}>{formatDate(entry.updated_at || entry.created_at)}</span>

                  <div className="playbook-list-actions" style={styles.listActions}>
                    <button
                      style={styles.smallViewButton}
                      onClick={() => {
                        const nextId = isOpen ? null : entry.id;
                        setOpenEntryId(nextId);
                        if (nextId) loadVersionHistory(entry.id);
                      }}
                    >
                      {isOpen ? "Hide" : "View"}
                    </button>

                    {!isTracker && <button
                 style={styles.smallViewButton}
                  onClick={() => {
  setOpenEntryId(entry.id);
  setReviewEntry(entry);
  setReviewInstruction("");
  setReviewPreview("");

  setTimeout(() => {
    reviewRef.current?.scrollIntoView({
      behavior: "smooth",
      block: "start",
    });
  }, 150);
}}
>
                 Review with Root Voice
            </button>}

                    <button
                      style={{
                        ...styles.smallDeleteButton,
                        opacity: deletingId === entry.id ? 0.65 : 1,
                      }}
                      onClick={() => deleteEntry(entry)}
                      disabled={deletingId === entry.id}
                    >
                      {deletingId === entry.id ? "..." : "Delete"}
                    </button>
                  </div>
                </div>
              );
            })}
           {reviewEntry && (
  <section
  ref={reviewRef}
  style={styles.formCard}
>
    <p style={styles.formLabel}>Continue with Root</p>

    <h2 style={styles.entryTitle}>{reviewEntry.title}</h2>


    <textarea
      style={styles.textarea}
      value={reviewInstruction}
      onChange={(e) => setReviewInstruction(e.target.value)}
      placeholder="Talk naturally. For example: 'Replace salmon with cod', 'Keep this under £25', 'Add recipes', 'Make it suitable for Type 1 diabetes', or 'Create a shopping list'."
    />

    <button
  style={{
    ...styles.saveButton,
    opacity:
      reviewing ||
      reviewTranscribing
        ? 0.7
        : 1,
  }}
  disabled={
    reviewing ||
    reviewTranscribing
  }
  onClick={() => {
    if (reviewRecording) {
      stopReviewVoiceInput(
        reviewEntry
      );
      return;
    }

    if (reviewInstruction.trim()) {
      runPlaybookReview(
        reviewInstruction,
        reviewEntry
      );
      return;
    }

    startReviewVoiceInput();
  }}
>
  {reviewing
    ? "Root is thinking..."
    : reviewTranscribing
    ? "Transcribing..."
    : reviewRecording
    ? "⏹ Finished speaking"
    : reviewInstruction.trim()
    ? "Continue with Root"
    : "🎙️ Continue with Root Voice"}
</button>
{reviewRecording && (
  <p
    style={{
      margin: "2px 0 0",
      fontSize: "13px",
      lineHeight: "1.6",
      color: "#5E5549",
    }}
  >
    Recording — take your time. Root will continue listening until you press Finished speaking.
  </p>
)}

{reviewTranscribing && (
  <p
    style={{
      margin: "2px 0 0",
      fontSize: "13px",
      lineHeight: "1.6",
      color: "#5E5549",
    }}
  >
    Root is turning your recording into text...
  </p>
)}

{reviewVoiceError && (
  <p
    style={{
      margin: "2px 0 0",
      fontSize: "13px",
      lineHeight: "1.6",
      color: "#8B2E22",
    }}
  >
    {reviewVoiceError}
  </p>
)}

    {reviewPreview && (
  <>
    {(reviewStatus === "updated" ||
      reviewStatus === "saved") && (
      <div
        style={{
          padding: "14px 18px",
          borderRadius: "18px",
          background: "rgba(36,50,36,0.08)",
          border: "1px solid rgba(36,50,36,0.14)",
          color: "#243224",
          fontSize: "14px",
          fontWeight: "700",
          lineHeight: "1.6",
        }}
      >
        {reviewStatus === "saved"
  ? "✓ Saved to your Playbook."
  : "✓ Root has applied your requested change."}
        <div
          style={{
            marginTop: "3px",
            fontWeight: "500",
            opacity: 0.78,
          }}
        >
          {reviewStatus === "saved"
  ? "Your updated Playbook entry is now saved."
  : "Review the updated version below, then save it when you're happy."}
        </div>
      </div>
    )}

    <p style={styles.formLabel}>Updated preview</p>

        <textarea
          style={styles.textarea}
          value={reviewPreview}
          onChange={(e) => setReviewPreview(e.target.value)}
        />

        <button
          style={styles.saveButton}
          onClick={async () => {
            const { data: sessionData } = await supabase.auth.getSession();
            const response = await fetch("/api/personal-playbook", {
              method: "PATCH",
              headers: { Authorization: `Bearer ${sessionData?.session?.access_token || ""}`, "Content-Type": "application/json" },
              body: JSON.stringify({ profileKey, entryId: reviewEntry.id, content: reviewPreview }),
            });
            const result = await response.json();

            if (!response.ok || !result.ok) {
              alert(result.error || "Could not save update.");
              return;
            }

            // Re-read the saved row from Supabase so the visible Playbook always
            // reflects the authoritative persisted version immediately. This is
            // intentionally local to Playbook review and does not touch Coach or
            // the shared Root knowledge/evidence engines.
            const { data: refreshedEntry, error: refreshError } = await supabase
              .from("playbook_entries")
              .select("*")
              .eq("id", reviewEntry.id)
              .eq("profile_key", profileKey)
              .maybeSingle();

            const visibleEntry =
              !refreshError && refreshedEntry
                ? refreshedEntry
                : { ...reviewEntry, content: reviewPreview };

            setEntries((current) =>
              current.map((item) =>
                item.id === reviewEntry.id
                  ? { ...item, ...visibleEntry }
                  : item
              )
            );

            setReviewEntry(visibleEntry);
            setReviewPreview(visibleEntry.content || reviewPreview);
            setOpenEntryId(reviewEntry.id);
            setReviewInstruction("");
            setReviewStatus("saved");
            }}
            >
          Save update
        </button>
      </>
    )}

    <button
      style={styles.deleteButton}
      onClick={() => {
        setReviewEntry(null);
        setReviewInstruction("");
        setReviewPreview("");
      }}
    >
      Close review
    </button>
  </section>
)}
          </section>
        ) : (
          <section style={styles.entryGrid}>
            {filteredEntries.map((entry) => {
              const isOpen = openEntryId === entry.id;
              const lineCount = countLines(entry.content);
              const isTracker = entry.item_type === "tracker";

              return (
                <article key={entry.id} style={styles.entryCard}>
                  <div style={styles.entryTop}>
                    <p style={styles.entryCategory}>{entry.category}</p>
                    <p style={styles.entrySource}>{entry.source || "Root"}</p>
                  </div>

                  <h2 style={styles.entryTitle}>{display.title}</h2>

                  <div style={styles.metaRow}>
                    <span style={styles.metaPill}>
                      {lineCount > 0 ? `${lineCount} notes/items` : "Saved plan"}
                    </span>

                    <span style={styles.metaPill}>
                      {formatDate(entry.updated_at || entry.created_at)}
                    </span>
                  </div>

                  {isOpen ? (
                    isTracker ? <PlaybookTracker entry={entry} profileKey={profileKey} /> : <PlaybookContent content={display.content} />
                  ) : (
                    <p style={styles.entryContent}>{isTracker ? "Open this tracker to add a new observation." : getPreview(display.content)}</p>
                  )}

                  <div style={styles.actionRow}>
                    <button
                      style={styles.viewButton}
                      onClick={() => {
                        const nextId = isOpen ? null : entry.id;
                        setOpenEntryId(nextId);
                        if (nextId) loadVersionHistory(entry.id);
                      }}
                    >
                      {isOpen ? "Hide full plan" : "View full plan"}
                    </button>

                    {!isTracker && <button
                     style={styles.viewButton}
                    onClick={() => {
  setOpenEntryId(entry.id);
  setReviewEntry(entry);
  setReviewInstruction("");
  setReviewPreview("");

  setTimeout(() => {
    reviewRef.current?.scrollIntoView({
      behavior: "smooth",
      block: "start",
    });
  }, 150);
}}
>
                       Review with Root Voice
                        </button>}

                    {versionHistoryByEntry[entry.id]?.length > 0 && (
                      <button
                        style={styles.smallViewButton}
                        onClick={() => restoreLatestVersion(entry)}
                      >
                        Restore previous version
                      </button>
                    )}

                    {versionHistoryByEntry[entry.id]?.length > 0 && (
                      <button
                        style={styles.viewButton}
                        onClick={() => restoreLatestVersion(entry)}
                      >
                        Restore previous version
                      </button>
                    )}

                    <button
                      style={{
                        ...styles.deleteButton,
                        opacity: deletingId === entry.id ? 0.65 : 1,
                      }}
                      onClick={() => deleteEntry(entry)}
                      disabled={deletingId === entry.id}
                    >
                      {deletingId === entry.id ? "Deleting..." : "Delete"}
                    </button>
                  </div>
                </article>
              );
            })}
          </section>
        )}
      </section>
        <style jsx>{`
  @media (max-width: 760px) {
    .playbook-list-header {
      display: none !important;
    }

    .playbook-list-item {
      display: flex !important;
      flex-direction: column !important;
      gap: 10px !important;
      padding: 18px !important;
    }

    .playbook-list-actions {
      justify-content: flex-start !important;
    }

    .root-playbook-markdown-table {
      min-width: 520px;
    }
  }
`}</style>
        </main>
  </RootAtmosphere>
  );
}

const styles = {
 page: {
  minHeight: "100vh",
  padding: "120px 24px 60px",
  fontFamily: "Inter, sans-serif",
},

  shell: {
  maxWidth: "1080px",
  margin: "0 auto",
  background: "rgba(255,255,255,0.22)",
  border: "1px solid rgba(255,255,255,0.34)",
  backdropFilter: "blur(30px)",
  WebkitBackdropFilter: "blur(30px)",
  borderRadius: "42px",
  padding: "42px",
  boxShadow: "0 34px 100px rgba(20,18,15,0.14)",
},
  header: {
    textAlign: "center",
    marginBottom: "28px",
  },

  kicker: {
    margin: "14px 0 8px",
    fontSize: "12px",
    letterSpacing: "0.16em",
    textTransform: "uppercase",
    fontWeight: "800",
    color: "#6D6254",
  },

  title: {
    margin: "0 0 14px",
    fontFamily: "Georgia, serif",
    fontSize: "clamp(42px, 7vw, 76px)",
    lineHeight: "0.95",
    fontWeight: "500",
    color: "#1F241E",
    letterSpacing: "-0.05em",
  },

  subtitle: {
    maxWidth: "760px",
    margin: "0 auto",
    fontSize: "18px",
    lineHeight: "1.8",
    color: "#4B443A",
  },
  welcomeLine: {
  margin: "10px auto 0",
  maxWidth: "680px",
  color: "#4B443A",
  fontSize: "16px",
  lineHeight: "1.7",
  textAlign: "center",
  opacity: 0.86,
},

  introCard: {
    marginBottom: "24px",
    padding: "28px",
    borderRadius: "32px",
    background: "rgba(255,255,255,0.34)",
    border: "1px solid rgba(255,255,255,0.42)",
    backdropFilter: "blur(16px)",
    boxShadow: "0 18px 48px rgba(20,18,15,0.08)",
  },

  introLabel: {
    margin: "0 0 10px",
    fontSize: "12px",
    textTransform: "uppercase",
    letterSpacing: "0.14em",
    color: "#364131",
    fontWeight: "800",
  },

  introText: {
    margin: 0,
    fontSize: "19px",
    lineHeight: "1.85",
    color: "#243224",
  },

  formCard: {
    marginBottom: "24px",
    padding: "26px",
    borderRadius: "30px",
    background: "rgba(255,255,255,0.38)",
    border: "1px solid rgba(255,255,255,0.48)",
    backdropFilter: "blur(16px)",
    boxShadow: "0 18px 48px rgba(20,18,15,0.08)",
    display: "grid",
    gap: "14px",
  },

  formLabel: {
    margin: "0 0 4px",
    fontSize: "12px",
    textTransform: "uppercase",
    letterSpacing: "0.14em",
    color: "#364131",
    fontWeight: "800",
  },

  input: {
    width: "100%",
    boxSizing: "border-box",
    border: "1px solid rgba(36,50,36,0.16)",
    borderRadius: "20px",
    padding: "15px 16px",
    background: "rgba(255,255,255,0.72)",
    color: "#1F241E",
    fontSize: "15px",
    outline: "none",
  },

  textarea: {
    width: "100%",
    boxSizing: "border-box",
    minHeight: "180px",
    border: "1px solid rgba(36,50,36,0.16)",
    borderRadius: "22px",
    padding: "16px",
    background: "rgba(255,255,255,0.72)",
    color: "#1F241E",
    fontSize: "15px",
    lineHeight: "1.7",
    resize: "vertical",
    outline: "none",
  },

  saveButton: {
    border: "none",
    borderRadius: "999px",
    padding: "15px 22px",
    background: "#243224",
    color: "#FFFFFF",
    fontWeight: "800",
    fontSize: "15px",
    cursor: "pointer",
    justifySelf: "start",
  },

  filterRow: {
    display: "flex",
    flexWrap: "wrap",
    gap: "10px",
    marginBottom: "24px",
  },

  filterButton: {
    border: "1px solid rgba(36,50,36,0.14)",
    borderRadius: "999px",
    padding: "11px 15px",
    background: "rgba(255,255,255,0.52)",
    color: "#2B3328",
    cursor: "pointer",
    fontSize: "14px",
    fontWeight: "700",
  },

  filterButtonActive: {
    background: "#243224",
    color: "#FFFFFF",
  },

  searchCard: {
    marginBottom: "22px",
    padding: "16px",
    borderRadius: "24px",
    background: "rgba(255,255,255,0.34)",
    border: "1px solid rgba(255,255,255,0.46)",
    backdropFilter: "blur(16px)",
    display: "flex",
    gap: "10px",
    alignItems: "center",
  },

  searchInput: {
    flex: 1,
    width: "100%",
    boxSizing: "border-box",
    border: "1px solid rgba(36,50,36,0.16)",
    borderRadius: "999px",
    padding: "14px 16px",
    background: "rgba(255,255,255,0.74)",
    color: "#1F241E",
    fontSize: "15px",
    outline: "none",
  },

  clearSearchButton: {
    border: "none",
    borderRadius: "999px",
    padding: "12px 16px",
    background: "#243224",
    color: "#FFFFFF",
    fontWeight: "800",
    fontSize: "13px",
    cursor: "pointer",
  },

  emptyCard: {
    padding: "32px",
    borderRadius: "32px",
    background: "rgba(255,255,255,0.32)",
    border: "1px solid rgba(255,255,255,0.42)",
    backdropFilter: "blur(16px)",
    textAlign: "center",
  },

  emptyTitle: {
    margin: "0 0 12px",
    fontFamily: "Georgia, serif",
    fontSize: "34px",
    fontWeight: "500",
    color: "#1F241E",
  },

  emptyText: {
    margin: 0,
    fontSize: "17px",
    lineHeight: "1.8",
    color: "#4B443A",
  },

  listCard: {
    borderRadius: "28px",
    overflow: "hidden",
    background: "rgba(255,255,255,0.42)",
    border: "1px solid rgba(255,255,255,0.52)",
    backdropFilter: "blur(16px)",
    boxShadow: "0 18px 48px rgba(20,18,15,0.08)",
  },

  listHeader: {
    display: "grid",
    gridTemplateColumns: "2fr 0.9fr 0.7fr 0.7fr 1fr",
    gap: "12px",
    padding: "14px 18px",
    background: "rgba(36,50,36,0.1)",
    color: "#364131",
    fontSize: "12px",
    fontWeight: "900",
    textTransform: "uppercase",
    letterSpacing: "0.1em",
  },

  listItem: {
    display: "grid",
    gridTemplateColumns: "2fr 0.9fr 0.7fr 0.7fr 1fr",
    gap: "12px",
    alignItems: "start",
    padding: "16px 18px",
    borderTop: "1px solid rgba(36,50,36,0.1)",
  },

  listMain: {
    minWidth: 0,
  },

  listMainExpanded: {
    gridColumn: "1 / -1",
  },

  listTitle: {
    display: "block",
    color: "#1F241E",
    fontSize: "15px",
    marginBottom: "5px",
  },

  listPreview: {
    margin: 0,
    color: "#5E5549",
    fontSize: "13px",
    lineHeight: "1.5",
  },

  listExpanded: {
    margin: "8px 0 0",
    whiteSpace: "pre-line",
    color: "#3E372F",
    fontSize: "14px",
    lineHeight: "1.7",
  },

  markdownContent: {
    marginTop: "10px",
    color: "#3E372F",
    fontSize: "15px",
    lineHeight: "1.75",
  },

  markdownParagraph: {
    margin: "0 0 10px",
    whiteSpace: "pre-wrap",
  },

  markdownHeading: {
    margin: "20px 0 8px",
    color: "#243224",
    fontFamily: "Georgia, serif",
    fontSize: "19px",
    lineHeight: "1.35",
  },

  markdownList: {
    margin: "6px 0 14px",
    paddingLeft: "22px",
  },

  markdownTableScroll: {
    width: "100%",
    margin: "12px 0 18px",
    overflowX: "auto",
  },

  markdownTable: {
    width: "100%",
    borderCollapse: "collapse",
    fontSize: "14px",
    tableLayout: "auto",
  },

  markdownTh: {
    padding: "10px 12px",
    borderBottom: "1px solid rgba(36,50,36,0.22)",
    background: "rgba(36,50,36,0.07)",
    textAlign: "left",
    color: "#243224",
  },

  markdownTd: {
    padding: "9px 12px",
    borderBottom: "1px solid rgba(36,50,36,0.10)",
    textAlign: "left",
    verticalAlign: "top",
  },

  listCategory: {
    color: "#364131",
    fontWeight: "800",
    fontSize: "13px",
  },

  listMeta: {
    color: "#6D6254",
    fontWeight: "700",
    fontSize: "13px",
  },

  listActions: {
    display: "flex",
    flexWrap: "wrap",
    gap: "8px",
    justifyContent: "flex-end",
  },

  smallViewButton: {
    border: "none",
    borderRadius: "999px",
    padding: "8px 12px",
    background: "#243224",
    color: "#FFFFFF",
    fontWeight: "800",
    fontSize: "12px",
    cursor: "pointer",
  },

  smallDeleteButton: {
    border: "1px solid rgba(120,40,30,0.25)",
    borderRadius: "999px",
    padding: "8px 12px",
    background: "rgba(255,255,255,0.58)",
    color: "#8B2E22",
    fontWeight: "800",
    fontSize: "12px",
    cursor: "pointer",
  },

  entryGrid: {
    display: "grid",
    gridTemplateColumns: "repeat(auto-fit, minmax(280px, 1fr))",
    gap: "18px",
  },

  entryCard: {
    padding: "24px",
    borderRadius: "28px",
    background: "rgba(255,255,255,0.42)",
    border: "1px solid rgba(255,255,255,0.52)",
    backdropFilter: "blur(16px)",
    boxShadow: "0 18px 48px rgba(20,18,15,0.08)",
  },

  entryTop: {
    display: "flex",
    justifyContent: "space-between",
    gap: "12px",
    marginBottom: "14px",
  },

  entryCategory: {
    margin: 0,
    fontSize: "12px",
    textTransform: "uppercase",
    letterSpacing: "0.12em",
    color: "#364131",
    fontWeight: "800",
  },

  entrySource: {
    margin: 0,
    fontSize: "12px",
    color: "#6D6254",
    fontWeight: "700",
  },

  entryTitle: {
    margin: "0 0 14px",
    fontFamily: "Georgia, serif",
    fontSize: "28px",
    lineHeight: "1.15",
    fontWeight: "500",
    color: "#1F241E",
  },

  metaRow: {
    display: "flex",
    flexWrap: "wrap",
    gap: "8px",
    marginBottom: "14px",
  },

  metaPill: {
    display: "inline-flex",
    borderRadius: "999px",
    padding: "7px 10px",
    background: "rgba(36,50,36,0.08)",
    color: "#364131",
    fontSize: "12px",
    fontWeight: "800",
  },

  entryContent: {
    margin: 0,
    whiteSpace: "pre-line",
    fontSize: "15px",
    lineHeight: "1.8",
    color: "#3E372F",
  },

  actionRow: {
    display: "flex",
    flexWrap: "wrap",
    gap: "10px",
    marginTop: "18px",
  },

  viewButton: {
    border: "none",
    borderRadius: "999px",
    padding: "11px 15px",
    background: "#243224",
    color: "#FFFFFF",
    fontWeight: "800",
    fontSize: "13px",
    cursor: "pointer",
  },

  deleteButton: {
    border: "1px solid rgba(120,40,30,0.25)",
    borderRadius: "999px",
    padding: "11px 15px",
    background: "rgba(255,255,255,0.58)",
    color: "#8B2E22",
    fontWeight: "800",
    fontSize: "13px",
    cursor: "pointer",
  },
};
