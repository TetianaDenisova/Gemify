import { Image } from "expo-image";
import { useState } from "react";
import {
  Pressable,
  StyleSheet,
  View,
} from "react-native";
import Svg, {
  Defs,
  Line,
  LinearGradient,
  Rect,
  Stop,
} from "react-native-svg";

import { DreamForecastCard } from "@/components/DreamForecastCard";
import type { FulfillmentPoint } from "@/data/progressData";
import { useLayoutSize } from "@/hooks/useLayoutSize";
import { useProgressStatsContent } from "@/hooks/useProgressContent";
import {
  AppText,
  Card,
  ChevronIcon,
  IconButton,
  ScreenScaffold,
  TabScreenHeader,
} from "@/shared/components";
import { colors } from "@/theme/colors";
import {
  controlsPhone,
  fontSizes,
  fonts,
  layout,
  lineHeights,
  pressed,
  radius,
  shadows,
  spacing,
  textGlow,
} from "@/theme/theme";

const CHART_PLOT_HEIGHT = 150;
/** Shorter plot on the phone tier — the cards below still have to fit. */
const CHART_PLOT_HEIGHT_PHONE = 120;
const BAR_TOP_PAD = 26;
/** Wide enough for "100%" at the tick font size — narrower truncates it. */
const CHART_Y_AXIS_WIDTH = 40;
const CHART_Y_AXIS_WIDTH_PHONE = 38;
const CHART_X_LABEL_HEIGHT = 26;
const CHART_Y_TICKS = [100, 75, 50, 25, 0] as const;
/** Every other gridline on a phone: density, not removal. */
const CHART_Y_TICKS_PHONE = [100, 50, 0] as const;

const BAR_MAX_WIDTH = 34;
const BAR_MAX_WIDTH_PHONE = 24;
/** Muted navy pill track shown for every day, even when progress is 0%. */
const BAR_TRACK_FILL = "rgba(133, 149, 199, 0.18)";
const BAR_AXIS_STROKE = "rgba(246, 232, 200, 0.32)";
const CHART_GRID_STROKE = "rgba(246, 232, 200, 0.13)";
/** Days still ahead: an empty dashed track, so they don't read as 0%. */
const BAR_FUTURE_STROKE = "rgba(246, 232, 200, 0.16)";
/** Last week's bar, outlined behind this week's narrower gold one. */
const BAR_GHOST_STROKE = "rgba(133, 149, 199, 0.75)";
const BAR_GHOST_FILL = "rgba(133, 149, 199, 0.12)";
/** The gold bar's share of the slot width when it sits inside a ghost. */
const BAR_GHOST_INNER = 0.55;
/** Gradient id of the gold bar fill, defined inside the bars chart. */
const BAR_FILL = "url(#questBarFill)";

const NO_PROGRESS_ART = require("../../../assets/progress/no-progress.png");

function QuestBarsChart({
  compact,
  phone,
  points,
}: {
  compact: boolean;
  phone: boolean;
  points: readonly FulfillmentPoint[];
}) {
  const [chartWidth, setChartWidth] = useState(0);

  const plotHeight = phone ? CHART_PLOT_HEIGHT_PHONE : CHART_PLOT_HEIGHT;
  const axisWidth = phone ? CHART_Y_AXIS_WIDTH_PHONE : CHART_Y_AXIS_WIDTH;
  const ticks = phone ? CHART_Y_TICKS_PHONE : CHART_Y_TICKS;
  const svgHeight = BAR_TOP_PAD + plotHeight + 8;
  const yFor = (percent: number) =>
    BAR_TOP_PAD + (1 - percent / 100) * plotHeight;

  const plotLeft = axisWidth + 6;
  const slot = points.length > 0 ? (chartWidth - plotLeft) / points.length : 0;
  // Seven slots share ~330 pt on a phone: a 72 pt label box would sit under
  // its neighbours, so the label never gets wider than its own slot.
  const axisLabelWidth = phone ? Math.max(32, Math.min(72, slot)) : 72;
  const valueLabelWidth = phone ? Math.max(30, Math.min(64, slot)) : 64;
  const barWidth = Math.max(
    14,
    Math.min(
      phone ? BAR_MAX_WIDTH_PHONE : compact ? 26 : BAR_MAX_WIDTH,
      slot * 0.45,
    ),
  );

  // With last week to compare, its outline takes the track's place and this
  // week's bar narrows inside it.
  const ghosted = points.some((point) => point.previousPercent !== undefined);
  const fillWidth = ghosted ? barWidth * BAR_GHOST_INNER : barWidth;

  const bars = points.map((point, index) => ({
    ...point,
    center: plotLeft + slot * (index + 0.5),
    fillHeight: yFor(0) - yFor(point.percent),
    ghostHeight:
      point.previousPercent === undefined
        ? 0
        : Math.max(yFor(0) - yFor(point.previousPercent), barWidth / 2),
    top: yFor(point.percent),
  }));
  // A tracked day at 0% still gets its "0%" label, on the axis line.
  const labelled = bars.filter(
    (bar) => !bar.future && (bar.fillHeight > 0 || bar.tracked),
  );

  return (
    <View
      onLayout={(event) => setChartWidth(event.nativeEvent.layout.width)}
      style={[
        styles.chartCanvas,
        styles.barsCanvas,
        phone && styles.barsCanvasPhone,
      ]}
    >
      {chartWidth > 0 ? (
        <>
          <Svg height={svgHeight} width={chartWidth}>
            <Defs>
              <LinearGradient id="questBarFill" x1="0" x2="0" y1="0" y2="1">
                <Stop offset="0" stopColor={colors.primaryBright} />
                <Stop offset="0.55" stopColor={colors.primary} />
                <Stop offset="1" stopColor={colors.primarySoft} />
              </LinearGradient>
            </Defs>
            <Line
              stroke={BAR_AXIS_STROKE}
              strokeWidth={1.2}
              x1={axisWidth}
              x2={axisWidth}
              y1={yFor(100)}
              y2={yFor(0)}
            />
            {ticks
              .filter((tick) => tick > 0)
              .map((tick) => (
                <Line
                  key={tick}
                  stroke={CHART_GRID_STROKE}
                  strokeDasharray="2 7"
                  strokeLinecap="round"
                  strokeWidth={1}
                  x1={axisWidth}
                  x2={chartWidth}
                  y1={yFor(tick)}
                  y2={yFor(tick)}
                />
              ))}
            <Line
              stroke={BAR_AXIS_STROKE}
              strokeWidth={1.2}
              x1={axisWidth}
              x2={chartWidth}
              y1={yFor(0)}
              y2={yFor(0)}
            />
            {bars.map((bar) =>
              bar.future ? (
                <Rect
                  fill="none"
                  height={plotHeight - 1}
                  key={`track-${bar.key}`}
                  rx={barWidth / 2}
                  stroke={BAR_FUTURE_STROKE}
                  strokeDasharray="3 4"
                  strokeWidth={1}
                  width={barWidth - 1}
                  x={bar.center - barWidth / 2 + 0.5}
                  y={yFor(100) + 0.5}
                />
              ) : ghosted ? (
                bar.ghostHeight > 0 ? (
                  <Rect
                    fill={BAR_GHOST_FILL}
                    height={bar.ghostHeight - 0.75}
                    key={`track-${bar.key}`}
                    rx={barWidth / 2}
                    stroke={BAR_GHOST_STROKE}
                    strokeWidth={1.5}
                    width={barWidth - 1.5}
                    x={bar.center - barWidth / 2 + 0.75}
                    y={yFor(0) - bar.ghostHeight + 0.75}
                  />
                ) : null
              ) : (
                <Rect
                  fill={BAR_TRACK_FILL}
                  height={plotHeight}
                  key={`track-${bar.key}`}
                  rx={barWidth / 2}
                  width={barWidth}
                  x={bar.center - barWidth / 2}
                  y={yFor(100)}
                />
              ),
            )}
            {bars
              .filter((bar) => bar.fillHeight > 0)
              .map((bar) => (
                <Rect
                  fill={BAR_FILL}
                  height={bar.fillHeight}
                  key={`fill-${bar.key}`}
                  rx={Math.min(fillWidth / 2, bar.fillHeight / 2)}
                  width={fillWidth}
                  x={bar.center - fillWidth / 2}
                  y={bar.top}
                />
              ))}
          </Svg>
          {labelled.map((bar) => (
              // Above the bar, never inside it: the label is wider than the
              // bar, so anything drawn on the fill spills onto the card.
              <AppText
                align="center"
                color={bar.fillHeight > 0 ? colors.primary : colors.textMuted}
                key={`percent-${bar.key}`}
                numberOfLines={1}
                style={[
                  styles.barPercentLabel,
                  compact && styles.barPercentLabelCompact,
                  phone && styles.barPercentLabelPhone,
                  {
                    left: bar.center - valueLabelWidth / 2,
                    top: bar.top - 20,
                    width: valueLabelWidth,
                  },
                ]}
              >
                {Math.round(bar.percent)}%
              </AppText>
            ))}
          {ticks.map((tick) => (
            <AppText
              color={colors.textMuted}
              key={`tick-${tick}`}
              numberOfLines={1}
              style={[
                styles.chartTickLabel,
                phone && styles.chartTickLabelPhone,
                { top: yFor(tick) - 7 },
              ]}
              variant="caption"
            >
              {tick}%
            </AppText>
          ))}
          {bars.map((bar) => (
            <AppText
              align="center"
              color={
                bar.current
                  ? colors.primary
                  : bar.future
                    ? colors.textMuted
                    : colors.textPrimary
              }
              key={`label-${bar.key}`}
              style={[
                styles.barAxisLabel,
                compact && styles.barAxisLabelCompact,
                phone && styles.barAxisLabelPhone,
                { left: bar.center - axisLabelWidth / 2, width: axisLabelWidth },
              ]}
              variant="pill"
            >
              {bar.label}
            </AppText>
          ))}
        </>
      ) : null}
    </View>
  );
}

export default function ProgressScreen() {
  const { compact, phone } = useLayoutSize();

  const { content: progressContent, loading } = useProgressStatsContent();
  const { fulfillmentTabs } = progressContent;
  const barsTab =
    fulfillmentTabs.find((tab) => tab.chart === "bars") ?? fulfillmentTabs[0];
  const [rangeKey, setRangeKey] = useState(barsTab.ranges[0].key);
  const [rangePickerOpen, setRangePickerOpen] = useState(false);

  const [weeksAgo, setWeeksAgo] = useState(0);

  const weeks = barsTab.weeks ?? [];
  // Clamped: a refresh can shorten the history under the chosen week.
  const shownWeeksAgo = Math.min(weeksAgo, Math.max(weeks.length - 1, 0));
  const barsRange =
    rangeKey === "week" && weeks.length > 0
      ? weeks[shownWeeksAgo]
      : (barsTab.ranges.find((range) => range.key === rangeKey) ??
        barsTab.ranges[0]);
  const hasGhosts = barsRange.points.some(
    (point) => point.previousPercent !== undefined,
  );
  const comparison = barsRange.summary?.comparison;

  const weekNavigator = barsRange.period ? (
    <View style={styles.weekNav}>
      <IconButton
        accessibilityLabel="Previous week"
        disabled={shownWeeksAgo >= weeks.length - 1}
        icon={<ChevronIcon color={colors.textPrimary} direction="left" size={18} />}
        onPress={() => setWeeksAgo(shownWeeksAgo + 1)}
        size="sm"
      />
      <View style={styles.weekNavTitle}>
        <AppText align="center" numberOfLines={1} variant="labelStrong">
          {barsRange.period.title}
        </AppText>
        <AppText
          align="center"
          color={colors.textSecondary}
          numberOfLines={1}
          variant="caption"
        >
          {barsRange.period.subtitle}
        </AppText>
      </View>
      <IconButton
        accessibilityLabel="Next week"
        disabled={shownWeeksAgo === 0}
        icon={<ChevronIcon color={colors.textPrimary} direction="right" size={18} />}
        onPress={() => setWeeksAgo(shownWeeksAgo - 1)}
        size="sm"
      />
    </View>
  ) : null;

  const ghostLegend = hasGhosts ? (
    <View style={styles.legend}>
      <View style={styles.legendItem}>
        <View style={[styles.legendSwatch, styles.legendSwatchNow]} />
        <AppText color={colors.textSecondary} variant="caption">
          {barsRange.period?.title ?? "This week"}
        </AppText>
      </View>
      <View style={styles.legendItem}>
        <View style={[styles.legendSwatch, styles.legendSwatchGhost]} />
        <AppText color={colors.textSecondary} variant="caption">
          Week before
        </AppText>
      </View>
    </View>
  ) : null;

  const rangePicker = (
    <View style={styles.rangeRow}>
      <Pressable
        accessibilityLabel="Choose range"
        accessibilityRole="button"
        onPress={() => setRangePickerOpen((open) => !open)}
        style={({ pressed: isPressed }) => [
          styles.rangeTrigger,
          phone && styles.rangeTriggerPhone,
          isPressed && pressed,
        ]}
      >
        <AppText numberOfLines={1} style={styles.rangeLabel} variant="pill">
          {barsRange.label}
        </AppText>
        <View style={rangePickerOpen ? styles.chevronOpen : null}>
          <ChevronIcon color={colors.textSecondary} size={18} strokeWidth={1.8} />
        </View>
      </Pressable>
      {rangePickerOpen ? (
        <View style={styles.rangeMenu}>
          {barsTab.ranges
            .filter((range) => range.key !== barsRange.key)
            .map((range, index) => (
              <Pressable
                key={range.key}
                onPress={() => {
                  setRangeKey(range.key);
                  setRangePickerOpen(false);
                }}
                style={({ pressed: isPressed }) => [
                  styles.rangeOption,
                  index === 0 && styles.rangeOptionFirst,
                  isPressed && pressed,
                ]}
              >
                <AppText color={colors.textSecondary} variant="pill">
                  {range.label}
                </AppText>
              </Pressable>
            ))}
        </View>
      ) : null}
    </View>
  );

  return (
    <ScreenScaffold contentStyle={styles.content} tabClearance topInset>
      <TabScreenHeader title={progressContent.title} />

      {progressContent.hasChartData ? rangePicker : null}

      <Card variant="glass">
        <AppText color={colors.primary} style={styles.cardTitle} variant="title">
          {barsTab.label}
        </AppText>
      {progressContent.hasChartData ? weekNavigator : null}
      {progressContent.hasChartData ? ghostLegend : null}
      {!progressContent.hasChartData ? (
          <View
            style={[styles.emptyState, compact && styles.emptyStateCompact]}
          >
            <Image
              contentFit="contain"
              source={NO_PROGRESS_ART}
              style={[
                styles.emptyArt,
                compact && styles.emptyArtCompact,
                phone && styles.emptyArtPhone,
              ]}
            />
            <AppText
              align="center"
              style={styles.emptyTitle}
              variant="screenTitle"
            >
              Your journey starts here
            </AppText>
            <AppText
              align="center"
              color={colors.textSecondary}
              style={styles.emptyCaption}
              variant="body"
            >
              Complete your first quest or habit to reveal your progress.
            </AppText>
          </View>
      ) : (
        <>
            <View
              style={[
                styles.chartRow,
                compact && styles.chartRowCompact,
                phone && styles.chartRowPhone,
              ]}
            >
              <QuestBarsChart
                compact={compact}
                phone={phone}
                points={barsRange.points}
              />
              {barsRange.summary ? (
                phone ? (
                  // Stacked under the bars, the average reads as a footer
                  // row instead of a centered column of three lines.
                  <View style={styles.summaryFooterPhone}>
                    <View style={styles.summaryFooterRowPhone}>
                      <AppText numberOfLines={1} style={styles.summaryEyebrowPhone} variant="eyebrow">
                        {barsRange.summary.eyebrow}
                      </AppText>
                      <AppText
                        color={colors.primary}
                        style={styles.summaryPercentPhone}
                        variant="title"
                      >
                        {barsRange.summary.percent}%
                      </AppText>
                    </View>
                    <AppText color={colors.textSecondary} variant="bodySmall">
                      {barsRange.summary.caption}
                    </AppText>
                    {comparison ? (
                      <AppText
                        color={colors.textMuted}
                        style={styles.summaryComparison}
                        variant="caption"
                      >
                        {comparison}
                      </AppText>
                    ) : null}
                  </View>
                ) : (
                  <>
                    <View style={styles.panelDivider} />
                    <View
                      style={[
                        styles.summaryPanel,
                        compact && styles.summaryPanelCompact,
                      ]}
                    >
                      <AppText align="center" variant="eyebrow">
                        {barsRange.summary.eyebrow}
                      </AppText>
                      <AppText
                        color={colors.primary}
                        style={[
                          styles.summaryValue,
                          compact && styles.summaryValueCompact,
                        ]}
                        variant="stat"
                      >
                        {barsRange.summary.percent}%
                      </AppText>
                      <AppText
                        align="center"
                        color={colors.textPrimary}
                        style={styles.summaryCaption}
                        variant="body"
                      >
                        {barsRange.summary.caption}
                      </AppText>
                      {comparison ? (
                        <AppText
                          align="center"
                          color={colors.textMuted}
                          style={styles.summaryComparison}
                          variant="caption"
                        >
                          {comparison}
                        </AppText>
                      ) : null}
                    </View>
                  </>
                )
              ) : null}
            </View>
        </>
      )}
      </Card>

      <DreamForecastCard forecasts={progressContent.forecasts} loading={loading} />
    </ScreenScaffold>
  );
}

const styles = StyleSheet.create({
  barAxisLabel: {
    bottom: 0,
    fontSize: fontSizes.md,
    lineHeight: lineHeights.md,
    position: "absolute",
    width: 72,
  },
  barAxisLabelCompact: {
    fontSize: fontSizes.sm,
    lineHeight: lineHeights.sm,
  },
  barAxisLabelPhone: {
    fontSize: fontSizes.xs,
    lineHeight: lineHeights.xs,
  },
  barsCanvas: {
    height: BAR_TOP_PAD + CHART_PLOT_HEIGHT + CHART_X_LABEL_HEIGHT,
  },
  /**
   * Stacked in a column (chartRowPhone), the inherited `flex: 1` would resolve
   * flexBasis to 0 and collapse the plot — same guard as lineCanvas.
   */
  barsCanvasPhone: {
    flexBasis: "auto",
    flexGrow: 0,
    flexShrink: 0,
    height: BAR_TOP_PAD + CHART_PLOT_HEIGHT_PHONE + CHART_X_LABEL_HEIGHT,
  },
  barPercentLabel: {
    fontSize: fontSizes.sm,
    fontWeight: "700",
    lineHeight: lineHeights.sm,
    position: "absolute",
    width: 64,
  },
  barPercentLabelCompact: {
    fontSize: fontSizes.xs,
    lineHeight: lineHeights.xs,
  },
  barPercentLabelPhone: {
    fontSize: fontSizes.xxs,
    lineHeight: lineHeights.xxs,
  },
  cardTitle: {
    fontSize: fontSizes.xxl,
    fontWeight: "500",
    lineHeight: lineHeights.xxl,
  },
  chartCanvas: {
    flex: 1,
    minWidth: 0,
  },
  // Chart axis/point labels are a data-viz exception: token-sized, but kept
  // as local styles because they are absolutely positioned over the SVG plot.
  chartTickLabel: {
    fontSize: fontSizes.xs,
    left: 0,
    lineHeight: lineHeights.xs,
    position: "absolute",
    textAlign: "right",
    width: CHART_Y_AXIS_WIDTH - 2,
  },
  chartTickLabelPhone: {
    width: CHART_Y_AXIS_WIDTH_PHONE - 2,
  },
  chartRow: {
    flexDirection: "row",
    gap: spacing.sm,
    marginTop: spacing.md,
  },
  chartRowCompact: {
    gap: spacing.sm,
    marginTop: spacing.md,
  },
  /** 370 pt minus a 96 pt summary panel leaves the bars ~250 pt — stack. */
  chartRowPhone: {
    flexDirection: "column",
  },
  chevronOpen: {
    transform: [{ rotate: "180deg" }],
  },
  content: {
    gap: spacing.md,
  },
  emptyArt: {
    aspectRatio: 3 / 2,
    maxWidth: 360,
    width: "78%",
  },
  emptyArtCompact: {
    width: "88%",
  },
  emptyArtPhone: {
    maxWidth: 220,
    width: "70%",
  },
  emptyCaption: {
    marginTop: spacing.sm,
    maxWidth: 320,
  },
  emptyState: {
    alignItems: "center",
    marginTop: spacing.lg,
    paddingBottom: spacing.xl,
    paddingHorizontal: spacing.lg,
  },
  emptyStateCompact: {
    marginTop: spacing.md,
    paddingBottom: spacing.lg,
  },
  emptyTitle: {
    marginTop: spacing.lg,
    ...textGlow(colors.primaryGlow, 12),
  },
  legend: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: spacing.md,
    marginTop: spacing.sm,
  },
  legendItem: {
    alignItems: "center",
    flexDirection: "row",
    gap: spacing.xs,
  },
  legendSwatch: {
    borderRadius: radius.round,
    height: spacing.sm,
    width: spacing.sm,
  },
  legendSwatchGhost: {
    backgroundColor: BAR_GHOST_FILL,
    borderColor: BAR_GHOST_STROKE,
    borderWidth: 1.5,
  },
  legendSwatchNow: {
    backgroundColor: colors.primary,
  },
  panelDivider: {
    alignSelf: "stretch",
    backgroundColor: "rgba(133, 149, 199, 0.46)",
    width: 1,
  },
  rangeLabel: {
    flexShrink: 1,
    fontFamily: fonts.serif,
    fontSize: fontSizes.xl,
    fontWeight: "400",
    lineHeight: lineHeights.xl,
  },
  rangeMenu: {
    ...shadows.softDark,
    backgroundColor: colors.surface,
    borderColor: colors.borderSoft,
    borderRadius: radius.md,
    borderWidth: 1,
    elevation: 12,
    left: 0,
    marginTop: spacing.xs,
    overflow: "hidden",
    position: "absolute",
    right: 0,
    top: "100%",
    zIndex: 30,
  },
  rangeOption: {
    borderTopColor: colors.divider,
    borderTopWidth: 1,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
  rangeOptionFirst: {
    borderTopWidth: 0,
  },
  /** Its own stacking context, so the open menu covers the chart below. */
  rangeRow: {
    zIndex: 20,
  },
  rangeTrigger: {
    alignItems: "center",
    backgroundColor: colors.surfaceDeep,
    borderColor: colors.borderFaint,
    borderRadius: radius.md,
    borderWidth: 1,
    flexDirection: "row",
    gap: spacing.sm,
    justifyContent: "space-between",
    minHeight: layout.minTouchTarget + spacing.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
  rangeTriggerPhone: {
    minHeight: controlsPhone.button.section.minHeight,
  },
  summaryCaption: {
    marginTop: spacing.sm,
  },
  /** Gold label of the phone average row — yields to the percent beside it. */
  summaryComparison: {
    marginTop: spacing.xs,
  },
  summaryEyebrowPhone: {
    flexShrink: 1,
  },
  /** Hairline above the average, in place of the tablet's vertical rule. */
  summaryFooterPhone: {
    borderTopColor: colors.divider,
    borderTopWidth: 1,
    marginTop: spacing.md,
    paddingTop: spacing.md,
  },
  summaryFooterRowPhone: {
    alignItems: "center",
    flexDirection: "row",
    gap: spacing.sm,
    justifyContent: "space-between",
    marginBottom: spacing.xs,
  },
  /** Matches the goal card's overall percent, so the two cards rhyme. */
  summaryPercentPhone: {
    fontSize: fontSizes.xxxl,
    lineHeight: lineHeights.xxxl,
  },
  summaryPanel: {
    alignItems: "center",
    justifyContent: "center",
    maxWidth: 168,
    minWidth: 128,
    paddingHorizontal: spacing.xs,
  },
  summaryPanelCompact: {
    minWidth: 96,
  },
  summaryValue: {
    marginTop: spacing.xs,
  },
  summaryValueCompact: {
    fontSize: fontSizes.screenTitle,
    lineHeight: lineHeights.screenTitle,
  },
  weekNav: {
    alignItems: "center",
    flexDirection: "row",
    gap: spacing.sm,
    marginTop: spacing.md,
  },
  weekNavTitle: {
    flex: 1,
  },
});
