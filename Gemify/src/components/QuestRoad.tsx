import type { ReactNode } from "react";
import { Pressable, StyleSheet, View } from "react-native";

import { AppText } from "@/shared/components";
import { colors } from "@/theme/colors";
import {
  layout,
  pressed,
  radius,
  shadowStyle,
  spacing,
  withOpacity,
} from "@/theme/theme";

/** Round node of a stop; its slot is padded out to the touch target. */
const NODE_SIZE = 35;
/** A small stop's node — half the size, on the same line. */
const SMALL_NODE_SIZE = NODE_SIZE / 2;
const DOT_SIZE = 3;
/** An open (not yet accepted) quest's node: a plain bead on the road. */
const OPEN_NODE_SIZE = 12;
/** Dots in each connector; they spread over whatever height the stop has. */
const CONNECTOR_DOTS = 5;
/** Enough dots for any screen; the spacer clips what it doesn't need. */
const SPACER_DOTS = 80;
const SPACER_DOT_GAP = 7;

/**
 * Look of a stop's round node:
 * - `quest`: an open quest (gold spark) · `accepted`: scheduled (bright ring)
 * - `open`: an open quest waiting to be accepted (small gold bead)
 * - `done`: checked off (gold fill) · `add`: dashed "add a stop"
 * - `goal`: the milestone at the end of the road · `goalReached`: it is closed
 */
export type RoadNodeVariant =
  | "quest"
  | "accepted"
  | "open"
  | "done"
  | "add"
  | "goal"
  | "goalReached";

export type RoadStopProps = {
  /** Label of the stop's body, which opens it. */
  accessibilityLabel?: string;
  /** Line under the title. */
  caption?: ReactNode;
  /** What sits inside the round node. */
  icon: ReactNode;
  /** The last stop draws no connector below its node. */
  last?: boolean;
  /**
   * Makes the node its own button (e.g. the check of a scheduled quest),
   * separate from the body's onPress.
   */
  nodeAction?: { accessibilityLabel: string; onPress: () => void };
  /** Half-size node, for stops that step back (e.g. checked-off quests). */
  small?: boolean;
  onPress?: () => void;
  /** Strike a `done` stop's title through (default); off for summaries. */
  strikeTitle?: boolean;
  /** Title copy, or a custom title element. */
  title: ReactNode;
  /** Control at the end of the stop (ACCEPT pill, tag, check). */
  trailing?: ReactNode;
  variant: RoadNodeVariant;
};

/** Short dotted segment joining one node to the next. */
function Connector() {
  return (
    <View style={styles.connector}>
      {Array.from({ length: CONNECTOR_DOTS }, (_, index) => (
        <View key={index} style={styles.dot} />
      ))}
    </View>
  );
}

/**
 * One stop on the milestone's road: a round node on a dotted line, the stop's
 * title and caption, and an optional control at the end.
 */
export function RoadStop({
  accessibilityLabel,
  caption,
  icon,
  last = false,
  nodeAction,
  onPress,
  small = false,
  strikeTitle = true,
  title,
  trailing,
  variant,
}: RoadStopProps) {
  const node = (
    <View
      style={[styles.node, small && styles.nodeSmall, nodeStyles[variant]]}
    >
      {icon}
    </View>
  );
  // A fixed-width slot keeps smaller nodes centred on the road.
  const nodeSlot = nodeAction ? (
    <Pressable
      accessibilityLabel={nodeAction.accessibilityLabel}
      accessibilityRole="checkbox"
      accessibilityState={{ checked: false }}
      hitSlop={(layout.minTouchTarget - NODE_SIZE) / 2}
      onPress={nodeAction.onPress}
      style={({ pressed: isPressed }) => [
        styles.nodeSlot,
        isPressed && pressed,
      ]}
    >
      {node}
    </Pressable>
  ) : (
    <View style={styles.nodeSlot}>{node}</View>
  );

  const body = (
    <>
      {/* With its own action the node sits outside the body pressable —
          nested <button> elements are invalid HTML on web. */}
      {nodeAction ? null : nodeSlot}
      <View style={styles.copy}>
        {typeof title === "string" ? (
          <AppText
            color={titleColor[variant]}
            numberOfLines={2}
            style={variant === "done" && strikeTitle && styles.titleDone}
            variant={variant === "goal" || variant === "goalReached" ? "pill" : "actionTitle"}
          >
            {title}
          </AppText>
        ) : (
          title
        )}
        {typeof caption === "string" ? (
          <AppText color={colors.textMuted} numberOfLines={1} variant="caption">
            {caption}
          </AppText>
        ) : (
          caption
        )}
      </View>
    </>
  );

  return (
    <View style={styles.stop}>
      {last ? null : (
        <View pointerEvents="none" style={styles.rail}>
          <Connector />
        </View>
      )}
      <View style={[styles.row, !last && styles.rowSpaced]}>
        {nodeAction ? nodeSlot : null}
        {/* The trailing control is a sibling of the body pressable — nested
            <button> elements are invalid HTML on web. */}
        {onPress ? (
          <Pressable
            accessibilityLabel={accessibilityLabel}
            accessibilityRole="button"
            onPress={onPress}
            style={({ pressed: isPressed }) => [
              styles.body,
              isPressed && pressed,
            ]}
          >
            {body}
          </Pressable>
        ) : (
          <View style={styles.body}>{body}</View>
        )}
        {trailing}
      </View>
    </View>
  );
}

/** The road itself: stops stacked top to bottom on one dotted line. */
export function QuestRoad({ children }: { children: ReactNode }) {
  return <View style={styles.road}>{children}</View>;
}

/**
 * Stretch of empty road that takes up the leftover height, so the stop after
 * it (the milestone) sits at the bottom of the screen. Its dots keep a fixed
 * rhythm and are clipped, however long it gets.
 */
export function RoadSpacer() {
  return (
    <View pointerEvents="none" style={styles.spacer}>
      <View style={styles.spacerRail}>
        {Array.from({ length: SPACER_DOTS }, (_, index) => (
          <View key={index} style={styles.dot} />
        ))}
      </View>
    </View>
  );
}

const titleColor: Record<RoadNodeVariant, string> = {
  accepted: colors.textPrimary,
  add: colors.primary,
  done: colors.textSecondary,
  goal: colors.textSecondary,
  goalReached: colors.primaryBright,
  open: colors.textPrimary,
  quest: colors.textPrimary,
};

const nodeStyles = StyleSheet.create({
  /** A scheduled quest's check ring: bright and glowing so it reads as tappable. */
  accepted: {
    ...shadowStyle({
      color: colors.primary,
      elevation: 6,
      opacity: 0.6,
      radius: 10,
    }),
    backgroundColor: withOpacity(colors.primary, 0.16),
    borderColor: colors.primaryBright,
    borderWidth: 2,
  },
  add: {
    backgroundColor: colors.background,
    borderColor: withOpacity(colors.primary, 0.5),
    borderStyle: "dashed",
  },
  // Done stops step back: neutral, no gold — the gold belongs to what's ahead.
  done: {
    backgroundColor: withOpacity(colors.textPrimary, 0.06),
    borderColor: withOpacity(colors.textPrimary, 0.3),
  },
  // The milestone is no round stop: its icon (a gem) is the whole node.
  goal: {
    borderWidth: 0,
  },
  goalReached: {
    borderWidth: 0,
  },
  /** A glowing gold bead: small next to the accepted rings, but bright. */
  open: {
    ...shadowStyle({
      color: colors.primary,
      elevation: 4,
      opacity: 0.8,
      radius: 6,
    }),
    backgroundColor: colors.primaryBright,
    borderColor: withOpacity(colors.primaryBright, 0.35),
    borderWidth: 3,
    height: OPEN_NODE_SIZE,
    width: OPEN_NODE_SIZE,
  },
  /** An open quest glows like a scheduled one; only its calendar sets it apart. */
  quest: {
    ...shadowStyle({
      color: colors.primary,
      elevation: 6,
      opacity: 0.6,
      radius: 10,
    }),
    backgroundColor: withOpacity(colors.primary, 0.16),
    borderColor: colors.primaryBright,
    borderWidth: 2,
  },
});

const styles = StyleSheet.create({
  road: {
    flexGrow: 1,
    marginTop: spacing.md,
  },
  /**
   * Sized only by the free height (basis 0); the dots are laid over it
   * absolutely, so they never make the spacer taller than the room it has.
   */
  spacer: {
    flexBasis: 0,
    flexGrow: 1,
    minHeight: spacing.lg,
    overflow: "hidden",
  },
  spacerRail: {
    alignItems: "center",
    bottom: 0,
    gap: SPACER_DOT_GAP,
    left: 0,
    paddingBottom: spacing.xs,
    position: "absolute",
    top: 0,
    width: NODE_SIZE,
  },
  stop: {
    position: "relative",
  },
  /** Runs from under this node down to the top of the next one. */
  rail: {
    alignItems: "center",
    bottom: 0,
    left: 0,
    paddingBottom: spacing.xs,
    paddingTop: NODE_SIZE + spacing.xs,
    position: "absolute",
    top: 0,
    width: NODE_SIZE,
  },
  connector: {
    alignItems: "center",
    flex: 1,
    justifyContent: "space-evenly",
  },
  dot: {
    backgroundColor: withOpacity(colors.primary, 0.5),
    borderRadius: radius.round,
    height: DOT_SIZE,
    width: DOT_SIZE,
  },
  row: {
    alignItems: "center",
    flexDirection: "row",
    gap: spacing.md,
  },
  rowSpaced: {
    paddingBottom: spacing.lg,
  },
  body: {
    alignItems: "center",
    flex: 1,
    flexDirection: "row",
    gap: spacing.md,
    minHeight: layout.minTouchTarget,
    minWidth: 0,
  },
  nodeSlot: {
    alignItems: "center",
    width: NODE_SIZE,
  },
  node: {
    alignItems: "center",
    borderRadius: radius.round,
    borderWidth: 1.5,
    height: NODE_SIZE,
    justifyContent: "center",
    width: NODE_SIZE,
  },
  nodeSmall: {
    height: SMALL_NODE_SIZE,
    width: SMALL_NODE_SIZE,
  },
  copy: {
    flex: 1,
    gap: spacing.xs / 2,
    minWidth: 0,
  },
  titleDone: {
    textDecorationLine: "line-through",
  },
});
