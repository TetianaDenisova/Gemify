// Starts the dev server with free test Premium (EXPO_PUBLIC_PREMIUM_TEST_MODE)
// for local testing only — the flag lives in this process, never in .env, so a
// normal `npm start` or a release build stays on the real subscription flow.
//
// The web build keeps its SQLite database in the browser's origin storage,
// which is keyed by host *and port*: the port is pinned so a busy 8080 can't
// silently move the app to an empty database on 8081.
//
// Extra arguments go straight to `expo start`, e.g. `npm run premium -- --ios`.
import { spawn } from "node:child_process";

const args = process.argv.slice(2);
const target = args.length ? args : ["--web"];

const child = spawn(
  "npx",
  // --clear: EXPO_PUBLIC_* values are inlined at bundle time, so a cache
  // built without the flag would keep serving Basic.
  ["expo", "start", "--port", "8080", "--clear", ...target],
  {
    stdio: "inherit",
    shell: process.platform === "win32",
    env: { ...process.env, EXPO_PUBLIC_PREMIUM_TEST_MODE: "true" },
  },
);

child.on("exit", (code) => process.exit(code ?? 0));
