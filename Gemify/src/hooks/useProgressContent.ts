import { useFocusEffect } from "expo-router";
import { useCallback, useMemo, useState } from "react";

import type {
  DreamForecastEntry,
  FulfillmentPoint,
  FulfillmentRange,
  FulfillmentTab,
  ProgressContent,
  TimelineMoment as ProgressTimelineMoment,
  TimelineIconKey,
} from "@/data/progressData";
import {
  getDreams,
  getDreamsWithCompleted,
  getForecastProjection,
  getHabitCompletions,
  getHabits,
  getHabitsByDream,
  getHabitScheduleDays,
  getMilestones,
  getQuestMisses,
  getQuestsByDream,
  getQuestsForActiveDreams,
  getTimelineMoments,
  saveForecastProjection,
  type Dream,
  type Habit,
  type HabitCompletionRecord,
  type Milestone,
  type Quest,
  type QuestMiss,
  type TimelineMoment,
} from "@/db";
import {
  dreamWeights,
  forecastCompletion,
  type DreamForecast,
} from "@/domain/forecast";
import { useRefreshOnSync } from "@/hooks/useRefreshOnSync";
import { addDays, formatDayLabel, startOfWeek, toDateKey } from "@/utils/dates";

const TIMELINE_ICONS: readonly TimelineIconKey[] = [
  "spark",
  "code",
  "userPlus",
  "rocket",
  "chat",
  "target",
];
const VALID_TIMELINE_ICONS: readonly TimelineIconKey[] = [
  ...TIMELINE_ICONS,
  "milestoneCompleted",
];

type Bucket = {
  /** YYYY-MM-DD range, inclusive. */
  end: string;
  key: string;
  label: string;
  start: string;
};

type HabitProgress = {
  completions: HabitCompletionRecord[];
  scheduleDays: number[];
  /** First day with stored habit history; avoids inventing earlier misses. */
  trackingStart: string;
};

async function loadHabitProgress(habits: Habit[]): Promise<HabitProgress[]> {
  const historyStart = sixMonthBuckets()[0].start;
  const today = toDateKey(new Date());
  return Promise.all(
    habits.map(async (habit) => {
      const [scheduleDays, completions] = await Promise.all([
        getHabitScheduleDays(habit.id),
        getHabitCompletions(habit.id, historyStart, today),
      ]);
      return {
        completions,
        scheduleDays,
        trackingStart: completions[0]?.date ?? today,
      };
    }),
  );
}

/** The seven days of the week `weeksAgo` weeks before this one. */
function weekBuckets(weeksAgo = 0): Bucket[] {
  const monday = addDays(startOfWeek(new Date()), -7 * weeksAgo);
  return Array.from({ length: 7 }, (_, index) => {
    const day = addDays(monday, index);
    const key = toDateKey(day);
    return {
      end: key,
      key,
      label: day.toLocaleDateString("en-US", { weekday: "short" }),
      start: key,
    };
  });
}

function monthBuckets(): Bucket[] {
  const currentMonday = startOfWeek(new Date());
  return Array.from({ length: 4 }, (_, index) => {
    const monday = addDays(currentMonday, (index - 3) * 7);
    return {
      end: toDateKey(addDays(monday, 6)),
      key: `w${index + 1}`,
      label: `W${index + 1}`,
      start: toDateKey(monday),
    };
  });
}

function sixMonthBuckets(): Bucket[] {
  const now = new Date();
  return Array.from({ length: 6 }, (_, index) => {
    const first = new Date(now.getFullYear(), now.getMonth() - (5 - index), 1);
    const last = new Date(first.getFullYear(), first.getMonth() + 1, 0);
    return {
      end: toDateKey(last),
      key: toDateKey(first),
      label: first.toLocaleDateString("en-US", { month: "short" }),
      start: toDateKey(first),
    };
  });
}

/**
 * Missed quest days within the 6-month history, limited to `quests` (so each
 * view only counts misses of the quests it shows).
 */
async function loadQuestMisses(quests: Quest[]): Promise<QuestMiss[]> {
  const ids = new Set(quests.map((quest) => quest.id));
  const misses = await getQuestMisses(
    sixMonthBuckets()[0].start,
    toDateKey(new Date()),
  );
  return misses.filter((miss) => ids.has(miss.questId));
}

/** Date-only part of a quest's completion timestamp, or null. */
function completedOn(quest: Quest): string | null {
  return quest.completedAt ? quest.completedAt.slice(0, 10) : null;
}

/** Cumulative "% of the goal done by the end of each bucket", exact. */
function cumulativePoints(
  quests: Quest[],
  weights: Map<number, number>,
  buckets: Bucket[],
): FulfillmentPoint[] {
  return buckets.map((bucket) => ({
    key: bucket.key,
    label: bucket.label,
    percent:
      quests
        .filter((quest) => {
          if (!quest.isDone) return false;
          const date = completedOn(quest);
          // Quests without a timestamp still count once done.
          return date === null || date <= bucket.end;
        })
        .reduce((sum, quest) => sum + (weights.get(quest.id) ?? 0), 0) * 100,
  }));
}

/** Cumulative goal-progress range with the "+10% closer" header data. */
function goalRange(
  quests: Quest[],
  weights: Map<number, number>,
  buckets: Bucket[],
  key: string,
  label: string,
  eyebrow: string,
): FulfillmentRange {
  const points = cumulativePoints(quests, weights, buckets);
  // Delta between the *displayed* endpoints, so the header always matches
  // the rounded labels on the chart.
  const delta =
    points.length > 1
      ? Math.round(points[points.length - 1].percent) -
        Math.round(points[0].percent)
      : 0;

  const rangeStart = buckets[0].start;
  const rangeEnd = buckets[buckets.length - 1].end;
  const doneInRange = quests.filter((quest) => {
    if (!quest.isDone) return false;
    const date = completedOn(quest);
    return date !== null && date >= rangeStart && date <= rangeEnd;
  }).length;

  return {
    key,
    label,
    points,
    highlight: {
      eyebrow,
      delta,
      caption: "closer to your goal",
      tasksLabel: `${doneInRange} ${doneInRange === 1 ? "quest" : "quests"}`,
    },
  };
}

/** Every local date in an inclusive YYYY-MM-DD range, capped at `through`. */
function datesInRange(start: string, end: string, through: string): string[] {
  const last = end < through ? end : through;
  if (start > last) return [];

  const dates: string[] = [];
  let date = new Date(`${start}T12:00:00`);
  const lastDate = new Date(`${last}T12:00:00`);
  while (date <= lastDate) {
    dates.push(toDateKey(date));
    date = addDays(date, 1);
  }
  return dates;
}

type Counts = { done: number; total: number };
type CompletionCounter = (bucket: Bucket, through?: string) => Counts;

const percentOf = ({ done, total }: Counts) =>
  total > 0 ? Math.round((done / total) * 100) : 0;

/**
 * Counts, for any bucket, the due quests and scheduled habit occurrences in
 * it and how many of them were done. Stops at today unless `through` names a
 * later day, which adds what is planned up to it.
 */
function completionCounter(
  quests: Quest[],
  misses: QuestMiss[],
  habits: HabitProgress[],
): CompletionCounter {
  const today = toDateKey(new Date());
  const scheduledOn = new Map(
    quests.map((quest) => [quest.id, quest.scheduledDate]),
  );
  const habitDone = habits.map(
    ({ completions }) =>
      new Set(
        completions
          .filter((record) => record.status === "done")
          .map((record) => record.date),
      ),
  );

  return (bucket, through = today) => {
    const scheduled = quests.filter(
      (quest) =>
        quest.scheduledDate !== null &&
        quest.scheduledDate >= bucket.start &&
        quest.scheduledDate <= bucket.end &&
        quest.scheduledDate <= through,
    );
    const questDone = scheduled.filter((quest) => quest.isDone).length;
    // Days a quest was left undone and then moved: still due that day, never
    // done on it. Skipped if the quest was later moved back onto that day,
    // where `scheduled` already counts it.
    const missed = misses.filter(
      (miss) =>
        miss.date >= bucket.start &&
        miss.date <= bucket.end &&
        scheduledOn.get(miss.questId) !== miss.date,
    ).length;

    let done = questDone;
    let total = scheduled.length + missed;
    const dates = datesInRange(bucket.start, bucket.end, through);
    habits.forEach(({ scheduleDays, trackingStart }, index) => {
      for (const dateKey of dates) {
        if (dateKey < trackingStart) continue;
        const date = new Date(`${dateKey}T12:00:00`);
        const weekday = (date.getDay() + 6) % 7;
        if (scheduleDays.length > 0 && !scheduleDays.includes(weekday)) continue;
        total += 1;
        if (habitDone[index].has(dateKey)) done += 1;
      }
    });
    return { done, total };
  };
}

function sumCounts(counts: readonly Counts[]): Counts {
  return counts.reduce(
    (sum, { done, total }) => ({ done: sum.done + done, total: sum.total + total }),
    { done: 0, total: 0 },
  );
}

function activitiesCaption({ done, total }: Counts): string {
  return `${done} of ${total} activities completed`;
}

/** Per-bucket completion rate of due quests and scheduled habit occurrences. */
function completionRange(
  count: CompletionCounter,
  buckets: Bucket[],
  key: string,
  label: string,
  eyebrow: string,
): FulfillmentRange {
  const today = toDateKey(new Date());
  const counts = buckets.map((bucket) => count(bucket));
  const range = sumCounts(counts);

  return {
    key,
    label,
    points: buckets.map((bucket, index) => ({
      current: bucket.start <= today && today <= bucket.end,
      key: bucket.key,
      label: bucket.label,
      percent: percentOf(counts[index]),
      tracked: counts[index].total > 0,
    })),
    summary: {
      eyebrow,
      percent: percentOf(range),
      caption: activitiesCaption(range),
    },
  };
}

/** "Dec 28 – Jan 3" / "Dec 21 – 27". */
function weekSpanLabel(week: Bucket[]): string {
  const first = new Date(`${week[0].start}T12:00:00`);
  const last = new Date(`${week[6].start}T12:00:00`);
  const start = first.toLocaleDateString("en-US", { day: "numeric", month: "short" });
  const end =
    first.getMonth() === last.getMonth()
      ? String(last.getDate())
      : last.toLocaleDateString("en-US", { day: "numeric", month: "short" });
  return `${start} – ${end}`;
}

function weekTitle(weeksAgo: number): string {
  if (weeksAgo === 0) return "This week";
  if (weeksAgo === 1) return "Last week";
  return `${weeksAgo} weeks ago`;
}

/**
 * This week and the weeks before it, newest first, back to the start of the
 * loaded history and no further than the oldest week with anything due. Each
 * day carries the week's running totals, planned ones through Sunday.
 */
function completionWeeks(count: CompletionCounter): FulfillmentRange[] {
  const today = toDateKey(new Date());
  const historyStart = sixMonthBuckets()[0].start;
  const weeks: { buckets: Bucket[]; counts: Counts[] }[] = [];
  for (let weeksAgo = 0; ; weeksAgo += 1) {
    const buckets = weekBuckets(weeksAgo);
    if (buckets[6].end < historyStart) break;
    weeks.push({ buckets, counts: buckets.map((bucket) => count(bucket)) });
  }

  let oldest = 0;
  weeks.forEach((week, index) => {
    if (week.counts.some(({ total }) => total > 0)) oldest = index;
  });

  return weeks.slice(0, oldest + 1).map(({ buckets, counts }, weeksAgo) => {
    const previous = weeks[weeksAgo + 1]?.counts;
    const range = sumCounts(counts);

    // The averages stop at today; the plan runs on to the end of the week.
    const planned = buckets.map((bucket) => count(bucket, bucket.end));
    const ahead = sumCounts(
      planned.filter((_, index) => buckets[index].start > today),
    );
    const remaining = ahead.total - ahead.done;

    let comparison: string | undefined;
    if (previous && sumCounts(previous).total > 0) {
      if (weeksAgo === 0) {
        // Like for like: last week up to the same weekday as today.
        const todayIndex = buckets.findIndex((bucket) => bucket.start === today);
        const throughToday = previous.slice(0, todayIndex + 1);
        const weekday = new Date(`${today}T12:00:00`).toLocaleDateString(
          "en-US",
          { weekday: "long" },
        );
        comparison =
          todayIndex === 6
            ? `Last week: ${percentOf(sumCounts(previous))}%`
            : `Last week by ${weekday}: ${percentOf(sumCounts(throughToday))}%`;
      } else {
        comparison = `Week before: ${percentOf(sumCounts(previous))}%`;
      }
    }

    return {
      key: "week",
      label: "Week",
      period: { title: weekTitle(weeksAgo), subtitle: weekSpanLabel(buckets) },
      points: buckets.map((bucket, index) => ({
        current: bucket.start === today,
        future: bucket.start > today,
        key: bucket.key,
        label: bucket.start === today ? "Today" : bucket.label,
        percent: percentOf(counts[index]),
        cumulative: {
          done: sumCounts(counts.slice(0, index + 1)).done,
          planned: sumCounts(planned.slice(0, index + 1)).total,
        },
        tracked: counts[index].total > 0,
      })),
      summary: {
        eyebrow: "Weekly Average",
        percent: percentOf(range),
        caption: activitiesCaption(range),
        upcoming:
          remaining > 0 ? `${remaining} more planned by Sunday` : undefined,
        comparison,
      },
    };
  });
}

function completionTab(
  quests: Quest[],
  misses: QuestMiss[],
  habits: HabitProgress[],
): FulfillmentTab {
  const count = completionCounter(quests, misses, habits);
  const weeks = completionWeeks(count);
  return {
    key: "daily",
    label: "Quest & Habit Completion",
    chart: "bars",
    ranges: [
      weeks[0],
      completionRange(count, monthBuckets(), "month", "Month", "Monthly Average"),
      completionRange(
        count, sixMonthBuckets(), "6months", "6 Months", "6-Month Average",
      ),
    ],
    weeks,
  };
}

/** General activity statistics across all active dreams. */
export function useProgressStatsContent() {
  const [quests, setQuests] = useState<Quest[]>([]);
  const [misses, setMisses] = useState<QuestMiss[]>([]);
  const [habits, setHabits] = useState<HabitProgress[]>([]);
  const [forecasts, setForecasts] = useState<DreamForecastEntry[]>([]);
  const [loading, setLoading] = useState(true);

  const refresh = useCallback(async () => {
    try {
      const [dreams, questList, habitList] = await Promise.all([
        getDreams(),
        getQuestsForActiveDreams(),
        getHabits(),
      ]);
      const activeDreamIds = new Set(dreams.map((dream) => dream.id));
      const [habitProgress, missList] = await Promise.all([
        loadHabitProgress(
          habitList.filter((habit) => activeDreamIds.has(habit.dreamId)),
        ),
        loadQuestMisses(questList),
      ]);
      setQuests(questList);
      setMisses(missList);
      setHabits(habitProgress);
      const dreamForecasts = await Promise.all(
        dreams.map(async (dream) => {
          const milestones = await getMilestones(dream.id);
          const milestoneIds = new Set(milestones.map((milestone) => milestone.id));
          const projection = await projectDreamForecast(
            dream.id,
            questList.filter((quest) => milestoneIds.has(quest.milestoneId)),
            milestones,
          );
          return { dreamId: dream.id, title: dream.title, date: projection.date };
        }),
      );
      setForecasts(dreamForecasts.sort((left, right) => {
        if (left.date === right.date) return left.dreamId - right.dreamId;
        if (left.date === null) return 1;
        if (right.date === null) return -1;
        return left.date.localeCompare(right.date);
      }));
    } catch (cause) {
      console.error("Failed to load general progress data", cause);
    } finally {
      setLoading(false);
    }
  }, []);

  useRefreshOnSync(refresh);
  useFocusEffect(
    useCallback(() => {
      void refresh();
    }, [refresh]),
  );

  const content = useMemo(
    () => ({
      title: "Progress",
      forecasts,
      fulfillmentTabs: [completionTab(quests, misses, habits)],
      hasChartData:
        quests.some((quest) => quest.isDone && quest.scheduledDate !== null) ||
        habits.some(({ completions }) =>
          completions.some((record) => record.status === "done"),
        ),
    }),
    [forecasts, habits, misses, quests],
  );

  return { content, loading, refresh };
}


function etaLabel(daysLeft: number): string {
  return daysLeft < 60
    ? `In ${daysLeft} ${daysLeft === 1 ? "day" : "days"}`
    : `In ${Math.round(daysLeft / 30)} months`;
}

/**
 * The banner copy for a projection — null when the dream has not earned a
 * forecast yet: no quests, or none ever completed. Nothing to predict from,
 * so the section stays off the screen entirely rather than guessing.
 */
function forecastCopy(
  projection: DreamForecast,
  today: Date,
): ProgressContent["forecast"] {
  switch (projection.reason) {
    case "no-quests":
    case "never-started":
      return null;
    case "undated":
      return {
        headline: "Complete a few quests and the forecast will appear.",
        date: "Keep going.",
        eta: "No recent data",
      };
    case "out-of-range":
      return {
        headline: "This pace puts your goal years away —",
        date: "plan a few more quests each week.",
        eta: "Out of range",
      };
    case "complete":
      return {
        headline: "Every quest is complete —",
        // Completions that predate the timestamp column cannot name a day.
        date:
          projection.date === null
            ? "you made it real."
            : `on ${formatDayLabel(projection.date, today)}`,
        eta: "Done",
      };
    case "projected":
      return {
        headline: "You’re on track to reach your goal",
        date: `by ${formatDayLabel(projection.date ?? "", today)}`,
        eta: etaLabel(projection.daysLeft ?? 1),
      };
  }
}

/**
 * Projects the dream, remembers the day it showed, and returns the copy.
 * The remembered day is what keeps the banner still: the projection only
 * moves the date when the estimate drifts past the threshold in
 * src/domain/forecast.ts, and the cache is per-device (nothing synced,
 * nothing backed up — it is derived from the quests themselves).
 */
async function projectDreamForecast(
  dreamId: number,
  quests: Quest[],
  milestones: Milestone[],
): Promise<DreamForecast> {
  const today = new Date();
  const previous = await getForecastProjection(dreamId);
  const projection = forecastCompletion({
    quests,
    milestones,
    previous,
    today,
  });

  const shown = projection.reason === "projected" ? projection.date : null;
  if (shown !== previous) await saveForecastProjection(dreamId, shown);

  return projection;
}

async function projectForecast(
  dreamId: number,
  quests: Quest[],
  milestones: Milestone[],
): Promise<ProgressContent["forecast"]> {
  return forecastCopy(
    await projectDreamForecast(dreamId, quests, milestones),
    new Date(),
  );
}

function toProgressMoment(
  moment: Omit<TimelineMoment, "dreamId">,
  index: number,
): ProgressTimelineMoment {
  const iconKey = VALID_TIMELINE_ICONS.includes(moment.iconKey as TimelineIconKey)
    ? (moment.iconKey as TimelineIconKey)
    : TIMELINE_ICONS[index % TIMELINE_ICONS.length];
  return {
    date: new Date(`${moment.occurredOn}T12:00:00`).toLocaleDateString(
      "en-US",
      { day: "numeric", month: "short", year: "numeric" },
    ),
    description: moment.description,
    icon: iconKey,
    key: String(moment.id),
    label: moment.label,
    locked: moment.isLocked,
    occurredOn: moment.occurredOn,
    photoUris: moment.photoUris,
  };
}

export type UseProgressContentResult = {
  content: ProgressContent;
  /** Resolved dream behind the selected goal key; null when no dreams exist. */
  dreamId: number | null;
  loading: boolean;
  refresh: () => Promise<void>;
};

/**
 * Builds a dream-specific ProgressContent view-model from
 * real dreams, quests and timeline moments. `goalKey` is the selected dream id
 * as a string ("" or unknown falls back to the first dream).
 *
 * `includeCompleted` keeps finished dreams in the list — the Memories screen
 * wants them (their memories are the point).
 */
export function useProgressContent(
  goalKey: string,
  includeCompleted = false,
): UseProgressContentResult {
  const [dreams, setDreams] = useState<Dream[]>([]);
  const [milestones, setMilestones] = useState<Milestone[]>([]);
  const [quests, setQuests] = useState<Quest[]>([]);
  const [misses, setMisses] = useState<QuestMiss[]>([]);
  const [habits, setHabits] = useState<HabitProgress[]>([]);
  const [moments, setMoments] = useState<ProgressTimelineMoment[]>([]);
  // Built in refresh(), not in the memo below: projecting reads and writes
  // the remembered date, and neither belongs in a render.
  const [forecast, setForecast] =
    useState<ProgressContent["forecast"]>(null);
  const [loading, setLoading] = useState(true);

  const parsedKey = Number(goalKey);
  const selectedDream =
    dreams.find((dream) => dream.id === parsedKey) ?? dreams[0] ?? null;
  const dreamId = selectedDream?.id ?? null;

  const refresh = useCallback(async () => {
    try {
      const dreamList = includeCompleted
        ? await getDreamsWithCompleted()
        : await getDreams();
      setDreams(dreamList);

      const resolved =
        dreamList.find((dream) => dream.id === parsedKey) ?? dreamList[0];
      if (!resolved) {
        setMilestones([]);
        setQuests([]);
        setMisses([]);
        setHabits([]);
        setMoments([]);
        setForecast(null);
        return;
      }
      const [milestoneList, questList, momentList, habitList] =
        await Promise.all([
          getMilestones(resolved.id),
          getQuestsByDream(resolved.id),
          getTimelineMoments(resolved.id),
          getHabitsByDream(resolved.id),
        ]);
      const [habitProgress, missList] = await Promise.all([
        loadHabitProgress(habitList),
        loadQuestMisses(questList),
      ]);
      setMilestones(milestoneList);
      setQuests(questList);
      setMisses(missList);
      setHabits(habitProgress);
      setMoments(momentList.map(toProgressMoment));
      setForecast(await projectForecast(resolved.id, questList, milestoneList));
    } catch (cause) {
      console.error("Failed to load progress data", cause);
    } finally {
      setLoading(false);
    }
  }, [includeCompleted, parsedKey]);

  useRefreshOnSync(refresh);

  useFocusEffect(
    useCallback(() => {
      refresh();
    }, [refresh]),
  );

  // `milestones` only feeds the weight table — isolate it so a milestone-array
  // identity change doesn't rebuild the whole content object below. The same
  // split the home card shows, so the charts and the card agree.
  const weights = useMemo(
    () => dreamWeights(quests, milestones).shares,
    [milestones, quests],
  );

  const content = useMemo<ProgressContent>(() => {
    const week = weekBuckets();
    const month = monthBuckets();
    const sixMonths = sixMonthBuckets();

    return {
      title: "Progress",
      subtitle: "Evidence that your future is becoming real.",
      goals:
        dreams.length > 0
          ? dreams.map((dream) => ({
              key: String(dream.id),
              label: dream.title,
            }))
          : [{ key: "none", label: "No dreams yet" }],
      forecast,
      moments,
      fulfillmentTabs: [
        {
          key: "goal",
          label: "Goal Progress",
          chart: "line",
          ranges: [
            goalRange(quests, weights, week, "week", "Week", "This week"),
            goalRange(quests, weights, month, "month", "Month", "This month"),
            goalRange(
              quests,
              weights,
              sixMonths,
              "6months",
              "6 Months",
              "Last 6 months",
            ),
          ],
        },
        completionTab(quests, misses, habits),
      ],
      overallLabel: "Overall Goal Progress",
      hasChartData:
        quests.some((quest) => quest.isDone) ||
        habits.some(({ completions }) =>
          completions.some((record) => record.status === "done"),
        ),
    };
  }, [dreams, forecast, habits, misses, moments, quests, weights]);

  return { content, dreamId, loading, refresh };
}
