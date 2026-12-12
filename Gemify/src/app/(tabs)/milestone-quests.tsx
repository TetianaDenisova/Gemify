import { useFocusEffect, useLocalSearchParams, useRouter } from "expo-router";
import { useCallback, useRef, useState } from "react";
import {
  Alert,
  Pressable,
  StyleSheet,
  View,
} from "react-native";
import type { ReactNode } from "react";
import Animated, {
  Easing,
  FadeInDown,
  FadeOut,
  LinearTransition,
  useAnimatedStyle,
  withTiming,
} from "react-native-reanimated";

import { CompletionCelebration } from "@/components/CompletionCelebration";
import { MilestoneChoiceTile } from "@/components/MilestoneChoiceTile";
import { QuestRoad, RoadSpacer, RoadStop } from "@/components/QuestRoad";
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
import { QuestListMeta } from "@/components/QuestListRow";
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
  getQuests,
  getTimeBlocks,
  setQuestDone,
  updateQuest,
  type Milestone,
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
  ChevronIcon,
  GemIcon,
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
  iconSizes,
  layout,
  lineHeights,
  pressed,
  radius,
  shadowStyle,
  shadows,
  spacing,
  withOpacity,
} from "@/theme/theme";
import { formatDayLabel, toDateKey } from "@/utils/dates";

/** A golden path winding up through dark mountains — the quests' road. */
const QUEST_PATH_SOURCE = require("../../../assets/quests/quest-path-bg.png");
const MILESTONE_DOOR_SOURCE = require("../../../assets/milestones/milestone-door.png");

type PromptState =
  | { kind: "quest" }
  | { kind: "editQuest"; questId: number; initialValue: string }
  | null;

/** The list splits by state, not by kind: still open vs. finished. */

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
/** Unfolding the details: reveal length, and the delay between done rows. */
const DETAILS_ANIMATION_MS = 260;
const DETAIL_STAGGER_MS = 60;
/** Content under the details glides to its new place as they open/close. */
const detailsLayout = LinearTransition.duration(DETAILS_ANIMATION_MS);

type FilledDetail = { field: MilestoneDetailField; value: string };

/**
 * Opens like a drawer: its height grows from nothing to the content's while
 * the content stays put and is uncovered from the top down — nothing drops in
 * from above. `animate` is off until the user toggles it, so the page loads
 * without motion.
 */
function DetailsReveal({
  animate,
  children,
  expanded,
}: {
  animate: boolean;
  children: ReactNode;
  expanded: boolean;
}) {
  const [contentHeight, setContentHeight] = useState(0);
  const revealStyle = useAnimatedStyle(() => {
    const height = expanded ? contentHeight : 0;
    const opacity = expanded ? 1 : 0;
    const timing = {
      duration: DETAILS_ANIMATION_MS,
      easing: Easing.out(Easing.cubic),
    };
    return animate
      ? { height: withTiming(height, timing), opacity: withTiming(opacity, timing) }
      : { height, opacity };
  });

  return (
    <Animated.View
      pointerEvents={expanded ? "auto" : "none"}
      style={[styles.reveal, revealStyle]}
    >
      <View
        onLayout={(event) => setContentHeight(event.nativeEvent.layout.height)}
        style={styles.revealContent}
      >
        {children}
      </View>
    </Animated.View>
  );
}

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
        <AppText style={styles.detailValue} variant="pill">
          {detail.value}
        </AppText>
      </View>
    </View>
  );
}

/**
 * One quest as a stop on the milestone's road. A fresh quest is a small gold
 * bead with an ACCEPT pill (opens the accept modal);
 * an accepted one turns gold,
 * captions its schedule ("Today · After work") and its node becomes an empty
 * ring that checks it off; a
 * done one is checked off (undo lives in its action sheet). Tapping the stop
 * body opens the action sheet.
 */
function QuestStop({
  onAccept,
  onComplete,
  onOpenMenu,
  quest,
  timeBlocks,
}: {
  onAccept: () => void;
  /** Checks a scheduled quest off from its stop. */
  onComplete: () => void;
  onOpenMenu: () => void;
  quest: Quest;
  timeBlocks: readonly TimeBlockRecord[];
}) {
  const isAccepted = quest.isPlanned && !quest.isDone;
  const accessibilityLabel = `Options for the quest ${quest.title}`;

  if (quest.isDone) {
    return (
      <RoadStop
        accessibilityLabel={accessibilityLabel}
        icon={<CheckIcon color={colors.textSecondary} size={DONE_CHECK_SIZE} />}
        onPress={onOpenMenu}
        small
        title={quest.title}
        variant="done"
      />
    );
  }

  return (
    <RoadStop
      accessibilityLabel={accessibilityLabel}
      caption={
        isAccepted ? (
          <QuestListMeta
            icon={<CalendarIcon color={colors.primary} size={iconSizes.sm} />}
            label={scheduleLabel(quest, timeBlocks)}
          />
        ) : undefined
      }
      // Scheduled: the next move is doing it, so its node is an empty ring
      // that checks the quest off — one circle, on the road itself.
      // Unplanned: a plain bead — the ACCEPT pill carries the stop.
      icon={null}
      nodeAction={
        isAccepted
          ? { accessibilityLabel: `Mark ${quest.title} as done`, onPress: onComplete }
          : undefined
      }
      onPress={onOpenMenu}
      title={quest.title}
      trailing={
        isAccepted ? undefined : (
          <Pressable
            accessibilityLabel={`Accept the quest ${quest.title}`}
            accessibilityRole="button"
            hitSlop={(layout.minTouchTarget - ROAD_ACTION_SIZE) / 2}
            onPress={onAccept}
            style={({ pressed: isPressed }) => [
              styles.acceptPill,
              isPressed && pressed,
            ]}
          >
            <AppText
              color={colors.primaryBright}
              style={styles.acceptPillLabel}
              variant="captionStrong"
            >
              ACCEPT
            </AppText>
          </Pressable>
        )
      }
      variant={isAccepted ? "accepted" : "open"}
    />
  );
}

/** Check inside a done quest's half-size node. */
const DONE_CHECK_SIZE = 12;
/** Height of the ACCEPT pill; its hitSlop keeps the 44pt target. */
const ROAD_ACTION_SIZE = 40;

/** Done quests listed on the finish card before the rest fold into "+N more". */
const FINISH_CARD_QUEST_LIMIT = 3;
/** The glowing check ring that crowns the finish card. */
const FINISH_BADGE_SIZE = 72;
/** How far the step header and the next-step teaser fade behind the finish card. */

/**
 * Replaces the quest road once every quest is checked off: the win, what was
 * done, the reward, and the one action left — closing the milestone. Adding
 * another quest stays possible but quiet.
 */
function MilestoneFinishCard({
  doneQuests,
  milestoneTitle,
  onAddQuest,
  onComplete,
  onToggleQuest,
  reward,
}: {
  doneQuests: readonly Quest[];
  milestoneTitle: string;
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
      <AppText accessibilityRole="header" align="center" variant="cardTitle">
        {milestoneTitle}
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

export default function MilestoneQuestsScreen() {
  const router = useRouter();
  const { phone } = useLayoutSize();
  const { milestoneId: milestoneIdParam, dreamId: dreamIdParam } =
    useLocalSearchParams<{
      milestoneId?: string;
      dreamId?: string;
    }>();

  /** Done quests fold into one stop at the start of the road until opened. */
  const [doneExpanded, setDoneExpanded] = useState(false);
  // Layout animations run only after the user unfolds something on this
  // milestone; while the page loads, content just appears in place instead of
  // the road gliding down as the details arrive.
  const [animateLayoutFor, setAnimateLayoutFor] = useState<number | null>(null);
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

      if (!resolved) {
        setMilestone(null);
        setQuests([]);
        setDreamMilestones([]);
        setActiveMilestoneId(null);
        return;
      }

      // Milestone and its quests land together, so a fresh milestone never
      // flashes the "no quests yet" choice while its list is still loading.
      const milestoneQuests = await getQuests(resolved.id);
      setMilestone(resolved);
      setQuests(milestoneQuests);
      setDreamMilestones(await getMilestones(resolved.dreamId));
      setActiveMilestoneId(await getActiveMilestoneId(resolved.dreamId));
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

  // Accepted quests lead the open part of the road — a scheduled step is the
  // next thing to do; the rest still wait for a day.
  const activeQuests = quests
    .filter((quest) => !quest.isDone)
    .sort((a, b) => Number(b.isPlanned) - Number(a.isPlanned));
  const doneQuests = quests.filter((quest) => quest.isDone);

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
  // A fresh, open milestone with nothing planned shows the two-way choice
  // in place of an empty quest road.
  const noQuestsYet =
    milestone !== null &&
    milestone.status !== "completed" &&
    quests.length === 0;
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
  const hasMoreDetails = filledDetails.length > 0;
  const detailsExpanded =
    milestone !== null && expandedDetailsFor === milestone.id;
  const animateLayout =
    milestone !== null && animateLayoutFor === milestone.id;
  const layoutTransition = animateLayout ? detailsLayout : undefined;
  const doneChevronStyle = useAnimatedStyle(() => ({
    transform: [
      {
        rotate: withTiming(doneExpanded ? "180deg" : "0deg", {
          duration: DETAILS_ANIMATION_MS,
        }),
      },
    ],
  }));
  // The toggle's chevron turns over rather than swapping direction.
  const chevronStyle = useAnimatedStyle(() => ({
    transform: [
      {
        rotate: withTiming(detailsExpanded ? "180deg" : "0deg", {
          duration: DETAILS_ANIMATION_MS,
        }),
      },
    ],
  }));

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

  return (
    <ScreenScaffold
      backgroundImage={QUEST_PATH_SOURCE}
      contentStyle={styles.growPage}
      // The art is already dark; a light veil keeps the text readable.
      overlayOpacity={0.5}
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

      {/* Where am I (hidden once the finish state takes the page): the step
          sits straight on the darkened map, unboxed. */}
      {readyToFinish ? null : (
        <View style={styles.step}>
          {stepEyebrow ? (
            <AppText color={colors.primary} variant="eyebrow">
              {stepEyebrow}
            </AppText>
          ) : null}
          <AppText accessibilityRole="header" variant="cardTitle">
            {milestone?.title ?? "No milestone yet"}
          </AppText>

          {/* The details slide open like a drawer; the toggle and the road
              below move down with its edge. */}
          {hasMoreDetails ? (
            <DetailsReveal animate={animateLayout} expanded={detailsExpanded}>
              <View style={styles.details}>
                {filledDetails.map((detail, index) => (
                  <MilestoneDetailRow
                    detail={detail}
                    divided={index > 0}
                    key={detail.field.key}
                  />
                ))}
              </View>
            </DetailsReveal>
          ) : null}

          {/* No label on purpose: the chevron on the rule says "there is more". */}
          {hasMoreDetails && milestone ? (
            <Animated.View layout={layoutTransition}>
              <Pressable
                accessibilityLabel={
                  detailsExpanded
                    ? "Show fewer milestone details"
                    : "Show all milestone details"
                }
                accessibilityRole="button"
                accessibilityState={{ expanded: detailsExpanded }}
                onPress={() => {
                  setAnimateLayoutFor(milestone.id);
                  setExpandedDetailsFor(detailsExpanded ? null : milestone.id);
                }}
                style={({ pressed: isPressed }) => [
                  styles.detailsToggle,
                  isPressed && pressed,
                ]}
              >
                <View style={styles.detailsToggleRule} />
                <View style={styles.detailsTogglePill}>
                  <Animated.View style={chevronStyle}>
                    <ChevronIcon size={iconSizes.sm} strokeWidth={2.4} />
                  </Animated.View>
                </View>
                <View style={styles.detailsToggleRule} />
              </Pressable>
            </Animated.View>
          ) : null}
        </View>
      )}

      <Animated.View layout={layoutTransition} style={styles.pageRest}>
        {/* What do I do now. */}
        {readyToFinish ? (
          <MilestoneFinishCard
            doneQuests={doneQuests}
            milestoneTitle={milestone?.title ?? ""}
            onAddQuest={() => setPrompt({ kind: "quest" })}
            onComplete={handleCompleteMilestone}
            onToggleQuest={handleToggleQuest}
            reward={milestone?.reward?.trim() || null}
          />
        ) : noQuestsYet ? (
          // No quests at all: two ways on — plan the milestone out, or close it
          // if it is already reached.
          <View style={styles.startChoices}>
            <AppText color={colors.textMuted} variant="eyebrow">
              HOW DO YOU WANT TO MOVE ON?
            </AppText>
            <MilestoneChoiceTile
              icon={<PlusIcon color={colors.primary} size={iconSizes.md} />}
              onPress={() => setPrompt({ kind: "quest" })}
              subtitle="Add the first small step"
              title="Break it into quests"
              variant="dashed"
            />
            <MilestoneChoiceTile
              icon={<CheckIcon color={colors.textOnPrimary} size={iconSizes.md} />}
              onPress={handleCompleteMilestone}
              subtitle="Already there? Mark it done"
              title="Complete milestone"
              variant="primary"
            />
          </View>
        ) : (
          <QuestRoad>
            {doneQuests.length > 0 ? (
              <RoadStop
                accessibilityLabel={
                  doneExpanded ? "Hide the done quests" : "Show the done quests"
                }
                icon={<CheckIcon color={colors.textSecondary} size={iconSizes.sm} />}
                onPress={() => {
                  if (milestone) setAnimateLayoutFor(milestone.id);
                  setDoneExpanded((current) => !current);
                }}
                title={`${doneQuests.length} ${
                  doneQuests.length === 1 ? "quest" : "quests"
                } done`}
                strikeTitle={false}
                trailing={
                  <Animated.View style={doneChevronStyle}>
                    <ChevronIcon color={colors.textMuted} size={iconSizes.sm} />
                  </Animated.View>
                }
                variant="done"
              />
            ) : null}
            {/* Done quests unfold one after another; the stops below glide
                down to make room. */}
            {doneExpanded
              ? doneQuests.map((quest, index) => (
                  <Animated.View
                    entering={FadeInDown.delay(index * DETAIL_STAGGER_MS).duration(
                      DETAILS_ANIMATION_MS,
                    )}
                    exiting={FadeOut.duration(DETAILS_ANIMATION_MS / 2)}
                    key={quest.id}
                    layout={layoutTransition}
                  >
                    <QuestStop
                      onAccept={() => setAcceptQuest(quest)}
                      onComplete={() => handleToggleQuest(quest)}
                      onOpenMenu={() => setMenuQuest(quest)}
                      quest={quest}
                      timeBlocks={timeBlocks}
                    />
                  </Animated.View>
                ))
              : null}

            {activeQuests.map((quest) => (
              <Animated.View key={quest.id} layout={layoutTransition}>
                <QuestStop
                  onAccept={() => setAcceptQuest(quest)}
                  onComplete={() => handleToggleQuest(quest)}
                  onOpenMenu={() => setMenuQuest(quest)}
                  quest={quest}
                  timeBlocks={timeBlocks}
                />
              </Animated.View>
            ))}

            <Animated.View layout={layoutTransition}>
              <RoadStop
                accessibilityLabel="Add a quest"
                icon={<PlusIcon color={colors.primary} size={iconSizes.sm} />}
                onPress={() => setPrompt({ kind: "quest" })}
                title="Add a quest"
                variant="add"
              />
            </Animated.View>

            {/* The milestone closes the road. The spacer takes any leftover
                height, so the milestone rests at the bottom of the screen
                when there is room and is simply pushed further down (into
                the scroll) when the list is long. */}
            <RoadSpacer />
            <Animated.View layout={layoutTransition}>
              <RoadStop
                icon={
                  <GemIcon
                    fill={
                      milestone?.status === "completed"
                        ? withOpacity(colors.primary, 0.35)
                        : colors.backgroundSoft
                    }
                  />
                }
                last
                title={
                  <>
                    <AppText
                      color={colors.textMuted}
                      style={styles.milestoneEyebrow}
                      variant="captionStrong"
                    >
                      {milestone?.status === "completed"
                        ? "MILESTONE REACHED"
                        : "NEXT MILESTONE"}
                    </AppText>
                    <AppText
                      color={
                        milestone?.status === "completed"
                          ? colors.primaryBright
                          : colors.textPrimary
                      }
                      numberOfLines={2}
                      variant="pill"
                    >
                      {milestone?.title ?? ""}
                    </AppText>
                  </>
                }
                variant={
                  milestone?.status === "completed" ? "goalReached" : "goal"
                }
              />
            </Animated.View>
          </QuestRoad>
        )}

        {/* About the milestone, not about a quest — shown under the road. */}
        {milestone && !readyToFinish && !noQuestsYet ? (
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
      </Animated.View>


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
        onMarkNotDone={() => {
          if (menuQuest) handleToggleQuest(menuQuest);
          setMenuQuest(null);
        }}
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
  /** "NEXT MILESTONE" over the milestone's name at the end of the road. */
  milestoneEyebrow: {
    fontSize: fontSizes.xxs,
    lineHeight: lineHeights.xxs,
  },
  /** Compact on the road; hitSlop on the pressable keeps the 44pt target. */
  acceptPill: {
    alignItems: "center",
    ...shadowStyle({
      color: colors.primary,
      elevation: 4,
      opacity: 0.35,
      radius: 8,
    }),
    backgroundColor: withOpacity(colors.primary, 0.28),
    borderColor: colors.primary,
    borderRadius: radius.round,
    borderWidth: 1,
    justifyContent: "center",
    minHeight: ROAD_ACTION_SIZE,
    paddingHorizontal: spacing.md,
  },
  acceptPillLabel: {
    fontSize: fontSizes.xs,
    letterSpacing: 2.4,
    lineHeight: lineHeights.xs,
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
  detailValue: {
    fontSize: fontSizes.md,
    lineHeight: lineHeights.md,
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
  reveal: {
    overflow: "hidden",
  },
  /** Laid out at its natural height whatever the reveal's current height. */
  revealContent: {
    left: 0,
    position: "absolute",
    right: 0,
    top: 0,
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
  /**
   * Once every quest is done the finish state is the whole page: no box,
   * centred in the space under the header.
   */
  finishCard: {
    alignItems: "center",
    flexGrow: 1,
    gap: spacing.md - spacing.xs,
    justifyContent: "center",
    paddingBottom: spacing.lg,
  },
  /** Lets the content fill the screen: the finish page centres in it and
   *  the road stretches so the milestone sits at the bottom. */
  growPage: {
    flexGrow: 1,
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
  rowDivider: {
    borderTopColor: withOpacity(colors.fogWisp, 0.1),
    borderTopWidth: 1,
  },
  /** Wraps everything under the step so it can glide; grows for the finish page. */
  pageRest: {
    flexGrow: 1,
  },
  startChoices: {
    gap: spacing.md - spacing.xs,
    marginTop: spacing.md,
  },
  step: {
    gap: spacing.xs,
  },
});
