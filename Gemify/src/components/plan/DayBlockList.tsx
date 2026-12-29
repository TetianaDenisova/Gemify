import { Pressable, StyleSheet, View } from "react-native";

import {
  doneCount,
  openItemsFirst,
  type DayBlock,
} from "@/components/plan/dayBlocks";
import { DayItemRow } from "@/components/plan/DayFocusCard";
import { AppText, ChevronIcon, PlusIcon } from "@/shared/components";
import { colors } from "@/theme/colors";
import { iconSizes, layout, pressed, spacing } from "@/theme/theme";

/** Width of the time column, so the block names line up. */
const TIME_COLUMN_WIDTH = 48;
const ROW_HEIGHT = 52;

type DayBlockListProps = {
  blocks: readonly DayBlock[];
  /** Keys of the rows opened in place to show their list. */
  expandedKeys: ReadonlySet<string>;
  /** Omit on a day that has passed: no "+ Add" / "Add quest". */
  onAddQuest?: (blockKey: string) => void;
  /** Opens or closes a row's list; the focus card stays where it is. */
  onToggle: (blockKey: string) => void;
};

/** The day's other blocks as one-line rows: time · name · count. */
export function DayBlockList({
  blocks,
  expandedKeys,
  onAddQuest,
  onToggle,
}: DayBlockListProps) {
  if (blocks.length === 0) return null;

  return (
    <View>
      {blocks.map((block) => {
        const total = block.items.length;
        const empty = total === 0;
        const addable = empty && onAddQuest !== undefined;
        const expanded = !empty && expandedKeys.has(block.key);

        return (
          <View key={block.key} style={styles.block}>
            <Pressable
              accessibilityLabel={
                addable
                  ? `Add quest to ${block.label}`
                  : `${expanded ? "Close" : "Open"} ${block.label}`
              }
              accessibilityRole="button"
              accessibilityState={{ expanded }}
              onPress={() =>
                addable ? onAddQuest(block.key) : onToggle(block.key)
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
              <AppText
                numberOfLines={1}
                style={styles.label}
                variant="bodySerif"
              >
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
                direction={expanded ? "up" : "down"}
                size={iconSizes.sm}
              />
            </Pressable>

            {expanded ? (
              <View style={styles.items}>
                {openItemsFirst(block.items).map((item) => (
                  <DayItemRow item={item} key={item.key} />
                ))}
                {onAddQuest ? (
                  <Pressable
                    accessibilityLabel={`Add quest to ${block.label}`}
                    accessibilityRole="button"
                    onPress={() => onAddQuest(block.key)}
                    style={({ pressed: isPressed }) => [
                      styles.addQuest,
                      isPressed && pressed,
                    ]}
                  >
                    <PlusIcon color={colors.primary} size={iconSizes.sm} />
                    <AppText color={colors.primary} variant="labelStrong">
                      Add quest
                    </AppText>
                  </Pressable>
                ) : null}
              </View>
            ) : null}
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  addQuest: {
    alignItems: "center",
    flexDirection: "row",
    gap: spacing.sm,
    minHeight: layout.minTouchTarget,
  },
  block: {
    borderBottomColor: colors.divider,
    borderBottomWidth: 1,
  },
  items: {
    gap: spacing.sm,
    paddingBottom: spacing.sm,
  },
  label: {
    flex: 1,
    minWidth: 0,
  },
  row: {
    alignItems: "center",
    flexDirection: "row",
    gap: spacing.md - spacing.xs,
    minHeight: ROW_HEIGHT,
  },
  time: {
    width: TIME_COLUMN_WIDTH,
  },
});
