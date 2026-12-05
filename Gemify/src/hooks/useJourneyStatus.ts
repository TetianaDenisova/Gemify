import { useFocusEffect } from "expo-router";
import { useCallback, useEffect, useState } from "react";

import {
  getForecastProjection,
  getHabitCompletions,
  getHabitsByDream,
  getMilestones,
  getQuestsByDream,
  getSetting,
  saveForecastProjection,
  setSetting,
} from "@/db";
import { forecastCompletion } from "@/domain/forecast";
import { journeyStatus, type JourneyStatus } from "@/domain/journeyStatus";
import { useOncePerDay } from "@/hooks/useOncePerDay";
import { useRefreshOnSync } from "@/hooks/useRefreshOnSync";
import { addDays, toDateKey } from "@/utils/dates";

/**
 * Calendar days without a quest or a habit after which the map is fogged
 * (the fog-of-war rule). The status banner stands aside while fog is up —
 * the fog has its own message.
 */
const FOG_INACTIVE_DAYS = 3;
/** How far back habit history is read to find the last active day. */
const ACTIVITY_LOOKBACK_DAYS = 56;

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
  const todayKey = toDateKey(today);
  const [quests, milestones, habits, anchor, lastSeenArrival] =
    await Promise.all([
      getQuestsByDream(dreamId),
      getMilestones(dreamId),
      getHabitsByDream(dreamId),
      getForecastProjection(dreamId),
      getSetting(arrivalKey(dreamId)),
    ]);

  const habitDays = (
    await Promise.all(
      habits.map((habit) =>
        getHabitCompletions(
          habit.id,
          toDateKey(addDays(today, -ACTIVITY_LOOKBACK_DAYS)),
          todayKey,
        ),
      ),
    )
  )
    .flat()
    .filter((record) => record.status !== "missed")
    .map((record) => record.date);
  const questDays = quests
    .filter((quest) => quest.isDone && quest.completedAt)
    .map((quest) => (quest.completedAt ?? "").slice(0, 10));
  const lastActive = [...habitDays, ...questDays].reduce(
    (latest, day) => (day > latest ? day : latest),
    "",
  );
  // A road never walked is a start, not a fog.
  const fogged =
    lastActive !== "" &&
    lastActive <= toDateKey(addDays(today, -FOG_INACTIVE_DAYS));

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
