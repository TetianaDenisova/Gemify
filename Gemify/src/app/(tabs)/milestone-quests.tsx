import { useFocusEffect, useLocalSearchParams, useRouter } from "expo-router";
import { useCallback, useRef, useState } from "react";
import {
  Alert,
  Pressable,
  StyleSheet,
  View,
} from "react-native";
import Svg, { Path } from "react-native-svg";

import { CompletionCelebration } from "@/components/CompletionCelebration";
import {
  MILESTONE_DETAIL_FIELDS,
  MilestoneDetailIcon,
  type MilestoneDetailField,
  type MilestoneDetailKey,
} from "@/components/milestoneDetails";
import {
  AcceptQuestModal,
  QuestActionSheet,
  scheduledTimeLabel,
  TextPromptModal,
  WEEKDAY_LABELS,
} from "@/components/QuestActions";
import {
  addTimelineMoment,
  completeMilestone,
  createQuest,
  DEFAULT_TIME_BLOCKS,
  deleteQuest,
  getActiveMilestoneId,
  getDreams,
  getMilestoneById,
  getMilestones,
  getQuestProgressByMilestone,
  getQuests,
  getTimeBlocks,
  setQuestDone,
  updateQuest,
  type Milestone,
  type MilestoneQuestProgress,
  type Quest,
  type TimeBlockRecord,
} from "@/db";
import { useRefreshOnSync } from "@/hooks/useRefreshOnSync";
import {
  AppButton,
  ConfirmDialog,
  AppText,
  ActionMenuSheet,
  BackIcon,
  BulbIcon,
  CalendarIcon,
  CheckIcon,
  Checkbox,
  ChevronIcon,
  FogIcon,
  MilestoneIcon,
  PlusIcon,
  ScreenHeader,
  ScreenScaffold,
} from "@/shared/components";
import { useLayoutSize } from "@/hooks/useLayoutSize";
import { colors } from "@/theme/colors";
import {
  controls,
  fontSizes,
  gradients,
  iconSizes,
  layout,
  lineHeights,
  pressed,
  radius,
  shadows,
  shadowStyle,
  spacing,
  withOpacity,
} from "@/theme/theme";
import { formatDayLabel, toDateKey } from "@/utils/dates";

const JOURNEY_MAP_SOURCE = require("../../../assets/journey/level2.png");
const MILESTONE_DOOR_SOURCE = require("../../../assets/milestones/milestone-door.png");

type PromptState =
  | { kind: "quest" }
  | { kind: "editQuest"; questId: number; initialValue: string }
  | null;

/** The list splits by state, not by kind: still open vs. finished. */
type ContentTab = "active" | "done";

/**
 * Order in which a milestone's facets claim the header: the proof and the
 * reward lead, and the others move up only when those are empty.
 */
const DETAIL_PRIORITY: readonly MilestoneDetailKey[] = [
  "artifact",
  "reward",
  "state",
  "mentor",
];
/** Facets shown before the reader expands the rest. */
const LEAD_DETAIL_COUNT = 2;

type FilledDetail = { field: MilestoneDetailField; value: string };

function filledDetailsOf(milestone: Milestone | null): FilledDetail[] {
  if (!milestone) return [];
  return DETAIL_PRIORITY.flatMap((key) => {
    const field = MILESTONE_DETAIL_FIELDS.find((entry) => entry.key === key);
    const value = (milestone[key] ?? "").trim();
    return field && value.length > 0 ? [{ field, value }] : [];
  });
}

/**
 * Human caption for an accepted quest's schedule, e.g. "Today · After work"
 * or "Wed 28 · Morning". Falls back to "This week" for planned quests with
 * no date yet.
 */
function scheduleLabel(
  quest: Quest,
  timeBlocks: readonly TimeBlockRecord[],
): string {
  if (!quest.scheduledDate) return "This week";

  const today = new Date();
  const tomorrow = new Date(today);
  tomorrow.setDate(today.getDate() + 1);

  let dayLabel: string;
  if (quest.scheduledDate === toDateKey(today)) {
    dayLabel = "Today";
  } else if (quest.scheduledDate === toDateKey(tomorrow)) {
    dayLabel = "Tomorrow";
  } else {
    const date = new Date(`${quest.scheduledDate}T12:00:00`);
    const weekday = WEEKDAY_LABELS[date.getDay()];
    dayLabel = `${weekday[0]}${weekday.slice(1).toLowerCase()} ${date.getDate()}`;
  }

  return `${dayLabel} · ${scheduledTimeLabel(timeBlocks, quest.scheduledTime)}`;
}

const QUEST_ICON_VARIANT_COUNT = 4;

/** Ornamental spark for quest rows — four hand-drawn variants. */
function QuestSparkIcon({
  color = colors.primary,
  variant,
}: {
  color?: string;
  variant: number;
}) {
  const safeVariant =
    ((variant % QUEST_ICON_VARIANT_COUNT) + QUEST_ICON_VARIANT_COUNT) %
    QUEST_ICON_VARIANT_COUNT;

  switch (safeVariant) {
    case 0:
      return (
        <Svg height={30} viewBox="0 0 32 32" width={30}>
          <Path
            d="M16 3c1.9 7.1 5.9 11.1 13 13-7.1 1.9-11.1 5.9-13 13-1.9-7.1-5.9-11.1-13-13 7.1-1.9 11.1-5.9 13-13Z"
            fill="none"
            stroke={color}
            strokeLinejoin="round"
            strokeWidth={1.9}
          />
        </Svg>
      );
    case 1:
      return (
        <Svg height={30} viewBox="0 0 32 32" width={30}>
          <Path
            d="M15 6c1.6 6 4.7 9.1 10.5 10.5C19.7 17.9 16.6 21 15 27c-1.6-6-4.7-9.1-10.5-10.5C10.3 15.1 13.4 12 15 6Z"
            fill="none"
            stroke={color}
            strokeLinejoin="round"
            strokeWidth={1.9}
          />
          <Path
            d="m25.5 3.5.9 2.5 2.6.9-2.6.9-.9 2.5-.9-2.5-2.5-.9 2.5-.9.9-2.5Z"
            fill={color}
          />
        </Svg>
      );
    case 2:
      return (
        <Svg height={30} viewBox="0 0 32 32" width={30}>
          <Path
            d="M16 4v6M16 22v6M4 16h6M22 16h6"
            fill="none"
            stroke={color}
            strokeLinecap="round"
            strokeWidth={1.9}
          />
          <Path
            d="m16 10 6 6-6 6-6-6 6-6Z"
            fill="none"
            stroke={color}
            strokeLinejoin="round"
            strokeWidth={1.9}
          />
        </Svg>
      );
    default:
      return (
        <Svg height={30} viewBox="0 0 32 32" width={30}>
          <Path
            d="M16.5 5c2 6.4 5.2 9.6 11 11.5-5.8 1.9-9 5.1-11 11.5-2-6.4-5.2-9.6-11-11.5 5.8-1.9 9-5.1 11-11.5Z"
            fill={color}
          />
          <Path d="m6 4 .7 2 2 .7-2 .7L6 9.4l-.7-2-2-.7 2-.7L6 4Z" fill={color} />
        </Svg>
      );
  }
}

/** One facet of the milestone: icon · label · what the user wrote. */
function MilestoneDetailRow({
  detail,
  divided,
}: {
  detail: FilledDetail;
  divided: boolean;
}) {
  return (
    <View style={[styles.detailRow, divided && styles.rowDivider]}>
      <View style={styles.detailIcon}>
        <MilestoneDetailIcon name={detail.field.icon} size={iconSizes.lg} />
      </View>
      <View style={styles.detailCopy}>
        <AppText color={colors.primary} variant="captionStrong">
          {detail.field.label}
        </AppText>
        <AppText variant="pill">{detail.value}</AppText>
      </View>
    </View>
  );
}

/**
 * One flat row per quest: spark · title · trailing state. A fresh quest shows
 * an ACCEPT pill (opens the accept modal); an accepted one turns violet,
 * captions its schedule ("Today · After work") and shows an ACCEPTED tag; a
 * done one shows a checked circle that un-dones. Tapping the row body opens
 * the action sheet.
 */
function QuestRow({
  divided,
  onAccept,
  onOpenMenu,
  onToggleQuest,
  phone,
  quest,
  timeBlocks,
}: {
  /** Draws the hairline that separates this row from the one above. */
  divided: boolean;
  phone: boolean;
  onAccept: () => void;
  onOpenMenu: () => void;
  onToggleQuest: () => void;
  quest: Quest;
  timeBlocks: readonly TimeBlockRecord[];
}) {
  // Stable pseudo-random pick so each quest keeps its spark across renders.
  const iconVariant = (quest.id * 31 + 7) % QUEST_ICON_VARIANT_COUNT;
  const isAccepted = quest.isPlanned && !quest.isDone;

  return (
    <View style={[styles.questItem, divided && styles.rowDivider]}>
      {/* The trailing control is a sibling of the row pressable, not a child —
          nested <button> elements are invalid HTML on web. */}
      <View style={styles.questRow}>
        <Pressable
          accessibilityLabel={`Options for the quest ${quest.title}`}
          accessibilityRole="button"
          onPress={onOpenMenu}
          style={({ pressed: isPressed }) => [
            styles.questRowBody,
            isPressed && pressed,
          ]}
        >
          <QuestSparkIcon color={colors.primary} variant={iconVariant} />
          <View style={styles.questCopy}>
            <AppText numberOfLines={2} variant="actionTitle">
              {quest.title}
            </AppText>
            {isAccepted ? (
              <View style={styles.questScheduleRow}>
                <CalendarIcon color={colors.primary} size={iconSizes.sm} />
                <AppText color={colors.primary} variant="labelStrong">
                  {scheduleLabel(quest, timeBlocks)}
                </AppText>
              </View>
            ) : null}
          </View>
        </Pressable>
        {quest.isDone ? (
          <Pressable
            accessibilityLabel="Mark the quest as not done"
            accessibilityRole="checkbox"
            accessibilityState={{ checked: true }}
            hitSlop={8}
            onPress={onToggleQuest}
          >
            <Checkbox
              appearance="outline"
              checked
              shape="circle"
              size={phone ? 36 : 44}
            />
          </Pressable>
        ) : isAccepted ? (
          <View style={styles.acceptedTag}>
            <View style={styles.acceptedDot} />
            <AppText
              color={colors.textMuted}
              style={styles.acceptPillLabel}
              variant="captionStrong"
            >
              ACCEPTED
            </AppText>
          </View>
        ) : (
          <Pressable
            accessibilityLabel={`Accept the quest ${quest.title}`}
            accessibilityRole="button"
            hitSlop={8}
            onPress={onAccept}
            style={({ pressed: isPressed }) => [
              styles.acceptPill,
              isPressed && pressed,
            ]}
          >
            <AppText
              color={colors.primary}
              style={styles.acceptPillLabel}
              variant="captionStrong"
            >
              ACCEPT
            </AppText>
          </Pressable>
        )}
      </View>
    </View>
  );
}

/** Done quests listed on the finish card before the rest fold into "+N more". */
const FINISH_CARD_QUEST_LIMIT = 3;
/** The glowing check ring that crowns the finish card. */
const FINISH_BADGE_SIZE = 72;
/** How far the step header and the next-step teaser fade behind the finish card. */
const RECEDED_OPACITY = 0.32;

/**
 * Replaces the quest tabs once every quest is checked off: the win, what was
 * done, the reward, and the one action left — closing the milestone. Adding
 * another quest stays possible but quiet.
 */
function MilestoneFinishCard({
  doneQuests,
  onAddQuest,
  onComplete,
  onToggleQuest,
  reward,
}: {
  doneQuests: readonly Quest[];
  onAddQuest: () => void;
  onComplete: () => void;
  onToggleQuest: (quest: Quest) => void;
  reward: string | null;
}) {
  const today = new Date();
  const shownQuests = doneQuests.slice(0, FINISH_CARD_QUEST_LIMIT);
  const hiddenCount = doneQuests.length - shownQuests.length;
  const rewardField = MILESTONE_DETAIL_FIELDS.find(
    (field) => field.key === "reward",
  );

  return (
    <View style={styles.finishCard}>
      <View style={styles.finishBadge}>
        <CheckIcon color={colors.primaryBright} size={iconSizes.lg} />
      </View>
      <AppText align="center" color={colors.primary} variant="captionStrong">
        {`${doneQuests.length} OF ${doneQuests.length} ${
          doneQuests.length === 1 ? "QUEST" : "QUESTS"
        } DONE`}
      </AppText>
      <AppText accessibilityRole="header" align="center" variant="pill">
        The road to this milestone is walked
      </AppText>
      <AppText align="center" variant="bodySmall">
        Close the milestone to claim your reward and lift the fog from the next
        step.
      </AppText>

      <View style={styles.finishQuests}>
        {shownQuests.map((quest) => (
          <Pressable
            accessibilityLabel={`Mark ${quest.title} as not done`}
            accessibilityRole="checkbox"
            accessibilityState={{ checked: true }}
            key={quest.id}
            onPress={() => onToggleQuest(quest)}
            style={({ pressed: isPressed }) => [
              styles.finishQuestRow,
              isPressed && pressed,
            ]}
          >
            <CheckIcon color={colors.primary} size={iconSizes.sm} />
            <AppText
              numberOfLines={1}
              style={styles.finishQuestTitle}
              variant="bodySmall"
            >
              {quest.title}
            </AppText>
            {quest.completedAt ? (
              <AppText variant="caption">
                {formatDayLabel(toDateKey(new Date(quest.completedAt)), today)}
              </AppText>
            ) : null}
          </Pressable>
        ))}
        {hiddenCount > 0 ? (
          <AppText align="center" variant="caption">
            {`+${hiddenCount} more`}
          </AppText>
        ) : null}
      </View>

      {reward && rewardField ? (
        <View style={styles.finishReward}>
          <MilestoneDetailIcon name={rewardField.icon} size={iconSizes.md} />
          <View style={styles.detailCopy}>
            <AppText color={colors.accentViolet} variant="captionStrong">
              REWARD
            </AppText>
            <AppText variant="labelStrong">{reward}</AppText>
          </View>
        </View>
      ) : null}

      <AppButton
        icon={<CheckIcon color={colors.textOnPrimary} size={iconSizes.md} />}
        iconPosition="before"
        label="Complete milestone"
        onPress={onComplete}
        size="lg"
        style={styles.finishButton}
      />
      <Pressable
        accessibilityRole="button"
        onPress={onAddQuest}
        style={({ pressed: isPressed }) => [
          styles.finishAddQuest,
          isPressed && pressed,
        ]}
      >
        <PlusIcon color={colors.primary} size={iconSizes.sm} />
        <AppText color={colors.primary} variant="labelStrong">
          Not quite? Add a quest
        </AppText>
      </Pressable>
    </View>
  );
}

function ContentTabs({
  activeCount,
  activeTab,
  doneCount,
  onChange,
}: {
  activeCount: number;
  activeTab: ContentTab;
  doneCount: number;
  onChange: (tab: ContentTab) => void;
}) {
  const tabs: readonly { count: number; key: ContentTab; label: string }[] = [
    { count: activeCount, key: "active", label: "ACTIVE" },
    { count: doneCount, key: "done", label: "DONE" },
  ];

  return (
    <View style={styles.tabs}>
      {tabs.map((tab) => {
        const selected = activeTab === tab.key;
        return (
          <Pressable
            accessibilityRole="tab"
            accessibilityState={{ selected }}
            key={tab.key}
            onPress={() => onChange(tab.key)}
            style={({ pressed: isPressed }) => [
              styles.tabButton,
              selected && styles.tabButtonActive,
              isPressed && pressed,
            ]}
          >
            <AppText
              color={selected ? colors.primary : colors.textMuted}
              style={styles.tabLabel}
              variant="captionStrong"
            >
              {tab.label}
            </AppText>
            {/* An empty tab says so with its list; a "0" only adds noise. */}
            {tab.count === 0 ? null : (
              <AppText
                color={selected ? colors.primary : colors.textMuted}
                style={styles.tabCount}
                variant="pill"
              >
                {tab.count}
              </AppText>
            )}
          </Pressable>
        );
      })}
    </View>
  );
}

export default function MilestoneQuestsScreen() {
  const router = useRouter();
  const { phone } = useLayoutSize();
  const { milestoneId: milestoneIdParam, dreamId: dreamIdParam } =
    useLocalSearchParams<{
      milestoneId?: string;
      dreamId?: string;
    }>();

  const [activeTab, setActiveTab] = useState<ContentTab>("active");
  const [menuQuest, setMenuQuest] = useState<Quest | null>(null);
  const [acceptQuest, setAcceptQuest] = useState<Quest | null>(null);
  const [questDeleteTarget, setQuestDeleteTarget] = useState<Quest | null>(
    null,
  );
  const [milestone, setMilestone] = useState<Milestone | null>(null);
  const [quests, setQuests] = useState<Quest[]>([]);
  // Seeded defaults until the stored blocks arrive, so the scheduler never
  // renders an empty time-of-day list.
  const [timeBlocks, setTimeBlocks] = useState<TimeBlockRecord[]>([
    ...DEFAULT_TIME_BLOCKS,
  ]);
  /** The dream's full path — targets for "Move to another milestone". */
  const [dreamMilestones, setDreamMilestones] = useState<Milestone[]>([]);
  const [moveQuest, setMoveQuest] = useState<Quest | null>(null);
  /** The dream's "you are here" milestone, for the header eyebrow. */
  const [activeMilestoneId, setActiveMilestoneId] = useState<number | null>(
    null,
  );
  /** Quest counts across the dream — the next step's teaser reads them. */
  const [questProgress, setQuestProgress] = useState<MilestoneQuestProgress[]>(
    [],
  );
  // Keyed by milestone, so switching milestones starts collapsed again.
  const [expandedDetailsFor, setExpandedDetailsFor] = useState<number | null>(
    null,
  );
  const [prompt, setPrompt] = useState<PromptState>(null);
  const [celebrationVisible, setCelebrationVisible] = useState(false);
  const addingDefaultMemory = useRef(false);

  const loadScreen = useCallback(async () => {
    try {
      // Schedule captions name the shared My Day time blocks.
      setTimeBlocks(await getTimeBlocks());

      let resolved: Milestone | null = null;
      const paramId = Number(milestoneIdParam);
      if (milestoneIdParam && Number.isFinite(paramId) && paramId > 0) {
        resolved = await getMilestoneById(paramId);
      }
      if (!resolved) {
        const [firstDream] = await getDreams();
        if (firstDream) {
          const milestones = await getMilestones(firstDream.id);
          resolved =
            milestones.find((entry) => entry.status === "active") ??
            milestones[0] ??
            null;
        }
      }

      setMilestone(resolved);
      if (!resolved) {
        setQuests([]);
        setDreamMilestones([]);
        setActiveMilestoneId(null);
        setQuestProgress([]);
        return;
      }

      setQuests(await getQuests(resolved.id));
      setDreamMilestones(await getMilestones(resolved.dreamId));
      setActiveMilestoneId(await getActiveMilestoneId(resolved.dreamId));
      setQuestProgress(await getQuestProgressByMilestone(resolved.dreamId));
    } catch (cause) {
      console.error("Failed to load milestone quests", cause);
    }
  }, [milestoneIdParam]);

  useFocusEffect(
    useCallback(() => {
      loadScreen();
    }, [loadScreen]),
  );
  // A sync can delete or rewrite this milestone on another device's behalf;
  // reload so new quests never target a milestone id that is gone.
  useRefreshOnSync(loadScreen);

  // Accepted quests lead the Active tab — a scheduled step is the next thing
  // to do; the rest still wait for a day.
  const activeQuests = quests
    .filter((quest) => !quest.isDone)
    .sort((a, b) => Number(b.isPlanned) - Number(a.isPlanned));
  const doneQuests = quests.filter((quest) => quest.isDone);
  const visibleQuests = activeTab === "active" ? activeQuests : doneQuests;

  const goToJourneyMap = () => {
    const dreamId =
      dreamIdParam ?? (milestone ? String(milestone.dreamId) : "");
    router.navigate({
      pathname: "/journey-map",
      params: dreamId ? { dreamId } : {},
    });
  };

  // The milestone can be closed once every quest is checked off. No quests
  // at all also counts as ready.
  const allQuestsComplete = quests.every((quest) => quest.isDone);
  // Every quest checked off and the milestone still open: the finish card
  // takes over and the rest of the screen steps back.
  const readyToFinish =
    milestone !== null &&
    milestone.status !== "completed" &&
    quests.length > 0 &&
    allQuestsComplete;

  // Reassigns the quest to the picked milestone; both milestones' progress
  // follows from their quest lists, so a reload refreshes everything.
  const handleMoveQuest = async (target: Milestone) => {
    if (!moveQuest) return;
    try {
      await updateQuest(moveQuest.id, { milestoneId: target.id });
      await loadScreen();
    } catch (cause) {
      console.error("Failed to move the quest", cause);
    }
    setMoveQuest(null);
  };

  const handleCompleteMilestone = async () => {
    if (!milestone) return;
    try {
      await completeMilestone(milestone.id);
      setMilestone({ ...milestone, status: "completed" });
      setCelebrationVisible(true);
    } catch (cause) {
      console.error("Failed to complete the milestone", cause);
    }
  };

  // "Add a Memory" jumps to the Memories tab with the add form open for this
  // dream, prefilled with the milestone's name. The unique addMemory value
  // makes each arrival open the form exactly once.
  const handleAddMemory = () => {
    setCelebrationVisible(false);
    router.navigate({
      pathname: "/memories",
      params: {
        addMemory: String(Date.now()),
        goalKey:
          dreamIdParam ?? (milestone ? String(milestone.dreamId) : ""),
        memoryName: milestone?.title ?? "",
      },
    });
  };

  const handleCelebrationClose = async () => {
    if (addingDefaultMemory.current) return;
    if (!milestone) {
      setCelebrationVisible(false);
      goToJourneyMap();
      return;
    }
    addingDefaultMemory.current = true;
    try {
      await addTimelineMoment({
        dreamId: milestone.dreamId,
        iconKey: "milestoneCompleted",
        label: milestone.title,
        occurredOn: toDateKey(new Date()),
      });
      setCelebrationVisible(false);
      goToJourneyMap();
    } catch (cause) {
      console.error("Failed to add the milestone memory", cause);
      Alert.alert("Memory not saved", "Please try closing again.");
    } finally {
      addingDefaultMemory.current = false;
    }
  };

  const handleToggleQuest = async (quest: Quest) => {
    const nextDone = !quest.isDone;
    setQuests((current) =>
      current.map((existing) =>
        existing.id === quest.id
          ? { ...existing, isDone: nextDone }
          : existing,
      ),
    );
    try {
      await setQuestDone(quest.id, nextDone);
    } catch (cause) {
      console.error("Failed to toggle the quest", cause);
      await loadScreen();
    }
  };

  const handlePromptSubmit = async (value: string) => {
    if (!prompt) return;
    try {
      if (prompt.kind === "quest" && milestone) {
        await createQuest(milestone.id, value);
        // A fresh quest lands in Active — show it there rather than leaving
        // the Done tab looking as if nothing happened.
        setActiveTab("active");
      } else if (prompt.kind === "editQuest") {
        await updateQuest(prompt.questId, { title: value });
      }
      await loadScreen();
    } catch (cause) {
      console.error("Failed to save the entry", cause);
    }
    setPrompt(null);
  };

  // Accepting a quest schedules it onto the chosen day (and representative
  // time) so it shows up in the weekly plan.
  const handleAcceptQuest = async (date: string, time: string | null) => {
    if (!acceptQuest) return;
    setAcceptQuest(null);
    try {
      await updateQuest(acceptQuest.id, {
        scheduledDate: date,
        scheduledTime: time,
        isPlanned: true,
      });
      await loadScreen();
    } catch (cause) {
      console.error("Failed to accept the quest", cause);
    }
  };

  const handleMenuCompleteNow = async () => {
    if (!menuQuest) return;
    setMenuQuest(null);
    try {
      await setQuestDone(menuQuest.id, true);
      await loadScreen();
    } catch (cause) {
      console.error("Failed to complete the quest", cause);
    }
  };

  const handleDeleteQuestConfirmed = async () => {
    if (!questDeleteTarget) return;
    setQuestDeleteTarget(null);
    try {
      await deleteQuest(questDeleteTarget.id);
      await loadScreen();
    } catch (cause) {
      console.error("Failed to delete the quest", cause);
    }
  };

  const filledDetails = filledDetailsOf(milestone);
  const hasMoreDetails = filledDetails.length > LEAD_DETAIL_COUNT;
  const detailsExpanded =
    milestone !== null && expandedDetailsFor === milestone.id;
  const shownDetails = detailsExpanded
    ? filledDetails
    : filledDetails.slice(0, LEAD_DETAIL_COUNT);

  const stepLabel = milestone
    ? `Step ${milestone.sequenceNumber + 1} of ${Math.max(
        dreamMilestones.length,
        milestone.sequenceNumber + 1,
      )}`
    : "";
  const stepEyebrow = !milestone
    ? ""
    : milestone.status === "completed"
      ? `Completed · ${stepLabel}`
      : milestone.id === activeMilestoneId
        ? `You are here · ${stepLabel}`
        : stepLabel;

  // The step that follows this one on the path, while it is still ahead.
  const nextMilestone = milestone
    ? (dreamMilestones
        .filter(
          (entry) =>
            entry.sequenceNumber > milestone.sequenceNumber &&
            entry.status !== "completed",
        )
        .sort((a, b) => a.sequenceNumber - b.sequenceNumber)[0] ?? null)
    : null;
  const nextProgress = nextMilestone
    ? questProgress.find((entry) => entry.milestoneId === nextMilestone.id)
    : undefined;
  const nextQuestsLeft = nextProgress
    ? nextProgress.total - nextProgress.completed
    : 0;

  return (
    <ScreenScaffold
      backgroundImage={JOURNEY_MAP_SOURCE}
      overlayGradient={gradients.mapScrim}
      tabClearance
      topInset
    >
      <ScreenHeader
        buttonSize="md"
        leftAction={{
          accessibilityLabel: "Back to the journey map",
          icon: <BackIcon />,
          // Back always returns to the journey map of the milestone's dream,
          // regardless of how the quests screen was reached.
          onPress: goToJourneyMap,
        }}
        rightAction={{
          accessibilityLabel: "Open ideas",
          icon: <BulbIcon color={colors.accentViolet} size={iconSizes.md} />,
          onPress: () =>
            router.push({
              pathname: "/milestone-ideas",
              params: {
                milestoneId: milestone ? String(milestone.id) : "",
              },
            }),
        }}
        style={styles.header}
      />

      {/* Where am I: the step sits straight on the darkened map, so the quest
          panel below stays the only boxed thing on the screen. */}
      <View style={[styles.step, readyToFinish && styles.receded]}>
        {stepEyebrow ? (
          <AppText color={colors.primary} variant="eyebrow">
            {stepEyebrow}
          </AppText>
        ) : null}
        <AppText accessibilityRole="header" variant="cardTitle">
          {milestone?.title ?? "No milestone yet"}
        </AppText>

        {shownDetails.length > 0 ? (
          <View style={styles.details}>
            {shownDetails.map((detail, index) => (
              <MilestoneDetailRow
                detail={detail}
                divided={index > 0}
                key={detail.field.key}
              />
            ))}
          </View>
        ) : null}

        {/* No label on purpose: the chevron on the rule says "there is more". */}
        {hasMoreDetails && milestone ? (
          <Pressable
            accessibilityLabel={
              detailsExpanded
                ? "Show fewer milestone details"
                : "Show all milestone details"
            }
            accessibilityRole="button"
            accessibilityState={{ expanded: detailsExpanded }}
            onPress={() =>
              setExpandedDetailsFor(detailsExpanded ? null : milestone.id)
            }
            style={({ pressed: isPressed }) => [
              styles.detailsToggle,
              isPressed && pressed,
            ]}
          >
            <View style={styles.detailsToggleRule} />
            <View style={styles.detailsTogglePill}>
              <ChevronIcon
                direction={detailsExpanded ? "up" : "down"}
                size={iconSizes.sm}
                strokeWidth={2.4}
              />
            </View>
            <View style={styles.detailsToggleRule} />
          </Pressable>
        ) : null}
      </View>

      {/* What do I do now. */}
      {readyToFinish ? (
        <MilestoneFinishCard
          doneQuests={doneQuests}
          onAddQuest={() => setPrompt({ kind: "quest" })}
          onComplete={handleCompleteMilestone}
          onToggleQuest={handleToggleQuest}
          reward={milestone?.reward?.trim() || null}
        />
      ) : (
        <View style={styles.questPanel}>
          <ContentTabs
            activeCount={activeQuests.length}
            activeTab={activeTab}
            doneCount={doneQuests.length}
            onChange={setActiveTab}
          />

          <Pressable
            accessibilityRole="button"
            onPress={() => setPrompt({ kind: "quest" })}
            style={({ pressed: isPressed }) => [
              styles.newButton,
              isPressed && pressed,
            ]}
          >
            <PlusIcon color={colors.primary} size={iconSizes.sm} />
            <AppText color={colors.primary} variant="labelStrong">
              New quest
            </AppText>
          </Pressable>

          {visibleQuests.map((quest, index) => (
            <QuestRow
              divided={index > 0}
              key={quest.id}
              onAccept={() => setAcceptQuest(quest)}
              onOpenMenu={() => setMenuQuest(quest)}
              onToggleQuest={() => handleToggleQuest(quest)}
              phone={phone}
              quest={quest}
              timeBlocks={timeBlocks}
            />
          ))}

          {visibleQuests.length === 0 ? (
            <AppText align="center" style={styles.emptyText} variant="bodySmall">
              {activeTab === "done"
                ? "Nothing completed yet. Finished quests collect here."
                : quests.length > 0
                  ? "Every quest is done. Add another one, or close the milestone below."
                  : "No quests yet. Add the first one to break this milestone into doable steps."}
            </AppText>
          ) : null}
        </View>
      )}

      {/* About the milestone, not about a tab — shown under either list. */}
      {milestone && !readyToFinish ? (
        milestone.status === "completed" ? (
          <View style={styles.completeRow}>
            <CheckIcon color={colors.primary} size={iconSizes.md} />
            <AppText color={colors.primary} variant="button">
              Milestone completed
            </AppText>
          </View>
        ) : allQuestsComplete ? (
          <AppButton
            icon={<CheckIcon color={colors.textOnPrimary} size={iconSizes.md} />}
            iconPosition="before"
            label="Milestone Complete"
            onPress={handleCompleteMilestone}
            size="lg"
            style={styles.completeButton}
          />
        ) : (
          // Instruction-only copy in the most common state.
          phone ? null : (
            <AppText
              align="center"
              color={colors.textMuted}
              style={styles.completeHint}
              variant="bodySmall"
            >
              To complete this milestone, complete all of its quests.
            </AppText>
          )
        )
      ) : null}

      {/* What comes after. */}
      {nextMilestone ? (
        <View style={[styles.nextStep, readyToFinish && styles.receded]}>
          <View style={styles.nextStepIcon}>
            <FogIcon color={colors.fogWisp} size={iconSizes.sm} />
          </View>
          <View style={styles.nextStepCopy}>
            <AppText color={colors.fogWisp} variant="captionStrong">
              {`${readyToFinish ? "UNLOCKS NEXT" : "NEXT IN THE FOG"} · STEP ${
                nextMilestone.sequenceNumber + 1
              }`}
            </AppText>
            <AppText numberOfLines={2} variant="bodySmall">
              {nextQuestsLeft > 0
                ? `${nextMilestone.title} · ${nextQuestsLeft} ${
                    nextQuestsLeft === 1 ? "quest" : "quests"
                  }`
                : nextMilestone.title}
            </AppText>
          </View>
        </View>
      ) : null}

      <TextPromptModal
        initialValue={
          prompt?.kind === "editQuest" ? prompt.initialValue : ""
        }
        onClose={() => setPrompt(null)}
        onSubmit={handlePromptSubmit}
        placeholder="Quest title..."
        submitLabel={prompt?.kind === "editQuest" ? "Save" : "Add"}
        title={prompt?.kind === "editQuest" ? "Edit quest" : "Add a quest"}
        visible={prompt !== null}
      />

      <QuestActionSheet
        onClose={() => setMenuQuest(null)}
        onCompleteNow={handleMenuCompleteNow}
        onSchedule={() => {
          setAcceptQuest(menuQuest);
          setMenuQuest(null);
        }}
        onDelete={() => {
          setQuestDeleteTarget(menuQuest);
          setMenuQuest(null);
        }}
        onEdit={() => {
          if (menuQuest) {
            setPrompt({
              kind: "editQuest",
              questId: menuQuest.id,
              initialValue: menuQuest.title,
            });
          }
          setMenuQuest(null);
        }}
        onMoveToMilestone={() => {
          setMoveQuest(menuQuest);
          setMenuQuest(null);
        }}
        quest={menuQuest}
      />

      {/* Milestone picker for "Move to another milestone". */}
      <ActionMenuSheet
        eyebrow="Milestones"
        onClose={() => setMoveQuest(null)}
        title={moveQuest ? `Move “${moveQuest.title}” to…` : undefined}
        visible={moveQuest !== null}
        options={dreamMilestones.filter((entry) => entry.id !== milestone?.id).map((entry) => ({
          id: String(entry.id),
          icon: MilestoneIcon,
          label: entry.title,
          onPress: () => { void handleMoveQuest(entry); },
        }))}
      >
        {dreamMilestones.filter((entry) => entry.id !== milestone?.id)
          .length === 0 ? (
          <AppText
            align="center"
            color={colors.textMuted}
            style={styles.movePickerEmpty}
            variant="bodySmall"
          >
            This dream has no other milestones yet.
          </AppText>
        ) : null}
      </ActionMenuSheet>

      {acceptQuest ? (
        <AcceptQuestModal
          key={acceptQuest.id}
          onAccept={handleAcceptQuest}
          onClose={() => setAcceptQuest(null)}
        />
      ) : null}

      <ConfirmDialog
        body={`“${questDeleteTarget?.title}” will be removed.`}
        onCancel={() => setQuestDeleteTarget(null)}
        onConfirm={handleDeleteQuestConfirmed}
        title="Delete this quest?"
        visible={questDeleteTarget !== null}
      />

      <CompletionCelebration
        art={MILESTONE_DOOR_SOURCE}
        onAddMemory={handleAddMemory}
        onClose={handleCelebrationClose}
        subtitle={`You’ve completed ${milestone?.title ?? ""}`}
        title="Milestone Complete!"
        visible={celebrationVisible}
      />
    </ScreenScaffold>
  );
}

const styles = StyleSheet.create({
  acceptedDot: {
    backgroundColor: colors.textMuted,
    borderRadius: radius.round,
    height: 7,
    width: 7,
  },
  acceptedTag: {
    alignItems: "center",
    flexDirection: "row",
    gap: spacing.sm,
  },
  acceptPill: {
    alignItems: "center",
    borderColor: colors.border,
    borderRadius: radius.round,
    borderWidth: 1.5,
    justifyContent: "center",
    minHeight: layout.minTouchTarget,
    paddingHorizontal: spacing.lg,
  },
  acceptPillLabel: {
    fontSize: fontSizes.sm,
    letterSpacing: 1.8,
    lineHeight: lineHeights.sm,
  },
  completeButton: {
    marginTop: spacing.lg,
  },
  completeHint: {
    marginTop: spacing.lg,
  },
  completeRow: {
    alignItems: "center",
    flexDirection: "row",
    gap: spacing.sm,
    justifyContent: "center",
    marginTop: spacing.lg,
    minHeight: controls.button.section.height,
  },
  detailCopy: {
    flex: 1,
    gap: spacing.xs,
    minWidth: 0,
  },
  detailIcon: {
    alignItems: "center",
    justifyContent: "center",
    width: iconSizes.lg,
  },
  detailRow: {
    alignItems: "center",
    flexDirection: "row",
    gap: spacing.md,
    paddingVertical: spacing.md - spacing.xs,
  },
  details: {
    borderTopColor: withOpacity(colors.fogWisp, 0.14),
    borderTopWidth: 1,
    marginTop: spacing.md,
  },
  detailsToggle: {
    alignItems: "center",
    flexDirection: "row",
    gap: spacing.md - spacing.xs,
    minHeight: layout.minTouchTarget,
  },
  detailsTogglePill: {
    alignItems: "center",
    backgroundColor: withOpacity(colors.background, 0.7),
    borderColor: colors.border,
    borderRadius: radius.round,
    borderWidth: 1,
    height: spacing.xl,
    justifyContent: "center",
    width: layout.minTouchTarget,
  },
  detailsToggleRule: {
    backgroundColor: withOpacity(colors.fogWisp, 0.14),
    flex: 1,
    height: 1,
  },
  emptyText: {
    paddingVertical: spacing.lg,
  },
  finishAddQuest: {
    alignItems: "center",
    flexDirection: "row",
    gap: spacing.sm,
    justifyContent: "center",
    minHeight: layout.minTouchTarget,
    paddingHorizontal: spacing.md,
  },
  finishBadge: {
    ...shadows.goldGlow,
    alignItems: "center",
    backgroundColor: withOpacity(colors.primary, 0.08),
    borderColor: colors.primary,
    borderRadius: radius.round,
    borderWidth: 2,
    height: FINISH_BADGE_SIZE,
    justifyContent: "center",
    marginBottom: spacing.xs,
    width: FINISH_BADGE_SIZE,
  },
  finishButton: {
    alignSelf: "stretch",
    marginTop: spacing.xs,
  },
  /** The screen's one lit surface while the milestone waits to be closed. */
  finishCard: {
    ...shadowStyle({
      color: colors.primary,
      elevation: 10,
      opacity: 0.22,
      radius: 32,
    }),
    alignItems: "center",
    backgroundColor: colors.surfaceCard,
    borderColor: colors.borderStrong,
    borderRadius: radius.card,
    borderWidth: 1,
    gap: spacing.md - spacing.xs,
    marginTop: spacing.sm,
    paddingBottom: spacing.sm,
    paddingHorizontal: spacing.md + spacing.xs,
    paddingTop: spacing.lg,
  },
  finishQuestRow: {
    alignItems: "center",
    backgroundColor: withOpacity(colors.textPrimary, 0.04),
    borderColor: colors.borderSoft,
    borderRadius: radius.sm + spacing.xs,
    borderWidth: 1,
    flexDirection: "row",
    gap: spacing.sm + spacing.xs,
    minHeight: layout.minTouchTarget,
    paddingHorizontal: spacing.md - spacing.xs,
  },
  finishQuestTitle: {
    flex: 1,
    minWidth: 0,
    textDecorationLine: "line-through",
  },
  finishQuests: {
    alignSelf: "stretch",
    gap: spacing.sm,
  },
  finishReward: {
    alignItems: "center",
    alignSelf: "stretch",
    borderColor: withOpacity(colors.accentViolet, 0.5),
    borderRadius: radius.sm + spacing.xs,
    borderStyle: "dashed",
    borderWidth: 1,
    flexDirection: "row",
    gap: spacing.md - spacing.xs,
    paddingHorizontal: spacing.md - spacing.xs,
    paddingVertical: spacing.sm + spacing.xs / 2,
  },
  header: {
    marginBottom: spacing.sm,
    paddingHorizontal: 0,
  },
  movePickerEmpty: {
    paddingVertical: spacing.md,
  },
  newButton: {
    alignItems: "center",
    borderColor: colors.border,
    borderRadius: radius.md,
    borderStyle: "dashed",
    borderWidth: 1,
    flexDirection: "row",
    gap: spacing.sm,
    justifyContent: "center",
    marginBottom: spacing.xs,
    marginTop: spacing.md,
    minHeight: layout.minTouchTarget,
  },
  nextStep: {
    alignItems: "center",
    backgroundColor: withOpacity(colors.background, 0.72),
    borderColor: withOpacity(colors.fogWisp, 0.28),
    borderRadius: radius.card,
    borderStyle: "dashed",
    borderWidth: 1,
    flexDirection: "row",
    gap: spacing.md - spacing.xs,
    marginTop: spacing.lg,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.md - spacing.xs,
  },
  nextStepCopy: {
    flex: 1,
    gap: spacing.xs / 2,
    minWidth: 0,
  },
  nextStepIcon: {
    alignItems: "center",
    backgroundColor: withOpacity(colors.fogWisp, 0.12),
    borderColor: withOpacity(colors.fogWisp, 0.25),
    borderRadius: radius.round,
    borderWidth: 1,
    height: spacing.xl + spacing.xs,
    justifyContent: "center",
    width: spacing.xl + spacing.xs,
  },
  questCopy: {
    flex: 1,
    minWidth: 0,
  },
  questItem: {
    paddingVertical: spacing.md - spacing.xs,
  },
  /** The one boxed surface on the screen — the eye lands on the quests. */
  questPanel: {
    backgroundColor: withOpacity(colors.background, 0.88),
    borderColor: colors.border,
    borderRadius: radius.lg,
    borderWidth: 1,
    marginTop: spacing.sm,
    paddingBottom: spacing.sm,
    paddingHorizontal: spacing.md,
  },
  questRow: {
    alignItems: "center",
    flexDirection: "row",
    gap: spacing.md,
  },
  questRowBody: {
    alignItems: "center",
    flex: 1,
    flexDirection: "row",
    gap: spacing.md,
    minWidth: 0,
  },
  questScheduleRow: {
    alignItems: "center",
    flexDirection: "row",
    gap: spacing.sm,
    marginTop: spacing.xs,
  },
  /** Context that steps back while the finish card holds the stage. */
  receded: {
    opacity: RECEDED_OPACITY,
  },
  rowDivider: {
    borderTopColor: withOpacity(colors.fogWisp, 0.1),
    borderTopWidth: 1,
  },
  step: {
    gap: spacing.xs,
  },
  tabButton: {
    alignItems: "center",
    borderBottomColor: colors.transparent,
    borderBottomWidth: 2,
    flex: 1,
    flexDirection: "row",
    gap: spacing.sm,
    justifyContent: "center",
    minHeight: controls.button.section.height,
  },
  tabButtonActive: {
    borderBottomColor: colors.primary,
  },
  tabCount: {
    fontSize: fontSizes.md,
    lineHeight: lineHeights.md,
  },
  tabLabel: {
    fontSize: fontSizes.sm,
    letterSpacing: 2,
    lineHeight: lineHeights.sm,
  },
  tabs: {
    borderBottomColor: withOpacity(colors.fogWisp, 0.14),
    borderBottomWidth: 1,
    flexDirection: "row",
  },
});
