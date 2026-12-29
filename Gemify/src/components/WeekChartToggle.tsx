import { Pressable, StyleSheet, View } from "react-native";

import type { WeekChartStyle } from "@/hooks/useWeekChartStyle";
import { BarsChartIcon, LineChartIcon } from "@/shared/components";
import { colors } from "@/theme/colors";
import { layout, pressed, radius, spacing, withOpacity } from "@/theme/theme";

const OPTIONS = [
  { Icon: BarsChartIcon, key: "bars", label: "Show each day as bars" },
  { Icon: LineChartIcon, key: "path", label: "Show the week as a line" },
] as const;

/** Two-icon switch between the week's bars and its running-total line. */
export function WeekChartToggle({
  onChange,
  value,
}: {
  onChange: (value: WeekChartStyle) => void;
  value: WeekChartStyle;
}) {
  return (
    <View style={styles.track}>
      {OPTIONS.map(({ Icon, key, label }) => {
        const selected = key === value;
        return (
          <Pressable
            accessibilityLabel={label}
            accessibilityRole="button"
            accessibilityState={{ selected }}
            key={key}
            onPress={() => onChange(key)}
            style={({ pressed: isPressed }) => [
              styles.option,
              selected && styles.optionSelected,
              isPressed && pressed,
            ]}
          >
            <Icon
              color={selected ? colors.primary : colors.textMuted}
              size={20}
            />
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  option: {
    alignItems: "center",
    borderRadius: radius.md,
    height: layout.minTouchTarget - spacing.xs,
    justifyContent: "center",
    width: layout.minTouchTarget,
  },
  optionSelected: {
    backgroundColor: withOpacity(colors.primary, 0.14),
  },
  track: {
    backgroundColor: colors.surfaceDeep,
    borderColor: colors.borderFaint,
    borderRadius: radius.md,
    borderWidth: 1,
    flexDirection: "row",
  },
});
