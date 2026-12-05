import { useEffect } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import Animated, { Easing, Keyframe } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { FOG_LIGHT_AFTER_DAYS, type FogLevel } from "@/domain/fog";
import { useLayoutSize } from "@/hooks/useLayoutSize";
import {
  AppButton,
  AppText,
  CheckIcon,
  CloseIcon,
  FogIcon,
} from "@/shared/components";
import { colors } from "@/theme/colors";
import { iconSizes, layout, radius, spacing, withOpacity } from "@/theme/theme";

/** "The fog has lifted" leaves by itself after this long. */
const CLEARED_AUTO_HIDE_MS = 6000;
const ICON_BADGE_SIZE = 28;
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

function copyFor(
  level: FogLevel,
  idleDays: number | null,
  lifting: boolean,
): { title: string; body: string } {
  if (lifting) {
    return level === 0
      ? { body: "Your road is clear again.", title: "Step done — the fog lifted" }
      : {
          body: "One more quest or habit and the road is clear.",
          title: "Step done — half the fog lifted",
        };
  }
  const idle =
    idleDays !== null && idleDays >= FOG_LIGHT_AFTER_DAYS
      ? `${plural(idleDays, "day")} without a step`
      : null;
  if (level === 2) {
    return {
      body: `${idle ? `${idle}. ` : ""}Complete a quest or a habit and half the fog lifts.`,
      title: "The road is lost in fog",
    };
  }
  return {
    body: "Complete a quest or a habit and it clears.",
    title: idle ? `Light fog · ${idle}` : "Light fog",
  };
}

/**
 * The fog's message at the top of the journey map: how thick it is and the
 * one step that thins it, or — right after a step — that it has lifted.
 */
export function JourneyFogCard({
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

  const { body, title } = copyFor(level, idleDays, lifting);
  const headerHeight = phone ? layout.headerHeightPhone : layout.headerHeight;

  return (
    <Animated.View
      entering={entering}
      exiting={exiting}
      style={[styles.wrap, { top: insets.top + headerHeight + spacing.sm }]}
    >
      <View
        accessibilityLiveRegion="polite"
        style={[styles.card, lifting && styles.cardLifting]}
      >
        <View style={styles.titleRow}>
          <View style={[styles.iconBadge, lifting && styles.iconBadgeLifting]}>
            {lifting ? (
              <CheckIcon color={colors.primary} size={iconSizes.sm} />
            ) : (
              <FogIcon color={colors.fogWisp} size={iconSizes.sm} />
            )}
          </View>
          <AppText
            color={colors.textPrimary}
            style={styles.title}
            variant="subtitle"
          >
            {title}
          </AppText>
          <Pressable
            accessibilityLabel="Hide this message"
            accessibilityRole="button"
            hitSlop={12}
            onPress={onDismiss}
          >
            <CloseIcon color={colors.textSecondary} size={iconSizes.sm} />
          </Pressable>
        </View>
        <AppText color={colors.textSecondary} variant="label">
          {body}
        </AppText>
        {level > 0 ? (
          <View style={styles.actions}>
            <AppButton
              density="compact"
              label="Choose a quest"
              onPress={onChooseQuest}
              style={styles.primaryAction}
            />
            {level === 2 && !lifting ? (
              <AppButton
                density="compact"
                label="Habits"
                onPress={onOpenHabits}
                variant="secondary"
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
    backgroundColor: withOpacity(colors.background, 0.9),
    borderColor: withOpacity(colors.fogWisp, 0.25),
    borderRadius: radius.card,
    borderWidth: 1,
    gap: spacing.sm + spacing.xs,
    maxWidth: layout.contentMaxWidth,
    paddingHorizontal: spacing.md + spacing.xs / 2,
    paddingVertical: spacing.md,
    width: "100%",
  },
  cardLifting: {
    borderColor: withOpacity(colors.primary, 0.4),
  },
  titleRow: {
    alignItems: "center",
    flexDirection: "row",
    gap: spacing.sm + spacing.xs / 2,
  },
  iconBadge: {
    alignItems: "center",
    backgroundColor: withOpacity(colors.fogWisp, 0.14),
    borderRadius: radius.round,
    flexShrink: 0,
    height: ICON_BADGE_SIZE,
    justifyContent: "center",
    width: ICON_BADGE_SIZE,
  },
  iconBadgeLifting: {
    backgroundColor: withOpacity(colors.primary, 0.18),
  },
  title: {
    flex: 1,
    fontWeight: "700",
  },
  actions: {
    flexDirection: "row",
    gap: spacing.sm + spacing.xs,
  },
  primaryAction: {
    flex: 1,
  },
});
