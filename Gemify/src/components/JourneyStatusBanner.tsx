import { useEffect } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import Animated, { Easing, Keyframe } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import type { JourneyStatus } from "@/domain/journeyStatus";
import { useLayoutSize } from "@/hooks/useLayoutSize";
import { AppText, SunHorizonIcon } from "@/shared/components";
import { colors } from "@/theme/colors";
import { layout, radius, spacing, withOpacity } from "@/theme/theme";

/** The banner steps back on its own after this long. */
const AUTO_HIDE_MS = 9000;
const ICON_SIZE = 16;
const ICON_BADGE_SIZE = 28;
/** The toast drops this far into place, like the fog-clearing toast. */
const DROP_DISTANCE = 16;

// Same motion as the design's fog toast: a short drop from above while it
// fades in (toastIn), and the reverse on the way out.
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

export type JourneyStatusBannerProps = {
  status: JourneyStatus | null;
  onDismiss: () => void;
};

/**
 * The once-a-day status toast at the top of the journey map, under the
 * header. Tap to dismiss; it also leaves by itself.
 */
export function JourneyStatusBanner({
  status,
  onDismiss,
}: JourneyStatusBannerProps) {
  const insets = useSafeAreaInsets();
  const { phone } = useLayoutSize();

  useEffect(() => {
    if (status === null) return;
    const timer = setTimeout(onDismiss, AUTO_HIDE_MS);
    return () => clearTimeout(timer);
  }, [onDismiss, status]);

  if (status === null) return null;

  const headerHeight = phone ? layout.headerHeightPhone : layout.headerHeight;

  return (
    <Animated.View
      entering={entering}
      exiting={exiting}
      style={[
        styles.wrap,
        { top: insets.top + headerHeight + spacing.sm },
      ]}
    >
      <Pressable
        accessibilityHint="Dismisses the journey status"
        accessibilityLabel={`${status.title}. ${status.body}`}
        accessibilityRole="button"
        onPress={onDismiss}
        style={styles.card}
      >
        <View style={styles.titleRow}>
          <View style={styles.iconBadge}>
            <SunHorizonIcon size={ICON_SIZE} />
          </View>
          <AppText
            color={colors.textPrimary}
            style={styles.title}
            variant="subtitle"
          >
            {status.title}
          </AppText>
        </View>
        <AppText color={colors.textSecondary} variant="label">
          {status.body}
        </AppText>
      </Pressable>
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
    backgroundColor: withOpacity(colors.background, 0.9),
    borderColor: withOpacity(colors.primary, 0.4),
    borderRadius: radius.card,
    borderWidth: 1,
    gap: spacing.sm + spacing.xs,
    maxWidth: layout.contentMaxWidth,
    paddingHorizontal: spacing.md + spacing.xs / 2,
    paddingVertical: spacing.md,
    width: "100%",
  },
  titleRow: {
    alignItems: "center",
    flexDirection: "row",
    gap: spacing.sm + spacing.xs / 2,
  },
  iconBadge: {
    alignItems: "center",
    backgroundColor: withOpacity(colors.primary, 0.18),
    borderRadius: radius.round,
    flexShrink: 0,
    height: ICON_BADGE_SIZE,
    justifyContent: "center",
    width: ICON_BADGE_SIZE,
  },
  title: {
    flex: 1,
    fontWeight: "700",
  },
});
