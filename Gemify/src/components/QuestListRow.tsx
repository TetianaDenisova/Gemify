import type { ReactNode } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import Svg, { Path } from "react-native-svg";

import { AppText } from "@/shared/components";
import { colors } from "@/theme/colors";
import { pressed, spacing, withOpacity } from "@/theme/theme";

const QUEST_ICON_VARIANT_COUNT = 4;
/** Side of the ornamental spark at the start of a quest row. */
export const QUEST_ICON_SIZE = 30;

/** Stable pseudo-random pick so each quest keeps its spark across renders. */
export function questIconVariant(questId: number): number {
  return (questId * 31 + 7) % QUEST_ICON_VARIANT_COUNT;
}

/** Ornamental spark for quest rows — four hand-drawn variants. */
export function QuestSparkIcon({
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
        <Svg height={QUEST_ICON_SIZE} viewBox="0 0 32 32" width={QUEST_ICON_SIZE}>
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
        <Svg height={QUEST_ICON_SIZE} viewBox="0 0 32 32" width={QUEST_ICON_SIZE}>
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
        <Svg height={QUEST_ICON_SIZE} viewBox="0 0 32 32" width={QUEST_ICON_SIZE}>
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
        <Svg height={QUEST_ICON_SIZE} viewBox="0 0 32 32" width={QUEST_ICON_SIZE}>
          <Path
            d="M16.5 5c2 6.4 5.2 9.6 11 11.5-5.8 1.9-9 5.1-11 11.5-2-6.4-5.2-9.6-11-11.5 5.8-1.9 9-5.1 11-11.5Z"
            fill={color}
          />
          <Path d="m6 4 .7 2 2 .7-2 .7L6 9.4l-.7-2-2-.7 2-.7L6 4Z" fill={color} />
        </Svg>
      );
  }
}

/** The gold caption line under a row's title: small icon · label. */
export function QuestListMeta({
  icon,
  label,
}: {
  icon: ReactNode;
  label: string;
}) {
  return (
    <View style={styles.meta}>
      {icon}
      <AppText color={colors.primary} numberOfLines={1} variant="labelStrong">
        {label}
      </AppText>
    </View>
  );
}

type QuestListRowProps = {
  /** Label of the row body, which opens the item's options. */
  accessibilityLabel: string;
  /** Draws the hairline that separates this row from the one above. */
  divided?: boolean;
  /** Dims and strikes the row through — the item is checked off. */
  done?: boolean;
  icon: ReactNode;
  /** Optional caption line under the title (see QuestListMeta). */
  meta?: ReactNode;
  onPress: () => void;
  title: string;
  /** Control at the end of the row (check, ACCEPT pill, tag). */
  trailing: ReactNode;
};

/**
 * One flat row of a quest list: icon · title (+ caption) · trailing control.
 * Shared by Milestone Quests and the day plan's "left behind" list so both
 * read as the same kind of item. Tapping the body opens the options.
 */
export function QuestListRow({
  accessibilityLabel,
  divided = false,
  done = false,
  icon,
  meta,
  onPress,
  title,
  trailing,
}: QuestListRowProps) {
  return (
    <View style={[styles.item, divided && styles.divider]}>
      {/* The trailing control is a sibling of the row pressable, not a child —
          nested <button> elements are invalid HTML on web. */}
      <View style={styles.row}>
        <Pressable
          accessibilityLabel={accessibilityLabel}
          accessibilityRole="button"
          onPress={onPress}
          style={({ pressed: isPressed }) => [
            styles.body,
            done && styles.bodyDone,
            isPressed && pressed,
          ]}
        >
          {icon}
          <View style={styles.copy}>
            <AppText
              color={done ? colors.textSecondary : undefined}
              numberOfLines={2}
              style={done && styles.titleDone}
              variant="actionTitle"
            >
              {title}
            </AppText>
            {meta}
          </View>
        </Pressable>
        {trailing}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  body: {
    alignItems: "center",
    flex: 1,
    flexDirection: "row",
    gap: spacing.md,
    minWidth: 0,
  },
  bodyDone: {
    opacity: 0.6,
  },
  copy: {
    flex: 1,
    minWidth: 0,
  },
  divider: {
    borderTopColor: withOpacity(colors.fogWisp, 0.1),
    borderTopWidth: 1,
  },
  item: {
    paddingVertical: spacing.md - spacing.xs,
  },
  meta: {
    alignItems: "center",
    flexDirection: "row",
    gap: spacing.sm,
    marginTop: spacing.xs,
  },
  row: {
    alignItems: "center",
    flexDirection: "row",
    gap: spacing.md,
  },
  titleDone: {
    textDecorationLine: "line-through",
  },
});
