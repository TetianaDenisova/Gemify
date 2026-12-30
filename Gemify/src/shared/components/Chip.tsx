import type { ReactNode } from "react";
import {
  Pressable,
  StyleSheet,
  View,
  type StyleProp,
  type ViewStyle,
} from "react-native";

import { colors } from "@/theme/colors";
import { fontSizes, layout, pressed, radius, shadows, spacing, withOpacity } from "@/theme/theme";

import { AppText } from "./AppText";

/**
 * `pill` (default): serif label, gold glow when selected — standalone choices.
 * `compact`: sans label, tinted fill instead of a glow — dense rows of
 * options inside a form (e.g. seven weekday chips on one line).
 */
export type ChipVariant = "pill" | "compact";

export type ChipProps = {
  accessibilityLabel?: string;
  /**
   * For pills in a fixed-width cell: a smaller label that stays on one line
   * and shrinks to fit rather than spilling out of the chip.
   */
  fitLabel?: boolean;
  icon?: ReactNode;
  label: string;
  onPress: () => void;
  selected?: boolean;
  style?: StyleProp<ViewStyle>;
  variant?: ChipVariant;
};

/**
 * Selectable option chip (days, times, states). Unselected: dark glass with a
 * soft border; selected: gold border + glow + gold label.
 */
export function Chip({
  accessibilityLabel,
  fitLabel = false,
  icon,
  label,
  onPress,
  selected = false,
  style,
  variant = "pill",
}: ChipProps) {
  const compact = variant === "compact";

  return (
    <Pressable
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityRole="button"
      accessibilityState={{ selected }}
      onPress={onPress}
      style={({ pressed: isPressed }) => [
        styles.chip,
        compact && styles.compact,
        fitLabel && styles.fit,
        selected && (compact ? styles.compactSelected : styles.selected),
        isPressed && pressed,
        style,
      ]}
    >
      {icon ? <View>{icon}</View> : null}
      <AppText
        color={selected ? colors.primary : colors.textSecondary}
        adjustsFontSizeToFit={fitLabel}
        minimumFontScale={fitLabel ? 0.7 : undefined}
        numberOfLines={compact || fitLabel ? 1 : undefined}
        style={fitLabel && styles.fitLabel}
        variant={compact ? "labelStrong" : "pill"}
      >
        {label}
      </AppText>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  chip: {
    alignItems: "center",
    backgroundColor: colors.surfaceDeep,
    borderColor: colors.borderSoft,
    borderRadius: radius.md,
    borderWidth: 1,
    flexDirection: "row",
    gap: spacing.sm,
    justifyContent: "center",
    minHeight: 48,
    paddingHorizontal: spacing.md,
  },
  compact: {
    minHeight: layout.minTouchTarget,
    paddingHorizontal: 0,
  },
  compactSelected: {
    backgroundColor: withOpacity(colors.primary, 0.14),
    borderColor: colors.primary,
  },
  fit: {
    gap: spacing.xs,
  },
  fitLabel: {
    flexShrink: 1,
    fontSize: fontSizes.md,
  },
  selected: {
    borderColor: colors.primary,
    ...shadows.goldGlow,
  },
});
