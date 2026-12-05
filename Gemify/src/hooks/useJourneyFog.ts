import { useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";

import { getDreamActivity, getSetting, setSetting } from "@/db";
import { fogState, type FogLevel } from "@/domain/fog";
import { useRefreshOnSync } from "@/hooks/useRefreshOnSync";

export type JourneyFog = {
  dreamId: number;
  level: FogLevel;
  /** Whole days since the last step, null when no step was ever taken. */
  idleDays: number | null;
  /**
   * The thicker level this device last showed, when the fog has thinned
   * since — the map plays the lifting from it. Null otherwise.
   */
  liftedFrom: FogLevel | null;
};

export type UseJourneyFogResult = {
  fog: JourneyFog | null;
  /** The lifting was shown: later refreshes start from the current level. */
  acknowledgeLift: () => void;
};

/** Device-local: the fog level this map last showed for the dream. */
function seenLevelKey(dreamId: number): string {
  return `fogSeenLevel:${dreamId}`;
}

function parseLevel(value: string | null): FogLevel | null {
  return value === "0" || value === "1" || value === "2"
    ? (Number(value) as FogLevel)
    : null;
}

async function loadFog(dreamId: number): Promise<JourneyFog> {
  const [activity, seenValue] = await Promise.all([
    getDreamActivity(dreamId),
    getSetting(seenLevelKey(dreamId)),
  ]);
  const { idleDays, level } = fogState({ ...activity, today: new Date() });
  const seen = parseLevel(seenValue);
  if (seen !== level) await setSetting(seenLevelKey(dreamId), String(level));
  return {
    dreamId,
    idleDays,
    level,
    liftedFrom: seen !== null && seen > level ? seen : null,
  };
}

/**
 * The fog over a dream's journey map, re-read on focus and after a sync.
 * Null until the first read.
 */
export function useJourneyFog(dreamId: number | null): UseJourneyFogResult {
  const [fog, setFog] = useState<JourneyFog | null>(null);

  const refresh = useCallback(() => {
    if (dreamId === null) return;
    loadFog(dreamId)
      .then((next) =>
        setFog((current) =>
          // The stored level moves on as soon as the lifting is read, so a
          // refresh mid-lifting must not cut it short.
          next.liftedFrom === null &&
          current !== null &&
          current.dreamId === next.dreamId &&
          current.level === next.level &&
          current.liftedFrom !== null
            ? { ...next, liftedFrom: current.liftedFrom }
            : next,
        ),
      )
      .catch((cause: unknown) => {
        console.error("Failed to load the journey fog", cause);
      });
  }, [dreamId]);

  useFocusEffect(refresh);
  useRefreshOnSync(refresh);

  const acknowledgeLift = useCallback(() => {
    setFog((current) =>
      current === null || current.liftedFrom === null
        ? current
        : { ...current, liftedFrom: null },
    );
  }, []);

  return {
    acknowledgeLift,
    fog: fog !== null && fog.dreamId === dreamId ? fog : null,
  };
}
