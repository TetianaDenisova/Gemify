/* global __dirname */
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const { test } = require("node:test");
const ts = require("typescript");

function loadAuth(reviewEmail) {
  const calls = [];
  const source = fs.readFileSync(path.join(__dirname, "../src/sync/auth.ts"), "utf8");
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  });
  const auth = {
    signInWithPassword: async (input) => { calls.push(input); return { error: null }; },
  };
  const exports = {};
  vm.runInNewContext(outputText, {
    exports, Error, process: { env: { EXPO_PUBLIC_REVIEW_EMAIL: reviewEmail } },
    require: (name) => name === "./supabase"
      ? { getSupabase: () => ({ auth }) } : { forgetAccountInUse: async () => {} },
  });
  return { ...exports, calls };
}

test("only the review address uses a password", async () => {
  const auth = loadAuth("review@example.com");
  assert.equal(auth.usesPassword(" Review@Example.com "), true);
  assert.equal(auth.usesPassword("someone@example.com"), false);
  assert.equal(auth.usesPassword(""), false);
  await assert.rejects(auth.signInWithPassword("someone@example.com", "x"));
  assert.equal(auth.calls.length, 0);
  await auth.signInWithPassword("review@example.com ", "secret");
  assert.equal(auth.calls[0].email, "review@example.com");
});

test("password sign-in is off when no review address is set", async () => {
  for (const value of [undefined, "", "  "]) {
    const auth = loadAuth(value);
    assert.equal(auth.usesPassword(""), false);
    assert.equal(auth.usesPassword("review@example.com"), false);
  }
});
