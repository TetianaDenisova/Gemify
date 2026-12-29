import { StyleSheet } from "react-native";

import { AppText } from "@/shared/components";
import { colors } from "@/theme/colors";
import { fontSizes, lineHeights, spacing } from "@/theme/theme";

/** The dream's name, above the title of the steps that follow the naming. */
export function DreamNameLabel({ name }: { name: string }) {
  return (
    <AppText
      align="center"
      color={colors.primary}
      numberOfLines={1}
      style={styles.name}
      variant="actionTitle"
    >
      {name}
    </AppText>
  );
}

const styles = StyleSheet.create({
  name: {
    fontSize: fontSizes.xxl,
    fontStyle: "italic",
    lineHeight: lineHeights.xxl,
    marginBottom: spacing.sm,
  },
});
