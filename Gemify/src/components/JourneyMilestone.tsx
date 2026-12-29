import { Image } from "expo-image";
import { memo, useEffect, useMemo } from "react";
import { Pressable, StyleSheet } from "react-native";
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withTiming,
} from "react-native-reanimated";

import {
  ActiveMilestoneLabel,
  ActiveMilestoneGlow,
  ActiveMilestoneKey,
} from "@/components/ActiveMilestoneMarker";
import {
  JourneyMilestoneLabel,
  type JourneyMilestoneEmphasis,
} from "@/components/JourneyMilestoneLabel";
import {
  FOG_FADE_IN_MS,
  FOG_LIFT_DELAY_MS,
  FOG_LIFT_MS,
} from "@/components/JourneyFog";
import type { JourneyMilestoneData } from "@/data/journeyMilestones";
import { useLayoutSize } from "@/hooks/useLayoutSize";

export type JourneyMilestoneLabelSide = "left" | "right";

export type JourneyMilestoneProps = {
  animateLight?: boolean;
  emphasis?: JourneyMilestoneEmphasis;
  imageHeight: number;
  imageWidth: number;
  /** Which side of the ring the label sits on; defaults to alternating by id. */
  labelSide?: JourneyMilestoneLabelSide;
  milestone: JourneyMilestoneData;
  onPress: (milestone: JourneyMilestoneData) => void;
  position?: JourneyMilestonePosition;
  /** Quest counts, shown on the active milestone's card. */
  questProgress?: { completed: number; total: number } | null;
  /**
   * How deep in the fog this milestone sits, 0 (clear) to 1 (thick fog):
   * it fades back so the map's fog reads over it too.
   */
  veil?: number;
  /** Set while the fog lifts: the veil this milestone thins from. */
  veilFrom?: number | null;
  visibleImageLeft?: number;
  visibleImageRight?: number;
};

export type JourneyMilestonePosition = {
  x: number;
  y: number;
};

type JourneyMilestoneLayout = {
  groupHeight: number;
  groupWidth: number;
  left: number;
  ringHeight: number;
  ringWidth: number;
  top: number;
};

const BASE_PHONE_WIDTH = 390;
/**
 * Phone-tier ring size: about a sixth of the map width, so the path reads as
 * a trail of stepping stones and the labels keep room for full titles. The
 * minimum still clears a 44 pt tap target together with the hit slop.
 */
const PHONE_RING_WIDTH_RATIO = 0.18;
const PHONE_RING_MIN_WIDTH = 58;
const PHONE_RING_MAX_WIDTH = 78;
const MAP_EDGE_PADDING = 6;
const CIRCLE_ASPECT_RATIO = 1536 / 1024;
const CIRCLE_SOURCE = require("../../assets/journey/circle.png");
const CIRCLE_INACTIVE_SOURCE = require("../../assets/journey/circle-inactive.png");
const CIRCLE_PULSE_SOURCE = require("../../assets/journey/milestone_pulse.webp");
const LABEL_WIDTH = 148;
/** In thick fog a milestone keeps this much less than full opacity. */
const VEILED_FADE = 0.55;
const LABEL_RING_OVERLAP = 18;
/** The active step's ring is drawn larger so it reads first on the path. */
const ACTIVE_RING_SCALE = 1.5;

function clamp(value: number, min: number, max: number) {
  return Math.min(Math.max(value, min), max);
}

function getJourneyMilestoneLayout(
  imageHeight: number,
  imageWidth: number,
  milestone: JourneyMilestoneData,
  phone: boolean,
  position: JourneyMilestonePosition = milestone,
  scale = 1,
): JourneyMilestoneLayout {
  const responsiveScale = clamp(imageWidth / BASE_PHONE_WIDTH, 0.72, 1.22);
  const responsiveRingWidth = clamp(imageWidth * 0.32, 96, 136);
  const baseRingWidth = phone
    ? clamp(
        imageWidth * PHONE_RING_WIDTH_RATIO,
        PHONE_RING_MIN_WIDTH,
        PHONE_RING_MAX_WIDTH,
      )
    : clamp(
        Math.max(milestone.size * responsiveScale, responsiveRingWidth),
        96,
        136,
      );
  const ringWidth = baseRingWidth * scale;
  const ringHeight = ringWidth / CIRCLE_ASPECT_RATIO;
  const groupWidth = ringWidth;
  const groupHeight = ringHeight;
  const anchorX = position.x * imageWidth;
  const anchorY = position.y * imageHeight;
  const maxLeft = Math.max(
    MAP_EDGE_PADDING,
    imageWidth - groupWidth - MAP_EDGE_PADDING,
  );
  const left = clamp(
    anchorX - groupWidth / 2,
    MAP_EDGE_PADDING,
    maxLeft,
  );
  const top = clamp(
    anchorY - ringHeight / 2,
    0,
    Math.max(0, imageHeight - groupHeight),
  );

  return {
    groupHeight,
    groupWidth,
    left,
    ringHeight,
    ringWidth,
    top,
  };
}

/**
 * Memoized: the journey map renders one of these per milestone inside a
 * frequently re-rendering screen, so identical props must skip reconciling
 * the ring image and label subtree.
 */
export const JourneyMilestone = memo(function JourneyMilestone({
  animateLight = false,
  emphasis = "open",
  imageHeight,
  imageWidth,
  labelSide: labelSideProp,
  milestone,
  onPress,
  position,
  questProgress,
  veil = 0,
  veilFrom = null,
  visibleImageLeft = 0,
  visibleImageRight = imageWidth,
}: JourneyMilestoneProps) {
  const { phone } = useLayoutSize();
  const reducedMotion = useReducedMotion();
  const veilAmount = useSharedValue(veilFrom ?? veil);

  // Follows the map's fog: fades in with it, and thins in step as it lifts.
  useEffect(() => {
    if (reducedMotion) {
      veilAmount.value = veil;
      return;
    }
    if (veilFrom === null) {
      veilAmount.value = withTiming(veil, { duration: FOG_FADE_IN_MS });
      return;
    }
    veilAmount.value = veilFrom;
    veilAmount.value = withDelay(
      FOG_LIFT_DELAY_MS,
      withTiming(veil, { duration: FOG_LIFT_MS, easing: Easing.out(Easing.cubic) }),
    );
  }, [reducedMotion, veil, veilAmount, veilFrom]);

  const veilStyle = useAnimatedStyle(() => ({
    opacity: 1 - veilAmount.value * VEILED_FADE,
  }));
  const active = emphasis === "active";
  const showPulse = animateLight && emphasis !== "completed" && !reducedMotion;

  const {
    groupHeight,
    groupWidth,
    left,
    ringHeight,
    ringWidth,
    top,
  } = useMemo(
    () =>
      getJourneyMilestoneLayout(
        imageHeight,
        imageWidth,
        milestone,
        phone,
        position,
        active ? ACTIVE_RING_SCALE : 1,
      ),
    [active, imageHeight, imageWidth, milestone, phone, position],
  );

  const labelSide =
    labelSideProp ?? (milestone.id % 2 === 0 ? "left" : "right");
  const labelPosition =
    labelSide === "left"
      ? { right: groupWidth - LABEL_RING_OVERLAP }
      : { left: groupWidth - LABEL_RING_OVERLAP };
  // Let the label use all the space between the ring and the map edge so
  // longer titles stay untruncated when the screen is wide enough.
  const availableLabelWidth =
    labelSide === "left"
      ? left + LABEL_RING_OVERLAP -
        (phone ? visibleImageLeft : 0) -
        MAP_EDGE_PADDING
      : (phone ? visibleImageRight : imageWidth) -
        (left + groupWidth) +
        LABEL_RING_OVERLAP -
        MAP_EDGE_PADDING;
  // Phone labels wrap inside the visible viewport, even when the cover-sized
  // map extends beyond the screen on narrow devices.
  const labelWidth = phone
    ? Math.max(0, availableLabelWidth)
    : Math.max(LABEL_WIDTH, availableLabelWidth);

  return (
    <Animated.View
      style={[
        veilStyle,
        styles.group,
        {
          left,
          pointerEvents: "box-none",
          top,
          width: groupWidth,
          height: groupHeight,
          // The active step draws over its neighbours' labels and rings.
          zIndex: active ? 40 : 20 - milestone.id,
        },
      ]}
    >
      {active ? (
        <ActiveMilestoneGlow ringHeight={ringHeight} ringWidth={ringWidth} />
      ) : (
        <JourneyMilestoneLabel
          emphasis={emphasis}
          number={milestone.id}
          phone={phone}
          side={labelSide}
          style={[
            phone ? styles.labelPhone : styles.label,
            labelPosition,
            { width: labelWidth },
          ]}
          subtitle={milestone.subtitle}
          title={milestone.title}
        />
      )}

      <Pressable
        accessibilityHint="Open milestone details"
        accessibilityLabel={`Milestone ${milestone.id}: ${milestone.title}`}
        accessibilityRole="button"
        accessibilityState={{ selected: milestone.active }}
        hitSlop={8}
        onPress={() => onPress(milestone)}
        style={({ pressed }) => [
          styles.pressable,
          {
            width: groupWidth,
            height: groupHeight,
            opacity: pressed ? 0.78 : 1,
            transform: [{ scale: pressed ? 0.988 : 1 }],
          },
        ]}
      >
        <Image
          autoplay={showPulse}
          contentFit="contain"
          source={
            emphasis === "completed"
              ? CIRCLE_INACTIVE_SOURCE
              : showPulse
                ? CIRCLE_PULSE_SOURCE
                : CIRCLE_SOURCE
          }
          style={{ width: ringWidth, height: ringHeight }}
          useAppleWebpCodec={false}
        />
      </Pressable>

      {active ? (
        <>
          <ActiveMilestoneKey ringHeight={ringHeight} ringWidth={ringWidth} />
          <ActiveMilestoneLabel
            onPress={() => onPress(milestone)}
            questProgress={questProgress}
            side={labelSide}
            style={[labelPosition, { width: labelWidth }]}
            title={milestone.title}
          />
        </>
      ) : null}
    </Animated.View>
  );
});

const styles = StyleSheet.create({
  group: {
    position: "absolute",
    overflow: "visible",
  },
  label: {
    position: "absolute",
    top: "50%",
    marginTop: -20,
  },
  /**
   * Phone labels wrap to any height: the label spans the ring's height and
   * centres its content, so extra lines overflow evenly above and below.
   */
  labelPhone: {
    position: "absolute",
    top: 0,
    bottom: 0,
  },
  pressable: {
    alignItems: "center",
    justifyContent: "center",
    overflow: "visible",
  },
});
