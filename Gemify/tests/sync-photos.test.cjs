/* global __dirname, Buffer */
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const { test } = require("node:test");
const ts = require("typescript");
const { DatabaseSync } = require("node:sqlite");

function load(relative, dependencies = {}) {
  const source = fs.readFileSync(path.join(__dirname, "..", relative), "utf8");
  // CommonJS output also turns `await import()` into a stubbed require.
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  });
  const exports = {};
  vm.runInNewContext(outputText, {
    exports, module: { exports }, Error, Date, Promise, Map, Set, Math, Object, fetch,
    console: { ...console, warn() {} },
    require: (name) => {
      assert.ok(name in dependencies, `Unexpected dependency: ${name}`);
      return dependencies[name];
    },
  }, { filename: relative });
  return exports;
}

const dataUri = (text) => `data:image/png;base64,${Buffer.from(text).toString("base64")}`;

/** The server: last-write-wins rows and a bucket (key -> content). */
function cloud() {
  const server = { rows: new Map(), bucket: new Map(), userId: "me", failRemove: false, onUpload: null, clock: 0 };
  const table = () => {
    const filters = [];
    let range = [0, Infinity];
    const field = (row, name) => (name.startsWith("data->>") ? row.data?.[name.slice(7)] ?? null : row[name]);
    const query = {
      select: () => query, order: () => query,
      eq: (name, value) => { filters.push((row) => field(row, name) === value); return query; },
      gte: (name, value) => { filters.push((row) => Date.parse(field(row, name)) >= Date.parse(value)); return query; },
      in: (name, values) => { filters.push((row) => values.includes(field(row, name))); return query; },
      range: (from, to) => { range = [from, to + 1]; return query; },
      then: (resolve) => resolve({
        data: [...server.rows.values()].filter((row) => filters.every((match) => match(row))).slice(...range)
          .map((row) => ({ ...structuredClone(row), key: row.data?.photo_remote_key })),
        error: null,
      }),
      upsert: async (rows) => {
        for (const row of rows) {
          const id = [row.user_id, row.table_name, row.uid].join("|");
          const old = server.rows.get(id);
          if (old && row.client_updated_at <= old.client_updated_at) continue;
          server.rows.set(id, { ...JSON.parse(JSON.stringify(row)), server_updated_at: new Date(++server.clock * 1000).toISOString() });
        }
        return { error: null };
      },
    };
    return query;
  };
  const bucket = {
    list: async (folder, { search }) => ({
      data: [...server.bucket.keys()].filter((key) => key.startsWith(`${folder}/${search}`)).map((key) => ({ name: key.split("/").pop() })),
      error: null,
    }),
    upload: async (key, body) => {
      server.bucket.set(key, Buffer.from(body).toString());
      await server.onUpload?.();
      return { error: null };
    },
    remove: async (keys) => {
      if (server.failRemove) return { error: new Error("offline") };
      keys.forEach((key) => server.bucket.delete(key));
      return { error: null };
    },
    createSignedUrl: async (key) => (server.bucket.has(key)
      ? { data: { signedUrl: dataUri(server.bucket.get(key)) }, error: null }
      : { data: null, error: new Error("not found") }),
  };
  server.client = {
    auth: { getSession: async () => ({ data: { session: { user: { id: server.userId } } }, error: null }) },
    from: table, storage: { from: () => bucket },
  };
  server.photos = () => [...server.bucket.values()].sort();
  return server;
}

/** One device: real schema, triggers, repositories and sync engine. */
async function device(server, os = "ios") {
  const sqlite = new DatabaseSync(":memory:");
  const args = (params) => (params.length === 1 && Array.isArray(params[0]) ? Array.from(params[0]) : params);
  const db = {
    execAsync: async (sql) => { sqlite.exec(sql); },
    runAsync: async (sql, ...params) => {
      const result = sqlite.prepare(sql).run(...args(params));
      return { changes: Number(result.changes), lastInsertRowId: Number(result.lastInsertRowid) };
    },
    getAllAsync: async (sql, ...params) => sqlite.prepare(sql).all(...args(params)),
    getFirstAsync: async (sql, ...params) => sqlite.prepare(sql).get(...args(params)) ?? null,
    withTransactionAsync: async (task) => {
      sqlite.exec("BEGIN");
      try { await task(); sqlite.exec("COMMIT"); } catch (error) { sqlite.exec("ROLLBACK"); throw error; }
    },
  };
  db.withExclusiveTransactionAsync = (task) => db.withTransactionAsync(() => task(db));
  sqlite.exec("PRAGMA foreign_keys = ON; PRAGMA recursive_triggers = ON;");
  const { migrations } = load("src/db/migrations.ts", { "./seeds": load("src/db/seeds.ts") });
  for (const migration of migrations) await db.withTransactionAsync(() => migration.up(db));

  const files = new Map();
  class File {
    constructor(...parts) { this.uri = parts.map((part) => part.uri ?? part).join("/"); }
    get exists() { return files.has(this.uri); }
    async arrayBuffer() { return new TextEncoder().encode(files.get(this.uri)).buffer; }
    static async downloadFileAsync(url, target) {
      files.set(target.uri, await (await fetch(url)).text());
      return target;
    }
  }
  class Directory { constructor(...parts) { this.uri = parts.join("/"); this.exists = true; } }

  const native = { "react-native": { Platform: { OS: os } } };
  const tables = load("src/sync/tables.ts");
  const config = { PHOTO_BUCKET: "gemify-photos", SYNC_TABLE: "sync_rows", PAGE_SIZE: 500 };
  const supabase = { getSupabase: () => server.client };
  const localStore = load("src/sync/localStore.ts", { ...native, "./tables": tables });
  const photos = load("src/sync/photos.ts", {
    ...native, "./config": config, "./localStore": localStore, "./supabase": supabase, "./tables": tables,
    "expo-file-system": { File, Directory, Paths: { document: "file:///docs" } },
    "@/utils/memoryPhotos": { blobToDataUri: async (blob) => dataUri(await blob.text()) },
  });
  const health = load("src/sync/health.ts", {
    "@/db": { getDatabase: async () => db }, "./localStore": localStore, "./tables": tables,
  });
  const engine = load("src/sync/engine.ts", {
    "@/db": { getDatabase: async () => db }, "@/subscription/entitlements": { requirePremium: async () => {} },
    "./config": config, "./events": { notifySyncApplied() {}, notifySyncSettled() {} }, "./health": health, "./localStore": localStore,
    "./photos": photos, "./supabase": supabase, "./tables": tables,
  });
  const database = { getDatabase: async () => db };
  const read = (uri) => (uri ? (os === "web" ? Buffer.from(uri.split(",")[1], "base64").toString() : files.get(uri)) : null);
  return {
    dreams: load("src/db/dreamsRepository.ts", {
      "./database": database, "@/subscription/entitlements": { requireCreationAllowance: async () => {}, waitForPlan: async () => {} },
      "@/subscription/store": { getSubscriptionState: () => ({ premium: true }), initializeSubscription: async () => {} },
    }),
    milestones: load("src/db/milestonesRepository.ts", { "./database": database }),
    moments: load("src/db/timelineRepository.ts", { "./database": database }),
    /** Stores a picked photo the way this platform does. */
    photo: (content) => {
      if (os === "web") return dataUri(content);
      files.set(`file:///docs/${content}.jpg`, content);
      return `file:///docs/${content}.jpg`;
    },
    // The pause keeps consecutive edits on distinct millisecond timestamps.
    sync: async () => { const result = await engine.runSync(); await new Promise((done) => setTimeout(done, 5)); return result; },
    syncAfterChange: engine.runSyncAfterChange,
    health,
    exec: (sql) => sqlite.exec(sql),
    row: (table) => ({ ...sqlite.prepare(`SELECT * FROM ${table} ORDER BY id DESC LIMIT 1`).get() }),
    count: (sql) => Number(Object.values(sqlite.prepare(sql).get())[0]),
    shown: (table = "dreams") => read(sqlite.prepare(`SELECT photo_uri FROM ${table} ORDER BY id DESC LIMIT 1`).get()?.photo_uri),
    read,
  };
}

async function shared(firstOs, secondOs) {
  const server = cloud();
  const a = await device(server, firstOs);
  const b = await device(server, secondOs);
  const { id } = await a.dreams.createDream({ title: "Sea", photoUri: a.photo("one") });
  await a.sync();
  await b.sync();
  return { server, a, b, id, idB: b.row("dreams").id };
}

for (const [first, second] of [["ios", "ios"], ["ios", "web"], ["web", "ios"]]) {
  const pair = `${first} to ${second}`;

  test(`${pair}: added, replaced and removed photos follow at once`, async () => {
    const { server, a, b, id } = await shared(first, second);
    assert.deepEqual(server.photos(), ["one"]);
    assert.equal(b.shown(), "one");

    await a.dreams.updateDream(id, { photoUri: a.photo("two") });
    await a.sync();
    assert.deepEqual(server.photos(), ["two"]);
    await b.sync();
    assert.equal(b.shown(), "two");

    await a.dreams.updateDream(id, { photoUri: null });
    await a.sync();
    assert.deepEqual(server.photos(), []);
    await b.sync();
    assert.equal(b.shown(), null);

    // An edit on the other device does not bring the photo back.
    await b.dreams.updateDream(b.row("dreams").id, { title: "Ocean", photoUri: b.row("dreams").photo_uri });
    await b.sync();
    assert.deepEqual(server.photos(), []);
  });

  test(`${pair}: memory photos arrive, and removing one keeps the other`, async () => {
    const { server, a, b, id, idB } = await shared(first, second);
    const uris = [a.photo("x"), a.photo("y")];
    const moment = await a.moments.addTimelineMoment({ dreamId: id, label: "Day", occurredOn: "2026-12-01", photoUris: uris });
    await a.sync();
    await b.sync();
    const seen = async () => (await b.moments.getTimelineMoments(idB))[0].photoUris.map(b.read);
    assert.deepEqual(Array.from(await seen()), ["x", "y"]);

    await a.moments.updateTimelineMoment(moment.id, { photoUris: [uris[1]] });
    await a.sync();
    await b.sync();
    assert.deepEqual(server.photos(), ["one", "y"]);
    assert.deepEqual(Array.from(await seen()), ["y"]);
  });
}

test("deleting a dream deletes the photos of everything in it", async () => {
  const { server, a, b, id } = await shared("ios", "ios");
  await a.milestones.insertMilestone(id, 0, { title: "Start", photoUri: a.photo("step") });
  await a.moments.addTimelineMoment({ dreamId: id, label: "Day", occurredOn: "2026-12-01", photoUris: [a.photo("memory")] });
  await a.sync();
  assert.deepEqual(server.photos(), ["memory", "one", "step"]);
  await a.dreams.deleteDream(id);
  await a.sync();
  assert.deepEqual(server.photos(), []);
  await b.sync();
  assert.equal(b.count("SELECT COUNT(*) FROM dreams"), 0);
});

test("saving a step without changing its photo does not upload it again", async () => {
  const { server, a, id } = await shared("ios", "ios");
  const uri = a.photo("step");
  const step = await a.milestones.insertMilestone(id, 0, { title: "Start", photoUri: uri });
  await a.sync();
  const keys = [...server.bucket.keys()];
  await a.milestones.updateMilestone(step.id, { title: "Begin", photoUri: uri });
  await a.sync();
  assert.deepEqual([...server.bucket.keys()], keys);
});

test("a failed cloud delete does not stop the sync and is retried", async () => {
  const { server, a, b, id } = await shared("ios", "ios");
  server.failRemove = true;
  await a.dreams.updateDream(id, { title: "Ocean", photoUri: null });
  await a.sync();
  await b.sync();
  assert.equal(b.row("dreams").title, "Ocean");
  assert.deepEqual(server.photos(), ["one"]);
  server.failRemove = false;
  await a.sync();
  assert.deepEqual(server.photos(), []);
});

test("a later edit from an offline device restores the photo it still uses", async () => {
  const { server, a, b, id, idB } = await shared("ios", "ios");
  await a.dreams.updateDream(id, { photoUri: null });
  await a.sync();
  await b.dreams.updateDream(idB, { title: "Ocean" });
  await b.sync();
  assert.deepEqual(server.photos(), ["one"]);
  await a.sync();
  assert.equal(a.shown(), "one");
});

test("an older offline removal does not delete a photo the server still uses", async () => {
  const { server, a, b, id, idB } = await shared("ios", "ios");
  await a.dreams.updateDream(id, { photoUri: null });
  await new Promise((done) => setTimeout(done, 5));
  await b.dreams.updateDream(idB, { title: "Ocean" });
  await b.sync();
  await a.sync();
  assert.deepEqual(server.photos(), ["one"]);
  assert.equal(a.shown(), "one");
});

test("a photo replaced while it uploads still ends up in the cloud", async () => {
  const server = cloud();
  const a = await device(server);
  const { id } = await a.dreams.createDream({ title: "Sea", photoUri: a.photo("one") });
  await new Promise((done) => setTimeout(done, 5));
  server.onUpload = async () => {
    server.onUpload = null;
    await a.dreams.updateDream(id, { photoUri: a.photo("two") });
  };
  await a.sync();
  await a.syncAfterChange();
  assert.deepEqual(server.photos(), ["two"]);
  assert.equal(a.shown(), "two");
});

test("another account's files are never touched", async () => {
  const { server, a, id } = await shared("ios", "ios");
  await a.dreams.updateDream(id, { photoUri: a.photo("two") });
  server.userId = "other";
  await a.sync();
  assert.deepEqual([...server.bucket].map(([key, content]) => [key.split("/")[0], content]), [["me", "one"], ["other", "two"]]);
  assert.equal(a.count("SELECT COUNT(*) FROM photo_deletions"), 0);
});

test("a row the database refuses is parked, reported and retried while the rest sync", async () => {
  const { a, b } = await shared("ios", "ios");
  b.exec(`CREATE TRIGGER refuse BEFORE INSERT ON dreams WHEN NEW.title = 'Bad'
          BEGIN SELECT RAISE(ABORT, 'refused'); END`);
  await a.dreams.createDream({ title: "Bad" });
  await a.dreams.createDream({ title: "Good" });
  await a.sync();

  assert.equal((await b.sync()).failed, 1);
  assert.equal(b.count("SELECT COUNT(*) FROM dreams WHERE title = 'Good'"), 1);
  assert.equal(b.count("SELECT COUNT(*) FROM dreams WHERE title = 'Bad'"), 0);
  const problem = await b.health.getSyncProblem();
  assert.equal(problem.kind, "rows");
  assert.equal(problem.failedRows, 1);

  // Later changes keep arriving while it is stuck.
  await a.dreams.createDream({ title: "Later" });
  await a.sync();
  assert.equal((await b.sync()).failed, 1);
  assert.equal(b.count("SELECT COUNT(*) FROM dreams WHERE title = 'Later'"), 1);

  b.exec("DROP TRIGGER refuse");
  await b.sync();
  assert.equal(b.count("SELECT COUNT(*) FROM dreams WHERE title = 'Bad'"), 1);
  assert.equal(b.count("SELECT COUNT(*) FROM sync_parked"), 0);
  assert.equal(await b.health.getSyncProblem(), null);
});

test("a newer copy replaces the parked one, and a deletion clears it", async () => {
  const { a, b } = await shared("ios", "ios");
  b.exec(`CREATE TRIGGER refuse BEFORE INSERT ON dreams WHEN NEW.title LIKE 'Bad%'
          BEGIN SELECT RAISE(ABORT, 'refused'); END`);
  const renamed = await a.dreams.createDream({ title: "Bad one" });
  const removed = await a.dreams.createDream({ title: "Bad two" });
  await a.sync();
  assert.equal((await b.sync()).failed, 2);

  await a.dreams.updateDream(renamed.id, { title: "Fixed" });
  await a.dreams.deleteDream(removed.id);
  await a.sync();
  await b.sync();
  assert.equal(b.count("SELECT COUNT(*) FROM dreams WHERE title = 'Fixed'"), 1);
  assert.equal(b.count("SELECT COUNT(*) FROM dreams"), 2);
  assert.equal(b.count("SELECT COUNT(*) FROM sync_parked"), 0);
});

test("a child that arrives before its parent appears once the parent does", async () => {
  const { server, a, b } = await shared("ios", "ios");
  const dream = await a.dreams.createDream({ title: "Late parent" });
  await a.milestones.insertMilestone(dream.id, 0, { title: "Early child" });
  await a.sync();
  const [key, parent] = [...server.rows].find(([, row]) => row.data?.title === "Late parent");
  server.rows.delete(key);

  assert.equal((await b.sync()).orphaned, 1);
  assert.equal(b.count("SELECT COUNT(*) FROM milestones WHERE title = 'Early child'"), 0);
  // Waiting is normal, so it is not reported as a problem.
  assert.equal(await b.health.getSyncProblem(), null);

  server.rows.set(key, { ...parent, server_updated_at: new Date(++server.clock * 1000).toISOString() });
  await b.sync();
  assert.equal(b.count("SELECT COUNT(*) FROM milestones WHERE title = 'Early child'"), 1);
  assert.equal(b.count("SELECT COUNT(*) FROM sync_parked"), 0);
});

test("repeated failures are reported with unsent changes until a sync works", async () => {
  const { server, a, id } = await shared("ios", "ios");
  const { from } = server.client;
  // Supabase hands back plain objects, not Error instances.
  server.client.from = () => { throw { message: "permission denied" }; };
  await a.dreams.updateDream(id, { title: "Ocean" });
  await assert.rejects(a.sync());
  assert.equal(await a.health.getSyncProblem(), null);
  await assert.rejects(a.sync());
  const problem = await a.health.getSyncProblem();
  assert.equal(problem.kind, "error");
  assert.equal(problem.message, "permission denied");
  assert.equal(problem.unsent, 1);

  server.client.from = from;
  await a.sync();
  assert.equal(await a.health.getSyncProblem(), null);
});

test("being offline is reported only after a day", async () => {
  const { server, a } = await shared("ios", "ios");
  server.client.from = () => { throw new TypeError("Network request failed"); };
  await assert.rejects(a.sync());
  await assert.rejects(a.sync());
  assert.equal(await a.health.getSyncProblem(), null);
  const since = new Date(Date.now() - 25 * 60 * 60_000).toISOString();
  a.exec(`UPDATE sync_state SET value = json_set(value, '$.since', '${since}') WHERE key = 'sync_failure'`);
  assert.equal((await a.health.getSyncProblem()).kind, "offline");
});

test("a session that ends is reported, signing out on purpose is not", async () => {
  const { a } = await shared("ios", "ios");
  await a.health.recordMissingSession();
  assert.equal((await a.health.getSyncProblem()).kind, "signed-out");
  await a.health.forgetAccountInUse();
  await a.health.recordMissingSession();
  assert.equal(await a.health.getSyncProblem(), null);
});
