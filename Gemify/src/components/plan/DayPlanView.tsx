import { useFocusEffect, useRouter } from "expo-router";
import { useCallback, useMemo, useState } from "react";
import { StyleSheet, View } from "react-native";

import { DatePickerModal, isSameDay } from "@/components/DatePickerModal";
import {
  AcceptQuestModal,
  QuestActionSheet,
  suggestRescheduleDate,
  TextPromptModal,
} from "@/components/QuestActions";
import { QuestPickerSheet } from "@/components/QuestPickerSheet";
import { DayPath, type DayPathBlock } from "@/components/plan/DayPath";
import { PlanSettingsButton, type PlanMode } from "@/components/plan/PlanSettingsButton";
import {
  deleteQuest,
  getDreams,
  getHabitDetails,
  getSchedulableQuests,
  setHabitCompletion,
  setHabitDetailCheck,
  setQuestDone,
  updateQuest,
  type QuestWithBreadcrumb,
} from "@/db";
import { useDayHabits } from "@/hooks/useDayHabits";
import { OverdueQuestsModal } from "@/components/OverdueQuestsModal";
import { currentBlockKey, useDayQuestBlocks } from "@/hooks/useDayQuestBlocks";
import { useOverduePrompt } from "@/hooks/useOverduePrompt";
import {
  ActionMenuSheet,
  AppButton,
  AppModal,
  ConfirmDialog,
  AppText,
  CalendarIcon,
  Card,
  IconButton,
  PencilIcon,
  ProgressBar,
  SparkIcon,
  ScreenScaffold,
} from "@/shared/components";
import { colors } from "@/theme/colors";
import { iconSizes, spacing } from "@/theme/theme";
import { addDays, toDateKey, todayKey } from "@/utils/dates";

/** Width of the day-progress meter beside the title. */
const PROGRESS_WIDTH = 132;

/** The quest a day-plan row points at, for the action sheet and its modals. */
type DayQuestRef = { done: boolean; questId: number; title: string };

/**
 * The habit a day-plan row points at. `easyVersion` is its "easy version for
 * a bad day" text, null when the user left that field empty.
 */
type DayHabitRef = {
  done: boolean;
  easyVersion: string | null;
  habitId: number;
  title: string;
};

type DayPlanViewProps = {
  date: string;
  onSelectDate: (date: string) => void;
  onSelectMode: (mode: PlanMode) => void;
};

export function DayPlanView({ date, onSelectDate, onSelectMode }: DayPlanViewProps) {
  const router = useRouter();

  // The block the user opened (null = all collapsed), remembered per day —
  // until they choose, the day opens on its default block.
  const [openChoice, setOpenChoice] = useState<{
    date: string;
    key: string | null;
  } | null>(null);
  const [pickerBlockKey, setPickerBlockKey] = useState<string | null>(null);
  const selectedDate = useMemo(() => new Date(`${date}T12:00:00`), [date]);
  const [calendarOpen, setCalendarOpen] = useState(false);
  const [questPickerOpen, setQuestPickerOpen] = useState(false);
  const [pickerQuests, setPickerQuests] = useState<QuestWithBreadcrumb[]>([]);
  const [menuQuest, setMenuQuest] = useState<DayQuestRef | null>(null);
  const [scheduleQuest, setScheduleQuest] = useState<DayQuestRef | null>(null);
  const [editQuest, setEditQuest] = useState<DayQuestRef | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<DayQuestRef | null>(null);
  const [menuHabit, setMenuHabit] = useState<DayHabitRef | null>(null);
  const [badDayHabit, setBadDayHabit] = useState<DayHabitRef | null>(null);
  const [dreamTitles, setDreamTitles] = useState<Map<number, string>>(
    () => new Map(),
  );

  const dateKey = toDateKey(selectedDate);
  const { blocks, loading, refresh, toggleQuest } = useDayQuestBlocks(dateKey);
  const {
    habits: dayHabits,
    refresh: refreshHabits,
    setDone: setHabitDone,
  } = useDayHabits(dateKey);

  const loadDreamTitles = useCallback(async () => {
    try {
      const dreams = await getDreams();
      setDreamTitles(new Map(dreams.map((dream) => [dream.id, dream.title])));
    } catch (cause) {
      console.error("Failed to load dream names", cause);
      setDreamTitles(new Map());
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      void loadDreamTitles();
    }, [loadDreamTitles]),
  );

  // Yesterday's unfinished quests, asked about once a day.
  const overdue = useOverduePrompt(refresh);

  const today = new Date();
  const isToday = isSameDay(selectedDate, today);
  const weekday = selectedDate.toLocaleDateString("en-US", { weekday: "long" });
  const monthDay = selectedDate.toLocaleDateString("en-US", {
    day: "numeric",
    month: "short",
  });
  const headerEyebrow = isToday ? `${weekday} · ${monthDay}` : weekday;
  const headerTitle = isToday ? "Today" : monthDay;
  // Quests on past days are rolled over on the next load, so adding to a day
  // that has passed would silently vanish — don't offer it.
  const isPastDay = dateKey < todayKey();

  // Only today has a "now"; on it the trail is walked up to the current block.
  const nowKey = isToday ? currentBlockKey(blocks, today) : null;
  const nowTime = blocks.find((block) => block.key === nowKey)?.time;
  // "Anytime" habits (no block, or one that no longer exists) live in the
  // flexible block.
  const flexibleKey =
    blocks.find((block) => block.time === "Flexible")?.key ?? blocks[0]?.key;
  const habitBlockKey = (view: (typeof dayHabits)[number]) =>
    blocks.some((block) => block.key === view.blockKey)
      ? view.blockKey
      : flexibleKey;

  const pathBlocks: DayPathBlock[] = blocks.map((block) => {
    const timed = block.time !== "Flexible";
    return {
      icon: block.icon,
      key: block.key,
      label: block.label,
      passed:
        isPastDay ||
        (timed &&
          nowTime !== undefined &&
          nowTime !== "Flexible" &&
          block.time < nowTime),
      time: timed ? block.time : null,
      items: [
        ...block.actions.map((action) => ({
          done: action.done,
          gainPercent: action.progressPercent,
          key: `quest-${action.questId}`,
          kind: "quest" as const,
          onPress: () =>
            setMenuQuest({
              done: action.done,
              questId: action.questId,
              title: action.title,
            }),
          onToggle: () => {
            void toggleQuest(action.questId, !action.done);
          },
          subtitle: action.dreamTitle || action.subtitle,
          title: action.title,
        })),
        ...dayHabits
          .filter((view) => habitBlockKey(view) === block.key)
          .map((view) => ({
            done: view.done,
            key: `habit-${view.habit.id}`,
            kind: "habit" as const,
            onPress: () => {
              void openHabitMenu(view);
            },
            onToggle: () => {
              void setHabitDone(view.habit.id, !view.done);
            },
            streakDays: view.streakDays,
            subtitle:
              view.habit.cue ||
              dreamTitles.get(view.habit.dreamId) ||
              "Daily habit",
            title: view.habit.title,
          })),
      ],
    };
  });

  // Today opens on the current block; any other day on its first block with
  // something left to do.
  const defaultOpenKey =
    nowKey ??
    pathBlocks.find((block) => block.items.some((item) => !item.done))?.key ??
    pathBlocks.find((block) => block.items.length > 0)?.key ??
    pathBlocks[0]?.key ??
    null;
  const openKey =
    openChoice?.date === dateKey ? openChoice.key : defaultOpenKey;
  const pickerBlock = blocks.find((block) => block.key === pickerBlockKey);

  // The header scores the whole day: every block's quests plus every habit
  // due today.
  const dayItems = pathBlocks.flatMap((block) => block.items);
  const dayTotal = dayItems.length;
  const dayDone = dayItems.filter((item) => item.done).length;
  const dayComplete = dayTotal > 0 && dayDone === dayTotal;
  const progressLabel = dayComplete
    ? "Day complete"
    : dayTotal === 0
      ? "No steps yet"
      : `${dayDone} of ${dayTotal} steps`;

  // Opens the picker for one block, and that block with it, so the quests
  // added show up where the user is looking.
  const openQuestPicker = async (blockKey: string) => {
    try {
      setPickerQuests(await getSchedulableQuests());
    } catch (cause) {
      console.error("Failed to load quests", cause);
      setPickerQuests([]);
    }
    setPickerBlockKey(blockKey);
    setOpenChoice({ date: dateKey, key: blockKey });
    setQuestPickerOpen(true);
  };

  // "Add" schedules the quest into the picked block on the selected day; the
  // row leaves the picker so several quests can be added in a row.
  const handleAddQuestToBlock = async (quest: QuestWithBreadcrumb) => {
    if (!pickerBlock) return;
    try {
      await updateQuest(quest.id, {
        scheduledDate: dateKey,
        scheduledTime:
          pickerBlock.time === "Flexible" ? null : pickerBlock.time,
        isPlanned: true,
      });
      setPickerQuests((current) =>
        current.filter((entry) => entry.id !== quest.id),
      );
      await refresh();
    } catch (cause) {
      console.error("Failed to add the quest", cause);
    }
  };

  // The menu offers "Do version for bad day" only when that field is filled,
  // so its text is read before the sheet opens.
  const openHabitMenu = async (view: (typeof dayHabits)[number]) => {
    let easyVersion: string | null = null;
    try {
      const details = await getHabitDetails(view.habit.id);
      easyVersion =
        details.find((entry) => entry.section === "easy_version")?.content.trim() ||
        null;
    } catch (cause) {
      console.error("Failed to load the habit details", cause);
    }
    setMenuHabit({
      done: view.done,
      easyVersion,
      habitId: view.habit.id,
      title: view.habit.title,
    });
  };

  // Same rule as the Habits tab: ticking the bad-day version marks the day
  // "partial" (keeps the streak) unless the habit is already fully done.
  const handleBadDayDone = async () => {
    if (!badDayHabit) return;
    const target = badDayHabit;
    setBadDayHabit(null);
    try {
      await setHabitDetailCheck(target.habitId, "easy_version", dateKey, true);
      if (!target.done) {
        await setHabitCompletion(target.habitId, dateKey, "partial");
      }
      await refreshHabits();
    } catch (cause) {
      console.error("Failed to save the bad-day version", cause);
    }
  };

  const handleMenuCompleteNow = async () => {
    if (!menuQuest) return;
    setMenuQuest(null);
    try {
      await setQuestDone(menuQuest.questId, true);
      await refresh();
    } catch (cause) {
      console.error("Failed to complete the quest", cause);
    }
  };

  const handleScheduleQuest = async (date: string, time: string | null) => {
    if (!scheduleQuest) return;
    setScheduleQuest(null);
    try {
      await updateQuest(scheduleQuest.questId, {
        scheduledDate: date,
        scheduledTime: time,
        isPlanned: true,
      });
      await refresh();
    } catch (cause) {
      console.error("Failed to schedule the quest", cause);
    }
  };

  // ⋮ menu quick moves: send the quest straight to a given day, keeping its time.
  const handleMenuMoveTo = async (dateKey: string) => {
    if (!menuQuest) return;
    setMenuQuest(null);
    try {
      await updateQuest(menuQuest.questId, {
        scheduledDate: dateKey,
        isPlanned: true,
      });
      await refresh();
    } catch (cause) {
      console.error("Failed to move the quest", cause);
    }
  };

  // Takes the quest off the day and back to the not-accepted pool, so it
  // shows up again in the "Add quests" picker.
  const handleMenuUnschedule = async () => {
    if (!menuQuest) return;
    setMenuQuest(null);
    try {
      await updateQuest(menuQuest.questId, {
        scheduledDate: null,
        scheduledTime: null,
        isPlanned: false,
      });
      await refresh();
    } catch (cause) {
      console.error("Failed to unschedule the quest", cause);
    }
  };

  const handleEditSubmit = async (value: string) => {
    if (!editQuest) return;
    setEditQuest(null);
    try {
      await updateQuest(editQuest.questId, { title: value });
      await refresh();
    } catch (cause) {
      console.error("Failed to rename the quest", cause);
    }
  };

  const handleDeleteConfirmed = async () => {
    if (!deleteTarget) return;
    setDeleteTarget(null);
    try {
      await deleteQuest(deleteTarget.questId);
      await refresh();
    } catch (cause) {
      console.error("Failed to delete the quest", cause);
    }
  };

  return (
    <View style={styles.screen}>
      <ScreenScaffold tabClearance topInset>
        <View style={styles.topBar}>
          <IconButton
            accessibilityLabel="Open calendar"
            icon={<CalendarIcon size={iconSizes.md} />}
            onPress={() => setCalendarOpen(true)}
          />
          <PlanSettingsButton
            mode="day"
            onSelectMode={onSelectMode}
            onTimeBlocksChanged={refresh}
          />
        </View>

        <View style={styles.titleRow}>
          <View style={styles.titleCopy}>
            <AppText numberOfLines={1} variant="eyebrow">
              {headerEyebrow}
            </AppText>
            <AppText
              accessibilityRole="header"
              numberOfLines={1}
              variant="screenTitle"
            >
              {headerTitle}
            </AppText>
          </View>
          <View style={styles.progress}>
            <AppText
              align="right"
              color={dayComplete ? colors.primaryBright : colors.textSecondary}
              variant="caption"
            >
              {progressLabel}
            </AppText>
            <ProgressBar
              value={dayTotal === 0 ? 0 : (dayDone / dayTotal) * 100}
            />
          </View>
        </View>

        <View style={styles.pathSection}>
          {pathBlocks.length > 0 ? (
            <DayPath
              blocks={pathBlocks}
              nowKey={nowKey}
              onAddQuest={
                isPastDay
                  ? undefined
                  : (blockKey) => {
                      void openQuestPicker(blockKey);
                    }
              }
              onToggleBlock={(blockKey) =>
                setOpenChoice({
                  date: dateKey,
                  key: blockKey === openKey ? null : blockKey,
                })
              }
              openKey={openKey}
            />
          ) : loading ? null : (
            <Card style={styles.emptyCard}>
              <AppText align="center" variant="bodySmall">
                No time blocks yet. Add them in the plan settings.
              </AppText>
            </Card>
          )}
        </View>
      </ScreenScaffold>

      <OverdueQuestsModal
        onMoveToToday={() => {
          void overdue.moveToToday();
        }}
        onRelease={() => {
          void overdue.release();
        }}
        quests={overdue.quests}
        visible={overdue.visible}
      />

      {pickerBlock ? (
        <QuestPickerSheet
          onAdd={handleAddQuestToBlock}
          onClose={() => setQuestPickerOpen(false)}
          quests={pickerQuests}
          subtitle="Pick quests you want to add to this time block."
          targetLabel={pickerBlock.label}
          time={pickerBlock.time !== "Flexible" ? pickerBlock.time : null}
          visible={questPickerOpen}
        />
      ) : null}

      <QuestActionSheet
        onClose={() => setMenuQuest(null)}
        onCompleteNow={handleMenuCompleteNow}
        onDoToday={() => handleMenuMoveTo(todayKey())}
        onMoveToTomorrow={() => handleMenuMoveTo(toDateKey(addDays(new Date(), 1)))}
        onSchedule={() => {
          setScheduleQuest(menuQuest);
          setMenuQuest(null);
        }}
        onUnschedule={handleMenuUnschedule}
        onDelete={() => {
          setDeleteTarget(menuQuest);
          setMenuQuest(null);
        }}
        onEdit={() => {
          setEditQuest(menuQuest);
          setMenuQuest(null);
        }}
        quest={
          menuQuest
            ? {
                isDone: menuQuest.done,
                overdue: dateKey < todayKey(),
                title: menuQuest.title,
              }
            : null
        }
        scheduleLabel="Choose another date"
      />

      <ActionMenuSheet
        eyebrow="Habit options"
        onClose={() => setMenuHabit(null)}
        title={menuHabit?.title}
        visible={menuHabit !== null}
        options={[
          {
            id: "edit",
            icon: PencilIcon,
            label: "Edit",
            onPress: () => {
              if (menuHabit) {
                router.push({
                  pathname: "/create-habit",
                  params: { habitId: String(menuHabit.habitId) },
                });
              }
              setMenuHabit(null);
            },
          },
          menuHabit?.easyVersion != null && {
            id: "bad-day",
            icon: SparkIcon,
            label: "Do version for bad day",
            onPress: () => {
              setBadDayHabit(menuHabit);
              setMenuHabit(null);
            },
          },
        ]}
      />

      <AppModal
        onClose={() => setBadDayHabit(null)}
        visible={badDayHabit !== null}
      >
        <AppText align="center" color={colors.primary} variant="captionStrong">
          BAD DAY VERSION
        </AppText>
        <AppText align="center" style={styles.badDayTitle} variant="titleSm">
          {badDayHabit?.title}
        </AppText>
        <AppText
          align="center"
          color={colors.textSecondary}
          style={styles.badDayText}
          variant="body"
        >
          {badDayHabit?.easyVersion}
        </AppText>
        <View style={styles.badDayActions}>
          <AppButton
            density="compact"
            label="Close"
            onPress={() => setBadDayHabit(null)}
            style={styles.badDayButton}
            variant="secondary"
          />
          <AppButton
            density="compact"
            label="I did it"
            onPress={handleBadDayDone}
            style={styles.badDayButton}
          />
        </View>
      </AppModal>

      {scheduleQuest ? (
        <AcceptQuestModal
          ctaLabel="RESCHEDULE QUEST"
          initialDate={suggestRescheduleDate(dateKey)}
          key={scheduleQuest.questId}
          onAccept={handleScheduleQuest}
          onClose={() => setScheduleQuest(null)}
          title="Reschedule quest"
        />
      ) : null}

      <TextPromptModal
        initialValue={editQuest?.title ?? ""}
        onClose={() => setEditQuest(null)}
        onSubmit={handleEditSubmit}
        placeholder="Quest title..."
        submitLabel="Save"
        title="Edit quest"
        visible={editQuest !== null}
      />

      <ConfirmDialog
        body={`“${deleteTarget?.title}” will be removed.`}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={handleDeleteConfirmed}
        title="Delete this quest?"
        visible={deleteTarget !== null}
      />

      {calendarOpen ? (
        <DatePickerModal
          initialDate={selectedDate}
          onClose={() => setCalendarOpen(false)}
          onSelect={(date) => {
            onSelectDate(toDateKey(date));
            setCalendarOpen(false);
          }}
          today={today}
          visible={calendarOpen}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  badDayActions: {
    flexDirection: "row",
    gap: spacing.md,
    marginTop: spacing.lg,
  },
  /** The pair splits the row, like the other two-button modals. */
  badDayButton: {
    flex: 1,
  },
  badDayText: {
    marginTop: spacing.md,
  },
  badDayTitle: {
    marginTop: spacing.xs,
  },
  emptyCard: {
    backgroundColor: colors.secondaryDark,
    borderColor: colors.border,
    paddingVertical: spacing.lg,
  },
  pathSection: {
    borderTopColor: colors.divider,
    borderTopWidth: 1,
    marginTop: spacing.md,
    paddingTop: spacing.md,
  },
  progress: {
    gap: spacing.sm,
    paddingBottom: spacing.sm,
    width: PROGRESS_WIDTH,
  },
  screen: {
    flex: 1,
  },
  titleCopy: {
    flex: 1,
    gap: spacing.xs,
    minWidth: 0,
  },
  titleRow: {
    alignItems: "flex-end",
    flexDirection: "row",
    gap: spacing.md,
    marginTop: spacing.md,
  },
  topBar: {
    alignItems: "center",
    flexDirection: "row",
    justifyContent: "space-between",
  },
});
