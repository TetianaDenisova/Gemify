export { confirmSignInCode, getCurrentSession, requestSignInCode, signInWithPassword, signOut, usesPassword } from "./auth";
export { isSyncConfigured } from "./config";
export { getLastSyncedAt, runSync, runSyncAfterChange } from "./engine";
export { requestSync, subscribeToSyncRequest } from "./events";
export type { SyncResult } from "./engine";
export {
  describeSyncError,
  getSyncProblem,
  recordMissingSession,
  type SyncProblem,
} from "./health";
export { finishRestoreForSync } from "./localStore";
export { getSupabase } from "./supabase";
