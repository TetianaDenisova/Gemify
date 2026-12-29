export type TimelineIconKey =
  | "spark"
  | "code"
  | "userPlus"
  | "rocket"
  | "chat"
  | "target"
  | "milestoneCompleted";

export interface ProgressGoalOption {
  key: string;
  label: string;
}

export interface AchievementForecast {
  headline: string;
  date: string;
  eta: string;
}

export interface DreamForecastEntry {
  dreamId: number;
  title: string;
  /** Local YYYY-MM-DD estimate; null until enough history exists. */
  date: string | null;
}

export interface TimelineMoment {
  key: string;
  /** Formatted display date, e.g. "Aug 23, 2026". */
  date: string;
  /** Raw YYYY-MM-DD key backing `date` (edit form round-trips). */
  occurredOn: string;
  label: string;
  description: string | null;
  icon: TimelineIconKey;
  locked: boolean;
  photoUris: readonly string[];
}

export interface FulfillmentPoint {
  key: string;
  label: string;
  /** Exact value (may be fractional) — round only when displaying. */
  percent: number;
  /** True for the bucket containing today — highlighted in the bars chart. */
  current?: boolean;
  /** Bucket lies after today — the done line stops before it. */
  future?: boolean;
  /** Something was due in the bucket, so a 0% is a real 0%, not "nothing". */
  tracked?: boolean;
  /** Running totals since the range began. Set on the days of a week. */
  cumulative?: { done: number; planned: number };
}

export type FulfillmentChartKind = "line" | "bars";

/** Side panel copy for bar-chart ranges — "Monthly Average · 77% · 51 of 66". */
export interface FulfillmentSummary {
  eyebrow: string;
  percent: number;
  caption: string;
  /** "33 more planned by Sunday" — what the current week still holds. */
  upcoming?: string;
  /** "Last week by Tuesday: 73%" — the previous period, compared like for like. */
  comparison?: string;
}

/** Which period a paged range shows — "This week · Dec 28 – Jan 3". */
export interface FulfillmentPeriod {
  title: string;
  subtitle: string;
}

/** Header above the goal line chart — "THIS WEEK · +10% closer to your goal". */
export interface FulfillmentHighlight {
  eyebrow: string;
  /** Percent-point change across the range, signed. */
  delta: number;
  caption: string;
  tasksLabel: string;
}

export interface FulfillmentRange {
  key: string;
  label: string;
  points: readonly FulfillmentPoint[];
  /** Average block shown beside the bars. Bar chart ranges only. */
  summary?: FulfillmentSummary;
  /** Delta header above the chart. Line chart ranges only. */
  highlight?: FulfillmentHighlight;
  /** Set on ranges the user can page through (the weeks of `weeks`). */
  period?: FulfillmentPeriod;
}

export interface FulfillmentTab {
  key: string;
  label: string;
  chart: FulfillmentChartKind;
  ranges: readonly FulfillmentRange[];
  /**
   * The "week" range for this week and the weeks before it, newest first
   * (`weeks[0]` is the "week" entry of `ranges`). Bar chart tabs only.
   */
  weeks?: readonly FulfillmentRange[];
}

export interface ProgressContent {
  title: string;
  subtitle: string;
  goals: readonly ProgressGoalOption[];
  /**
   * Null until the dream has a completed quest to predict from — the
   * banner is left off the screen rather than guessing a date.
   */
  forecast: AchievementForecast | null;
  moments: readonly TimelineMoment[];
  fulfillmentTabs: readonly FulfillmentTab[];
  /** Label above the overall progress bar under the goal line chart. */
  overallLabel: string;
  /**
   * Whether the selected dream has any completed quests to chart. When false
   * the chart area shows the "Your journey starts here" empty state instead.
   */
  hasChartData: boolean;
}
