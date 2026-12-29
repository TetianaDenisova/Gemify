import { LinearGradient } from "expo-linear-gradient";
import { useEffect } from "react";
import { StyleSheet, View } from "react-native";
import Animated, {
  Easing,
  Extrapolation,
  interpolate,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withTiming,
  type SharedValue,
} from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Svg, { Circle, Ellipse } from "react-native-svg";

import { useLayoutSize } from "@/hooks/useLayoutSize";
import { colors } from "@/theme/colors";
import { withOpacity } from "@/theme/theme";

const PORTAL_BACKGROUND = require("../../../assets/dreams/entering.png");
const FEELING_BACKGROUND = require("../../../assets/state/state_background.png");

/** Pixel size of entering.png — the glow below is drawn in its coordinates. */
const ART_WIDTH = 941;
const ART_HEIGHT = 1672;
const RING = { cx: 472, cy: 921, rx: 356, ry: 407 };
const STARS = Array.from({ length: 22 }, (_, index) => ({
  cx: 110 + ((index * 197) % 730),
  cy: 70 + ((index * 131) % 620),
  r: 1.6 + (index % 3),
}));

/** Y of the figure's feet in entering.png; below it is only dark water. */
const FEET_Y = 1400;

/** Share of a phone's width the ring takes up, so it is never cropped. */
const RING_SHARE = 0.8;
/** Share of a phone's width for a text field that fits inside the ring. */
export const PORTAL_FIELD_SHARE = 0.64;

/** Full-bleed art is drawn this much larger, so it has room to pan. */
const OVERSCAN = 1.05;
/** Share of the screen width the art moves per step. */
const PAN_PER_STEP = 0.015;
const PHOTO_STEP = 2;
const FEELING_STEP = 3;
const PORTAL_DIM = 0.45;
const CLEAR = withOpacity(colors.background, 0);

/**
 * Where entering.png sits. Phones fit the ring to the width and hang the art
 * from the top, which keeps the figure above the hint; wider screens cover.
 */
function portalFrame(
  phone: boolean,
  width: number,
  height: number,
  topInset: number,
) {
  const scale = phone
    ? (width * RING_SHARE) / (RING.rx * 2)
    : Math.max(width / ART_WIDTH, height / ART_HEIGHT) * OVERSCAN;
  return {
    height: ART_HEIGHT * scale,
    left: width / 2 - RING.cx * scale,
    top: phone ? topInset : (height - ART_HEIGHT * scale) / 2,
    width: ART_WIDTH * scale,
  };
}
const BREATH_MS = 2300;

/**
 * The one background behind all four dream-creation steps. `position` is the
 * (animated) step index: it pans the art and fades the dawn in on the last step.
 */
export function DreamFlowScene({
  position,
}: {
  position: SharedValue<number>;
}) {
  const { height, phone, width } = useLayoutSize();
  const insets = useSafeAreaInsets();
  const reducedMotion = useReducedMotion();
  const breath = useSharedValue(1);

  useEffect(() => {
    if (reducedMotion) return;
    breath.value = withRepeat(
      withTiming(0.3, {
        duration: BREATH_MS,
        easing: Easing.inOut(Easing.sin),
      }),
      -1,
      true,
    );
  }, [breath, reducedMotion]);

  const frame = portalFrame(phone, width, height, insets.top);
  // The fade ends before the art does, so its lower edge never shows.
  const fadeTop = Math.min(
    frame.top + (frame.height * FEET_Y) / ART_HEIGHT,
    height * 0.72,
  );
  const fadeEnd = Math.min(frame.top + frame.height * 0.97, height * 0.87);

  const panStyle = useAnimatedStyle(() => ({
    transform: [
      {
        translateX: (FEELING_STEP / 2 - position.value) * PAN_PER_STEP * width,
      },
    ],
  }));
  // The text steps leave the phone art bright; the photo step dims it.
  const dimStyle = useAnimatedStyle(() => ({
    opacity: interpolate(
      position.value,
      [PHOTO_STEP - 1, PHOTO_STEP],
      [phone ? 0 : PORTAL_DIM, PORTAL_DIM],
      Extrapolation.CLAMP,
    ),
  }));
  const feelingStyle = useAnimatedStyle(() => ({
    opacity: interpolate(
      position.value,
      [FEELING_STEP - 1, FEELING_STEP],
      [0, 1],
      Extrapolation.CLAMP,
    ),
  }));
  const breathStyle = useAnimatedStyle(() => ({ opacity: breath.value }));

  return (
    <View style={styles.scene}>
      <Animated.View style={[styles.portal, frame, panStyle]}>
        <Animated.Image
          resizeMode="cover"
          source={PORTAL_BACKGROUND}
          style={styles.art}
        />
        <Animated.View style={[StyleSheet.absoluteFill, breathStyle]}>
          <Svg
            height="100%"
            viewBox={`0 0 ${ART_WIDTH} ${ART_HEIGHT}`}
            width="100%"
          >
            <Ellipse
              {...RING}
              fill="none"
              stroke={colors.primary}
              strokeOpacity={0.14}
              strokeWidth={46}
            />
            <Ellipse
              {...RING}
              fill="none"
              stroke={colors.primaryBright}
              strokeOpacity={0.26}
              strokeWidth={20}
            />
            {STARS.map((star) => (
              <Circle
                key={`${star.cx}-${star.cy}`}
                {...star}
                fill={colors.textPrimary}
              />
            ))}
          </Svg>
        </Animated.View>
      </Animated.View>
      {phone ? (
        <>
          <LinearGradient
            colors={[colors.background, CLEAR]}
            style={[styles.fade, { height: insets.top, top: insets.top }]}
          />
          <LinearGradient
            colors={[CLEAR, colors.background]}
            style={[styles.fade, { height: fadeEnd - fadeTop, top: fadeTop }]}
          />
          <View style={[styles.fade, styles.floor, { top: fadeEnd }]} />
        </>
      ) : null}
      <Animated.View style={[styles.overlay, dimStyle]} />

      <Animated.View style={[StyleSheet.absoluteFill, feelingStyle]}>
        <Animated.View style={[StyleSheet.absoluteFill, panStyle]}>
          <Animated.Image
            resizeMode="cover"
            source={FEELING_BACKGROUND}
            style={[styles.art, styles.feelingArt]}
          />
        </Animated.View>
        <View style={[styles.overlay, styles.feelingOverlay]} />
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  art: {
    ...StyleSheet.absoluteFill,
    height: "100%",
    width: "100%",
  },
  fade: {
    left: 0,
    position: "absolute",
    right: 0,
  },
  feelingArt: {
    transform: [{ scale: OVERSCAN }],
  },
  feelingOverlay: {
    opacity: 0.2,
  },
  floor: {
    backgroundColor: colors.background,
    bottom: 0,
  },
  overlay: {
    ...StyleSheet.absoluteFill,
    backgroundColor: colors.overlayDark,
  },
  portal: {
    position: "absolute",
  },
  scene: {
    ...StyleSheet.absoluteFill,
    overflow: "hidden",
    pointerEvents: "none",
  },
});
