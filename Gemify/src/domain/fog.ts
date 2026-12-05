/**
 * Fog of war on the journey map: how thick the fog over a dream's road is,
 * derived from when the user last took a step toward it.
 *
 * The rule:
 * - A step is a completed quest or a habit marked done or partly done.
 * - 3 calendar days without a step bring light fog; 7 bring thick fog.
 * - Every step lifts one level: thick → light → clear. So thick fog takes two
 *   steps to clear, light fog one.
 * - A road never walked is a start, not a fog.
 *
 * The level is replayed from the step history rather than stored, so every
 * device that syncs the same history shows the same fog, with no schema of
 * its own. Pure like `forecast.ts`: no database, no React.
 */

import { toDateKey } from "@/utils/dates";

/** 0 = clear, 1 = light fog, 2 = thick fog. */
export type FogLevel = 0 | 1 | 2;

/** Days without a step that bring light fog. */
export const FOG_LIGHT_AFTER_DAYS = 3;
/** Days without a step that bring thick fog. */
export const FOG_THICK_AFTER_DAYS = 7;

const DAY_MS = 86400000;

export type FogState = {
  level: FogLevel;
  /** Whole days since the last step, null when no step was ever taken. */
  idleDays: number | null;
};

export type FogInput = {
  /** Completion timestamps (ISO) of the dream's done quests. */
  questCompletedAt: readonly string[];
  /** Days (YYYY-MM-DD) the dream's habits were marked done or partly done. */
  habitDays: readonly string[];
  today: Date;
};

/** Whole calendar days from one YYYY-MM-DD key to another. */
function daysBetween(fromKey: string, toKey: string): number {
  return Math.round(
    (new Date(`${toKey}T12:00:00`).getTime() -
      new Date(`${fromKey}T12:00:00`).getTime()) /
      DAY_MS,
  );
}

/** The fog that this many days without a step bring on their own. */
export function fogLevelAfterIdleDays(idleDays: number): FogLevel {
  if (idleDays >= FOG_THICK_AFTER_DAYS) return 2;
  if (idleDays >= FOG_LIGHT_AFTER_DAYS) return 1;
  return 0;
}

/** The fog over a dream's road today. */
export function fogState({
  questCompletedAt,
  habitDays,
  today,
}: FogInput): FogState {
  const todayKey = toDateKey(today);
  // A quest counts on the user's local day, not the UTC day it was stamped.
  const stepDays = [
    ...questCompletedAt.map((stamp) => toDateKey(new Date(stamp))),
    ...habitDays,
  ].filter((day) => day <= todayKey);

  if (stepDays.length === 0) return { idleDays: null, level: 0 };

  const stepsPerDay = new Map<string, number>();
  for (const day of stepDays) {
    stepsPerDay.set(day, (stepsPerDay.get(day) ?? 0) + 1);
  }

  let level = 0;
  let previousDay: string | null = null;
  for (const day of [...stepsPerDay.keys()].sort()) {
    if (previousDay !== null) {
      level = Math.max(level, fogLevelAfterIdleDays(daysBetween(previousDay, day)));
    }
    level = Math.max(0, level - (stepsPerDay.get(day) ?? 0));
    previousDay = day;
  }

  const idleDays = previousDay === null ? 0 : daysBetween(previousDay, todayKey);
  return {
    idleDays,
    level: Math.max(level, fogLevelAfterIdleDays(idleDays)) as FogLevel,
  };
}
