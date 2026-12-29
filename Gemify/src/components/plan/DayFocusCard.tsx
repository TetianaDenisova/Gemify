import { LinearGradient } from "expo-linear-gradient";
import { Pressable, StyleSheet, View } from "react-native";

import { formatStreakDays } from "@/components/HabitActionRow";
import {
  doneCount,
  openItemsFirst,
  type DayBlock,
  type DayItem,
} from "@/components/plan/dayBlocks";
import { AppText, Checkbox, FlameIcon, PlusIcon } from "@/shared/components";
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

const CHECK_SIZE = 26;
const NOW_DOT_SIZE = 8;

type DayFocusCardProps = {
  block: DayBlock;
  /** The clock is inside this block right now. */
  isNow: boolean;
  /** Start of the block after this one — "until 15:00". */
  nextTime: string | null;
  /** Omit to hide "Add quest" (a day that has passed). */
  onAddQuest?: () => void;
};

function eyebrowFor(block: DayBlock, isNow: boolean, nextTime: string | null) {
  if (isNow) return nextTime ? `Now · until ${nextTime}` : "Now";
  if (block.time === null) return "Anytime";
  return nextTime ? `${block.time} – ${nextTime}` : block.time;
}

/**
 * The block the day is about right now, opened up: its quests and habits with
 * their checks, and the way to add another quest.
 */
export function DayFocusCard({
  block,
  isNow,
  nextTime,
  onAddQuest,
}: DayFocusCardProps) {
  const total = block.items.length;

  return (
    <View style={[styles.card, isNow && styles.cardNow]}>
      <LinearGradient
        colors={[withOpacity(colors.primary, 0.12), colors.transparent]}
        end={{ x: 0.5, y: 0.55 }}
        start={{ x: 0.5, y: 0 }}
        style={[styles.wash, { pointerEvents: "none" }]}
      />
      <View style={styles.headerRow}>
        <View style={styles.eyebrow}>
          {isNow ? <View style={styles.nowDot} /> : null}
          <AppText
            color={isNow ? colors.primary : colors.textSecondary}
            style={styles.upper}
            variant="captionStrong"
          >
            {eyebrowFor(block, isNow, nextTime)}
          </AppText>
        </View>
        {total > 0 ? (
          <AppText color={colors.textSecondary} variant="caption">
            {doneCount(block)} of {total}
          </AppText>
        ) : null}
      </View>
      <AppText
        accessibilityRole="header"
        color={isNow ? colors.primaryBright : colors.textPrimary}
        numberOfLines={2}
        style={styles.title}
        variant="titleSm"
      >
        {block.label}
      </AppText>

      <View style={styles.items}>
        {openItemsFirst(block.items).map((item) => (
          <DayItemRow item={item} key={item.key} />
        ))}
      </View>

      {total === 0 ? (
        <AppText
          color={colors.textSecondary}
          style={styles.emptyCopy}
          variant="bodySmall"
        >
          {onAddQuest
            ? "Nothing planned yet. Add a quest to make progress."
            : "Nothing was scheduled here."}
        </AppText>
      ) : null}

      {onAddQuest ? (
        <Pressable
          accessibilityLabel={`Add quest to ${block.label}`}
          accessibilityRole="button"
          onPress={onAddQuest}
          style={({ pressed: isPressed }) => [
            styles.addQuest,
            isPressed && pressed,
          ]}
        >
          <PlusIcon color={colors.primary} size={iconSizes.sm} />
          <AppText color={colors.primary} variant="labelStrong">
            Add quest
          </AppText>
        </Pressable>
      ) : null}
    </View>
  );
}

/** One quest or habit of a block: check · title/subtitle · gain or streak. */
export function DayItemRow({ item }: { item: DayItem }) {
  const habit = item.kind === "habit";

  return (
    <View style={[styles.item, item.done ? styles.itemDone : styles.itemOpen]}>
      <Checkbox
        accessibilityLabel={
          habit
            ? `Mark ${item.title} ${item.done ? "not done" : "done"} today`
            : `Mark ${item.title} ${item.done ? "incomplete" : "complete"}`
        }
        borderColor={
          item.done ? undefined : withOpacity(colors.textPrimary, 0.55)
        }
        checked={item.done}
        onPress={item.onToggle}
        size={CHECK_SIZE}
      />
      <Pressable
        accessibilityLabel={`Options for ${item.title}`}
        accessibilityRole="button"
        onPress={item.onPress}
        style={({ pressed: isPressed }) => [
          styles.itemBody,
          isPressed && pressed,
        ]}
      >
        <AppText
          color={item.done ? colors.textSecondary : colors.textPrimary}
          numberOfLines={2}
          style={item.done && styles.itemTitleDone}
          variant="labelStrong"
        >
          {item.title}
        </AppText>
        {item.subtitle ? (
          <AppText
            color={colors.textSecondary}
            numberOfLines={1}
            variant="caption"
          >
            {item.subtitle}
          </AppText>
        ) : null}
      </Pressable>
      {item.gainPercent !== undefined ? (
        <View style={[styles.gain, item.done && styles.gainDone]}>
          <AppText
            color={item.done ? colors.textSecondary : colors.textOnPrimary}
            variant="captionStrong"
          >
            +{Math.max(1, Math.round(item.gainPercent))}%
          </AppText>
        </View>
      ) : null}
      {item.streakDays ? (
        <View style={styles.streak}>
          <FlameIcon
            color={item.done ? colors.textSecondary : colors.primary}
          />
          <AppText
            color={item.done ? colors.textSecondary : colors.primary}
            variant="captionStrong"
          >
            {formatStreakDays(item.streakDays)}
          </AppText>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  addQuest: {
    alignItems: "center",
    borderColor: withOpacity(colors.primary, 0.45),
    borderRadius: radius.md,
    borderStyle: "dashed",
    borderWidth: 1,
    flexDirection: "row",
    gap: spacing.sm,
    justifyContent: "center",
    marginTop: spacing.sm,
    minHeight: layout.minTouchTarget,
  },
  card: {
    backgroundColor: colors.surfaceCard,
    borderColor: colors.borderSoft,
    borderRadius: radius.card,
    borderWidth: 1,
    padding: spacing.md,
  },
  cardNow: {
    borderColor: colors.border,
    ...shadows.goldGlow,
  },
  emptyCopy: {
    paddingVertical: spacing.sm,
  },
  eyebrow: {
    alignItems: "center",
    flexDirection: "row",
    flexShrink: 1,
    gap: spacing.sm,
  },
  gain: {
    backgroundColor: colors.primary,
    borderRadius: radius.round,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs / 2,
  },
  gainDone: {
    backgroundColor: colors.transparent,
  },
  headerRow: {
    alignItems: "center",
    flexDirection: "row",
    gap: spacing.sm,
    justifyContent: "space-between",
  },
  item: {
    alignItems: "center",
    borderRadius: radius.md - spacing.xs / 2,
    borderWidth: 1,
    flexDirection: "row",
    gap: spacing.sm + spacing.xs,
    padding: spacing.sm + spacing.xs,
  },
  itemBody: {
    flex: 1,
    gap: spacing.xs / 2,
    minWidth: 0,
  },
  itemDone: {
    borderColor: colors.transparent,
    opacity: 0.6,
  },
  itemOpen: {
    backgroundColor: colors.surfaceDeep,
    borderColor: colors.borderSoft,
  },
  items: {
    gap: spacing.sm,
  },
  itemTitleDone: {
    textDecorationLine: "line-through",
  },
  nowDot: {
    backgroundColor: colors.primary,
    borderRadius: radius.round,
    height: NOW_DOT_SIZE,
    width: NOW_DOT_SIZE,
    ...shadows.goldGlow,
  },
  streak: {
    alignItems: "center",
    flexDirection: "row",
    gap: spacing.xs,
  },
  title: {
    marginBottom: spacing.sm + spacing.xs,
    marginTop: spacing.xs,
  },
  upper: {
    textTransform: "uppercase",
  },
  /** Gold light falling on the top of the card; rounded itself so the card
   * needs no overflow clipping (which would cut its glow on iOS). */
  wash: {
    ...StyleSheet.absoluteFill,
    borderRadius: radius.card,
  },
});
