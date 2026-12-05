import { Pressable, ScrollView, StyleSheet, View } from "react-native";

import type { Quest } from "@/db";
import {
  AppModal,
  AppText,
  CloseIcon,
  PlusIcon,
  SparkIcon,
} from "@/shared/components";
import { colors } from "@/theme/colors";
import {
  controls,
  fontSizes,
  iconSizes,
  lineHeights,
  pressed,
  radius,
  spacing,
} from "@/theme/theme";

const QUEST_LIST_MAX_HEIGHT = 380;
const ACCEPTED_DOT_SIZE = 7;
const CLOSE_BUTTON_SIZE = 40;

export type FogQuestSheetProps = {
  milestoneTitle: string;
  onAccept: (quest: Quest) => void;
  onClose: () => void;
  onCreate: () => void;
  /** The active milestone's quests that are still open. */
  quests: readonly Quest[];
  visible: boolean;
};

/**
 * "Choose a quest" from the fog card: the active milestone's open quests to
 * accept, and a way to add a new one. Accepting schedules the quest; the fog
 * lifts only once it is completed.
 */
export function FogQuestSheet({
  milestoneTitle,
  onAccept,
  onClose,
  onCreate,
  quests,
  visible,
}: FogQuestSheetProps) {
  return (
    <AppModal maxWidth={720} onClose={onClose} variant="sheet" visible={visible}>
      <View style={styles.header}>
        <View style={styles.headerCopy}>
          <AppText variant="titleSm">Choose a quest</AppText>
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
        <Pressable
          accessibilityLabel="Close"
          accessibilityRole="button"
          hitSlop={8}
          onPress={onClose}
          style={({ pressed: isPressed }) => [
            styles.close,
            isPressed && pressed,
          ]}
        >
          <CloseIcon color={colors.textSecondary} size={iconSizes.sm} />
        </Pressable>
      </View>
      <AppText color={colors.textSecondary} variant="bodySmall">
        An accepted quest shows up in My Day. The fog lifts when you complete
        it.
      </AppText>

      {quests.length > 0 ? (
        <ScrollView style={styles.list}>
          {quests.map((quest) => {
            const accepted = quest.isPlanned;
            return (
              <View key={quest.id} style={styles.questRow}>
                <SparkIcon color={colors.accentViolet} size={iconSizes.md} />
                <AppText
                  numberOfLines={2}
                  style={styles.questTitle}
                  variant="controlLabel"
                >
                  {quest.title}
                </AppText>
                {accepted ? (
                  <View style={styles.acceptedTag}>
                    <View style={styles.acceptedDot} />
                    <AppText
                      color={colors.textMuted}
                      style={styles.pillLabel}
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
                    onPress={() => onAccept(quest)}
                    style={({ pressed: isPressed }) => [
                      styles.acceptPill,
                      isPressed && pressed,
                    ]}
                  >
                    <AppText
                      color={colors.primary}
                      style={styles.pillLabel}
                      variant="captionStrong"
                    >
                      ACCEPT
                    </AppText>
                  </Pressable>
                )}
              </View>
            );
          })}
        </ScrollView>
      ) : (
        <AppText
          align="center"
          color={colors.textSecondary}
          style={styles.empty}
          variant="bodySmall"
        >
          No open quests on this milestone yet. Add one to take the next step.
        </AppText>
      )}

      <Pressable
        accessibilityRole="button"
        onPress={onCreate}
        style={({ pressed: isPressed }) => [
          styles.newButton,
          isPressed && pressed,
        ]}
      >
        <PlusIcon color={colors.primary} size={iconSizes.md} />
        <AppText color={colors.primary} variant="button">
          New quest
        </AppText>
      </Pressable>
    </AppModal>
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
  questRow: {
    alignItems: "center",
    backgroundColor: colors.surfaceCard,
    borderColor: colors.borderFaint,
    borderRadius: radius.md,
    borderWidth: 1,
    flexDirection: "row",
    gap: spacing.md,
    marginBottom: spacing.sm,
    minHeight: 64,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
  questTitle: {
    flex: 1,
    minWidth: 0,
  },
  acceptPill: {
    alignItems: "center",
    borderColor: colors.border,
    borderRadius: radius.round,
    borderWidth: 1.5,
    justifyContent: "center",
    minHeight: 44,
    paddingHorizontal: spacing.md,
  },
  acceptedTag: {
    alignItems: "center",
    flexDirection: "row",
    gap: spacing.sm,
  },
  acceptedDot: {
    backgroundColor: colors.textMuted,
    borderRadius: radius.round,
    height: ACCEPTED_DOT_SIZE,
    width: ACCEPTED_DOT_SIZE,
  },
  pillLabel: {
    fontSize: fontSizes.sm,
    letterSpacing: 1.8,
    lineHeight: lineHeights.sm,
  },
  empty: {
    marginVertical: spacing.lg,
  },
  newButton: {
    alignItems: "center",
    borderColor: colors.borderStrong,
    borderRadius: controls.button.section.borderRadius,
    borderStyle: "dashed",
    borderWidth: 1,
    flexDirection: "row",
    gap: spacing.sm,
    justifyContent: "center",
    marginTop: spacing.md,
    minHeight: controls.button.section.height,
  },
});
