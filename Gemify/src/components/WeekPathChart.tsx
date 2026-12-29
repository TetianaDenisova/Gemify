import { useState } from "react";
import { StyleSheet, View } from "react-native";
import Svg, { Circle, Line, Polyline } from "react-native-svg";

import {
  AXIS_WIDTH,
  LABEL_HEIGHT,
  WeekChartGrid,
  WeekChartLabels,
  weekChartScale,
  weekChartStyles,
} from "@/components/weekChartParts";
import type { FulfillmentPoint } from "@/data/progressData";
import { AppText } from "@/shared/components";
import { colors } from "@/theme/colors";

const LABEL_WIDTH = 110;
/** Late in the week the done count needs this much room under the plan line. */
const LATE_LABEL_GAP = 36;
/** From this slot on, labels sit left of the marker: no room to its right. */
const LATE_SLOT = 5;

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

  const slot = (width - AXIS_WIDTH) / Math.max(points.length, 1);

  const days = points.map((point, index) => ({
    ...point,
    done: point.cumulative?.done ?? 0,
    planned: point.cumulative?.planned ?? 0,
    x: AXIS_WIDTH + slot * (index + 0.5),
  }));
  const total = days[days.length - 1]?.planned ?? 0;
  const scale = weekChartScale(total, phone);
  const { axisY, yFor } = scale;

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
        weekChartStyles.canvas,
        phone && weekChartStyles.canvasPhone,
        { height: scale.height },
      ]}
    >
      {width > 0 && marker && labelX ? (
        <>
          <Svg height={axisY + 8} width={width}>
            <WeekChartGrid scale={scale} width={width} />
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
              style={[
                weekChartStyles.countLabel,
                styles.countLabel,
                labelX,
                { top: plannedTop },
              ]}
            >
              {marker.planned} planned
            </AppText>
          ) : null}
          {marker.planned > 0 ? (
            <AppText
              color={colors.primary}
              numberOfLines={1}
              style={[
                weekChartStyles.countLabel,
                styles.countLabel,
                labelX,
                { top: doneTop },
              ]}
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
                weekChartStyles.countLabel,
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

          <WeekChartLabels days={days} phone={phone} scale={scale} slot={slot} />
        </>
      ) : null}
    </View>
  );
}

// Labels are absolutely positioned over the SVG plot, hence local styles.
const styles = StyleSheet.create({
  countLabel: {
    width: LABEL_WIDTH,
  },
});
