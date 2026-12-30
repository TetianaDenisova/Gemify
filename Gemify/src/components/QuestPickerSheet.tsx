import { useMemo, useState } from "react";
import { Pressable, ScrollView, StyleSheet, View } from "react-native";

import { type QuestWithBreadcrumb } from "@/db";
import {
  AppButton,
  AppModal,
  AppText,
  CheckIcon,
  ChevronIcon,
  CloseIcon,
  DreamIcon,
  PlusIcon,
} from "@/shared/components";
import { colors } from "@/theme/colors";
import {
  iconSizes,
  pressed,
  radius,
  spacing,
  withOpacity,
} from "@/theme/theme";

type QuestGroup = {
  dreamTitle: string;
  quests: QuestWithBreadcrumb[];
};

/** Dream → quests, in the order the repository returns them. */
function groupQuests(quests: QuestWithBreadcrumb[]): QuestGroup[] {
  const groups = new Map<string, QuestGroup>();
  for (const quest of quests) {
    let group = groups.get(quest.dreamTitle);
    if (!group) {
      group = { dreamTitle: quest.dreamTitle, quests: [] };
      groups.set(quest.dreamTitle, group);
    }
    group.quests.push(quest);
  }
  return [...groups.values()];
}

type QuestPickerSheetProps = {
  /**
   * Quests already added while the sheet is open. They stay in the list,
   * dimmed with an "Added" pill, so the user sees what they just did. Hosts
   * that keep the sheet open after "+" pass this; the others leave it out.
   */
  addedIds?: ReadonlySet<number>;
  onAdd: (quest: QuestWithBreadcrumb) => void;
  onClose: () => void;
  /** Tapping "Added" takes the quest back out. Without it the pill is inert. */
  onUndo?: (quest: QuestWithBreadcrumb) => void;
  quests: QuestWithBreadcrumb[];
  /** Name of what quests are added to (block or day). */
  targetLabel: string;
  /** Optional gold time next to the target (e.g. the block's time). */
  time?: string | null;
  visible: boolean;
};

/**
 * "Add quests" sheet: a flat list of quests not yet accepted, under one
 * collapsible header per dream; the milestone is a caption under each quest.
 * "+" hands the quest to the host screen, which schedules it into its own
 * target (a time block or a day).
 */
export function QuestPickerSheet({
  addedIds,
  onAdd,
  onClose,
  onUndo,
  quests,
  targetLabel,
  time,
  visible,
}: QuestPickerSheetProps) {
  const [collapsedDreams, setCollapsedDreams] = useState<Set<string>>(
    () => new Set(),
  );
  const groups = useMemo(() => groupQuests(quests), [quests]);
  const addedCount = addedIds?.size ?? 0;

  const toggleDream = (dreamTitle: string) => {
    setCollapsedDreams((current) => {
      const next = new Set(current);
      if (next.has(dreamTitle)) next.delete(dreamTitle);
      else next.add(dreamTitle);
      return next;
    });
  };

  return (
    <AppModal maxWidth={720} onClose={onClose} variant="sheet" visible={visible}>
      <View style={styles.header}>
        <View style={styles.headerText}>
          <AppText variant="titleSm">Add quests</AppText>
          <View style={styles.targetRow}>
            <AppText
              color={colors.textSecondary}
              numberOfLines={1}
              style={styles.targetLabel}
              variant="labelStrong"
            >
              {targetLabel}
            </AppText>
            {time ? (
              <>
                <AppText color={colors.textMuted} variant="labelStrong">
                  ·
                </AppText>
                <AppText color={colors.primary} variant="labelStrong">
                  {time}
                </AppText>
              </>
            ) : null}
          </View>
        </View>
        <Pressable
          accessibilityLabel="Close"
          accessibilityRole="button"
          hitSlop={8}
          onPress={onClose}
          style={({ pressed: isPressed }) => [
            styles.closeButton,
            isPressed && pressed,
          ]}
        >
          <CloseIcon color={colors.textSecondary} size={iconSizes.sm} />
        </Pressable>
      </View>

      {groups.length > 0 ? (
        <ScrollView style={styles.list}>
          {groups.map((group) => {
            const collapsed = collapsedDreams.has(group.dreamTitle);
            return (
              <View key={group.dreamTitle} style={styles.group}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityState={{ expanded: !collapsed }}
                  onPress={() => toggleDream(group.dreamTitle)}
                  style={({ pressed: isPressed }) => [
                    styles.groupHeader,
                    isPressed && pressed,
                  ]}
                >
                  <DreamIcon color={colors.primary} size={iconSizes.sm} />
                  <AppText
                    color={colors.primary}
                    numberOfLines={1}
                    style={styles.groupTitle}
                    variant="controlLabel"
                  >
                    {group.dreamTitle}
                  </AppText>
                  <AppText color={colors.textMuted} variant="caption">
                    {group.quests.length}
                  </AppText>
                  <ChevronIcon
                    color={colors.textMuted}
                    direction={collapsed ? "down" : "up"}
                    size={iconSizes.sm}
                  />
                </Pressable>

                {collapsed
                  ? null
                  : group.quests.map((quest) => {
                    const added = addedIds?.has(quest.id) ?? false;
                    return (
                      <View key={quest.id} style={styles.questRow}>
                        <View style={styles.questText}>
                          <AppText
                            color={added ? colors.textMuted : colors.textPrimary}
                            numberOfLines={2}
                            style={added && styles.questTitleAdded}
                            variant="controlLabel"
                          >
                            {quest.title}
                          </AppText>
                          <AppText
                            color={added ? colors.textMuted : colors.textSecondary}
                            numberOfLines={1}
                            variant="bodySmall"
                          >
                            {quest.milestoneTitle}
                          </AppText>
                        </View>
                        {added ? (
                          <Pressable
                            accessibilityHint={
                              onUndo ? "Takes the quest back out" : undefined
                            }
                            accessibilityLabel={`${quest.title} added`}
                            accessibilityRole="button"
                            disabled={!onUndo}
                            hitSlop={8}
                            onPress={() => onUndo?.(quest)}
                            style={({ pressed: isPressed }) => [
                              styles.addedPill,
                              isPressed && pressed,
                            ]}
                          >
                            <CheckIcon
                              color={colors.primaryBright}
                              size={iconSizes.sm - 4}
                            />
                            <AppText
                              color={colors.primaryBright}
                              variant="labelStrong"
                            >
                              Added
                            </AppText>
                          </Pressable>
                        ) : (
                          <Pressable
                            accessibilityLabel={`Add the quest ${quest.title} to ${targetLabel}`}
                            accessibilityRole="button"
                            hitSlop={8}
                            onPress={() => onAdd(quest)}
                            style={({ pressed: isPressed }) => [
                              styles.addButton,
                              isPressed && pressed,
                            ]}
                          >
                            <PlusIcon
                              color={colors.primary}
                              size={iconSizes.sm}
                            />
                          </Pressable>
                        )}
                      </View>
                    );
                  })}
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
          No quests waiting to be accepted. Create quests in your milestones
          and they will show up here.
        </AppText>
      )}

      {addedCount > 0 ? (
        <View style={styles.footer}>
          <AppText
            color={colors.textSecondary}
            style={styles.footerText}
            variant="bodySmall"
          >
            {addedCount === 1 ? "1 quest added" : `${addedCount} quests added`}
          </AppText>
          <AppButton density="compact" label="Done" onPress={onClose} style={styles.doneButton} />
        </View>
      ) : null}
    </AppModal>
  );
}

const styles = StyleSheet.create({
  addButton: {
    alignItems: "center",
    borderColor: colors.primary,
    borderRadius: radius.round,
    borderWidth: 1.5,
    height: 44,
    justifyContent: "center",
    width: 44,
  },
  addedPill: {
    alignItems: "center",
    backgroundColor: withOpacity(colors.primary, 0.16),
    borderRadius: radius.round,
    flexDirection: "row",
    gap: spacing.xs,
    minHeight: 36,
    paddingHorizontal: spacing.md,
  },
  closeButton: {
    alignItems: "center",
    borderColor: colors.borderSoft,
    borderRadius: radius.round,
    borderWidth: 1,
    height: 44,
    justifyContent: "center",
    width: 44,
  },
  empty: {
    marginVertical: spacing.lg,
  },
  /** A set width: sized to its label, iOS stretches it over the count. */
  doneButton: {
    width: 120,
  },
  footer: {
    alignItems: "center",
    borderTopColor: colors.divider,
    borderTopWidth: 1,
    flexDirection: "row",
    gap: spacing.md,
    marginTop: spacing.sm,
    paddingTop: spacing.md,
  },
  footerText: {
    flex: 1,
  },
  group: {
    marginTop: spacing.md,
  },
  groupHeader: {
    alignItems: "center",
    borderBottomColor: colors.borderFaint,
    borderBottomWidth: 1,
    flexDirection: "row",
    gap: spacing.sm,
    minHeight: 48,
  },
  groupTitle: {
    flex: 1,
    minWidth: 0,
  },
  header: {
    alignItems: "flex-start",
    flexDirection: "row",
    gap: spacing.md,
  },
  headerText: {
    flex: 1,
    minWidth: 0,
  },
  list: {
    marginTop: spacing.sm,
    maxHeight: 460,
  },
  questRow: {
    alignItems: "center",
    borderBottomColor: colors.divider,
    borderBottomWidth: 1,
    flexDirection: "row",
    gap: spacing.md,
    minHeight: 64,
    paddingVertical: spacing.sm,
  },
  questText: {
    flex: 1,
    gap: spacing.xs / 2,
    minWidth: 0,
  },
  questTitleAdded: {
    textDecorationLine: "line-through",
  },
  targetLabel: {
    flexShrink: 1,
  },
  targetRow: {
    alignItems: "center",
    flexDirection: "row",
    gap: spacing.sm,
    marginTop: spacing.xs,
  },
});
