import { memo } from "react";
import type { StyleProp, ViewStyle } from "react-native";
import { StyleSheet, View } from "react-native";
import Svg, { Line } from "react-native-svg";

import { AppText } from "@/shared/components";
import { colors } from "@/theme/colors";
import {
  fonts,
  shadows,
  textGlow,
} from "@/theme/theme";

/**
 * active: the step the user is on · upcoming: open steps other than it ·
 * open: no step is singled out (edit mode) · completed: done.
 */
export type JourneyMilestoneEmphasis =
  | "active"
  | "completed"
  | "open"
  | "upcoming";

export type JourneyMilestoneLabelProps = {
  emphasis?: JourneyMilestoneEmphasis;
  number: number;
  /** Phone tier: full wrapping title on a dark backing, no empty subtitle. */
  phone?: boolean;
  side?: "left" | "right";
  style?: StyleProp<ViewStyle>;
  subtitle: string;
  title: string;
};

// NOTE: This label renders inside the zoomable journey-map canvas, so its
// font sizes are tuned to the board's coordinate space (relative to the 36px
// badge) rather than the app type scale — an intentional exception.
const BADGE_SIZE = 36;
const CONNECTOR_WIDTH = 14;
// Static SVG shared by every label — built once, never reconciled per render.
const goldenConnector = (
  <Svg
    height={12}
    style={{ pointerEvents: "none" }}
    viewBox={`0 0 ${CONNECTOR_WIDTH} 12`}
    width={CONNECTOR_WIDTH}
  >
    <Line
      opacity={0.12}
      stroke={colors.primary}
      strokeLinecap="round"
      strokeWidth={5}
      x1={0}
      x2={CONNECTOR_WIDTH}
      y1={6}
      y2={6}
    />
    <Line
      opacity={0.82}
      stroke={colors.primary}
      strokeLinecap="round"
      strokeWidth={1}
      x1={0}
      x2={CONNECTOR_WIDTH}
      y1={6}
      y2={6}
    />
  </Svg>
);

export const JourneyMilestoneLabel = memo(function JourneyMilestoneLabel({
  emphasis = "open",
  number,
  phone = false,
  side = "right",
  style,
  subtitle,
  title,
}: JourneyMilestoneLabelProps) {
  const displayNumber = Math.min(Math.max(Math.round(number), 1), 99);
  const isLeft = side === "left";
  const completed = emphasis === "completed";
  // A phone shows the whole title (wrapping) and skips an empty subtitle line.
  const showSubtitle = !phone || subtitle.length > 0;

  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[
        styles.container,
        phone ? styles.containerPhone : styles.containerFixed,
        { pointerEvents: "none" },
        isLeft && styles.containerLeft,
        style,
      ]}
    >
      <View style={styles.connector}>
        {goldenConnector}
      </View>

      <View style={styles.badge}>
        <View
          style={[
            styles.badgeInnerRing,
            { pointerEvents: "none" },
          ]}
        />
        <AppText
          style={[styles.badgeText, completed && styles.completedText]}
        >
          {displayNumber}
        </AppText>
      </View>

      <View
        style={[
          styles.textBlock,
          phone && styles.textBlockPhone,
          isLeft ? styles.textBlockLeft : styles.textBlockRight,
        ]}
      >
        <AppText
          numberOfLines={phone ? undefined : 1}
          style={[
            styles.title,
            phone && styles.titlePhone,
            completed && styles.completedText,
            isLeft && styles.textAlignRight,
          ]}
        >
          {title}
        </AppText>
        {showSubtitle ? (
          <AppText
            numberOfLines={phone ? undefined : 1}
            style={[
              styles.subtitle,
              isLeft && styles.textAlignRight,
            ]}
            variant="caption"
          >
            {subtitle}
          </AppText>
        ) : null}
      </View>
    </View>
  );
});

const styles = StyleSheet.create({
  container: {
    width: 148,
    flexDirection: "row",
    alignItems: "center",
  },
  containerFixed: {
    height: 40,
  },
  /** Height comes from the positioning style; wrapped lines overflow evenly. */
  containerPhone: {
    minHeight: 40,
  },
  containerLeft: {
    flexDirection: "row-reverse",
  },
  connector: {
    width: CONNECTOR_WIDTH,
    height: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  badge: {
    width: BADGE_SIZE,
    height: BADGE_SIZE,
    borderRadius: BADGE_SIZE / 2,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surfaceGlass,
    alignItems: "center",
    justifyContent: "center",
    ...shadows.goldGlow,
  },
  badgeInnerRing: {
    position: "absolute",
    inset: 3,
    borderRadius: (BADGE_SIZE - 6) / 2,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.borderSoft,
  },
  badgeText: {
    color: colors.primary,
    fontFamily: fonts.serif,
    fontSize: 17,
    fontWeight: "600",
    lineHeight: 21,
    textAlign: "center",
    ...textGlow(colors.primaryGlow, 5),
  },
  completedText: {
    color: colors.textMuted,
    ...textGlow(colors.transparent, 0),
  },
  textBlock: {
    flex: 1,
    minWidth: 0,
    justifyContent: "center",
  },
  /**
   * Hugs the text and backs it with a dark pill so it reads over the art.
   * `flexBasis: "auto"` undoes the 0 basis `flex: 1` sets in `textBlock` —
   * without it the column starts at zero width and never grows, so the title
   * wraps one letter per line.
   */
  textBlockPhone: {
    flexBasis: "auto",
    flexGrow: 0,
    flexShrink: 1,
  },
  /** Left-side labels grow toward the map edge; keep text hugging the badge. */
  textAlignRight: {
    textAlign: "right",
  },
  textBlockLeft: {
    marginRight: 8,
  },
  textBlockRight: {
    marginLeft: 8,
  },
  title: {
    color: colors.primarySoft,
    fontFamily: fonts.serif,
    fontSize: 15,
    fontWeight: "500",
    letterSpacing: 0.15,
    lineHeight: 18,
    textAlign: "left",
    ...textGlow(colors.primaryGlow, 4),
  },
  titlePhone: {
    fontSize: 13,
    lineHeight: 16,
  },
  subtitle: {
    marginTop: 1,
    fontSize: 11,
    fontWeight: "300",
    letterSpacing: 0.1,
    lineHeight: 14,
    textAlign: "left",
  },
});
