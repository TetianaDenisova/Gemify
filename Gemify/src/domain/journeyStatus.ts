/**
 * The one-line status the journey map greets the user with when the road is
 * clear (no inactivity fog): where they stand and why it is worth the next
 * step.
 *
 * Pure like `forecast.ts`: it takes the projection that module made and the
 * dream's quests, and picks the single most encouraging true thing to say.
 * Every message is positive or a lever ("one more quest…") — a slow pace is
 * never read back as a verdict, and a date years away is never shown.
 */

import {
  dreamWeights,
  type DreamForecast,
  type ForecastMilestone,
  type ForecastQuest,
} from "@/domain/forecast";
import { addDays, formatDayLabel, startOfWeek, toDateKey } from "@/utils/dates";

export type JourneyStatusKind =
  | "complete"
  | "no-quests"
  | "never-started"
  | "beat-last-week"
  | "finish-closer"
  | "near-last-week"
  | "projected"
  | "lever";

export type JourneyStatus = {
  kind: JourneyStatusKind;
  title: string;
  body: string;
};

export type JourneyStatusInput = {
  quests: readonly ForecastQuest[];
  milestones: readonly ForecastMilestone[];
  /** The projection made today (with `previousDate` as its anchor). */
  forecast: DreamForecast;
  /** The arrival day shown before this projection, if any. */
  previousDate: string | null;
  /** Title of the milestone the user is on, for the "add a quest" nudge. */
  activeMilestoneTitle: string | null;
  today: Date;
};

const DAY_MS = 86400000;
/** "Almost beat last week" only counts when the gap is this small. */
const NEAR_LAST_WEEK_MAX_GAP = 2;
/** The lever never names a day further out than this. */
const LEVER_MAX_DAYS = 365 * 2;

function plural(count: number, one: string, many = `${one}s`): string {
  return `${count} ${count === 1 ? one : many}`;
}

function daysBetween(fromKey: string, toKey: string): number {
  return Math.round(
    (new Date(`${toKey}T12:00:00`).getTime() -
      new Date(`${fromKey}T12:00:00`).getTime()) /
      DAY_MS,
  );
}

/** "in about 12 days" / "in about 3 months". */
function etaPhrase(daysLeft: number): string {
  if (daysLeft <= 1) return "tomorrow";
  if (daysLeft < 60) return `in about ${plural(daysLeft, "day")}`;
  return `in about ${plural(Math.round(daysLeft / 30), "month")}`;
}

/** Quests completed this calendar week (Mon..today) and the whole week before. */
export function weeklyQuestCounts(
  quests: readonly ForecastQuest[],
  today: Date,
): { thisWeek: number; lastWeek: number } {
  const monday = startOfWeek(today);
  const thisStart = toDateKey(monday);
  const lastStart = toDateKey(addDays(monday, -7));
  let thisWeek = 0;
  let lastWeek = 0;

  for (const quest of quests) {
    if (!quest.isDone || !quest.completedAt) continue;
    const day = quest.completedAt.slice(0, 10);
    if (day >= thisStart) thisWeek += 1;
    else if (day >= lastStart) lastWeek += 1;
  }
  return { thisWeek, lastWeek };
}

/**
 * The day the dream lands if the user adds one quest a week on top of their
 * current pace — null when even that is too far to name honestly.
 */
function leverDate(
  quests: readonly ForecastQuest[],
  forecast: DreamForecast,
  today: Date,
): string | null {
  const open = quests.filter((quest) => quest.isActive && !quest.isDone);
  const questShare = forecast.remainingShare / Math.max(1, open.length);
  const pace = forecast.pacePerDay + questShare / 7;
  if (pace <= 0) return null;
  const days = Math.ceil(forecast.remainingShare / pace);
  return days > LEVER_MAX_DAYS ? null : toDateKey(addDays(today, days));
}

/** The status to show, or null when there is nothing honest to say. */
export function journeyStatus({
  quests,
  milestones,
  forecast,
  previousDate,
  activeMilestoneTitle,
  today,
}: JourneyStatusInput): JourneyStatus | null {
  const behind = Math.round(dreamWeights(quests, milestones).doneShare * 100);
  const arrival =
    forecast.reason === "projected" && forecast.date
      ? formatDayLabel(forecast.date, today)
      : null;

  switch (forecast.reason) {
    case "complete":
      return {
        kind: "complete",
        title: "Every quest is done",
        body: "You walked the whole road. Ready to call this dream real?",
      };
    case "no-quests":
      return {
        kind: "no-quests",
        title: "Start of the road",
        body: activeMilestoneTitle
          ? `Add a quest to “${activeMilestoneTitle}” and your pace will show here.`
          : "Add a first quest and your pace will show here.",
      };
    case "never-started":
      return {
        kind: "never-started",
        title: "Start of the road",
        body: "Your first completed quest reveals when you’ll arrive.",
      };
    default:
      break;
  }

  const arrivalSuffix = arrival
    ? ` At this pace you’ll arrive around ${arrival}.`
    : "";
  const { thisWeek, lastWeek } = weeklyQuestCounts(quests, today);

  if (thisWeek > lastWeek) {
    const gain = thisWeek - lastWeek;
    return {
      kind: "beat-last-week",
      title:
        lastWeek === 0
          ? `${plural(thisWeek, "quest")} this week`
          : `+${plural(gain, "quest")} vs last week`,
      body:
        lastWeek === 0
          ? `You’re moving again — more than all of last week.${arrivalSuffix}`
          : `${thisWeek} this week, ${lastWeek} last week — you’re speeding up.${arrivalSuffix}`,
    };
  }

  if (
    arrival &&
    forecast.date &&
    previousDate &&
    forecast.date < previousDate
  ) {
    const closer = daysBetween(forecast.date, previousDate);
    return {
      kind: "finish-closer",
      title: `Finish ${plural(closer, "day")} closer`,
      body: `Your recent quests moved the arrival to around ${arrival}.`,
    };
  }

  const gapToBeat = lastWeek - thisWeek + 1;
  if (lastWeek > 0 && gapToBeat <= NEAR_LAST_WEEK_MAX_GAP) {
    return {
      kind: "near-last-week",
      title: `${plural(gapToBeat, "quest")} to beat last week`,
      body: `Last week: ${plural(lastWeek, "quest")}. This week so far: ${thisWeek}.`,
    };
  }

  if (arrival && forecast.daysLeft !== null) {
    return {
      kind: "projected",
      title: `Arriving around ${arrival}`,
      body: `At this pace you’ll reach your dream ${etaPhrase(forecast.daysLeft)}. ${behind}% of the road is behind you.`,
    };
  }

  // "undated" / "out-of-range": no day worth naming at today's pace, so show
  // what one extra quest a week would buy instead.
  const lever = leverDate(quests, forecast, today);
  return {
    kind: "lever",
    title: `${behind}% of the road behind you`,
    body: lever
      ? `One more quest a week brings the finish into view — around ${formatDayLabel(lever, today)}.`
      : "A quest or two each week will bring the finish into view.",
  };
}
