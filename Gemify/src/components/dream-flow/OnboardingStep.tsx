import type { ReactNode } from "react";
import { StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { useLayoutSize } from "@/hooks/useLayoutSize";
import {
  AppButton,
  AppText,
  ArrowRightIcon,
  HintRow,
  ScreenScaffold,
} from "@/shared/components";
import { colors } from "@/theme/colors";
import { fontSizes, layout, lineHeights, spacing } from "@/theme/theme";

import { PORTAL_FIELD_SHARE } from "./DreamFlowScene";
import { StepRow } from "./transition";

/** Naming and describing share the Continue button, so it stays put. */
const TEXT_STEPS = [0, 1] as const;

export type OnboardingStepProps = {
  /** Extra line above the title; moves with it. */
  aboveTitle?: ReactNode;
  /** The step's form controls; a function form receives the compact-layout flag. */
  children: ReactNode | ((compactLayout: boolean) => ReactNode);
  continueDisabled?: boolean;
  hint: string;
  onContinue: () => void;
  subtitle?: string;
  title: string;
};

/**
 * Shared shell of the text steps of dream creation: centered title/subtitle,
 * the step's input, a hint, and the primary Continue button — with the compact
 * spacing for short screens. Header and background belong to the flow screen.
 */
export function OnboardingStep({
  aboveTitle,
  children,
  continueDisabled = false,
  hint,
  onContinue,
  subtitle,
  title,
}: OnboardingStepProps) {
  const insets = useSafeAreaInsets();
  // `short` already folds in the phone tier; the landscape term stays as it was.
  const { height, phone, short, width } = useLayoutSize();
  const compactLayout = short || width > height;
  const sectionGap = compactLayout ? spacing.md : spacing.xl;
  const contentTop =
    insets.top + (phone ? layout.headerHeightPhone : layout.headerHeight);
  const titleGap = compactLayout ? spacing.xs : spacing.sm;

  return (
    <ScreenScaffold
      contentStyle={[
        styles.content,
        {
          paddingBottom: compactLayout ? spacing.md : spacing.lg,
          paddingTop: contentTop,
        },
      ]}
      keyboardAvoiding
      scroll={false}
      style={styles.screen}
    >
      <View style={[styles.topContent, { marginTop: titleGap }]}>
        <StepRow row={0} style={styles.row}>
          {aboveTitle}
          <AppText
            align="center"
            style={compactLayout && styles.titleCompact}
            variant="screenTitle"
          >
            {title}
          </AppText>
        </StepRow>

        {subtitle ? (
          <StepRow row={0} style={styles.row}>
            <AppText
              align="center"
              style={[styles.subtitle, phone && styles.subtitlePhone]}
              variant="subtitle"
            >
              {subtitle}
            </AppText>
          </StepRow>
        ) : null}
      </View>

      <StepRow
        row={1}
        style={[
          styles.formArea,
          { marginTop: compactLayout ? spacing.sm : spacing.md },
          // On phones the field sits inside the ring of the background.
          phone && { width: width * PORTAL_FIELD_SHARE },
        ]}
      >
        {typeof children === "function" ? children(compactLayout) : children}
      </StepRow>

      <View style={[styles.bottomArea, { marginTop: sectionGap }]}>
        <StepRow
          row={2}
          style={{ marginBottom: compactLayout ? spacing.md : spacing.lg }}
        >
          <HintRow text={hint} />
        </StepRow>

        <StepRow row={3} steadyAcross={TEXT_STEPS}>
          <AppButton
            disabled={continueDisabled}
            icon={<ArrowRightIcon color={colors.textOnPrimary} />}
            label="Continue"
            onPress={onContinue}
            size="lg"
            variant="primary"
          />
        </StepRow>
      </View>
    </ScreenScaffold>
  );
}

const styles = StyleSheet.create({
  bottomArea: {
    width: "100%",
  },
  content: {
    justifyContent: "space-between",
  },
  formArea: {
    alignItems: "center",
    alignSelf: "center",
    width: "100%",
  },
  row: {
    width: "100%",
  },
  screen: {
    backgroundColor: colors.transparent,
  },
  subtitle: {
    marginTop: spacing.lg,
  },
  subtitlePhone: {
    marginTop: spacing.sm,
  },
  titleCompact: {
    fontSize: fontSizes.cardTitle,
    lineHeight: lineHeights.cardTitle,
  },
  topContent: {
    alignItems: "center",
    width: "100%",
  },
});
