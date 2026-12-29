import { useState } from "react";
import { StyleSheet, View } from "react-native";
import Svg, { Circle, Line, Polyline } from "react-native-svg";

import type { FulfillmentPoint } from "@/data/progressData";
import { AppText } from "@/shared/components";
import { colors } from "@/theme/colors";
import { fontSizes, lineHeights, withOpacity } from "@/theme/theme";

const PLOT_HEIGHT = 150;
const PLOT_HEIGHT_PHONE = 120;
/** Room above the plot for the week's total over the last point. */
const TOP_PAD = 26;
const X_LABEL_HEIGHT = 26;
const AXIS_WIDTH = 28;
const LABEL_HEIGHT = lineHeights.xs;
const LABEL_WIDTH = 110;
/** Late in the week the done count needs this much room under the plan line. */
const LATE_LABEL_GAP = 36;
/** From this slot on, labels sit left of the marker: no room to its right. */
const LATE_SLOT = 5;
const TICK_STEPS = [1, 2, 5, 10, 25, 50, 100, 250, 500] as const;

const AXIS_STROKE = withOpacity(colors.textPrimary, 0.32);
const GRID_STROKE = withOpacity(colors.textPrimary, 0.13);

function ticksFor(max: number): number[] {
  const step =
    TICK_STEPS.find((candidate) => max / candidate <= 2.5) ??
    TICK_STEPS[TICK_STEPS.length - 1];
  const ticks: number[] = [];
  for (let tick = 0; tick <= max; tick += step) ticks.push(tick);
  return ticks;
}

/**
 * The week as a path: a dashed line of everything planned, running up to
 * Sunday's total, and the gold line of what is done, stopping at today.
 */
export function WeekPathChart({
  phone,
  points,
}: {
  phone: boolean;
  points: readonly FulfillmentPoint[];
}) {
  const [width, setWidth] = useState(0);

  const plotHeight = phone ? PLOT_HEIGHT_PHONE : PLOT_HEIGHT;
  const axisY = TOP_PAD + plotHeight;
  const slot = (width - AXIS_WIDTH) / Math.max(points.length, 1);

  const days = points.map((point, index) => ({
    ...point,
    done: point.cumulative?.done ?? 0,
    planned: point.cumulative?.planned ?? 0,
    x: AXIS_WIDTH + slot * (index + 0.5),
  }));
  const total = days[days.length - 1]?.planned ?? 0;
  const max = Math.max(total, 1);
  // A little headroom keeps the last marker off the top edge.
  const yFor = (count: number) => axisY - (count / (max * 1.05)) * plotHeight;

  // Today, or the last day of a week that is over.
  const walked = days.filter((day) => !day.future);
  const markerIndex = walked.length - 1;
  const marker = walked[markerIndex];

  const start = `${AXIS_WIDTH},${axisY}`;
  const planLine = [start, ...days.map((day) => `${day.x},${yFor(day.planned)}`)];
  const doneLine = [start, ...walked.map((day) => `${day.x},${yFor(day.done)}`)];

  const doneY = yFor(marker?.done ?? 0);
  const plannedY = yFor(marker?.planned ?? 0);
  const late = markerIndex >= LATE_SLOT;
  const besideDone = Math.min(
    doneY - LABEL_HEIGHT / 2,
    axisY - LABEL_HEIGHT - 1,
  );
  // Too close for a label each, the counts share one: "8 of 9 done".
  const apart = late
    ? doneY - plannedY >= LATE_LABEL_GAP
    : besideDone - (plannedY + 2) >= LABEL_HEIGHT;
  const labelX = marker
    ? late
      ? { left: marker.x + 8 - LABEL_WIDTH, textAlign: "right" as const }
      : { left: marker.x + 11, textAlign: "left" as const }
    : null;
  // Both lines only ever rise, so the space above-left of a point and
  // below-right of it is always clear.
  const plannedTop = late ? plannedY - LABEL_HEIGHT - 6 : plannedY + 2;
  const doneTop = apart
    ? late
      ? doneY - LABEL_HEIGHT - 7
      : besideDone
    : late
      ? plannedTop
      : Math.min(doneY + 2, axisY - LABEL_HEIGHT - 1);

  const spoken = marker
    ? `${marker.done} of ${marker.planned} planned activities done, ${total} planned for the whole week`
    : undefined;

  return (
    <View
      accessibilityLabel={spoken}
      accessibilityRole="image"
      accessible
      onLayout={(event) => setWidth(event.nativeEvent.layout.width)}
      style={[
        styles.canvas,
        phone && styles.canvasPhone,
        { height: axisY + X_LABEL_HEIGHT },
      ]}
    >
      {width > 0 && marker && labelX ? (
        <>
          <Svg height={axisY + 8} width={width}>
            <Line
              stroke={AXIS_STROKE}
              strokeWidth={1.2}
              x1={AXIS_WIDTH}
              x2={AXIS_WIDTH}
              y1={TOP_PAD}
              y2={axisY}
            />
            {ticksFor(max).map((tick) => (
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
            <Polyline
              fill="none"
              points={planLine.join(" ")}
              stroke={colors.textSecondary}
              strokeDasharray="4 4"
              strokeLinejoin="round"
              strokeWidth={1.8}
            />
            {days.map((day) => (
              <Circle
                cx={day.x}
                cy={yFor(day.planned)}
                fill={colors.backgroundSoft}
                key={day.key}
                r={3.6}
                stroke={colors.textSecondary}
                strokeWidth={1.5}
              />
            ))}
            {apart ? (
              <Line
                stroke={colors.primaryGlow}
                strokeDasharray="1 4"
                strokeLinecap="round"
                strokeWidth={1}
                x1={marker.x}
                x2={marker.x}
                y1={plannedY + 6}
                y2={doneY - 8}
              />
            ) : null}
            <Polyline
              fill="none"
              points={doneLine.join(" ")}
              stroke={colors.primary}
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth={3}
            />
            <Circle
              cx={marker.x}
              cy={doneY}
              fill={colors.primary}
              r={5.5}
              stroke={colors.backgroundSoft}
              strokeWidth={2}
            />
          </Svg>

          {apart ? (
            <AppText
              color={colors.textPrimary}
              numberOfLines={1}
              style={[styles.countLabel, labelX, { top: plannedTop }]}
            >
              {marker.planned} planned
            </AppText>
          ) : null}
          {marker.planned > 0 ? (
            <AppText
              color={colors.primary}
              numberOfLines={1}
              style={[styles.countLabel, labelX, { top: doneTop }]}
            >
              {apart
                ? `${marker.done} done`
                : `${marker.done} of ${marker.planned} done`}
            </AppText>
          ) : null}
          {markerIndex < days.length - 1 && total > 0 ? (
            <AppText
              align="center"
              color={colors.textPrimary}
              numberOfLines={1}
              style={[
                styles.countLabel,
                {
                  left: days[days.length - 1].x - slot / 2,
                  top: yFor(total) - LABEL_HEIGHT - 6,
                  width: slot,
                },
              ]}
            >
              {total}
            </AppText>
          ) : null}

          {ticksFor(max).map((tick) => (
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
      ) : null}
    </View>
  );
}

// Labels are absolutely positioned over the SVG plot, hence local styles.
const styles = StyleSheet.create({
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
    width: LABEL_WIDTH,
  },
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
