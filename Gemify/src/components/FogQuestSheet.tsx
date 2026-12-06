import { useState, type ReactNode } from "react";
import { Pressable, ScrollView, StyleSheet, View } from "react-native";

import type { Quest } from "@/db";
import {
  AppButton,
  AppModal,
  AppText,
  ArrowRightIcon,
  CheckIcon,
  CloseIcon,
  MilestoneIcon,
  PlusIcon,
  SparkIcon,
} from "@/shared/components";
import { colors } from "@/theme/colors";
import {
  iconSizes,
  layout,
  pressed,
  radius,
  shadows,
  spacing,
  withOpacity,
} from "@/theme/theme";

const QUEST_LIST_MAX_HEIGHT = 380;
const RADIO_SIZE = 24;
const RADIO_CHECK_SIZE = 13;
const CLOSE_BUTTON_SIZE = 40;
const SUMMIT_BADGE_SIZE = 88;
const SUMMIT_ICON_SIZE = 40;
const SEGMENT_WIDTH = 32;
const SEGMENT_HEIGHT = 4;
/** Past this many done quests the progress strip stops growing. */
const PROGRESS_SEGMENT_LIMIT = 8;

export type FogQuestSheetProps = {
  milestoneTitle: string;
  onAccept: (quest: Quest) => void;
  onClose: () => void;
  /** Shown instead of the list once the milestone has no open quests. */
  onCompleteMilestone: () => void;
  onCreate: () => void;
  /** How many of the milestone's quests are already done. */
  doneCount: number;
  /** The active milestone's quests that are still open. */
  quests: readonly Quest[];
  visible: boolean;
};

/**
 * "Choose a quest" from the fog card: the active milestone's open quests to
 * pick one from and accept, and a way to add a new one. With none left it turns into the
 * milestone's summit: complete it, or add another quest. Accepting schedules
 * the quest; the fog lifts only once it is completed.
 */
export function FogQuestSheet({
  doneCount,
  milestoneTitle,
  onAccept,
  onClose,
  onCompleteMilestone,
  onCreate,
  quests,
  visible,
}: FogQuestSheetProps) {
  const closeButton = (
    <Pressable
      accessibilityLabel="Close"
      accessibilityRole="button"
      hitSlop={8}
      onPress={onClose}
      style={({ pressed: isPressed }) => [styles.close, isPressed && pressed]}
    >
      <CloseIcon color={colors.textSecondary} size={iconSizes.sm} />
    </Pressable>
  );

  if (quests.length === 0) {
    return (
      <AppModal maxWidth={720} onClose={onClose} variant="sheet" visible={visible}>
        <SummitView
          closeButton={closeButton}
          doneCount={doneCount}
          milestoneTitle={milestoneTitle}
          onCompleteMilestone={onCompleteMilestone}
          onCreate={onCreate}
        />
      </AppModal>
    );
  }

  return (
    <AppModal maxWidth={720} onClose={onClose} variant="sheet" visible={visible}>
      <QuestListView
        closeButton={closeButton}
        milestoneTitle={milestoneTitle}
        onAccept={onAccept}
        onCreate={onCreate}
        quests={quests}
      />
    </AppModal>
  );
}

/**
 * The milestone's open quests as a single-choice list: pick one, then one
 * gold "Accept". Quests already accepted stay listed but can't be picked.
 * Writing a new quest is a quiet link, so it never competes with Accept.
 */
function QuestListView({
  closeButton,
  milestoneTitle,
  onAccept,
  onCreate,
  quests,
}: {
  closeButton: ReactNode;
  milestoneTitle: string;
  onAccept: (quest: Quest) => void;
  onCreate: () => void;
  quests: readonly Quest[];
}) {
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const pickable = quests.filter((quest) => !quest.isPlanned);
  // Until the user taps a row, the first quest that can be accepted is picked.
  const selected =
    pickable.find((quest) => quest.id === selectedId) ?? pickable[0] ?? null;

  return (
    <>
      <View style={styles.header}>
        <View style={styles.headerCopy}>
          <AppText accessibilityRole="header" variant="titleSm">
            One step clears the mist
          </AppText>
          <View style={styles.milestoneRow}>
            <SparkIcon color={colors.accentViolet} size={iconSizes.sm} />
            <AppText
              color={colors.accentViolet}
              numberOfLines={1}
              style={styles.milestoneTitle}
              variant="labelStrong"
            >
              {milestoneTitle}
            </AppText>
          </View>
        </View>
        {closeButton}
      </View>

      <AppText style={styles.sectionLabel} variant="captionStrong">
        SUGGESTED FOR TODAY
      </AppText>

      <ScrollView
        accessibilityRole="radiogroup"
        contentContainerStyle={styles.listContent}
        style={styles.list}
      >
        {quests.map((quest) => {
          const accepted = quest.isPlanned;
          const checked = selected?.id === quest.id;
          return (
            <Pressable
              accessibilityLabel={quest.title}
              accessibilityRole="radio"
              accessibilityState={{ checked, disabled: accepted }}
              disabled={accepted}
              key={quest.id}
              onPress={() => setSelectedId(quest.id)}
              style={({ pressed: isPressed }) => [
                styles.questRow,
                checked && styles.questRowSelected,
                accepted && styles.questRowAccepted,
                isPressed && pressed,
              ]}
            >
              <View style={[styles.radio, checked && styles.radioChecked]}>
                {checked ? (
                  <CheckIcon
                    color={colors.textOnPrimary}
                    size={RADIO_CHECK_SIZE}
                    strokeWidth={3.2}
                  />
                ) : null}
              </View>
              <View style={styles.questCopy}>
                <AppText numberOfLines={2} variant="controlLabel">
                  {quest.title}
                </AppText>
                {accepted || checked ? (
                  <AppText
                    color={accepted ? colors.textMuted : colors.textSecondary}
                    variant="caption"
                  >
                    {accepted ? "Already accepted" : "Complete it to clear the fog"}
                  </AppText>
                ) : null}
              </View>
            </Pressable>
          );
        })}
      </ScrollView>

      <Pressable
        accessibilityRole="button"
        hitSlop={4}
        onPress={onCreate}
        style={({ pressed: isPressed }) => [
          styles.writeOwn,
          isPressed && pressed,
        ]}
      >
        <PlusIcon color={colors.primary} size={iconSizes.sm} />
        <AppText color={colors.primary} variant="labelStrong">
          Write my own quest
        </AppText>
      </Pressable>

      <AppButton
        accessibilityLabel={
          selected ? `Accept the quest ${selected.title}` : "Accept"
        }
        disabled={selected === null}
        icon={<ArrowRightIcon color={colors.textOnPrimary} size={iconSizes.sm} />}
        label="Accept"
        onPress={() => {
          if (selected) onAccept(selected);
        }}
        style={styles.acceptButton}
      />
    </>
  );
}

/**
 * Nothing open on the milestone: a summit moment — the milestone, how far
 * its quests got, and closing it as the main action, with adding another
 * quest kept quiet underneath.
 */
function SummitView({
  closeButton,
  doneCount,
  milestoneTitle,
  onCompleteMilestone,
  onCreate,
}: {
  closeButton: ReactNode;
  doneCount: number;
  milestoneTitle: string;
  onCompleteMilestone: () => void;
  onCreate: () => void;
}) {
  const segments = Math.min(doneCount, PROGRESS_SEGMENT_LIMIT);
  return (
    <View style={styles.summit}>
      <View style={styles.summitClose}>{closeButton}</View>
      <View style={styles.summitBadge}>
        <MilestoneIcon color={colors.primary} size={SUMMIT_ICON_SIZE} />
      </View>
      <View style={styles.summitCopy}>
        <AppText
          align="center"
          color={colors.accentViolet}
          numberOfLines={2}
          variant="labelStrong"
        >
          {milestoneTitle}
        </AppText>
        <AppText accessibilityRole="header" align="center" variant="titleSm">
          {doneCount > 0 ? "Every quest is done" : "Ready to move on?"}
        </AppText>
        {doneCount > 0 ? (
          <AppText align="center" color={colors.textSecondary} variant="bodySmall">
            {`${doneCount} of ${doneCount} ${doneCount === 1 ? "quest" : "quests"} complete`}
          </AppText>
        ) : null}
      </View>
      {segments > 0 ? (
        <View style={styles.segments}>
          {Array.from({ length: segments }, (_, index) => (
            <View key={index} style={styles.segment} />
          ))}
        </View>
      ) : null}
      <AppButton
        icon={<CheckIcon color={colors.textOnPrimary} size={iconSizes.md} />}
        iconPosition="before"
        label="Complete milestone"
        onPress={onCompleteMilestone}
        size="lg"
        style={styles.summitButton}
      />
      <Pressable
        accessibilityRole="button"
        onPress={onCreate}
        style={({ pressed: isPressed }) => [
          styles.summitAddQuest,
          isPressed && pressed,
        ]}
      >
        <PlusIcon color={colors.primary} size={iconSizes.sm} />
        <AppText color={colors.primary} variant="labelStrong">
          {doneCount > 0 ? "Add another quest" : "Add a quest"}
        </AppText>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  header: {
    alignItems: "flex-start",
    flexDirection: "row",
    gap: spacing.md,
    marginBottom: spacing.sm,
  },
  headerCopy: {
    flex: 1,
    gap: spacing.xs,
    minWidth: 0,
  },
  milestoneRow: {
    alignItems: "center",
    flexDirection: "row",
    gap: spacing.sm,
  },
  milestoneTitle: {
    flexShrink: 1,
  },
  close: {
    alignItems: "center",
    borderColor: colors.borderSoft,
    borderRadius: radius.round,
    borderWidth: 1,
    height: CLOSE_BUTTON_SIZE,
    justifyContent: "center",
    width: CLOSE_BUTTON_SIZE,
  },
  list: {
    marginTop: spacing.md,
    maxHeight: QUEST_LIST_MAX_HEIGHT,
  },
  sectionLabel: {
    marginTop: spacing.md,
  },
  listContent: {
    gap: spacing.sm + spacing.xs / 2,
  },
  questRow: {
    alignItems: "center",
    backgroundColor: withOpacity(colors.surface, 0.6),
    borderColor: colors.borderSoft,
    borderRadius: radius.md + spacing.xs / 2,
    borderWidth: 1,
    flexDirection: "row",
    gap: spacing.md,
    minHeight: 64,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm + spacing.xs,
  },
  questRowSelected: {
    backgroundColor: withOpacity(colors.primary, 0.08),
    borderColor: colors.primary,
  },
  questRowAccepted: {
    opacity: 0.55,
  },
  radio: {
    alignItems: "center",
    borderColor: colors.borderSoft,
    borderRadius: radius.round,
    borderWidth: 1.5,
    height: RADIO_SIZE,
    justifyContent: "center",
    width: RADIO_SIZE,
  },
  radioChecked: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  questCopy: {
    flex: 1,
    gap: spacing.xs / 2,
    minWidth: 0,
  },
  writeOwn: {
    alignItems: "center",
    alignSelf: "center",
    flexDirection: "row",
    gap: spacing.sm,
    justifyContent: "center",
    marginTop: spacing.sm,
    minHeight: layout.minTouchTarget,
    paddingHorizontal: spacing.md,
  },
  acceptButton: {
    borderRadius: radius.round,
    marginTop: spacing.md,
  },
  summit: {
    alignItems: "center",
    gap: spacing.md + spacing.xs,
    paddingTop: spacing.lg,
  },
  summitClose: {
    position: "absolute",
    right: 0,
    top: 0,
    zIndex: 1,
  },
  summitBadge: {
    ...shadows.goldGlow,
    alignItems: "center",
    backgroundColor: withOpacity(colors.primary, 0.1),
    borderColor: withOpacity(colors.primary, 0.5),
    borderRadius: radius.round,
    borderWidth: 1,
    height: SUMMIT_BADGE_SIZE,
    justifyContent: "center",
    width: SUMMIT_BADGE_SIZE,
  },
  summitCopy: {
    alignSelf: "stretch",
    gap: spacing.xs,
    paddingHorizontal: CLOSE_BUTTON_SIZE,
  },
  segments: {
    flexDirection: "row",
    gap: spacing.xs + spacing.xs / 2,
  },
  segment: {
    backgroundColor: colors.primary,
    borderRadius: radius.round,
    height: SEGMENT_HEIGHT,
    width: SEGMENT_WIDTH,
  },
  summitButton: {
    alignSelf: "stretch",
  },
  summitAddQuest: {
    alignItems: "center",
    flexDirection: "row",
    gap: spacing.sm,
    justifyContent: "center",
    minHeight: layout.minTouchTarget,
    paddingHorizontal: spacing.md,
  },
});
