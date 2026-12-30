import { useMemo, useState } from "react";
import { useRouter } from "expo-router";
import { Image, Pressable, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { FEELING_STATES } from "@/data/feelingStates";
import { createDream } from "@/db";
import { PremiumRequiredError, SubscriptionUnavailableError } from "@/subscription/entitlements";
import { requestSync } from "@/sync/events";
import { persistMemoryPhoto } from "@/utils/memoryPhotos";
import { AppInput, AppText, Chip, ScreenScaffold } from "@/shared/components";
import { useLayoutSize } from "@/hooks/useLayoutSize";
import { colors } from "@/theme/colors";
import { fonts, fontSizes, iconSizes, pressed, spacing } from "@/theme/theme";

import { StepRow } from "./transition";

const CONTINUE_BUTTON = require("../../../assets/state/continue-btn.png");
const MAX_SELECTIONS = 3;
const CHIP_COLUMNS = 3;
/** Entrance order of the first chip line; the lines below follow it. */
const FIRST_CHIP_ROW = 3;

function Ornament() {
  return (
    <View style={styles.ornament}>
      <View style={styles.ornamentLine} />
      <AppText style={styles.ornamentStar}>✦</AppText>
      <View style={styles.ornamentLine} />
    </View>
  );
}

export function FeelingStep({
  description,
  name,
  onChangeSelected,
  photoUri,
  selected,
}: {
  description: string;
  name: string;
  onChangeSelected: (update: (current: string[]) => string[]) => void;
  photoUri: string | null;
  selected: string[];
}) {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { phone, short: compact } = useLayoutSize();
  const [customState, setCustomState] = useState("");
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  const finishDream = async () => {
    if (saving) return;
    setSaving(true);
    setSaveError(null);
    try {
      // The vision image still lives in the picker cache — copy it into
      // permanent app storage (same treatment as memory photos).
      const storedPhoto = photoUri ? await persistMemoryPhoto(photoUri) : null;
      const dream = await createDream({
        title: name.trim() || "My dream",
        visionStatement: description.trim() || null,
        photoUri: storedPhoto,
        feelingStates: selected,
      });
      if (storedPhoto) requestSync();
      if (router.canDismiss()) router.dismissAll();
      router.push({
        pathname: "/journey-map",
        params: { dreamId: String(dream.id), edit: "1" },
      });
    } catch (error) {
      if (error instanceof PremiumRequiredError) {
        setSaveError(error.message);
        setSaving(false);
        router.push("/account-subscription");
        return;
      }
      console.error("Failed to save the dream", error);
      setSaveError(
        error instanceof SubscriptionUnavailableError
          ? error.message
          : "Something went wrong while saving. Please try again.",
      );
      setSaving(false);
    }
  };

  const selectedSet = useMemo(() => new Set(selected), [selected]);

  const toggleState = (label: string) => {
    onChangeSelected((current) => {
      if (current.includes(label)) {
        return current.filter((item) => item !== label);
      }

      if (current.length >= MAX_SELECTIONS) {
        return [...current.slice(1), label];
      }

      return [...current, label];
    });
  };

  const addCustomState = () => {
    const state = customState.trim();
    if (!state) return;
    onChangeSelected((current) =>
      current.includes(state)
        ? current
        : [...current.slice(-(MAX_SELECTIONS - 1)), state],
    );
    setCustomState("");
  };

  return (
    <ScreenScaffold
      contentStyle={[
        styles.content,
        { paddingTop: insets.top + (phone ? 49 : compact ? 61 : 70) },
      ]}
      keyboardAvoiding
      style={styles.screen}
    >
      <StepRow row={0} style={styles.row}>
        {/* The app's own chrome, on the app's own screen. */}
        {phone ? null : (
          <View style={styles.brandBlock}>
            <AppText style={styles.brand} variant="eyebrow">
              G E M I F Y
            </AppText>
            <Ornament />
          </View>
        )}

        <AppText
          align="center"
          style={[styles.title, compact && styles.titleCompact]}
          variant="cardTitle"
        >
          How do you want{"\n"}
          <AppText color={colors.primary} variant="cardTitle">
            to feel
          </AppText>{" "}
          there?
        </AppText>

        <Ornament />
      </StepRow>

      <StepRow row={1}>
        <AppText align="center" style={styles.subtitle} variant="bodySmall">
          Choose what this life feels like,{"\n"}or write your own.
        </AppText>
      </StepRow>

      <StepRow row={2} style={styles.customInputWrap}>
        <AppInput
          accessibilityLabel="Write your own desired state"
          inputStyle={styles.customInputText}
          onChangeText={setCustomState}
          onSubmitEditing={addCustomState}
          placeholder="Type anything..."
          returnKeyType="done"
          selectionColor={colors.primary}
          value={customState}
        />
        <Pressable
          accessibilityLabel="Add custom state"
          accessibilityRole="button"
          hitSlop={10}
          onPress={addCustomState}
          style={styles.inputSparkleButton}
        >
          <AppText style={styles.inputSparkles}>✦</AppText>
        </Pressable>
      </StepRow>

      <View style={styles.chipGrid}>
        {FEELING_STATES.map(({ icon, label }, position) => {
          const isSelected = selectedSet.has(label);
          return (
            <StepRow
              key={label}
              row={FIRST_CHIP_ROW + Math.floor(position / CHIP_COLUMNS)}
              style={styles.chipCell}
            >
              <Chip
                fitLabel={phone}
                icon={
                  <AppText
                    color={isSelected ? colors.primaryBright : colors.primary}
                    style={styles.chipIcon}
                  >
                    {icon}
                  </AppText>
                }
                label={label}
                onPress={() => toggleState(label)}
                selected={isSelected}
                style={[styles.chip, phone && styles.chipPhone]}
              />
            </StepRow>
          );
        })}
      </View>

      <StepRow row={8} style={styles.row}>
        <View style={styles.yourStateHeading}>
          <View style={styles.headingLine} />
          <AppText variant="eyebrow">YOUR STATE</AppText>
          <View style={styles.headingLine} />
        </View>

        <View style={styles.selectedRow}>
          {selected.map((item) => (
            <Chip
              accessibilityLabel={`Remove ${item}`}
              fitLabel={phone}
              key={item}
              label={`${item} ×`}
              onPress={() => toggleState(item)}
              selected
              style={styles.selectedPill}
            />
          ))}
        </View>
      </StepRow>

      <StepRow row={9} style={styles.row}>
        <Pressable
          accessibilityLabel="Continue"
          accessibilityRole="button"
          disabled={saving}
          onPress={finishDream}
          style={({ pressed: isPressed }) => [
            styles.continueImageButton,
            saving && styles.continueImageButtonSaving,
            isPressed && !saving && pressed,
          ]}
        >
          <Image
            resizeMode="contain"
            source={CONTINUE_BUTTON}
            style={[styles.continueImage, phone && styles.continueImagePhone]}
          />
        </Pressable>

        {saveError ? (
          <AppText align="center" color={colors.danger} variant="caption">
            {saveError}
          </AppText>
        ) : null}

        {/* Reassurance copy — the first thing a 402 pt screen can spare. */}
        {phone ? null : (
          <AppText style={styles.footnote} variant="caption">
            ▣ You can change this anytime
          </AppText>
        )}
      </StepRow>
    </ScreenScaffold>
  );
}

const styles = StyleSheet.create({
  brand: {
    fontFamily: fonts.serif,
    letterSpacing: 4,
  },
  brandBlock: {
    alignItems: "center",
    gap: spacing.sm,
  },
  chip: {
    paddingHorizontal: spacing.sm,
    width: "100%",
  },
  chipCell: {
    width: "31.5%",
  },
  /** Still three-up at 370 pt, with the padding giving way instead. */
  chipPhone: {
    paddingHorizontal: spacing.xs,
  },
  chipGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "space-between",
    marginTop: spacing.md,
    rowGap: spacing.sm,
    width: "100%",
  },
  chipIcon: {
    fontSize: iconSizes.sm,
  },
  content: {
    alignItems: "center",
  },
  continueImage: {
    height: 140,
    width: 210,
  },
  continueImagePhone: {
    height: 106,
    width: 160,
  },
  continueImageButton: {
    marginTop: spacing.md,
  },
  continueImageButtonSaving: {
    opacity: 0.5,
  },
  customInputText: {
    paddingRight: spacing.xl,
  },
  customInputWrap: {
    marginTop: spacing.md,
    width: "94%",
  },
  footnote: {
    marginTop: spacing.md,
  },
  headingLine: {
    backgroundColor: colors.borderStrong,
    height: 1,
    width: 62,
  },
  inputSparkleButton: {
    bottom: 0,
    justifyContent: "center",
    position: "absolute",
    right: spacing.md,
    top: 0,
  },
  inputSparkles: {
    color: colors.primaryBright,
    fontSize: iconSizes.md,
  },
  ornament: {
    alignItems: "center",
    flexDirection: "row",
    gap: spacing.sm,
  },
  ornamentLine: {
    backgroundColor: colors.borderStrong,
    height: 1,
    width: 29,
  },
  ornamentStar: {
    color: colors.primary,
    fontSize: fontSizes.xxs,
  },
  row: {
    alignItems: "center",
    width: "100%",
  },
  screen: {
    backgroundColor: colors.transparent,
  },
  selectedPill: {
    flex: 1,
    paddingHorizontal: spacing.xs,
    maxWidth: 150,
  },
  selectedRow: {
    flexDirection: "row",
    gap: spacing.sm,
    justifyContent: "center",
    width: "94%",
  },
  subtitle: {
    marginTop: spacing.sm,
  },
  title: {
    marginBottom: spacing.sm,
    marginTop: spacing.sm,
  },
  titleCompact: {
    marginTop: spacing.xs,
  },
  yourStateHeading: {
    alignItems: "center",
    flexDirection: "row",
    gap: spacing.sm,
    marginBottom: spacing.sm,
    marginTop: spacing.md,
  },
});
