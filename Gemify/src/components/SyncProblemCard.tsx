import { StyleSheet, View } from "react-native";

import { AppText, Card, ChevronIcon, SyncIcon } from "@/shared/components";
import type { SyncProblem } from "@/sync";
import { colors } from "@/theme/colors";
import { spacing } from "@/theme/theme";

function changes(count: number): string {
  return `${count} ${count === 1 ? "change" : "changes"}`;
}

function copyFor(problem: SyncProblem): { body: string; title: string } {
  const unsent =
    problem.unsent > 0
      ? ` ${changes(problem.unsent)} saved only on this device.`
      : "";

  switch (problem.kind) {
    case "signed-out":
      return {
        body: `Sign in again to keep your devices in step.${unsent}`,
        title: "Sync has stopped",
      };
    case "offline": {
      const since = problem.since
        ? ` since ${new Date(problem.since).toLocaleDateString()}`
        : "";
      return {
        body: `Check your internet connection.${unsent}`,
        title: `Not synced${since}`,
      };
    }
    case "error":
      return {
        body: `Your journey is safe on this device, and we'll keep trying.${unsent}`,
        title: "Sync isn't working",
      };
    case "rows":
      return {
        body: `${changes(problem.failedRows)} from your other device couldn't be saved here. Updating the app may help.`,
        title: "Some changes are missing",
      };
  }
}

/** Says that syncing needs attention. Tappable where it leads to a fix. */
export function SyncProblemCard({
  onPress,
  problem,
}: {
  onPress?: () => void;
  problem: SyncProblem;
}) {
  const { body, title } = copyFor(problem);

  return (
    <Card accessibilityLabel={`${title}. ${body}`} onPress={onPress} variant="glass">
      <View style={styles.row}>
        <SyncIcon color={colors.danger} />
        <View style={styles.copy}>
          <AppText variant="labelStrong">{title}</AppText>
          <AppText color={colors.textSecondary} variant="bodySmall">
            {body}
          </AppText>
        </View>
        {onPress ? (
          <ChevronIcon color={colors.textSecondary} direction="right" size={18} />
        ) : null}
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  copy: {
    flex: 1,
    gap: spacing.xs,
  },
  row: {
    alignItems: "center",
    flexDirection: "row",
    gap: spacing.md,
  },
});
