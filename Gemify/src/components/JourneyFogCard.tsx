import { LinearGradient } from "expo-linear-gradient";
import { useEffect } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import Animated, { Easing, Keyframe } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { FOG_LIGHT_AFTER_DAYS, type FogLevel } from "@/domain/fog";
import { useLayoutSize } from "@/hooks/useLayoutSize";
import {
  AppButton,
  AppText,
  ArrowRightIcon,
  CheckIcon,
  CloseIcon,
  FogIcon,
} from "@/shared/components";
import { colors } from "@/theme/colors";
import {
  controls,
  fontSizes,
  iconSizes,
  layout,
  lineHeights,
  radius,
  shadows,
  spacing,
  withOpacity,
} from "@/theme/theme";

/** "The fog has lifted" leaves by itself after this long. */
const CLEARED_AUTO_HIDE_MS = 6000;
const ICON_BADGE_SIZE = 40;
const PILL_BADGE_SIZE = 26;
const GAUGE_SEGMENT_WIDTH = 14;
const GAUGE_HEIGHT = 4;
const DROP_DISTANCE = 16;

const entering = new Keyframe({
  0: { opacity: 0, transform: [{ translateY: -DROP_DISTANCE }] },
  100: {
    easing: Easing.out(Easing.cubic),
    opacity: 1,
    transform: [{ translateY: 0 }],
  },
}).duration(900);
const exiting = new Keyframe({
  0: { opacity: 1, transform: [{ translateY: 0 }] },
  100: {
    easing: Easing.in(Easing.cubic),
    opacity: 0,
    transform: [{ translateY: -DROP_DISTANCE }],
  },
}).duration(400);

export type JourneyFogCardProps = {
  /**
   * Shrinks the card to a one-line pill — used while the quest sheet is open,
   * so the card's call to action doesn't repeat the sheet's.
   */
  compact?: boolean;
  idleDays: number | null;
  level: FogLevel;
  /** Set while the fog is lifting: the card reports the step instead. */
  liftedFrom: FogLevel | null;
  onChooseQuest: () => void;
  onDismiss: () => void;
  onOpenHabits: () => void;
};

function plural(count: number, one: string, many = `${one}s`): string {
  return `${count} ${count === 1 ? one : many}`;
}

/** "5 days", "3 weeks", "2 months": a long gap reads as a span, not a tally. */
function idleSpan(days: number): string {
  if (days < 14) return plural(days, "day");
  if (days < 60) return plural(Math.floor(days / 7), "week");
  return plural(Math.floor(days / 30), "month");
}

function copyFor(
  level: FogLevel,
  lifting: boolean,
): { eyebrow: string; title: string; body: string } {
  if (lifting) {
    return level === 0
      ? { body: "Keep the pace.", eyebrow: "Fog lifted", title: "Your road is clear" }
      : {
          body: "One more quest or habit clears it.",
          eyebrow: "Fog thinning",
          title: "Half the fog is gone",
        };
  }
  if (level === 2) {
    return {
      body: "One quest or habit clears half.",
      eyebrow: "Thick fog",
      title: "Fog on your road",
    };
  }
  return {
    body: "One quest or habit clears it.",
    eyebrow: "Light fog",
    title: "Mist on your road",
  };
}

/** Two-segment gauge of how thick the fog is (0–2). */
function FogGauge({ level, lifting }: { level: FogLevel; lifting: boolean }) {
  const fill = lifting ? colors.primary : colors.fogWisp;
  return (
    <View
      accessibilityLabel={`Fog ${level} of 2`}
      style={styles.gauge}
    >
      {[1, 2].map((segment) => (
        <View
          key={segment}
          style={[
            styles.gaugeSegment,
            segment <= level && { backgroundColor: withOpacity(fill, 0.75) },
          ]}
        />
      ))}
    </View>
  );
}

/**
 * The fog's message at the top of the journey map: how thick it is and the
 * one step that thins it, or — right after a step — that it has lifted.
 */
export function JourneyFogCard({
  compact = false,
  idleDays,
  level,
  liftedFrom,
  onChooseQuest,
  onDismiss,
  onOpenHabits,
}: JourneyFogCardProps) {
  const insets = useSafeAreaInsets();
  const { phone } = useLayoutSize();
  const lifting = liftedFrom !== null;
  const cleared = lifting && level === 0;

  useEffect(() => {
    if (!cleared) return;
    const timer = setTimeout(onDismiss, CLEARED_AUTO_HIDE_MS);
    return () => clearTimeout(timer);
  }, [cleared, onDismiss]);

  const { body, eyebrow, title } = copyFor(level, lifting);
  const headerHeight = phone ? layout.headerHeightPhone : layout.headerHeight;
  const accent = lifting ? colors.primary : colors.fogWisp;
  const showIdle =
    !lifting && idleDays !== null && idleDays >= FOG_LIGHT_AFTER_DAYS;

  const top = insets.top + headerHeight + spacing.sm;

  if (compact) {
    return (
      <View pointerEvents="none" style={[styles.wrap, { top }]}>
        <View style={[styles.pill, lifting && styles.cardLifting]}>
          <View
            style={[
              styles.pillBadge,
              { backgroundColor: withOpacity(accent, 0.14) },
            ]}
          >
            {lifting ? (
              <CheckIcon color={colors.primary} size={iconSizes.sm - spacing.xs} />
            ) : (
              <FogIcon color={colors.fogWisp} size={iconSizes.sm - spacing.xs} />
            )}
          </View>
          <AppText color={accent} variant="captionStrong">
            {eyebrow.toUpperCase()}
          </AppText>
          <FogGauge level={level} lifting={lifting} />
          {showIdle ? (
            <AppText color={colors.textSecondary} numberOfLines={1} variant="caption">
              {`Quiet for ${idleSpan(idleDays ?? 0)}`}
            </AppText>
          ) : null}
        </View>
      </View>
    );
  }

  return (
    <Animated.View
      entering={entering}
      exiting={exiting}
      style={[styles.wrap, { top }]}
    >
      <View
        accessibilityLiveRegion="polite"
        style={[styles.card, lifting && styles.cardLifting]}
      >
        <LinearGradient
          colors={[withOpacity(accent, 0.12), withOpacity(accent, 0)]}
          end={{ x: 0.8, y: 1 }}
          pointerEvents="none"
          start={{ x: 0, y: 0 }}
          style={StyleSheet.absoluteFill}
        />
        <View style={styles.titleRow}>
          <View
            style={[
              styles.iconBadge,
              { backgroundColor: withOpacity(accent, 0.14), borderColor: withOpacity(accent, 0.3) },
            ]}
          >
            {lifting ? (
              <CheckIcon color={colors.primary} size={iconSizes.md} />
            ) : (
              <FogIcon color={colors.fogWisp} size={iconSizes.md} />
            )}
          </View>
          <View style={styles.titleCopy}>
            <View style={styles.eyebrowRow}>
              <AppText color={accent} variant="captionStrong">
                {eyebrow.toUpperCase()}
              </AppText>
              <FogGauge level={level} lifting={lifting} />
            </View>
            <AppText color={colors.textPrimary} variant="pill">
              {title}
            </AppText>
          </View>
          <Pressable
            accessibilityLabel="Hide this message"
            accessibilityRole="button"
            hitSlop={12}
            onPress={onDismiss}
            style={styles.close}
          >
            <CloseIcon color={colors.textMuted} size={iconSizes.sm} />
          </Pressable>
        </View>

        <AppText color={colors.textSecondary} variant="bodySmall">
          {showIdle ? (
            <AppText color={colors.fogWisp} variant="labelStrong">
              {`Quiet for ${idleSpan(idleDays ?? 0)}. `}
            </AppText>
          ) : null}
          {body}
        </AppText>

        {level > 0 ? (
          <View style={styles.actions}>
            <AppButton
              density="compact"
              icon={<ArrowRightIcon color={colors.textOnPrimary} size={iconSizes.sm} />}
              label="Choose a quest"
              onPress={onChooseQuest}
              style={styles.primaryAction}
              textStyle={styles.actionLabel}
            />
            {level === 2 && !lifting ? (
              <AppButton
                density="compact"
                label="Tick a habit"
                onPress={onOpenHabits}
                style={styles.secondaryAction}
                textStyle={styles.ghostLabel}
                variant="ghost"
              />
            ) : null}
          </View>
        ) : null}
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    alignItems: "center",
    left: spacing.md + spacing.xs,
    position: "absolute",
    right: spacing.md + spacing.xs,
  },
  card: {
    // Opaque: map labels must not show through the message.
    backgroundColor: colors.backgroundSoft,
    borderColor: withOpacity(colors.fogWisp, 0.18),
    borderRadius: radius.card,
    borderWidth: 1,
    gap: spacing.sm + spacing.xs,
    maxWidth: layout.contentMaxWidth,
    overflow: "hidden",
    padding: spacing.md,
    width: "100%",
    ...shadows.softDark,
  },
  pill: {
    alignItems: "center",
    backgroundColor: colors.backgroundSoft,
    borderColor: withOpacity(colors.fogWisp, 0.22),
    borderRadius: radius.round,
    borderWidth: 1,
    flexDirection: "row",
    gap: spacing.sm,
    maxWidth: "100%",
    paddingLeft: spacing.sm,
    paddingRight: spacing.md,
    paddingVertical: spacing.sm,
  },
  pillBadge: {
    alignItems: "center",
    borderRadius: radius.round,
    height: PILL_BADGE_SIZE,
    justifyContent: "center",
    width: PILL_BADGE_SIZE,
  },
  cardLifting: {
    borderColor: withOpacity(colors.primary, 0.4),
  },
  titleRow: {
    alignItems: "center",
    flexDirection: "row",
    gap: spacing.sm + spacing.xs,
  },
  iconBadge: {
    alignItems: "center",
    borderRadius: radius.round,
    borderWidth: 1,
    flexShrink: 0,
    height: ICON_BADGE_SIZE,
    justifyContent: "center",
    width: ICON_BADGE_SIZE,
  },
  titleCopy: {
    flex: 1,
    gap: spacing.xs / 2,
  },
  eyebrowRow: {
    alignItems: "center",
    flexDirection: "row",
    gap: spacing.sm,
  },
  gauge: {
    flexDirection: "row",
    gap: spacing.xs / 2,
  },
  gaugeSegment: {
    backgroundColor: withOpacity(colors.fogWisp, 0.15),
    borderRadius: radius.round,
    height: GAUGE_HEIGHT,
    width: GAUGE_SEGMENT_WIDTH,
  },
  close: {
    alignSelf: "flex-start",
  },
  actions: {
    alignItems: "center",
    flexDirection: "row",
    gap: spacing.sm,
  },
  primaryAction: {
    borderRadius: radius.round,
    flex: 1,
    minHeight: controls.button.pill.height,
  },
  /** A set width: sized to its label, iOS stretches it over the main button. */
  secondaryAction: {
    width: 124,
  },
  actionLabel: {
    fontSize: fontSizes.lg,
    lineHeight: lineHeights.lg,
  },
  ghostLabel: {
    color: colors.fogWisp,
    fontSize: fontSizes.md,
    lineHeight: lineHeights.md,
  },
});
