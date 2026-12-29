import { Stack, useRouter, type Href } from "expo-router";
import { useCallback, type ReactNode } from "react";
import { StyleSheet, View, type StyleProp, type ViewStyle } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { useLayoutSize } from "@/hooks/useLayoutSize";
import { colors } from "@/theme/colors";
import { layout, spacing, withOpacity } from "@/theme/theme";

import { AppText } from "./AppText";
import { BackIcon } from "./icons";
import {
  IconButton,
  iconButtonSide,
  type IconButtonSize,
} from "./IconButton";

export type ScreenHeaderAction = {
  accessibilityLabel: string;
  disabled?: boolean;
  icon: ReactNode;
  label?: string;
  onPress: () => void;
};

export type ScreenHeaderProps = {
  /**
   * Render inside expo-router's transparent stack header slot instead of
   * inline. Use on stack screens; tab screens render the header inline at the
   * top of their scroll content.
   */
  asStackHeader?: boolean;
  /**
   * Stack header only: paint a near-opaque background and a hairline under
   * the header so scrolled content does not show through it. Leave off on
   * screens whose art is meant to run behind the header (maps, photos).
   */
  backdrop?: boolean;
  /** Where the default back button lands when there is no history (default "/"). */
  backFallback?: Href;
  buttonSize?: IconButtonSize;
  /** Custom centered content rendered instead of the title/subtitle block. */
  centerSlot?: ReactNode;
  /**
   * Left button. Defaults to a back button (onBack, else router.back, else
   * replace "/"). Pass null to render a spacer instead.
   */
  leftAction?: ScreenHeaderAction | null;
  onBack?: () => void;
  rightAction?: ScreenHeaderAction | null;
  /** Custom right-side content (e.g. a button group) rendered instead of rightAction. */
  rightSlot?: ReactNode;
  style?: StyleProp<ViewStyle>;
  subtitle?: string;
  title?: string;
};

function ActionSlot({
  action,
  phone,
  size,
}: {
  action: ScreenHeaderAction | null;
  phone: boolean;
  size: IconButtonSize;
}) {
  // The empty slot has to match the button it stands in for, or the centered
  // title drifts off center on the tier with the smaller button.
  const side = iconButtonSide(size, phone);

  if (!action) {
    return <View style={{ height: side, width: side }} />;
  }

  return <IconButton {...action} size={size} />;
}

/**
 * The app-wide screen header: left button · optional centered title/subtitle ·
 * right button. Replaces NavigationHeader and every hand-rolled screen header.
 */
export function ScreenHeader({
  asStackHeader = false,
  backdrop = false,
  backFallback = "/",
  buttonSize = "sm",
  centerSlot,
  leftAction,
  onBack,
  rightAction = null,
  rightSlot,
  style,
  subtitle,
  title,
}: ScreenHeaderProps) {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { phone } = useLayoutSize();

  const handleBack = useCallback(() => {
    if (onBack) {
      onBack();
      return;
    }

    if (router.canGoBack()) {
      router.back();
      return;
    }

    router.replace(backFallback);
  }, [backFallback, onBack, router]);

  const left =
    leftAction !== undefined
      ? leftAction
      : {
          accessibilityLabel: "Go back",
          icon: <BackIcon />,
          onPress: handleBack,
        };

  const hasTitle = Boolean(title);

  const row = (
    <View style={[styles.row, phone && styles.rowPhone, style]}>
      <ActionSlot action={left} phone={phone} size={buttonSize} />

      {centerSlot ? (
        <View style={styles.centerSlot}>{centerSlot}</View>
      ) : hasTitle ? (
        <View style={styles.titleBlock}>
          <AppText align="center" numberOfLines={1} variant="screenTitle">
            {title}
          </AppText>
          {subtitle ? (
            <AppText align="center" color={colors.primary} variant="subtitle">
              {subtitle}
            </AppText>
          ) : null}
        </View>
      ) : (
        <View style={styles.flexSpacer} />
      )}

      {rightSlot ?? (
        <ActionSlot action={rightAction} phone={phone} size={buttonSize} />
      )}
    </View>
  );

  if (!asStackHeader) {
    return row;
  }

  return (
    <Stack.Header asChild>
      <View
        style={[
          styles.stackHeader,
          backdrop && styles.stackHeaderBackdrop,
          { paddingTop: insets.top },
        ]}
      >
        {row}
      </View>
    </Stack.Header>
  );
}

const styles = StyleSheet.create({
  centerSlot: {
    alignItems: "center",
    flex: 1,
  },
  flexSpacer: {
    flex: 1,
  },
  row: {
    alignItems: "center",
    flexDirection: "row",
    gap: spacing.sm,
    justifyContent: "space-between",
    minHeight: layout.headerHeight,
    paddingHorizontal: spacing.lg,
  },
  rowPhone: {
    minHeight: layout.headerHeightPhone,
    paddingHorizontal: spacing.md,
  },
  stackHeader: {
    backgroundColor: colors.transparent,
    width: "100%",
  },
  stackHeaderBackdrop: {
    backgroundColor: withOpacity(colors.background, 0.92),
    borderBottomColor: colors.divider,
    borderBottomWidth: 1,
  },
  titleBlock: {
    flex: 1,
    minWidth: 0,
  },
});
