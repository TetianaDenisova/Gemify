import { useEffect, useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import Animated, {
  cancelAnimation,
  Easing,
  interpolate,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withTiming,
} from "react-native-reanimated";
import Svg, {
  Circle,
  Defs,
  Ellipse,
  LinearGradient,
  Path,
  RadialGradient,
  Rect,
  Stop,
} from "react-native-svg";

import { AppText, ProgressBar } from "@/shared/components";
import { colors } from "@/theme/colors";
import { fonts, withOpacity } from "@/theme/theme";

// NOTE: These pieces render inside the zoomable journey-map canvas, so their
// sizes follow the ring (the board's coordinate space) rather than the app
// type and spacing scales — the same exception JourneyMilestoneLabel makes.

/** Glow under the ring, relative to the ring's size. */
const GLOW_WIDTH_RATIO = 1.3;
const GLOW_HEIGHT_RATIO = 0.83;
const GLOW_PERIOD = 3000;

/** The key is drawn in a 24 × 52 box and scaled to the ring. */
const KEY_ASPECT = 52 / 24;
const KEY_WIDTH_RATIO = 0.185;
/** The key's lowest point sits this far down the ring art (just above the stone). */
const KEY_BOTTOM_RATIO = 0.11;
const KEY_BOB_DISTANCE = 5;
const KEY_BOB_HALF_PERIOD = 1200;
/** Warm reflection of the key on the stone. */
const REFLECTION_WIDTH_RATIO = 0.22;
const REFLECTION_HEIGHT_RATIO = 0.11;
const REFLECTION_CENTER_Y_RATIO = 0.43;

const CARD_WIDTH = 170;
const CARD_GAP = 3;
const CARD_EDGE_PADDING = 6;

type RingSize = { ringHeight: number; ringWidth: number };

/** Soft gold light that breathes under the active milestone's stone. */
export function ActiveMilestoneGlow({ ringHeight, ringWidth }: RingSize) {
  const reducedMotion = useReducedMotion();
  const breath = useSharedValue(0.5);

  useEffect(() => {
    if (reducedMotion) return;
    breath.value = 0;
    breath.value = withRepeat(
      withTiming(1, {
        duration: GLOW_PERIOD / 2,
        easing: Easing.inOut(Easing.sin),
      }),
      -1,
      true,
    );
    return () => cancelAnimation(breath);
  }, [breath, reducedMotion]);

  const style = useAnimatedStyle(() => ({
    opacity: interpolate(breath.value, [0, 1], [0.6, 1]),
    transform: [{ scale: interpolate(breath.value, [0, 1], [0.9, 1.08]) }],
  }));

  const width = ringWidth * GLOW_WIDTH_RATIO;
  const height = ringHeight * GLOW_HEIGHT_RATIO;

  return (
    <Animated.View
      style={[
        styles.layer,
        {
          left: (ringWidth - width) / 2,
          top: (ringHeight - height) / 2,
          width,
          height,
          pointerEvents: "none",
        },
        style,
      ]}
    >
      <Svg height={height} width={width}>
        <Defs>
          <RadialGradient cx="50%" cy="50%" id="activeMilestoneGlow" r="50%">
            <Stop offset="0" stopColor={colors.primaryBright} stopOpacity={0.55} />
            <Stop offset="0.6" stopColor={colors.primary} stopOpacity={0.2} />
            <Stop offset="1" stopColor={colors.primary} stopOpacity={0} />
          </RadialGradient>
        </Defs>
        <Ellipse
          cx={width / 2}
          cy={height / 2}
          fill="url(#activeMilestoneGlow)"
          rx={width / 2}
          ry={height / 2}
        />
      </Svg>
    </Animated.View>
  );
}

/**
 * The "you are here" token: a small golden key hopping above the stone, with
 * its warm reflection on the stone breathing in step.
 */
export function ActiveMilestoneKey({ ringHeight, ringWidth }: RingSize) {
  const reducedMotion = useReducedMotion();
  const hop = useSharedValue(0);

  useEffect(() => {
    if (reducedMotion) return;
    hop.value = withRepeat(
      withTiming(1, {
        duration: KEY_BOB_HALF_PERIOD,
        easing: Easing.inOut(Easing.sin),
      }),
      -1,
      true,
    );
    return () => cancelAnimation(hop);
  }, [hop, reducedMotion]);

  const keyStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: -hop.value * KEY_BOB_DISTANCE }],
  }));
  const reflectionStyle = useAnimatedStyle(() => ({
    opacity: interpolate(hop.value, [0, 1], [0.55, 0.3]),
    transform: [{ scale: interpolate(hop.value, [0, 1], [1, 0.75]) }],
  }));

  const keyWidth = ringWidth * KEY_WIDTH_RATIO;
  const keyHeight = keyWidth * KEY_ASPECT;
  const keyTop = ringHeight * KEY_BOTTOM_RATIO - keyHeight;
  const haloWidth = keyWidth * 2.6;
  const haloHeight = keyHeight * 1.4;
  const reflectionWidth = ringWidth * REFLECTION_WIDTH_RATIO;
  const reflectionHeight = ringHeight * REFLECTION_HEIGHT_RATIO;

  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[styles.overlay, { pointerEvents: "none" }]}
    >
      <Animated.View
        style={[
          styles.layer,
          {
            left: (ringWidth - reflectionWidth) / 2,
            top: ringHeight * REFLECTION_CENTER_Y_RATIO - reflectionHeight / 2,
            width: reflectionWidth,
            height: reflectionHeight,
          },
          reflectionStyle,
        ]}
      >
        <Svg height={reflectionHeight} width={reflectionWidth}>
          <Defs>
            <RadialGradient cx="50%" cy="50%" id="activeMilestoneReflection" r="50%">
              <Stop offset="0" stopColor={colors.primaryBright} stopOpacity={0.9} />
              <Stop offset="1" stopColor={colors.primaryBright} stopOpacity={0} />
            </RadialGradient>
          </Defs>
          <Ellipse
            cx={reflectionWidth / 2}
            cy={reflectionHeight / 2}
            fill="url(#activeMilestoneReflection)"
            rx={reflectionWidth / 2}
            ry={reflectionHeight / 2}
          />
        </Svg>
      </Animated.View>

      <Animated.View
        style={[
          styles.layer,
          {
            left: (ringWidth - haloWidth) / 2,
            top: keyTop - (haloHeight - keyHeight) / 2,
            width: haloWidth,
            height: haloHeight,
          },
          keyStyle,
        ]}
      >
        <Svg height={haloHeight} width={haloWidth}>
          <Defs>
            <RadialGradient cx="50%" cy="50%" id="activeMilestoneKeyHalo" r="50%">
              <Stop offset="0" stopColor={colors.primaryBright} stopOpacity={0.45} />
              <Stop offset="1" stopColor={colors.primaryBright} stopOpacity={0} />
            </RadialGradient>
          </Defs>
          <Ellipse
            cx={haloWidth / 2}
            cy={haloHeight / 2}
            fill="url(#activeMilestoneKeyHalo)"
            rx={haloWidth / 2}
            ry={haloHeight / 2}
          />
        </Svg>
        <View
          style={[
            styles.layer,
            {
              left: (haloWidth - keyWidth) / 2,
              top: (haloHeight - keyHeight) / 2,
            },
          ]}
        >
          <Svg height={keyHeight} viewBox="0 0 24 52" width={keyWidth}>
            <Defs>
              <LinearGradient id="activeMilestoneKeyGold" x1="0" x2="1" y1="0" y2="1">
                <Stop offset="0" stopColor={colors.textPrimary} />
                <Stop offset="0.5" stopColor={colors.primary} />
                <Stop offset="1" stopColor={colors.primaryDark} />
              </LinearGradient>
            </Defs>
            <Circle
              cx={12}
              cy={10}
              fill="none"
              r={8}
              stroke="url(#activeMilestoneKeyGold)"
              strokeWidth={3}
            />
            <Path
              d="M12 5l1.4 3.6L17 10l-3.6 1.4L12 15l-1.4-3.6L7 10l3.6-1.4z"
              fill={colors.primaryBright}
            />
            <Rect
              fill="url(#activeMilestoneKeyGold)"
              height={30}
              rx={1.5}
              width={3}
              x={10.5}
              y={18}
            />
            <Path
              d="M13 38h6v3h-6zM13 44h4v3h-4z"
              fill="url(#activeMilestoneKeyGold)"
            />
          </Svg>
        </View>
      </Animated.View>
    </View>
  );
}

export type ActiveMilestoneCardProps = {
  /** The milestone group's left edge on the map, to keep the card on screen. */
  groupLeft: number;
  /** The milestone group's top edge on the map, to keep the card on the map. */
  groupTop: number;
  groupWidth: number;
  /** The map's height: a card that would run past it goes above the key. */
  mapHeight: number;
  onPress: () => void;
  questProgress?: { completed: number; total: number } | null;
  ringHeight: number;
  ringWidth: number;
  title: string;
  visibleLeft: number;
  visibleRight: number;
};

/**
 * Title and quest progress on a dark gold-rimmed card under the stone — or
 * above the key when the stone sits too close to the map's bottom edge.
 */
export function ActiveMilestoneCard({
  groupLeft,
  groupTop,
  groupWidth,
  mapHeight,
  onPress,
  questProgress,
  ringHeight,
  ringWidth,
  title,
  visibleLeft,
  visibleRight,
}: ActiveMilestoneCardProps) {
  const [cardHeight, setCardHeight] = useState(0);
  const belowTop = ringHeight + CARD_GAP;
  const fitsBelow =
    groupTop + belowTop + cardHeight <= mapHeight - CARD_EDGE_PADDING;
  const keyHeight = ringWidth * KEY_WIDTH_RATIO * KEY_ASPECT;
  const keyTop = ringHeight * KEY_BOTTOM_RATIO - keyHeight - KEY_BOB_DISTANCE;
  const cardTop = fitsBelow
    ? belowTop
    : Math.max(
        keyTop - CARD_GAP - cardHeight,
        CARD_EDGE_PADDING - groupTop,
      );
  const centeredLeft = groupLeft + (groupWidth - CARD_WIDTH) / 2;
  const maxLeft = Math.max(
    visibleLeft + CARD_EDGE_PADDING,
    visibleRight - CARD_WIDTH - CARD_EDGE_PADDING,
  );
  const cardLeft =
    Math.min(Math.max(centeredLeft, visibleLeft + CARD_EDGE_PADDING), maxLeft) -
    groupLeft;
  const showProgress = questProgress != null && questProgress.total > 0;

  return (
    <Pressable
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      onLayout={(event) => setCardHeight(event.nativeEvent.layout.height)}
      onPress={onPress}
      style={({ pressed }) => [
        styles.card,
        { left: cardLeft, top: cardTop },
        pressed && styles.cardPressed,
      ]}
    >
      <AppText style={styles.cardTitle}>{title}</AppText>
      {showProgress ? (
        <>
          <ProgressBar
            height={5}
            style={styles.cardProgress}
            trackColor={withOpacity(colors.primary, 0.18)}
            value={(questProgress.completed / questProgress.total) * 100}
          />
          <AppText style={styles.cardCaption}>
            {questProgress.completed} of {questProgress.total} quests
          </AppText>
        </>
      ) : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  overlay: {
    ...StyleSheet.absoluteFill,
    overflow: "visible",
  },
  layer: {
    position: "absolute",
  },
  card: {
    position: "absolute",
    width: CARD_WIDTH,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: withOpacity(colors.primary, 0.6),
    backgroundColor: withOpacity(colors.background, 0.8),
  },
  cardPressed: {
    opacity: 0.8,
  },
  cardTitle: {
    color: colors.primaryBright,
    fontFamily: fonts.serif,
    fontSize: 14,
    fontWeight: "700",
    lineHeight: 17,
  },
  cardProgress: {
    marginTop: 6,
  },
  cardCaption: {
    marginTop: 4,
    color: colors.textSecondary,
    fontSize: 11,
    lineHeight: 14,
  },
});
