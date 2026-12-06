import { useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";

import { formatStreakDays } from "@/components/HabitActionRow";
import { openItemsFirst, type DayItem } from "@/components/plan/dayBlocks";
import {
  QUEST_ICON_SIZE,
  QuestListMeta,
  QuestListRow,
  QuestSparkIcon,
} from "@/components/QuestListRow";
import {
  AppText,
  CalendarIcon,
  Checkbox,
  ChevronIcon,
  FlameIcon,
  RepeatIcon,
} from "@/shared/components";
import { useLayoutSize } from "@/hooks/useLayoutSize";
import { colors } from "@/theme/colors";
import {
  iconSizes,
  layout,
  pressed,
  radius,
  spacing,
  withOpacity,
} from "@/theme/theme";

/** An item of a block the day has moved past, with that block's name. */
export type LeftBehindItem = DayItem & { blockLabel: string };

function plural(count: number, word: string): string {
  return `${count} ${word}${count === 1 ? "" : "s"}`;
}

/** "2 quests · 1 habit left behind", or a calm note once all are done. */
function summary(items: readonly LeftBehindItem[]): string {
  const open = items.filter((item) => !item.done);
  if (open.length === 0) return "Earlier today · all done";
  const quests = open.filter((item) => item.kind === "quest").length;
  const habits = open.length - quests;
  const parts = [
    quests > 0 ? plural(quests, "quest") : null,
    habits > 0 ? plural(habits, "habit") : null,
  ].filter(Boolean);
  return `${parts.join(" · ")} left behind`;
}

/**
 * What the earlier blocks of today still hold. Folded behind a rule-and-pill
 * toggle (the same one Milestone Quests uses for its details); opened, it
 * lists the items in Milestone Quests' row style so they can still be done.
 */
export function LeftBehind({ items }: { items: readonly LeftBehindItem[] }) {
  const [expanded, setExpanded] = useState(false);
  const { phone } = useLayoutSize();

  if (items.length === 0) return null;
  const allDone = items.every((item) => item.done);

  return (
    <View>
      <AppText
        align="center"
        color={allDone ? colors.textMuted : colors.primarySoft}
        style={styles.summary}
        variant="captionStrong"
      >
        {summary(items)}
      </AppText>
      <Pressable
        accessibilityLabel={
          expanded ? "Hide earlier items" : "Show earlier items"
        }
        accessibilityRole="button"
        accessibilityState={{ expanded }}
        onPress={() => setExpanded((open) => !open)}
        style={({ pressed: isPressed }) => [
          styles.toggle,
          isPressed && pressed,
        ]}
      >
        <View style={styles.toggleRule} />
        <View style={styles.togglePill}>
          <ChevronIcon
            direction={expanded ? "up" : "down"}
            size={iconSizes.sm}
            strokeWidth={2.4}
          />
        </View>
        <View style={styles.toggleRule} />
      </Pressable>

      {expanded ? (
        <View style={styles.panel}>
          {openItemsFirst(items).map((item, index) => {
            const habit = item.kind === "habit";
            const accent = item.done ? colors.primaryDark : colors.primary;

            return (
              <QuestListRow
                accessibilityLabel={`Options for ${item.title}`}
                divided={index > 0}
                done={item.done}
                icon={
                  habit ? (
                    <RepeatIcon color={accent} size={QUEST_ICON_SIZE} />
                  ) : (
                    <QuestSparkIcon
                      color={accent}
                      variant={item.iconVariant ?? 0}
                    />
                  )
                }
                key={item.key}
                meta={
                  habit ? (
                    item.streakDays ? (
                      <QuestListMeta
                        icon={<FlameIcon color={colors.primary} />}
                        label={formatStreakDays(item.streakDays)}
                      />
                    ) : null
                  ) : (
                    <QuestListMeta
                      icon={
                        <CalendarIcon
                          color={colors.primary}
                          size={iconSizes.sm}
                        />
                      }
                      label={`Today · ${item.blockLabel}`}
                    />
                  )
                }
                onPress={item.onPress}
                title={item.title}
                trailing={
                  <Checkbox
                    accessibilityLabel={
                      habit
                        ? `Mark ${item.title} ${item.done ? "not done" : "done"} today`
                        : `Mark ${item.title} ${item.done ? "incomplete" : "complete"}`
                    }
                    appearance="outline"
                    borderColor={
                      item.done
                        ? undefined
                        : withOpacity(colors.textPrimary, 0.55)
                    }
                    checked={item.done}
                    onPress={item.onToggle}
                    shape="circle"
                    size={phone ? 36 : 44}
                  />
                }
              />
            );
          })}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  panel: {
    backgroundColor: withOpacity(colors.background, 0.88),
    borderColor: colors.border,
    borderRadius: radius.lg,
    borderWidth: 1,
    marginTop: spacing.xs,
    paddingHorizontal: spacing.md,
  },
  summary: {
    textTransform: "uppercase",
  },
  toggle: {
    alignItems: "center",
    flexDirection: "row",
    gap: spacing.md - spacing.xs,
    minHeight: layout.minTouchTarget,
  },
  togglePill: {
    alignItems: "center",
    backgroundColor: withOpacity(colors.background, 0.7),
    borderColor: colors.border,
    borderRadius: radius.round,
    borderWidth: 1,
    height: spacing.xl,
    justifyContent: "center",
    width: layout.minTouchTarget,
  },
  toggleRule: {
    backgroundColor: withOpacity(colors.fogWisp, 0.14),
    flex: 1,
    height: 1,
  },
});
