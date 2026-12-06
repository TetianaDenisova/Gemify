import type { BlockIcon } from "@/dto/timeBlocks";

/** One quest or habit inside a block of the day plan. */
export type DayItem = {
  done: boolean;
  /** Dream % the quest adds — quests only. */
  gainPercent?: number;
  /** Which spark the quest draws (see questIconVariant) — quests only. */
  iconVariant?: number;
  key: string;
  kind: "quest" | "habit";
  onPress: () => void;
  onToggle: () => void;
  /** Current streak — habits only. */
  streakDays?: number;
  subtitle: string;
  title: string;
};

export type DayBlock = {
  icon: BlockIcon;
  items: DayItem[];
  key: string;
  label: string;
  /** The day has already moved past this block. */
  passed: boolean;
  /** Start time, null for the flexible block. */
  time: string | null;
};

export function doneCount(block: DayBlock): number {
  return block.items.filter((item) => item.done).length;
}

/** Open items first; checked-off ones sink below them. */
export function openItemsFirst<T extends DayItem>(items: readonly T[]): T[] {
  return [
    ...items.filter((item) => !item.done),
    ...items.filter((item) => item.done),
  ];
}
