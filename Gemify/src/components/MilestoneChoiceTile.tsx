import { LinearGradient } from "expo-linear-gradient";
import type { ReactNode } from "react";
import { Pressable, StyleSheet, View } from "react-native";

import { AppText, ChevronIcon } from "@/shared/components";
import { colors } from "@/theme/colors";
import {
  gradients,
  iconSizes,
  pressed,
  radius,
  spacing,
  withOpacity,
} from "@/theme/theme";

const BADGE_SIZE = 48;

export type MilestoneChoiceTileProps = {
  /** Icon drawn inside the round badge. */
  icon: ReactNode;
  onPress: () => void;
  subtitle: string;
  title: string;
  /** `primary` is the lit, gold choice; `dashed` the quiet alternative. */
  variant: "primary" | "dashed";
};

/** One large, tappable "which way now?" choice: badge · title/subtitle · chevron. */
export function MilestoneChoiceTile({
  icon,
  onPress,
  subtitle,
  title,
  variant,
}: MilestoneChoiceTileProps) {
  const primary = variant === "primary";
  return (
    <Pressable
      accessibilityHint={subtitle}
      accessibilityLabel={title}
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed: isPressed }) => [
        styles.tile,
        primary ? styles.tilePrimary : styles.tileDashed,
        isPressed && pressed,
      ]}
    >
      {primary ? (
        <LinearGradient
          colors={[withOpacity(colors.primary, 0.18), withOpacity(colors.primary, 0.04)]}
          end={{ x: 1, y: 1 }}
          pointerEvents="none"
          start={{ x: 0, y: 0 }}
          style={StyleSheet.absoluteFill}
        />
      ) : null}
      {primary ? (
        <LinearGradient
          colors={gradients.cta}
          end={{ x: 1, y: 1 }}
          start={{ x: 0, y: 0 }}
          style={styles.badge}
        >
          {icon}
        </LinearGradient>
      ) : (
        <View style={[styles.badge, styles.badgeOutline]}>{icon}</View>
      )}
      <View style={styles.copy}>
        <AppText
          color={primary ? colors.primaryBright : colors.textPrimary}
          variant="pill"
        >
          {title}
        </AppText>
        <AppText color={colors.textSecondary} variant="bodySmall">
          {subtitle}
        </AppText>
      </View>
      <ChevronIcon
        color={primary ? colors.primary : colors.textMuted}
        direction="right"
        size={iconSizes.sm}
      />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  tile: {
    alignItems: "center",
    borderRadius: radius.card,
    borderWidth: 1,
    flexDirection: "row",
    gap: spacing.md,
    overflow: "hidden",
    padding: spacing.md + spacing.xs,
  },
  tilePrimary: {
    borderColor: colors.borderStrong,
  },
  tileDashed: {
    backgroundColor: colors.surfaceCard,
    borderColor: colors.border,
    borderStyle: "dashed",
  },
  badge: {
    alignItems: "center",
    borderRadius: radius.round,
    height: BADGE_SIZE,
    justifyContent: "center",
    width: BADGE_SIZE,
  },
  badgeOutline: {
    borderColor: colors.border,
    borderWidth: 1,
  },
  copy: {
    flex: 1,
    gap: spacing.xs,
    minWidth: 0,
  },
});
