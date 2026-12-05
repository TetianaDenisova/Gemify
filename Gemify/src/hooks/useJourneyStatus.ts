import { useFocusEffect } from "expo-router";
import { useCallback, useEffect, useState } from "react";

import {
  getDreamActivity,
  getForecastProjection,
  getMilestones,
  getQuestsByDream,
  getSetting,
  saveForecastProjection,
  setSetting,
} from "@/db";
import { fogState } from "@/domain/fog";
import { forecastCompletion } from "@/domain/forecast";
import { journeyStatus, type JourneyStatus } from "@/domain/journeyStatus";
import { useOncePerDay } from "@/hooks/useOncePerDay";
import { useRefreshOnSync } from "@/hooks/useRefreshOnSync";

type Loaded = {
  dreamId: number;
  status: JourneyStatus | null;
  /** The arrival day this status names, remembered once it is shown. */
  arrival: string | null;
  fogged: boolean;
};

/** Pinned: the status on screen. Closed: shown and dismissed this visit. */
type Shown =
  | { dreamId: number; status: JourneyStatus; arrival: string | null }
  | "closed"
  | null;

export type UseJourneyStatusResult = {
  status: JourneyStatus | null;
  dismiss: () => void;
};

function arrivalKey(dreamId: number): string {
  return `journeyStatusArrival:${dreamId}`;
}

async function loadStatus(
  dreamId: number,
  activeMilestoneTitle: string | null,
): Promise<Loaded> {
  const today = new Date();
  const [quests, milestones, activity, anchor, lastSeenArrival] =
    await Promise.all([
      getQuestsByDream(dreamId),
      getMilestones(dreamId),
      getDreamActivity(dreamId),
      getForecastProjection(dreamId),
      getSetting(arrivalKey(dreamId)),
    ]);
  // The status banner stands aside while the map is fogged (src/domain/fog.ts)
  // — the fog has its own message.
  const fogged = fogState({ ...activity, today }).level > 0;

  const forecast = forecastCompletion({
    quests,
    milestones,
    previous: anchor,
    today,
  });
  // Same cache the Progress forecast keeps, so both screens show one date.
  const shownDate = forecast.reason === "projected" ? forecast.date : null;
  if (shownDate !== anchor) await saveForecastProjection(dreamId, shownDate);

  return {
    dreamId,
    arrival: shownDate,
    fogged,
    status: journeyStatus({
      activeMilestoneTitle,
      forecast,
      milestones,
      // Compare with the day the map last named, so "closer" means closer
      // than what the user actually saw here.
      previousDate: lastSeenArrival,
      quests,
      today,
    }),
  };
}

/**
 * The once-a-day status banner for a dream's journey map. Null while fog is
 * up, before the data is read, after it was shown today, or once dismissed.
 */
export function useJourneyStatus(
  dreamId: number | null,
  activeMilestoneTitle: string | null,
): UseJourneyStatusResult {
  const { due, markSeen } = useOncePerDay(
    dreamId === null ? "" : `journeyStatusSeenOn:${dreamId}`,
  );
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [shown, setShown] = useState<Shown>(null);

  const refresh = useCallback(() => {
    if (dreamId === null) return;
    loadStatus(dreamId, activeMilestoneTitle)
      .then(setLoaded)
      .catch((cause: unknown) => {
        console.error("Failed to load the journey status", cause);
      });
  }, [activeMilestoneTitle, dreamId]);

  useFocusEffect(refresh);
  useRefreshOnSync(refresh);

  const current = loaded !== null && loaded.dreamId === dreamId ? loaded : null;
  if (
    shown === null &&
    due &&
    current !== null &&
    !current.fogged &&
    current.status !== null
  ) {
    setShown({
      arrival: current.arrival,
      dreamId: current.dreamId,
      status: current.status,
    });
  }

  const pinned = shown !== null && shown !== "closed" ? shown : null;
  useEffect(() => {
    if (pinned === null) return;
    void markSeen();
    if (pinned.arrival !== null) {
      setSetting(arrivalKey(pinned.dreamId), pinned.arrival).catch(
        (cause: unknown) => {
          console.error("Failed to remember the shown arrival", cause);
        },
      );
    }
  }, [markSeen, pinned]);

  const dismiss = useCallback(() => setShown("closed"), []);

  return {
    status: pinned && pinned.dreamId === dreamId ? pinned.status : null,
    dismiss,
  };
}
