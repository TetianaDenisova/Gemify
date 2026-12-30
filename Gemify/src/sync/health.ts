import type { SQLiteDatabase } from "expo-sqlite";

import { getDatabase } from "@/db";

import { getSyncValue, setSyncValue } from "./localStore";
import { SYNC_TABLES } from "./tables";

/**
 * Whether syncing works, remembered across restarts. Automatic syncs run with
 * nobody watching, so a failure has to be kept somewhere a screen can find it.
 */

const FAILURE_KEY = "sync_failure";
/** Set while an account is in use here; a session missing then is a problem. */
const ACCOUNT_IN_USE_KEY = "account_in_use";

/** Being offline is normal, so it only counts after this long. */
const OFFLINE_GRACE_MS = 24 * 60 * 60_000;
/** One failed attempt is often a passing server hiccup. */
const FAILURES_BEFORE_REPORT = 2;

type FailureKind = "error" | "offline" | "signed-out";

type Failure = {
  /** Attempts in a row that failed. */
  count: number;
  kind: FailureKind;
  message: string;
  /** When the first of them failed. */
  since: string;
};

export type SyncProblem = {
  /** `rows`: syncing works, but some pulled rows cannot be saved here. */
  kind: FailureKind | "rows";
  /** The underlying error, for the sync screen. */
  message: string | null;
  /** Pulled rows this device could not save. */
  failedRows: number;
  since: string | null;
  /** Local changes that have not reached the cloud. */
  unsent: number;
};

/** Supabase reports some failures as plain objects rather than Errors. */
export function describeSyncError(cause: unknown): string {
  if (typeof cause === "object" && cause !== null && "message" in cause) {
    const { message } = cause;
    if (typeof message === "string" && message.length > 0) return message;
  }
  return "Sync failed.";
}

function isOffline(message: string): boolean {
  return /network request failed|failed to fetch|fetch failed|load failed|networkerror/i.test(
    message,
  );
}

async function readFailure(db: SQLiteDatabase): Promise<Failure | null> {
  const stored = await getSyncValue(db, FAILURE_KEY);
  return stored ? (JSON.parse(stored) as Failure) : null;
}

async function addFailure(
  db: SQLiteDatabase,
  kind: FailureKind,
  message: string,
): Promise<void> {
  const previous = await readFailure(db);
  const failure: Failure = {
    count: (previous?.count ?? 0) + 1,
    kind,
    message,
    since: previous?.since ?? new Date().toISOString(),
  };
  await setSyncValue(db, FAILURE_KEY, JSON.stringify(failure));
}

/** Bookkeeping must never turn a good sync bad or hide the real error. */
async function quietly(task: () => Promise<void>): Promise<void> {
  try {
    await task();
  } catch (cause) {
    console.warn("Could not record the sync status", cause);
  }
}

export function recordSyncSuccess(): Promise<void> {
  return quietly(async () => {
    await setSyncValue(await getDatabase(), FAILURE_KEY, null);
  });
}

export function recordSyncFailure(cause: unknown): Promise<void> {
  return quietly(async () => {
    const db = await getDatabase();
    // Without Premium, syncing is off rather than broken.
    if (cause instanceof Error && cause.name === "PremiumRequiredError") {
      await setSyncValue(db, FAILURE_KEY, null);
      return;
    }
    const message = describeSyncError(cause);
    await addFailure(db, isOffline(message) ? "offline" : "error", message);
  });
}

export async function markAccountInUse(db: SQLiteDatabase): Promise<void> {
  await setSyncValue(db, ACCOUNT_IN_USE_KEY, "1");
}

/** Signing out on purpose: a missing session is expected from here on. */
export function forgetAccountInUse(): Promise<void> {
  return quietly(async () => {
    const db = await getDatabase();
    await setSyncValue(db, ACCOUNT_IN_USE_KEY, null);
    await setSyncValue(db, FAILURE_KEY, null);
  });
}

/** Called when an automatic sync finds no session. */
export function recordMissingSession(): Promise<void> {
  return quietly(async () => {
    const db = await getDatabase();
    if ((await getSyncValue(db, ACCOUNT_IN_USE_KEY)) === null) return;
    await addFailure(db, "signed-out", "Your session has ended.");
  });
}

function isWorthReporting(failure: Failure): boolean {
  if (failure.kind === "signed-out") return true;
  if (failure.kind === "offline") {
    return Date.now() - Date.parse(failure.since) >= OFFLINE_GRACE_MS;
  }
  return failure.count >= FAILURES_BEFORE_REPORT;
}

async function countUnsent(db: SQLiteDatabase): Promise<number> {
  const dirty = SYNC_TABLES.map(
    ({ name }) => `(SELECT COUNT(*) FROM ${name} WHERE sync_dirty = 1)`,
  );
  const row = await db.getFirstAsync<{ total: number }>(
    `SELECT ${dirty.join(" + ")} + (SELECT COUNT(*) FROM sync_tombstones) AS total`,
  );
  return row?.total ?? 0;
}

/** What the user should know about syncing, or null while it is fine. */
export async function getSyncProblem(): Promise<SyncProblem | null> {
  const db = await getDatabase();
  if ((await getSyncValue(db, ACCOUNT_IN_USE_KEY)) === null) return null;

  const failure = await readFailure(db);
  const reported = failure && isWorthReporting(failure) ? failure : null;
  const failed = await db.getFirstAsync<{ total: number }>(
    "SELECT COUNT(*) AS total FROM sync_parked WHERE error IS NOT NULL",
  );
  const failedRows = failed?.total ?? 0;
  if (!reported && failedRows === 0) return null;

  return {
    failedRows,
    kind: reported?.kind ?? "rows",
    message: reported?.message ?? null,
    since: reported?.since ?? null,
    unsent: await countUnsent(db),
  };
}
