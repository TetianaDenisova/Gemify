// ---------------------------------------------------------------------------
// Dreams & feeling states
// ---------------------------------------------------------------------------

export type Dream = {
  id: number;
  /** Stable key for seeded/dev-fixture rows, null for user-created dreams. */
  seedKey: string | null;
  title: string;
  visionStatement: string | null;
  /** Attached vision image (durable app-storage URI), null when skipped. */
  photoUri: string | null;
  /**
   * Vision-image framing: which part of the photo the cropped frame shows.
   * Object-position-style fraction of the hidden overflow — 0 keeps the
   * left/top edge in view, 1 the right/bottom edge, 0.5 centers.
   */
  photoFocusX: number;
  photoFocusY: number;
  /** Zoom multiplier over the frame-covering fit (1 = plain cover). */
  photoScale: number;
  isArchived: boolean;
  /** Finished for good: kept, celebrated, and out of the daily screens. */
  isCompleted: boolean;
  /** ISO 8601 UTC timestamp set when the dream is completed. */
  completedAt: string | null;
};

export type NewDream = {
  title: string;
  visionStatement?: string | null;
  photoUri?: string | null;
  /** Up to three feeling-state labels; unknown labels are created on the fly. */
  feelingStates?: readonly string[];
};

export type DreamPatch = {
  title?: string;
  visionStatement?: string | null;
  photoUri?: string | null;
  photoFocusX?: number;
  photoFocusY?: number;
  photoScale?: number;
  isArchived?: boolean;
  isCompleted?: boolean;
};

export type FeelingState = {
  id: number;
  label: string;
};

// ---------------------------------------------------------------------------
// Milestones
// ---------------------------------------------------------------------------

export type MilestoneStatus = "active" | "completed";

export type Milestone = {
  id: number;
  dreamId: number;
  /** 0-based path order; display number = sequenceNumber + 1. */
  sequenceNumber: number;
  title: string;
  state: string | null;
  artifact: string | null;
  mentor: string | null;
  reward: string | null;
  status: MilestoneStatus;
  /** Attached step image (durable app-storage URI), null when absent. */
  photoUri: string | null;
  /** Step-image framing — same semantics as the dream photo fields. */
  photoFocusX: number;
  photoFocusY: number;
  photoScale: number;
};

export type NewMilestone = {
  title: string;
  state?: string | null;
  artifact?: string | null;
  mentor?: string | null;
  reward?: string | null;
  photoUri?: string | null;
  photoFocusX?: number;
  photoFocusY?: number;
  photoScale?: number;
};

export type MilestonePatch = {
  title?: string;
  state?: string | null;
  artifact?: string | null;
  mentor?: string | null;
  reward?: string | null;
  status?: MilestoneStatus;
  photoUri?: string | null;
  photoFocusX?: number;
  photoFocusY?: number;
  photoScale?: number;
};

export type MilestoneReward = {
  id: number;
  milestoneId: number;
  dreamId: number;
  milestoneTitle: string;
  rewardName: string;
  awardedAt: string;
  collectedAt: string | null;
};

// ---------------------------------------------------------------------------
// Quests & ideas
// ---------------------------------------------------------------------------

/** A past day a quest was due, left undone, and then moved off. */
export type QuestMiss = {
  date: string;
  questId: number;
};

/** A quest is a single actionable item — the unit of both doing and planning. */
export type Quest = {
  id: number;
  milestoneId: number;
  title: string;
  isActive: boolean;
  isDone: boolean;
  /** ISO 8601 UTC — drives the "N days active" caption. */
  createdAt: string;
  /** YYYY-MM-DD, null = unscheduled. */
  scheduledDate: string | null;
  /** HH:MM, null = no fixed time. */
  scheduledTime: string | null;
  /** True once the quest was added to the weekly plan ("Do this week"). */
  isPlanned: boolean;
  completedAt: string | null;
};

export type QuestPatch = {
  title?: string;
  /** Reassigns the quest to another milestone (same-dream moves in the UI). */
  milestoneId?: number;
  isActive?: boolean;
  isDone?: boolean;
  scheduledDate?: string | null;
  scheduledTime?: string | null;
  isPlanned?: boolean;
};

/** Quest plus its Dream / Milestone breadcrumb (sprint board rows). */
export type QuestWithBreadcrumb = Quest & {
  dreamTitle: string;
  milestoneTitle: string;
  /**
   * 0..100 — dream % completing this quest adds, using the same weighting as
   * getDreamSummaries: every milestone an equal slice of the dream, every
   * active quest an equal slice of its milestone.
   */
  progressPercent: number;
};

export type Idea = {
  id: number;
  milestoneId: number;
  title: string;
  /** 0..10 */
  score: number;
};

// ---------------------------------------------------------------------------
// Habits
// ---------------------------------------------------------------------------

/**
 * A time-block key from the `time_blocks` table (the same blocks My Day
 * shows). Legacy rows may still hold "morning" | "after_lunch" | "evening".
 */
export type HabitTimeOfDay = string;

export type Habit = {
  id: number;
  dreamId: number;
  title: string;
  cue: string | null;
  timeOfDay: HabitTimeOfDay | null;
  goalDays: number;
  isArchived: boolean;
  /** Completed habits leave the boards; restorable from Completed Habits. */
  isCompleted: boolean;
};

export type HabitDetailSection = "easy_start" | "easy_version" | "backup_plan";

export type HabitDetailEntry = {
  id: number;
  habitId: number;
  section: HabitDetailSection;
  content: string;
};

export type NewHabit = {
  dreamId: number;
  title: string;
  cue?: string | null;
  timeOfDay?: HabitTimeOfDay | null;
  goalDays?: number;
  /** Weekdays the habit is practiced; 0 = Monday .. 6 = Sunday. */
  scheduleDays?: readonly number[];
  details?: readonly { content: string; section: HabitDetailSection }[];
};

export type HabitPatch = {
  dreamId?: number;
  title?: string;
  cue?: string | null;
  timeOfDay?: HabitTimeOfDay | null;
  goalDays?: number;
  isArchived?: boolean;
  isCompleted?: boolean;
};

/** Stored day statuses; "open" (no record yet) is the absence of a row. */
export type HabitCompletionStatus = "done" | "partial" | "missed";

export type HabitCompletionRecord = {
  habitId: number;
  /** YYYY-MM-DD */
  date: string;
  status: HabitCompletionStatus;
};

// ---------------------------------------------------------------------------
// Daily routine time blocks
// ---------------------------------------------------------------------------

/** Icon vocabulary for routine time blocks (rendered by BlockIconArt). */
export type TimeBlockIcon = "clock" | "sunrise" | "briefcase" | "sun" | "moon";

export type TimeBlockRecord = {
  id: number;
  /** Stable string key ("anytime", "wake-up", ...). */
  key: string;
  label: string;
  iconKey: TimeBlockIcon;
  /** HH:MM, null = flexible/anytime. */
  startTime: string | null;
  identity: string | null;
  routineTitle: string;
  routineSubtitle: string | null;
  position: number;
};

// ---------------------------------------------------------------------------
// Risks (What-If plans)
// ---------------------------------------------------------------------------

export type RiskAction = {
  id: number;
  riskId: number;
  content: string;
};

export type Risk = {
  id: number;
  dreamId: number;
  title: string;
  prompt: string;
  actions: RiskAction[];
};

export type NewRisk = {
  title: string;
  prompt?: string;
  actions: readonly string[];
};

// ---------------------------------------------------------------------------
// Timeline moments
// ---------------------------------------------------------------------------

export type TimelineMoment = {
  id: number;
  dreamId: number;
  /** YYYY-MM-DD */
  occurredOn: string;
  label: string;
  description: string | null;
  iconKey: string | null;
  isLocked: boolean;
  /** Attached photo URIs, in display order. */
  photoUris: string[];
};

export type NewTimelineMoment = {
  dreamId: number;
  occurredOn: string;
  label: string;
  description?: string | null;
  iconKey?: string | null;
  isLocked?: boolean;
  photoUris?: readonly string[];
};

export type TimelineMomentPatch = {
  label?: string;
  description?: string | null;
  /** YYYY-MM-DD */
  occurredOn?: string;
  /** When provided, replaces the moment's full photo set. */
  photoUris?: readonly string[];
};
