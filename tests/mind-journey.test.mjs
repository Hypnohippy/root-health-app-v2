import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import React from "react";
import { create, act } from "react-test-renderer";
import swc from "next/dist/build/swc/index.js";
import * as history from "../lib/mindHistory.js";

const { loadMindDetail, loadMindHistory, mindMoment, findPractice } = history;
const owner = { scope: "personal", profileKey: "mine", userId: "alice" };
const entry = { id: "a", profile_key: "mine", tool: "CBT-style reframing", created_at: "2026-09-02T12:00:00Z",
  emotion: "private feeling", situation: "private situation", automatic_thought: "private thought", reframe: "private reframe" };
const session = { id: "session", source: "mind", profile_key: "mine", started_at: entry.created_at,
  intervention_name: "Box Breathing", before_score: 6, after_score: 0, completed: true, user_observation: "private feedback" };

function fixture(entries = [entry], sessions = [session]) {
  const calls = [];
  return {
    calls, auth: { getUser: async () => ({ data: { user: { id: "alice" } } }) },
    from(table) {
      let rows = table === "mind_entries" ? entries : sessions;
      let columns;
      function project(row) { return Object.fromEntries(columns.map(key => [key, row[key]])); }
      return {
        select(fields) { calls.push(fields); columns = fields.split(","); return this; },
        eq(key, value) { rows = rows.filter(row => row[key] === value); return this; },
        order() { return this; },
        range(a, b) { return { data: rows.slice(a, b + 1).map(project) }; },
        maybeSingle() { return { data: rows.length === 1 ? project(rows[0]) : null }; },
      };
    },
  };
}

test("details bind to signed-in owner, row ID and Personal scope", async () => {
  const client = fixture([entry, { ...entry, profile_key: "theirs", id: "b" }]);
  assert.equal((await loadMindDetail(client, owner, "a")).automatic_thought, "private thought");
  await assert.rejects(loadMindDetail(client, owner, "b"));
  await assert.rejects(loadMindDetail(client, { ...owner, userId: "bob" }, "a"));
  await assert.rejects(loadMindDetail(client, { ...owner, scope: "workplace" }, "a"));
  await assert.rejects(loadMindDetail(client, null, "a"));
});

test("mixed history paginates without prefetching narrative or free-text emotion", async () => {
  const client = fixture(Array.from({ length: 21 }, (_, i) => ({ ...entry, id: i, tool: i % 2 ? "Box Breathing" : entry.tool })));
  const first = await loadMindHistory(client, owner);
  assert.equal(first.rows.length, 20);
  assert.equal(first.hasOlder, true);
  assert.equal((await loadMindHistory(client, owner, 1)).rows[0].id, 20);
  assert.doesNotMatch(client.calls.join(), /emotion|situation|thought|reframe|next_step|observation/);
});

test("only Mind sessions for this profile qualify, including genuine zero scores", async () => {
  const client = fixture([], [session, { ...session, id: "b", source: "body" }, { ...session, id: "c", profile_key: "theirs" }]);
  const list = await loadMindHistory(client, owner, 0, true);
  assert.deepEqual(list.rows.map(r => r.id), ["session"]);
  assert.equal(mindMoment(list.rows[0]).after, 0);
  assert.equal(mindMoment({ ...session, completed: false }).after, null);
  assert.equal((await loadMindDetail(client, owner, "session", true)).user_observation, "private feedback");
  for (const id of ["b", "c"]) await assert.rejects(loadMindDetail(client, owner, id, true));
});

test("no pairing by timing, no invented outcomes, legacy Panic Reset feedback is qualitative", () => {
  const before = { tool: "Root Measurement — Before", intensity: "7" };
  const after = { tool: "Root Measurement — After", intensity: "3" };
  assert.equal(mindMoment(before).after, null);
  assert.equal(mindMoment(after).before, null);
  assert.equal(mindMoment({ ...before, intensity: "" }).before, null);
  assert.equal(mindMoment({ ...after, next_step: "Before: 7/10. After: 3/10. Improvement: 4 points." }).before, 7);
  assert.equal(mindMoment({ ...after, next_step: "Before: 7/10. After: 2/10. Improvement: 5 points." }).before, null);
  assert.equal(mindMoment({ tool: "Panic Reset Journey", intensity: "0" }).feedback, "Unchanged");
  assert.equal(mindMoment({ tool: "Extended Exhale Breathing", outcome_label: "Much better", outcome_score: 2 }).feedback, "Much better");
});

const panic = { title: "Panic Reset", steps: [{ title: "Orient", text: "Notice shapes." }] };
const tool = { title: "Box Breathing", body: "Fictional guide", audio: "/fixture.mp3" };
test("practice lookup respects versions and avoids guessing between duplicate titles", () => {
  assert.equal(findPractice(session, [tool], panic), tool);
  assert.equal(findPractice(session, [tool, tool], panic), null);
  assert.equal(findPractice({ ...session, intervention_slug: "box", intervention_version: 1 }, [{ ...tool, slug: "box", version: 2 }], panic), null);
  assert.equal(findPractice({ tool: "Panic Reset Journey" }, [], panic), panic);
});

// Exercise the real JSX with the project's installed Next compiler and no network.
globalThis.IS_REACT_ACT_ENVIRONMENT = true;
await swc.loadBindings();
const source = readFileSync(new URL("../app/mind/MindJourney.js", import.meta.url), "utf8");
const { code } = await swc.transform(source, { jsc: { parser: { syntax: "ecmascript", jsx: true },
  transform: { react: { runtime: "classic" } } }, module: { type: "commonjs" } });
const compiled = {};
new Function("require", "exports", "React", code)(id => {
  if (id === "react") return React;
  if (id.endsWith("mindHistory.js")) return history;
  if (id.endsWith(".css")) return {};
  throw new Error(id);
}, compiled, React);
async function mount(client) {
  let tree;
  await act(async () => {
    tree = create(React.createElement(compiled.default, { client, context: owner, tools: [tool], panic, emotions: [] }),
      { createNodeMock: () => ({ showModal() {}, close() {}, focus() {} }) });
  });
  return tree;
}
const click = async button => act(async () => button.props.onClick());
const rendered = tree => JSON.stringify(tree.toJSON());

test("reflection is opened deliberately, dismissed by Escape and removed from the page", async () => {
  const tree = await mount(fixture());
  assert.doesNotMatch(rendered(tree), /private/);
  const card = tree.root.findByProps({ "aria-haspopup": "dialog" });
  assert.equal(card.type, "button");
  await click(card);
  assert.match(rendered(tree), /private thought/);
  assert.match(rendered(tree), /private reframe/);
  await act(async () => tree.root.findByType("dialog").props.onCancel({ preventDefault() {} }));
  assert.doesNotMatch(rendered(tree), /private/);
  await act(async () => tree.unmount());
});

test("guided replay has controls without a recording callback, feedback stays in the opened session", async () => {
  const tree = await mount(fixture([]));
  assert.match(rendered(tree), /Your saved check-ins/);
  await click(tree.root.findAllByType("button")[1]);
  assert.doesNotMatch(rendered(tree), /private feedback/);
  await click(tree.root.findByProps({ "aria-haspopup": "dialog" }));
  assert.match(rendered(tree), /private feedback/);
  const loading = tree.root.findByType("audio").props;
  assert.ok(loading.hidden && !loading.controls && loading.preload === "auto");
  await act(async () => loading.onCanPlay({ currentTarget: { duration: 49.848 } }));
  const audio = tree.root.findByType("audio").props;
  assert.ok(audio.controls && !audio.hidden && !audio.onPlay && !audio.autoPlay);
  await act(async () => audio.onError());
  assert.equal(tree.root.findAllByType("audio").length, 0);
  assert.match(rendered(tree), /Audio replay is unavailable/);
  await act(async () => tree.unmount());
});

test("history request failure is distinct from an empty result and can be retried", async () => {
  const client = fixture();
  const from = client.from;
  client.from = () => { throw new Error("internal error"); };
  const tree = await mount(client);
  assert.ok(tree.root.findByProps({ role: "alert" }));
  assert.doesNotMatch(rendered(tree), /internal error/);
  client.from = from;
  await click(tree.root.findByProps({role: "alert"}).findByType("button"));
  assert.ok(tree.root.findByProps({ "aria-haspopup": "dialog" }));
  await act(async () => tree.unmount());
});

test("legacy numeric changes stay visible without attaching an unsupported feeling", async () => {
  const tree = await mount(fixture([{ ...entry, tool: "Panic Reset Journey", intensity: "-2" }]));
  assert.match(rendered(tree), /Recorded change/);
  assert.match(rendered(tree), /-2/);
  await click(tree.root.findByProps({ "aria-haspopup": "dialog" }));
  assert.match(rendered(tree), /Orient/);
  await act(async () => tree.unmount());
});

test("failed detail access keeps private data out and allows a retry", async () => {
  const client = fixture();
  const auth = client.auth;
  client.auth = { getUser: async () => ({ data: { user: { id: "bob" } } }) };
  const tree = await mount(client);
  await click(tree.root.findByProps({ "aria-haspopup": "dialog" }));
  assert.doesNotMatch(rendered(tree), /private thought/);
  client.auth = auth;
  await click(tree.root.findByProps({ role: "alert" }).findByType("button"));
  assert.match(rendered(tree), /private thought/);
  await act(async () => tree.unmount());
});

test("a single starting reading remains incomplete even alongside a later reading", async () => {
  const tree = await mount(fixture([
    { ...entry, tool: "Root Measurement — Before", intensity: "5" },
    { ...entry, id: "other", tool: "Root Measurement — After", intensity: "2" },
  ]));
  await click(tree.root.findAllByProps({ "aria-haspopup": "dialog" })[0]);
  const detail = tree.root.findByType("dialog");
  assert.ok(detail.findAllByType("p").some(p => p.children.join("").includes("Only a starting reading")));
  await act(async () => tree.unmount());
});

test("the shipped breathing catalogue resolves the historical title to Root's own MP3", () => {
  const page = readFileSync(new URL("../app/mind/page.js", import.meta.url), "utf8");
  const catalog = Array.from(page.matchAll(/title: "([^"]+)",\s*audio:\s*"([^"]+)"/g),
    ([, title, audio]) => ({ title, audio }));
  const row = { tool: "Extended Exhale Breathing" };
  const original = findPractice(row, catalog, panic);
  assert.equal(new URL(original.audio).pathname, "/storage/v1/object/public/root-audio/extended-exhale-breathing-1781357355630.mp3");
  assert.equal(findPractice(row, [...catalog, { ...original, audio: "/other.mp3" }], panic), null);
  assert.equal(findPractice({ ...row, intervention_version: 2 }, catalog, panic), null);
});

test("zero or invalid duration never exposes playback controls", async () => {
  for (const duration of [0, Infinity, NaN]) {
    const tree = await mount(fixture([{ ...entry, tool: tool.title }]));
    await click(tree.root.findByProps({ "aria-haspopup": "dialog" }));
    await act(async () => tree.root.findByType("audio").props.onCanPlay({ currentTarget: { duration } }));
    assert.equal(tree.root.findAllByType("audio").length, 0);
    assert.match(rendered(tree), /Audio replay is unavailable/);
    await act(async () => tree.unmount());
  }
});

test("a retired practice retains its entry without an unrelated player", async () => {
  const tree = await mount(fixture([{ ...entry, tool: "Archived practice" }]));
  await click(tree.root.findByProps({ "aria-haspopup": "dialog" }));
  assert.match(rendered(tree), /Replay is unavailable/);
  assert.match(rendered(tree), /private thought/);
  assert.equal(tree.root.findAllByType("audio").length, 0);
  await act(async () => tree.unmount());
});

test("incomplete sessions are labelled on card and detail, while zero is a valid outcome", async () => {
  const tree = await mount(fixture([], [session, { ...session, id: "open", completed: false, after_score: null }]));
  await click(tree.root.findAllByType("button")[1]);
  const cards = tree.root.findAllByProps({ "aria-haspopup": "dialog" });
  assert.equal(cards[0].findAllByType("span").some(s => s.children.includes("Measured session")), true);
  assert.equal(cards[1].findAllByType("span").some(s => s.children.includes("Incomplete session")), true);
  await click(cards[1]);
  assert.match(JSON.stringify(tree.toJSON().children.at(-1)), /Incomplete session/);
  await act(async () => tree.unmount());
});
