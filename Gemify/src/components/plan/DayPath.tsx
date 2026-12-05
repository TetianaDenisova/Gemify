import { Pressable, StyleSheet, View } from "react-native";
import Svg, { Line } from "react-native-svg";

import { formatStreakDays } from "@/components/HabitActionRow";
import { BlockIconArt } from "@/components/TimeBlockTabs";
import type { BlockIcon } from "@/dto/timeBlocks";
import {
  AppText,
  Checkbox,
  CheckIcon,
  ChevronIcon,
  FlameIcon,
  PlusIcon,
  RepeatIcon,
  SparkIcon,
} from "@/shared/components";
import { colors } from "@/theme/colors";
import {
  iconSizes,
  layout,
  pressed,
  radius,
  shadows,
  shadowStyle,
  spacing,
  withOpacity,
} from "@/theme/theme";

/** Diameter of a block's node on the trail. */
const NODE_SIZE = 38;
/** Thickness of the trail between two nodes. */
const TRAIL_WIDTH = 2;
const CHECK_SIZE = 26;

/** One quest or habit inside a block of the day path. */
export type DayPathItem = {
  done: boolean;
  /** Dream % the quest adds — quests only. */
  gainPercent?: number;
  key: string;
  kind: "quest" | "habit";
  onPress: () => void;
  onToggle: () => void;
  /** Current streak — habits only. */
  streakDays?: number;
  subtitle: string;
  title: string;
};

export type DayPathBlock = {
  icon: BlockIcon;
  items: DayPathItem[];
  key: string;
  label: string;
  /** The day has already moved past this block. */
  passed: boolean;
  /** Start time, null for the flexible block. */
  time: string | null;
};

type DayPathProps = {
  blocks: readonly DayPathBlock[];
  /** Block the clock is in right now; null when the day shown is not today. */
  nowKey: string | null;
  /** Omit to hide every "add quest" control (a day that has passed). */
  onAddQuest?: (blockKey: string) => void;
  onToggleBlock: (blockKey: string) => void;
  /** The one expanded block; null collapses them all. */
  openKey: string | null;
};

/**
 * The day as a small journey: a vertical trail of time-block nodes. The trail
 * is solid gold up to the current block and dotted beyond it; one block at a
 * time opens into a card with its quests and habits.
 */
export function DayPath({
  blocks,
  nowKey,
  onAddQuest,
  onToggleBlock,
  openKey,
}: DayPathProps) {
  return (
    <View style={styles.path}>
      {blocks.map((block, index) => {
        const next = blocks[index + 1];
        const isNow = block.key === nowKey;
        const walked =
          next !== undefined &&
          block.passed &&
          (next.passed || next.key === nowKey);

        return (
          <View key={block.key}>
            {next ? <Trail walked={walked} /> : null}
            {block.key === openKey ? (
              <OpenBlock
                block={block}
                isNow={isNow}
                onAddQuest={onAddQuest}
                onToggle={() => onToggleBlock(block.key)}
              />
            ) : (
              <ClosedBlock
                block={block}
                isNow={isNow}
                onAddQuest={onAddQuest}
                onToggle={() => onToggleBlock(block.key)}
              />
            )}
          </View>
        );
      })}
    </View>
  );
}

/** The stretch of trail from one node down to the next. */
function Trail({ walked }: { walked: boolean }) {
  return (
    <View style={[styles.trail, { pointerEvents: "none" }]}>
      {walked ? (
        <View style={styles.trailWalked} />
      ) : (
        <Svg height="100%" width={TRAIL_WIDTH}>
          <Line
            stroke={withOpacity(colors.textPrimary, 0.3)}
            strokeDasharray="0.1 7"
            strokeLinecap="round"
            strokeWidth={TRAIL_WIDTH}
            x1={TRAIL_WIDTH / 2}
            x2={TRAIL_WIDTH / 2}
            y1={0}
            y2="100%"
          />
        </Svg>
      )}
    </View>
  );
}

function doneCount(block: DayPathBlock): number {
  return block.items.filter((item) => item.done).length;
}

type BlockNodeProps = {
  block: DayPathBlock;
  /** Collapsed block: its icon recedes so the open one stands out. */
  dimmed?: boolean;
  isNow: boolean;
};

function BlockNode({ block, dimmed = false, isNow }: BlockNodeProps) {
  const allDone =
    block.items.length > 0 && doneCount(block) === block.items.length;

  return (
    <View
      style={[
        styles.node,
        block.passed && styles.nodePassed,
        isNow && styles.nodeNow,
        allDone && styles.nodeDone,
      ]}
    >
      {allDone ? (
        <CheckIcon size={iconSizes.sm} />
      ) : (
        <BlockIconArt
          color={
            isNow
              ? dimmed
                ? colors.primary
                : colors.primaryBright
              : dimmed
                ? colors.textMuted
                : block.passed
                  ? colors.primary
                  : colors.textSecondary
          }
          icon={block.icon}
          size={iconSizes.sm}
        />
      )}
    </View>
  );
}

/** "Now · 08:30" for the current block, else its start time. */
function eyebrowFor(block: DayPathBlock, isNow: boolean): string {
  return isNow
    ? ["Now", block.time].filter(Boolean).join(" · ")
    : (block.time ?? "Any moment");
}

type BlockRowProps = {
  block: DayPathBlock;
  isNow: boolean;
  onAddQuest?: (blockKey: string) => void;
  onToggle: () => void;
};

function ClosedBlock({ block, isNow, onAddQuest, onToggle }: BlockRowProps) {
  const total = block.items.length;
  const hasOpenItems = doneCount(block) < total;
  const eyebrow = eyebrowFor(block, isNow);

  return (
    <View style={styles.closedRow}>
      <Pressable
        accessibilityLabel={`${block.label}, ${eyebrow}`}
        accessibilityRole="button"
        accessibilityState={{ expanded: false }}
        onPress={onToggle}
        style={({ pressed: isPressed }) => [
          styles.closedBody,
          isPressed && pressed,
        ]}
      >
        <BlockNode block={block} dimmed isNow={isNow} />
        <View style={styles.closedCopy}>
          <AppText
            color={isNow ? colors.primary : colors.textMuted}
            numberOfLines={1}
            style={styles.upper}
            variant="captionStrong"
          >
            {eyebrow}
          </AppText>
          <AppText
            color={hasOpenItems ? colors.textSecondary : colors.textMuted}
            numberOfLines={1}
            variant="bodySerif"
          >
            {block.label}
          </AppText>
        </View>
        {total > 0 ? (
          <AppText color={colors.textMuted} variant="bodySerif">
            {doneCount(block)} / {total}
          </AppText>
        ) : null}
      </Pressable>
      {total === 0 && onAddQuest ? (
        <Pressable
          accessibilityLabel={`Add quest to ${block.label}`}
          accessibilityRole="button"
          onPress={() => onAddQuest(block.key)}
          style={({ pressed: isPressed }) => [
            styles.addRound,
            isPressed && pressed,
          ]}
        >
          <PlusIcon size={iconSizes.sm} />
        </Pressable>
      ) : null}
    </View>
  );
}

function OpenBlock({ block, isNow, onAddQuest, onToggle }: BlockRowProps) {
  const total = block.items.length;
  // Checked-off rows sink below the open ones.
  const ordered = [
    ...block.items.filter((item) => !item.done),
    ...block.items.filter((item) => item.done),
  ];
  const eyebrow = eyebrowFor(block, isNow);

  return (
    <View style={styles.openRow}>
      <BlockNode block={block} isNow={isNow} />
      <View style={[styles.card, isNow && styles.cardNow]}>
        <Pressable
          accessibilityLabel={`${block.label}, ${eyebrow}`}
          accessibilityRole="button"
          accessibilityState={{ expanded: true }}
          onPress={onToggle}
          style={({ pressed: isPressed }) => [
            styles.cardHeader,
            isPressed && pressed,
          ]}
        >
          <View style={styles.cardHeaderCopy}>
            <AppText
              color={isNow ? colors.primary : colors.textSecondary}
              style={styles.upper}
              variant="captionStrong"
            >
              {eyebrow}
            </AppText>
            <AppText
              color={isNow ? colors.primaryBright : colors.textPrimary}
              numberOfLines={2}
              variant="pill"
            >
              {block.label}
            </AppText>
          </View>
          {total > 0 ? (
            <AppText color={colors.textPrimary} variant="bodySerif">
              {doneCount(block)} / {total}
            </AppText>
          ) : null}
          <ChevronIcon
            color={colors.textSecondary}
            direction="up"
            size={iconSizes.sm}
          />
        </Pressable>

        {ordered.map((item) => (
          <ItemRow item={item} key={item.key} />
        ))}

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
            onPress={() => onAddQuest(block.key)}
            style={({ pressed: isPressed }) => [
              styles.addQuest,
              isPressed && pressed,
            ]}
          >
            <PlusIcon color={colors.primaryBright} size={iconSizes.sm} />
            <AppText color={colors.primaryBright} variant="bodySerif">
              Add quest
            </AppText>
          </Pressable>
        ) : null}
      </View>
    </View>
  );
}

function ItemRow({ item }: { item: DayPathItem }) {
  const accent = item.done ? colors.primaryDark : colors.primary;
  const trailingColor = item.done ? colors.textSecondary : colors.primary;
  const habit = item.kind === "habit";

  return (
    <View style={styles.item}>
      {habit ? (
        <RepeatIcon color={accent} size={iconSizes.sm} />
      ) : (
        <SparkIcon color={accent} size={iconSizes.sm} />
      )}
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
          variant="actionTitle"
        >
          {item.title}
        </AppText>
        {item.subtitle ? (
          <AppText color={colors.textSecondary} numberOfLines={1} variant="caption">
            {item.subtitle}
          </AppText>
        ) : null}
      </Pressable>
      {item.gainPercent !== undefined ? (
        <AppText color={trailingColor} variant="bodySerif">
          +{Math.max(1, Math.round(item.gainPercent))}%
        </AppText>
      ) : null}
      {item.streakDays ? (
        <View style={styles.streak}>
          <FlameIcon color={trailingColor} />
          <AppText color={trailingColor} variant="bodySerif">
            {formatStreakDays(item.streakDays)}
          </AppText>
        </View>
      ) : null}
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
    </View>
  );
}

const styles = StyleSheet.create({
  addQuest: {
    alignItems: "center",
    borderColor: withOpacity(colors.primary, 0.5),
    borderRadius: radius.md,
    borderStyle: "dashed",
    borderWidth: 1,
    flexDirection: "row",
    gap: spacing.sm,
    justifyContent: "center",
    marginTop: spacing.sm,
    minHeight: layout.minTouchTarget,
  },
  addRound: {
    alignItems: "center",
    backgroundColor: colors.surfaceDeep,
    borderColor: withOpacity(colors.primary, 0.45),
    borderRadius: radius.round,
    borderStyle: "dashed",
    borderWidth: 1,
    height: layout.minTouchTarget,
    justifyContent: "center",
    width: layout.minTouchTarget,
  },
  card: {
    backgroundColor: colors.surfaceCard,
    borderColor: colors.borderSoft,
    borderRadius: radius.card,
    borderWidth: 1,
    flex: 1,
    minWidth: 0,
    paddingBottom: spacing.md,
    paddingHorizontal: spacing.md,
    paddingTop: spacing.xs,
  },
  cardHeader: {
    alignItems: "center",
    flexDirection: "row",
    gap: spacing.sm,
    minHeight: layout.minTouchTarget,
    paddingVertical: spacing.sm,
  },
  cardHeaderCopy: {
    flex: 1,
    gap: spacing.xs / 2,
    minWidth: 0,
  },
  cardNow: {
    borderColor: colors.border,
  },
  closedBody: {
    alignItems: "center",
    flex: 1,
    flexDirection: "row",
    gap: spacing.md,
    minHeight: layout.minTouchTarget,
    minWidth: 0,
  },
  closedCopy: {
    flex: 1,
    gap: spacing.xs / 2,
    minWidth: 0,
  },
  closedRow: {
    alignItems: "center",
    flexDirection: "row",
    gap: spacing.sm,
  },
  emptyCopy: {
    borderTopColor: colors.divider,
    borderTopWidth: 1,
    paddingTop: spacing.md,
  },
  item: {
    alignItems: "center",
    borderTopColor: colors.divider,
    borderTopWidth: 1,
    flexDirection: "row",
    gap: spacing.sm + spacing.xs,
    paddingVertical: spacing.sm + spacing.xs,
  },
  itemBody: {
    flex: 1,
    gap: spacing.xs / 2,
    minWidth: 0,
  },
  itemTitleDone: {
    textDecorationLine: "line-through",
  },
  node: {
    alignItems: "center",
    backgroundColor: colors.backgroundSoft,
    borderColor: colors.borderSoft,
    borderRadius: radius.round,
    borderWidth: 1,
    height: NODE_SIZE,
    justifyContent: "center",
    width: NODE_SIZE,
  },
  nodeDone: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  nodeNow: {
    borderColor: colors.primary,
    borderWidth: 1.5,
    ...shadows.goldGlow,
  },
  nodePassed: {
    borderColor: colors.border,
  },
  openRow: {
    alignItems: "flex-start",
    flexDirection: "row",
    gap: spacing.md,
  },
  path: {
    gap: spacing.md,
  },
  streak: {
    alignItems: "center",
    flexDirection: "row",
    gap: spacing.xs,
  },
  /**
   * Runs from the middle of this row's node into the next row's, bridging
   * the list gap; the nodes are opaque, so it reads as passing behind them.
   */
  trail: {
    bottom: -(spacing.md + NODE_SIZE / 2),
    left: (NODE_SIZE - TRAIL_WIDTH) / 2,
    position: "absolute",
    top: NODE_SIZE / 2,
    width: TRAIL_WIDTH,
  },
  trailWalked: {
    backgroundColor: colors.primary,
    borderRadius: radius.round,
    flex: 1,
    ...shadowStyle({ color: colors.primary, opacity: 0.5, radius: 8 }),
  },
  upper: {
    textTransform: "uppercase",
  },
});
