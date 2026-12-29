import { createContext, useContext, type ReactNode } from "react";
import { StyleSheet, type StyleProp, type ViewStyle } from "react-native";
import Animated, {
  useAnimatedStyle,
  type SharedValue,
} from "react-native-reanimated";

/**
 * Motion of the dream-creation flow: the old step's rows slide out, the new
 * step's rows slide in one after another, and the background pans more slowly
 * behind both. Everything is derived from one clock (ms since the step
 * changed), so forward and back are the same animation mirrored.
 */
export const SCENE_MS = 440;
const ROW_OUT_MS = 140;
const ROW_IN_DELAY_MS = 120;
const ROW_IN_MS = 240;
const ROW_STAGGER_MS = 40;
const MAX_ROW = 9;
/** The clock's full run: the last row of the longest step has landed. */
export const CLOCK_MS = ROW_IN_DELAY_MS + ROW_IN_MS + MAX_ROW * ROW_STAGGER_MS;

const ROW_DISTANCE = 24;

export type StepTransition = {
  /** Milliseconds since the step changed; rests at CLOCK_MS. */
  clock: SharedValue<number>;
  from: SharedValue<number>;
  to: SharedValue<number>;
};

const TransitionContext = createContext<StepTransition | null>(null);
const StepIndexContext = createContext(0);

export function useStepTransition(): StepTransition {
  const transition = useContext(TransitionContext);
  if (!transition) {
    throw new Error("Dream-flow steps must render inside a StepLayer");
  }
  return transition;
}

function progressBetween(clock: number, start: number, length: number) {
  "worklet";
  return Math.min(1, Math.max(0, (clock - start) / length));
}

function easeOut(t: number) {
  "worklet";
  return 1 - (1 - t) ** 4;
}

function easeInOut(t: number) {
  "worklet";
  return t < 0.5 ? 4 * t ** 3 : 1 - (2 - 2 * t) ** 3 / 2;
}

/** Full-screen layer of one step; leaves layout once it has slid away. */
export function StepLayer({
  active,
  children,
  index,
  transition,
}: {
  active: boolean;
  children: ReactNode;
  index: number;
  transition: StepTransition;
}) {
  const { clock, from, to } = transition;
  const layerStyle = useAnimatedStyle(() => ({
    display:
      to.value === index || (from.value === index && clock.value < ROW_OUT_MS)
        ? "flex"
        : "none",
  }));

  return (
    <TransitionContext.Provider value={transition}>
      <StepIndexContext.Provider value={index}>
        <Animated.View
          accessibilityElementsHidden={!active}
          importantForAccessibility={active ? "auto" : "no-hide-descendants"}
          style={[
            StyleSheet.absoluteFill,
            { pointerEvents: active ? "auto" : "none" },
            layerStyle,
          ]}
        >
          {children}
        </Animated.View>
      </StepIndexContext.Provider>
    </TransitionContext.Provider>
  );
}

/**
 * One row of a step. Higher `row` numbers arrive later. An element that looks
 * the same on several steps lists them in `steadyAcross`: moving between those
 * steps swaps it in place, so it appears not to move at all.
 */
export function StepRow({
  children,
  row,
  steadyAcross,
  style,
}: {
  children: ReactNode;
  row: number;
  steadyAcross?: readonly number[];
  style?: StyleProp<ViewStyle>;
}) {
  const index = useContext(StepIndexContext);
  const { clock, from, to } = useStepTransition();

  const rowStyle = useAnimatedStyle(() => {
    if (steadyAcross?.includes(from.value) && steadyAcross.includes(to.value)) {
      return {
        // Both copies stay visible; the layer drops the old one afterwards.
        opacity: 1,
        transform: [{ translateX: 0 }],
      };
    }

    const direction = to.value >= from.value ? 1 : -1;

    if (to.value === index) {
      const progress = easeOut(
        progressBetween(
          clock.value,
          ROW_IN_DELAY_MS + row * ROW_STAGGER_MS,
          ROW_IN_MS,
        ),
      );
      return {
        opacity: progress,
        transform: [{ translateX: (1 - progress) * ROW_DISTANCE * direction }],
      };
    }

    const progress =
      from.value === index
        ? easeInOut(progressBetween(clock.value, 0, ROW_OUT_MS))
        : 1;
    return {
      opacity: 1 - progress,
      transform: [{ translateX: -progress * ROW_DISTANCE * direction }],
    };
  });

  return <Animated.View style={[style, rowStyle]}>{children}</Animated.View>;
}
