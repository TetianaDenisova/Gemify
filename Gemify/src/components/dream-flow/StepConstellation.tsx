import { StyleSheet, View } from "react-native";
import Animated, {
  useAnimatedStyle,
  type SharedValue,
} from "react-native-reanimated";
import Svg, { Circle, Polyline } from "react-native-svg";

import { colors } from "@/theme/colors";

const WIDTH = 136;
const HEIGHT = 28;
const STAR_RADIUS = 4;
const STARS = [
  { x: 8, y: 20 },
  { x: 48, y: 9 },
  { x: 88, y: 18 },
  { x: 128, y: 7 },
];
const STAR_GAP = 40;
const LINE = STARS.map(({ x, y }) => `${x},${y}`).join(" ");

function Constellation({ color }: { color: string }) {
  return (
    <Svg height={HEIGHT} width={WIDTH}>
      <Polyline fill="none" points={LINE} stroke={color} strokeWidth={1.6} />
      {STARS.map(({ x, y }) => (
        <Circle cx={x} cy={y} fill={color} key={x} r={STAR_RADIUS} />
      ))}
    </Svg>
  );
}

/** Step progress as a small constellation that lights up star by star. */
export function StepConstellation({
  position,
  step,
}: {
  position: SharedValue<number>;
  step: number;
}) {
  const litStyle = useAnimatedStyle(() => ({
    width: STARS[0].x + position.value * STAR_GAP + STAR_RADIUS,
  }));

  return (
    <View
      accessibilityLabel={`Step ${step + 1} of ${STARS.length}`}
      accessibilityRole="progressbar"
      accessible
      style={styles.root}
    >
      <Constellation color={colors.textMuted} />
      <Animated.View style={[styles.lit, litStyle]}>
        <Constellation color={colors.primaryBright} />
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  lit: {
    bottom: 0,
    left: 0,
    overflow: "hidden",
    position: "absolute",
    top: 0,
  },
  root: {
    height: HEIGHT,
    width: WIDTH,
  },
});
