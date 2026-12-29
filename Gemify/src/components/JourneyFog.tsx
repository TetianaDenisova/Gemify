import { memo, useEffect, useMemo } from "react";
import { StyleSheet } from "react-native";
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withTiming,
  type SharedValue,
} from "react-native-reanimated";
import Svg, {
  Defs,
  Ellipse,
  LinearGradient,
  RadialGradient,
  Rect,
  Stop,
} from "react-native-svg";

import type { FogLevel } from "@/domain/fog";
import { colors } from "@/theme/colors";

/** How much of the full fog each level shows (thick = the whole veil). */
export const FOG_LEVEL_DENSITY: Record<FogLevel, number> = { 0: 0, 1: 0.42, 2: 1 };
/** Veil opacity at the top of the map and where it starts to thin out. */
const VEIL_TOP_OPACITY = 0.78;
const VEIL_FADE_OPACITY = 0.55;
/** Shortest band over which the veil thins out to nothing. */
const MIN_FADE_BAND = 80;
/**
 * The veil starts thinning this far (px) above the active milestone, so it
 * glimmers through a lighter haze instead of a cut-out hole.
 */
const FOCUS_FADE_LEAD = 240;
/** Wisps: one per this many px of fog, within the bounds below. */
const WISP_SPACING = 160;
const MIN_WISPS = 3;
const MAX_WISPS = 16;
const WISP_WIDTH = 0.85;
const WISP_ASPECT = 0.47;
const WISP_OPACITY = 0.5;
const WISP_DRIFT = 26;
const WISP_MIN_PERIOD = 15000;
/** How far the wisps part to the sides while the fog lifts. */
const WISP_PART_DISTANCE = 240;
export const FOG_FADE_IN_MS = 900;
/** The lifting: a short beat on the old fog, then it thins and parts. */
export const FOG_LIFT_DELAY_MS = 500;
export const FOG_LIFT_MS = 2600;
const REFORM_MS = 1800;

export type JourneyFogProps = {
  /** Map coordinates (px) of the active milestone's centre, if any. */
  focus: { x: number; y: number } | null;
  /** Map y (px) where the fog has thinned to nothing. */
  clearY: number;
  imageWidth: number;
  level: FogLevel;
  /** A thicker level to lift from (plays the lifting), or null. */
  liftedFrom: FogLevel | null;
  visibleImageLeft: number;
  visibleImageRight: number;
};

type Wisp = {
  delay: number;
  height: number;
  left: number;
  opacity: number;
  period: number;
  side: 1 | -1;
  top: number;
  width: number;
};

function layoutWisps(
  clearY: number,
  visibleLeft: number,
  visibleRight: number,
): Wisp[] {
  const visibleWidth = Math.max(visibleRight - visibleLeft, 1);
  const count = Math.min(
    MAX_WISPS,
    Math.max(MIN_WISPS, Math.round(clearY / WISP_SPACING)),
  );
  const width = visibleWidth * WISP_WIDTH;
  const height = width * WISP_ASPECT;

  return Array.from({ length: count }, (_, index) => {
    const side = index % 2 === 0 ? -1 : 1;
    const centreY = ((index + 0.5) / count) * clearY * 0.92;
    // Wisps thin out toward the clear road below.
    const depth = centreY / Math.max(clearY, 1);
    return {
      delay: (index * 1300) % 5000,
      height,
      left:
        visibleLeft +
        visibleWidth * (side === -1 ? -0.22 : 0.38) +
        ((index * 37) % 5) * 6,
      opacity: WISP_OPACITY * (1 - depth ** 3 * 0.6),
      period: WISP_MIN_PERIOD + ((index * 2300) % 7000),
      side,
      top: centreY - height / 2,
      width,
    };
  });
}

const FogWisp = memo(function FogWisp({
  index,
  parting,
  reducedMotion,
  wisp,
}: {
  index: number;
  parting: SharedValue<number>;
  reducedMotion: boolean;
  wisp: Wisp;
}) {
  const drift = useSharedValue(0);

  useEffect(() => {
    if (reducedMotion) return;
    const half = { duration: wisp.period / 2, easing: Easing.inOut(Easing.sin) };
    drift.value = withDelay(
      wisp.delay,
      withRepeat(withSequence(withTiming(1, half), withTiming(0, half)), -1),
    );
  }, [drift, reducedMotion, wisp.delay, wisp.period]);

  const style = useAnimatedStyle(() => ({
    opacity: 1 - parting.value,
    transform: [
      {
        translateX:
          drift.value * WISP_DRIFT * wisp.side +
          parting.value * WISP_PART_DISTANCE * wisp.side,
      },
    ],
  }));

  const gradientId = `fogWisp${index}`;
  return (
    <Animated.View
      style={[
        styles.wisp,
        { height: wisp.height, left: wisp.left, top: wisp.top, width: wisp.width },
        style,
      ]}
    >
      <Svg height={wisp.height} width={wisp.width}>
        <Defs>
          <RadialGradient cx="50%" cy="50%" id={gradientId} rx="50%" ry="50%">
            <Stop offset="0" stopColor={colors.fogWisp} stopOpacity={wisp.opacity} />
            <Stop offset="1" stopColor={colors.fogWisp} stopOpacity={0} />
          </RadialGradient>
        </Defs>
        <Ellipse
          cx={wisp.width / 2}
          cy={wisp.height / 2}
          fill={`url(#${gradientId})`}
          rx={wisp.width / 2}
          ry={wisp.height / 2}
        />
      </Svg>
    </Animated.View>
  );
});

/**
 * The inactivity fog drawn over the journey map art, below the milestones:
 * markers, numbers and labels stay fully visible and tappable above it.
 * Thick fog is the full veil; light fog is the same veil, thinner. It thins
 * out toward `clearY` so the road already walked stays in view.
 */
export function JourneyFog({
  clearY,
  focus,
  imageWidth,
  level,
  liftedFrom,
  visibleImageLeft,
  visibleImageRight,
}: JourneyFogProps) {
  const reducedMotion = useReducedMotion();
  const density = useSharedValue(0);
  const parting = useSharedValue(0);

  useEffect(() => {
    const target = FOG_LEVEL_DENSITY[level];
    if (reducedMotion) {
      density.value = target;
      parting.value = 0;
      return;
    }
    if (liftedFrom === null) {
      density.value = withTiming(target, { duration: FOG_FADE_IN_MS });
      return;
    }
    density.value = FOG_LEVEL_DENSITY[liftedFrom];
    density.value = withDelay(
      FOG_LIFT_DELAY_MS,
      withTiming(target, { duration: FOG_LIFT_MS, easing: Easing.out(Easing.cubic) }),
    );
    parting.value = 0;
    parting.value = withDelay(
      FOG_LIFT_DELAY_MS,
      withSequence(
        withTiming(1, { duration: FOG_LIFT_MS, easing: Easing.out(Easing.cubic) }),
        withTiming(0, { duration: REFORM_MS }),
      ),
    );
  }, [density, level, liftedFrom, parting, reducedMotion]);

  const fogStyle = useAnimatedStyle(() => ({ opacity: density.value }));

  const wisps = useMemo(
    () => layoutWisps(clearY, visibleImageLeft, visibleImageRight),
    [clearY, visibleImageLeft, visibleImageRight],
  );

  if (clearY <= 0 || imageWidth <= 0) return null;

  const fadeStartY = Math.min(
    Math.max((focus?.y ?? clearY) - FOCUS_FADE_LEAD, 0),
    clearY - MIN_FADE_BAND,
  );
  const fadeStart = Math.max(fadeStartY, 0) / clearY;

  return (
    <Animated.View
      style={[styles.fog, { height: clearY, width: imageWidth }, fogStyle]}
    >
      <Svg height={clearY} width={imageWidth}>
        <Defs>
          <LinearGradient id="fogVeil" x1="0" x2="0" y1="0" y2="1">
            <Stop offset="0" stopColor={colors.fog} stopOpacity={VEIL_TOP_OPACITY} />
            <Stop
              offset={fadeStart}
              stopColor={colors.fog}
              stopOpacity={VEIL_FADE_OPACITY}
            />
            <Stop offset="1" stopColor={colors.fog} stopOpacity={0} />
          </LinearGradient>
        </Defs>
        <Rect
          fill="url(#fogVeil)"
          height={clearY}
          width={imageWidth}
        />
      </Svg>

      {wisps.map((wisp, index) => (
        <FogWisp
          index={index}
          key={index}
          parting={parting}
          reducedMotion={reducedMotion}
          wisp={wisp}
        />
      ))}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  fog: {
    left: 0,
    overflow: "hidden",
    pointerEvents: "none",
    position: "absolute",
    top: 0,
  },
  wisp: {
    position: "absolute",
  },
});
