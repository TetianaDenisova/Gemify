import { Pressable, StyleSheet, View } from "react-native";

import { doneCount, type DayBlock } from "@/components/plan/dayBlocks";
import { AppText, ChevronIcon } from "@/shared/components";
import { colors } from "@/theme/colors";
import { iconSizes, pressed, spacing } from "@/theme/theme";

/** Width of the time column, so the block names line up. */
const TIME_COLUMN_WIDTH = 48;
const ROW_HEIGHT = 52;

type DayBlockListProps = {
  blocks: readonly DayBlock[];
  heading: string;
  /** Omit on a day that has passed: empty blocks then show no "+ Add". */
  onAddQuest?: (blockKey: string) => void;
  /** Brings a block up into the focus card. */
  onSelect: (blockKey: string) => void;
};

/** The day's other blocks as one-line rows: time · name · count. */
export function DayBlockList({
  blocks,
  heading,
  onAddQuest,
  onSelect,
}: DayBlockListProps) {
  if (blocks.length === 0) return null;

  return (
    <View>
      <AppText
        color={colors.textMuted}
        style={styles.heading}
        variant="captionStrong"
      >
        {heading}
      </AppText>
      {blocks.map((block) => {
        const total = block.items.length;
        const empty = total === 0;
        const addable = empty && onAddQuest !== undefined;

        return (
          <Pressable
            accessibilityLabel={
              addable ? `Add quest to ${block.label}` : `Open ${block.label}`
            }
            accessibilityRole="button"
            key={block.key}
            onPress={() =>
              addable ? onAddQuest(block.key) : onSelect(block.key)
            }
            style={({ pressed: isPressed }) => [
              styles.row,
              isPressed && pressed,
            ]}
          >
            <AppText
              color={colors.textMuted}
              style={styles.time}
              variant="caption"
            >
              {block.time ?? "Any"}
            </AppText>
            <AppText numberOfLines={1} style={styles.label} variant="bodySerif">
              {block.label}
            </AppText>
            {addable ? (
              <AppText color={colors.primary} variant="labelStrong">
                + Add
              </AppText>
            ) : empty ? null : (
              <AppText color={colors.textSecondary} variant="caption">
                {doneCount(block)} / {total}
              </AppText>
            )}
            <ChevronIcon
              color={colors.textMuted}
              direction="right"
              size={iconSizes.sm}
            />
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  heading: {
    marginBottom: spacing.xs,
    textTransform: "uppercase",
  },
  label: {
    flex: 1,
    minWidth: 0,
  },
  row: {
    alignItems: "center",
    borderBottomColor: colors.divider,
    borderBottomWidth: 1,
    flexDirection: "row",
    gap: spacing.md - spacing.xs,
    minHeight: ROW_HEIGHT,
  },
  time: {
    width: TIME_COLUMN_WIDTH,
  },
});
