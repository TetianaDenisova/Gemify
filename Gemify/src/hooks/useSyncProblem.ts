import { useFocusEffect } from "expo-router";
import { useCallback, useEffect, useState } from "react";

import { getSyncProblem, isSyncConfigured, type SyncProblem } from "@/sync";
import { subscribeToSyncSettled } from "@/sync/events";

/** The current sync problem, if any: reread on focus and after every sync. */
export function useSyncProblem(): SyncProblem | null {
  const [problem, setProblem] = useState<SyncProblem | null>(null);

  const refresh = useCallback(() => {
    if (!isSyncConfigured()) return;
    getSyncProblem()
      .then(setProblem)
      .catch((cause) => console.warn("Could not read the sync status", cause));
  }, []);

  useFocusEffect(refresh);
  useEffect(() => subscribeToSyncSettled(refresh), [refresh]);

  return problem;
}
