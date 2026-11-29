import assert from "node:assert/strict";
import test from "node:test";
import { readFile } from "node:fs/promises";

const provider = await readFile(new URL("../context/RootContext.js", import.meta.url), "utf8");
const reset = await readFile(new URL("../app/reset-password/page.js", import.meta.url), "utf8");
const navigator = await readFile(new URL("../lib/rootNavigator.js", import.meta.url), "utf8");

test("global identity bootstrap cannot consume recovery callback before password page mounts", () => {
  assert.match(provider, /const pathname = usePathname\(\)/);
  assert.match(provider, /const isPasswordCallback = pathname === "\/reset-password"/);
  const guard = provider.indexOf("if (isPasswordCallback)");
  const initialise = provider.indexOf("async function initialise()", guard);
  assert.ok(guard > 0 && initialise > guard);
  assert.doesNotMatch(provider.slice(guard, initialise), /refreshIdentity\(|getRootIdentity\(|getSession\(/);
  assert.match(provider.slice(guard, initialise), /setLoading\(false\)/);
  assert.match(provider, /\}, \[isPasswordCallback\]\)/);
});

test("reset page preserves token-bound session verification and public navigation", () => {
  assert.match(reset, /const hashParams = new URLSearchParams\(window\.location\.hash/);
  assert.match(reset, /session\?\.access_token === callbackAccessToken/);
  assert.match(navigator, /"\/reset-password"/);
});
