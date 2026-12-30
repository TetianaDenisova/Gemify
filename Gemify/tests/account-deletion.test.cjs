/* global __dirname */
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const { test } = require("node:test");
const ts = require("typescript");
const { DatabaseSync } = require("node:sqlite");

function load(relative, dependencies = {}) {
  const source = fs.readFileSync(path.join(__dirname, "..", relative), "utf8");
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  });
  const exports = {};
  vm.runInNewContext(outputText, {
    exports, Error, Date, Promise, Set, Map, console,
    require: (name) => {
      assert.ok(name in dependencies, `Unexpected dependency: ${name}`);
      return dependencies[name];
    },
  }, { filename: relative });
  return exports;
}

/** A database built by the app's own migrations, as on a real device. */
async function migratedDatabase(seeds) {
  const database = new DatabaseSync(":memory:");
  const list = (values) => (Array.isArray(values[0]) ? values[0] : values);
  const db = {
    execAsync: async (sql) => { database.exec(sql); },
    runAsync: async (sql, ...values) => database.prepare(sql).run(...list(values)),
    getFirstAsync: async (sql, ...values) => database.prepare(sql).get(...list(values)) ?? null,
    getAllAsync: async (sql, ...values) => database.prepare(sql).all(...list(values)),
    withTransactionAsync: async (task) => {
      database.exec("BEGIN");
      try { await task(); database.exec("COMMIT"); }
      catch (error) { database.exec("ROLLBACK"); throw error; }
    },
  };
  database.exec("PRAGMA foreign_keys = ON; PRAGMA recursive_triggers = ON;");
  const { migrations } = load("src/db/migrations.ts", { "./seeds": seeds });
  for (const migration of migrations) await db.withTransactionAsync(() => migration.up(db));
  return { database, db };
}

test("deleting the account clears every table of a fully migrated database", async () => {
  const seeds = load("src/db/seeds.ts");
  const { database, db } = await migratedDatabase(seeds);
  database.exec(`
    INSERT INTO dreams (title) VALUES ('Private dream');
    INSERT INTO habits (dream_id, title) SELECT id, 'Private habit' FROM dreams;
    INSERT INTO settings (key, value) VALUES ('k', 'v');
    INSERT INTO sync_state (key, value) VALUES ('cursor', 'x');
  `);
  let signedOut = false;
  const { deleteAccount } = load("src/sync/account.ts", {
    "react-native": { Platform: { OS: "web" } },
    "@/db/database": { getDatabase: async () => db },
    "@/db/seeds": seeds,
    "./engine": { withSyncPaused: (task) => task() },
    "./events": { notifySyncApplied: () => {} },
    "./tables": load("src/sync/tables.ts"),
    "./supabase": { getSupabase: () => ({
      auth: {
        getSession: async () => ({ data: { session: {} } }),
        signOut: async () => { signedOut = true; },
      },
      functions: { invoke: async () => ({ data: { deleted: true }, error: null }) },
    }) },
  });

  await deleteAccount();

  assert.ok(signedOut);
  const tables = database.prepare(
    "SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'",
  ).all().map((row) => row.name);
  assert.ok(tables.length > 20);
  for (const table of tables) {
    const { count } = database.prepare(`SELECT COUNT(*) AS count FROM "${table}"`).get();
    const expected = table === "feeling_states" ? seeds.FEELING_STATE_LABELS.length : 0;
    assert.equal(count, expected, `${table} still holds data`);
  }
});
