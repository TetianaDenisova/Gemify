import { useState } from "react";
import { View } from "react-native";
import Svg, {
  ClipPath,
  Defs,
  G,
  LinearGradient,
  Rect,
  Stop,
} from "react-native-svg";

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
import { withOpacity } from "@/theme/theme";

const BAR_MAX_WIDTH = 34;
const BAR_MAX_WIDTH_PHONE = 26;
const PLAN_FILL = withOpacity(colors.textPrimary, 0.05);

/**
 * The week day by day: an outlined pill as tall as the day's plan, filled
 * with gold up to what is done. Days still ahead are dashed.
 */
export function WeekBarsChart({
  phone,
  points,
}: {
  phone: boolean;
  points: readonly FulfillmentPoint[];
}) {
  const [width, setWidth] = useState(0);

  const slot = (width - AXIS_WIDTH) / Math.max(points.length, 1);
  const barWidth = Math.max(
    14,
    Math.min(phone ? BAR_MAX_WIDTH_PHONE : BAR_MAX_WIDTH, slot * 0.55),
  );

  // The points carry running totals; a day is the step from the one before.
  const days = points.map((point, index) => {
    const before = points[index - 1]?.cumulative;
    return {
      ...point,
      done: (point.cumulative?.done ?? 0) - (before?.done ?? 0),
      planned: (point.cumulative?.planned ?? 0) - (before?.planned ?? 0),
      x: AXIS_WIDTH + slot * (index + 0.5),
    };
  });
  const scale = weekChartScale(
    Math.max(0, ...days.map((day) => day.planned)),
    phone,
  );
  const { axisY, yFor } = scale;

  const bars = days
    .filter((day) => day.planned > 0)
    .map((day) => {
      const top = yFor(day.planned);
      const doneHeight = axisY - yFor(day.done);
      return {
        ...day,
        clipId: `weekBar-${day.key}`,
        doneHeight,
        pill: {
          height: axisY - top,
          rx: Math.min(barWidth, axisY - top) / 2,
          width: barWidth,
          x: day.x - barWidth / 2,
          y: top,
        },
        top,
      };
    });

  const spoken = days
    .map((day) =>
      day.future
        ? `${day.label}: ${day.planned} planned`
        : `${day.label}: ${day.done} of ${day.planned} done`,
    )
    .join(", ");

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
      {width > 0 ? (
        <>
          <Svg height={axisY + 8} width={width}>
            <Defs>
              <LinearGradient id="weekBarFill" x1="0" x2="0" y1="0" y2="1">
                <Stop offset="0" stopColor={colors.primaryBright} />
                <Stop offset="0.55" stopColor={colors.primary} />
                <Stop offset="1" stopColor={colors.primarySoft} />
              </LinearGradient>
              {bars.map((bar) => (
                <ClipPath id={bar.clipId} key={bar.key}>
                  <Rect {...bar.pill} />
                </ClipPath>
              ))}
            </Defs>
            <WeekChartGrid scale={scale} width={width} />
            {bars.map((bar) => (
              <G key={bar.key}>
                <Rect {...bar.pill} fill={PLAN_FILL} />
                {bar.done > 0 ? (
                  // Clipped, so a low fill still follows the pill's round end.
                  <G clipPath={`url(#${bar.clipId})`}>
                    <Rect
                      fill="url(#weekBarFill)"
                      height={bar.doneHeight}
                      rx={Math.min(barWidth, bar.doneHeight) / 2}
                      width={barWidth}
                      x={bar.pill.x}
                      y={axisY - bar.doneHeight}
                    />
                  </G>
                ) : null}
                <Rect
                  {...bar.pill}
                  fill="none"
                  stroke={colors.textSecondary}
                  strokeDasharray={bar.future ? "4 4" : undefined}
                  strokeWidth={1.5}
                />
              </G>
            ))}
          </Svg>

          {bars.map((bar) => (
            <AppText
              align="center"
              color={colors.textPrimary}
              key={`count-${bar.key}`}
              numberOfLines={1}
              style={[
                weekChartStyles.countLabel,
                {
                  left: bar.x - slot / 2 - 2,
                  top: bar.top - LABEL_HEIGHT - 4,
                  width: slot + 4,
                },
              ]}
            >
              {bar.future ? (
                bar.planned
              ) : (
                <>
                  <AppText
                    color={bar.done > 0 ? colors.primary : colors.textMuted}
                    style={weekChartStyles.countText}
                  >
                    {bar.done}
                  </AppText>
                  /{bar.planned}
                </>
              )}
            </AppText>
          ))}
          <WeekChartLabels days={days} phone={phone} scale={scale} slot={slot} />
        </>
      ) : null}
    </View>
  );
}
