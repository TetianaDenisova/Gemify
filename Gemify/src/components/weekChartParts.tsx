import { StyleSheet } from "react-native";
import { Line } from "react-native-svg";

import { AppText } from "@/shared/components";
import { colors } from "@/theme/colors";
import { fontSizes, lineHeights, withOpacity } from "@/theme/theme";

/** What the two week charts (path and bars) share: plot size, grid, labels. */

const PLOT_HEIGHT = 150;
const PLOT_HEIGHT_PHONE = 120;
/** Room above the plot for a count over the highest mark. */
const TOP_PAD = 26;
const X_LABEL_HEIGHT = 26;
export const AXIS_WIDTH = 28;
export const LABEL_HEIGHT = lineHeights.xs;
const TICK_STEPS = [1, 2, 5, 10, 25, 50, 100, 250, 500] as const;

const AXIS_STROKE = withOpacity(colors.textPrimary, 0.32);
const GRID_STROKE = withOpacity(colors.textPrimary, 0.13);

export interface WeekChartScale {
  axisY: number;
  /** Full height of the canvas, day labels included. */
  height: number;
  ticks: readonly number[];
  yFor: (count: number) => number;
}

function ticksFor(max: number): number[] {
  const step =
    TICK_STEPS.find((candidate) => max / candidate <= 2.5) ??
    TICK_STEPS[TICK_STEPS.length - 1];
  const ticks: number[] = [];
  for (let tick = 0; tick <= max; tick += step) ticks.push(tick);
  return ticks;
}

export function weekChartScale(highest: number, phone: boolean): WeekChartScale {
  const plotHeight = phone ? PLOT_HEIGHT_PHONE : PLOT_HEIGHT;
  const axisY = TOP_PAD + plotHeight;
  const max = Math.max(highest, 1);
  return {
    axisY,
    height: axisY + X_LABEL_HEIGHT,
    ticks: ticksFor(max),
    // A little headroom keeps the highest mark off the top edge.
    yFor: (count) => axisY - (count / (max * 1.05)) * plotHeight,
  };
}

/** Axes and gridlines. Render inside the chart's `<Svg>`. */
export function WeekChartGrid({
  scale: { axisY, ticks, yFor },
  width,
}: {
  scale: WeekChartScale;
  width: number;
}) {
  return (
    <>
      <Line
        stroke={AXIS_STROKE}
        strokeWidth={1.2}
        x1={AXIS_WIDTH}
        x2={AXIS_WIDTH}
        y1={TOP_PAD}
        y2={axisY}
      />
      {ticks.map((tick) => (
        <Line
          key={tick}
          stroke={tick === 0 ? AXIS_STROKE : GRID_STROKE}
          strokeDasharray={tick === 0 ? undefined : "2 7"}
          strokeLinecap="round"
          strokeWidth={tick === 0 ? 1.2 : 1}
          x1={AXIS_WIDTH}
          x2={width}
          y1={yFor(tick)}
          y2={yFor(tick)}
        />
      ))}
    </>
  );
}

/** Tick numbers and weekday names. Render over the chart's `<Svg>`. */
export function WeekChartLabels({
  days,
  phone,
  scale: { ticks, yFor },
  slot,
}: {
  days: readonly {
    current?: boolean;
    future?: boolean;
    key: string;
    label: string;
    x: number;
  }[];
  phone: boolean;
  scale: WeekChartScale;
  slot: number;
}) {
  return (
    <>
      {ticks.map((tick) => (
        <AppText
          color={colors.textMuted}
          key={`tick-${tick}`}
          numberOfLines={1}
          style={[styles.tickLabel, { top: yFor(tick) - LABEL_HEIGHT / 2 }]}
          variant="caption"
        >
          {tick}
        </AppText>
      ))}
      {days.map((day) => (
        <AppText
          align="center"
          color={
            day.current
              ? colors.primary
              : day.future
                ? colors.textMuted
                : colors.textPrimary
          }
          key={`label-${day.key}`}
          numberOfLines={1}
          style={[
            styles.dayLabel,
            phone && styles.dayLabelPhone,
            // "Today" outgrows a slot on the narrowest phones.
            { left: day.x - slot / 2 - 4, width: slot + 8 },
          ]}
          variant="pill"
        >
          {day.label}
        </AppText>
      ))}
    </>
  );
}

// Labels are absolutely positioned over the SVG plot, hence local styles.
export const weekChartStyles = StyleSheet.create({
  canvas: {
    flex: 1,
    minWidth: 0,
  },
  /** Stacked in a column, `flex: 1` would collapse the plot. */
  canvasPhone: {
    flexBasis: "auto",
    flexGrow: 0,
    flexShrink: 0,
  },
  countLabel: {
    fontSize: fontSizes.xs,
    fontWeight: "700",
    lineHeight: LABEL_HEIGHT,
    position: "absolute",
  },
  /** A differently coloured run inside a `countLabel`. */
  countText: {
    fontSize: fontSizes.xs,
    fontWeight: "700",
    lineHeight: LABEL_HEIGHT,
  },
});

const styles = StyleSheet.create({
  dayLabel: {
    bottom: 0,
    fontSize: fontSizes.md,
    lineHeight: lineHeights.md,
    position: "absolute",
  },
  dayLabelPhone: {
    fontSize: fontSizes.xs,
    lineHeight: lineHeights.xs,
  },
  tickLabel: {
    fontSize: fontSizes.xs,
    left: 0,
    lineHeight: LABEL_HEIGHT,
    position: "absolute",
    textAlign: "right",
    width: AXIS_WIDTH - 6,
  },
});
