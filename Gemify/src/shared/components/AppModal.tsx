import type { ReactNode } from "react";
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
  type StyleProp,
  type ViewStyle,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { useLayoutSize } from "@/hooks/useLayoutSize";
import { colors } from "@/theme/colors";
import { radius, spacing } from "@/theme/theme";

export type AppModalProps = {
  children: ReactNode;
  /** Overrides spacing around a centered, scrollable panel. */
  contentContainerStyle?: StyleProp<ViewStyle>;
  /** Tap on the scrim closes the modal. Default true. */
  dismissOnBackdrop?: boolean;
  /**
   * For sheets with text fields: lifts the sheet over the keyboard and keeps
   * it clear of the notch and home indicator. The sheet may get short, so its
   * content should scroll.
   */
  keyboardAvoiding?: boolean;
  /** Overrides the default max panel width (480 center / 760 sheet). */
  maxWidth?: number;
  onClose: () => void;
  /** Styles for the panel wrapper around children. */
  panelStyle?: StyleProp<ViewStyle>;
  /** Show the drag handle on sheet modals. Default true. */
  showHandle?: boolean;
  /** "center" floats a card mid-screen; "sheet" docks to the bottom. */
  variant?: "center" | "sheet";
  visible: boolean;
};

/**
 * App-wide modal shell: transparent fade Modal + scrim + positioned panel.
 * Panel visuals (gradients, borders) belong to the caller's children or
 * panelStyle.
 */
export function AppModal({
  children,
  contentContainerStyle,
  dismissOnBackdrop = true,
  keyboardAvoiding = false,
  maxWidth,
  onClose,
  panelStyle,
  showHandle = true,
  variant = "center",
  visible,
}: AppModalProps) {
  const { phone } = useLayoutSize();
  const insets = useSafeAreaInsets();
  const isSheet = variant === "sheet";

  return (
    <Modal
      animationType="fade"
      onRequestClose={onClose}
      presentationStyle="overFullScreen"
      statusBarTranslucent
      transparent
      visible={visible}
    >
      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : undefined}
        enabled={keyboardAvoiding}
        style={[styles.root, isSheet && styles.rootSheet]}
      >
        <Pressable
          accessibilityLabel="Close"
          disabled={!dismissOnBackdrop}
          onPress={onClose}
          style={styles.scrim}
        />
        {isSheet ? (
          <View
            style={[
              styles.sheet,
              phone && styles.sheetPhone,
              keyboardAvoiding && {
                flexShrink: 1,
                marginTop: insets.top,
                paddingBottom: Math.max(
                  insets.bottom,
                  phone ? spacing.md : spacing.lg,
                ),
              },
              maxWidth != null && { maxWidth },
              panelStyle,
            ]}
          >
            {showHandle ? <View style={styles.handle} /> : null}
            {children}
          </View>
        ) : (
          <ScrollView
            contentContainerStyle={[styles.centerScroll, contentContainerStyle]}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
            style={[styles.centerScrollView, maxWidth != null && { maxWidth }]}
          >
            {/* The scroll content covers the scrim, so it needs its own backdrop. */}
            <Pressable
              accessibilityLabel="Close"
              disabled={!dismissOnBackdrop}
              onPress={onClose}
              style={StyleSheet.absoluteFill}
            />
            <View
              style={[
                styles.centerPanel,
                phone && styles.centerPanelPhone,
                panelStyle,
              ]}
            >
              {children}
            </View>
          </ScrollView>
        )}
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  centerPanel: {
    backgroundColor: colors.surfaceCard,
    borderColor: colors.border,
    borderRadius: radius.sheet,
    borderWidth: 1,
    padding: spacing.lg,
    width: "100%",
  },
  centerPanelPhone: {
    padding: spacing.md,
  },
  centerScroll: {
    flexGrow: 1,
    justifyContent: "center",
    padding: spacing.lg,
  },
  centerScrollView: {
    alignSelf: "center",
    maxWidth: 480,
    width: "100%",
  },
  handle: {
    alignSelf: "center",
    backgroundColor: colors.borderSoft,
    borderRadius: radius.round,
    height: 5,
    marginBottom: spacing.md,
    width: 44,
  },
  root: {
    flex: 1,
    justifyContent: "center",
  },
  rootSheet: {
    justifyContent: "flex-end",
  },
  scrim: {
    ...StyleSheet.absoluteFill,
    backgroundColor: colors.scrim,
  },
  sheet: {
    alignSelf: "center",
    backgroundColor: colors.surfaceCard,
    borderColor: colors.border,
    borderTopLeftRadius: radius.sheet,
    borderTopRightRadius: radius.sheet,
    borderWidth: 1,
    maxWidth: 760,
    padding: spacing.lg,
    width: "100%",
  },
  /** A sheet on a 402 pt screen cannot afford 24 pt of padding a side. */
  sheetPhone: {
    padding: spacing.md,
  },
});
