import test from "node:test";
import assert from "node:assert/strict";
import { activationQuote, providers } from "../lib/rootConnect.js";

test("the initial provider library is dormant and uniquely keyed", () => {
  assert.equal(new Set(providers.map(p => p.id)).size, 4);
  assert.ok(providers.every(p => p.status === "dormant"));
});

test("activation fees distinguish first and additional API connections", () => {
  assert.equal(activationQuote("spreadsheet").pence, 49500);
  assert.equal(activationQuote("standard", 0).pence, 155000);
  assert.equal(activationQuote("standard", 1).pence, 75000);
  assert.equal(activationQuote("standard", 8).pence, 75000);
  for (const n of [undefined, -1, 0.5, "0"]) assert.throws(() => activationQuote("standard", n));
  assert.throws(() => activationQuote("unknown"));
});

test("included usage and custom quotes remain distinct", () => {
  for (const key of ["manual", "upload", "standard-sync"]) assert.equal(activationQuote(key).pence, 0);
  assert.deepEqual(activationQuote("bespoke"), { currency: "GBP", basis: "from", pence: 400000 });
  assert.deepEqual(activationQuote("enterprise"), { currency: "GBP", basis: "quote", pence: null });
});
