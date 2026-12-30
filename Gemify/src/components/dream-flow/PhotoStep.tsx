import { Image } from "expo-image";
import * as ImagePicker from "expo-image-picker";
import { Platform, Pressable, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Svg, { Circle, Path } from "react-native-svg";

import { useLayoutSize } from "@/hooks/useLayoutSize";
import {
  AppButton,
  AppText,
  ArrowRightIcon,
  HintRow,
  ImageIcon,
  ScreenScaffold,
} from "@/shared/components";
import { colors } from "@/theme/colors";
import { layout, pressed, radius, shadowStyle, spacing } from "@/theme/theme";

import { DreamNameLabel } from "./DreamNameLabel";
import { StepRow } from "./transition";

/** The picked photo comes into view rather than popping in. */
const PHOTO_FADE_MS = 400;

function GalleryGlyph({
  color = colors.primary,
  size = 22,
}: {
  color?: string;
  size?: number;
}) {
  return (
    <Svg height={size} viewBox="0 0 24 24" width={size}>
      <Path
        d="m4 17 4.4-4.6 3 3 2.6-2.4L18 17"
        fill="none"
        stroke={color}
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth={1.7}
      />
      <Circle cx={8} cy={8.6} fill={color} r={1.6} />
      <Path
        d="M14.5 6.5 15.3 4l.8 2.5 2.5.8-2.5.8-.8 2.5-.8-2.5L12 7.3l2.5-.8Z"
        fill={color}
      />
    </Svg>
  );
}

function CameraGlyph({
  color = colors.primary,
  size = 22,
}: {
  color?: string;
  size?: number;
}) {
  return (
    <Svg height={size} viewBox="0 0 24 24" width={size}>
      <Path
        d="M4 8.5A1.5 1.5 0 0 1 5.5 7h2.6l1.4-2h5l1.4 2h2.6A1.5 1.5 0 0 1 20 8.5V17a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 4 17V8.5Z"
        fill="none"
        stroke={color}
        strokeLinejoin="round"
        strokeWidth={1.7}
      />
      <Circle
        cx={12}
        cy={12.6}
        fill="none"
        r={3.1}
        stroke={color}
        strokeWidth={1.7}
      />
    </Svg>
  );
}

export function PhotoStep({
  name,
  onChangePhoto,
  onContinue,
  onSkip,
  photoUri,
}: {
  name: string;
  onChangePhoto: (uri: string) => void;
  onContinue: () => void;
  onSkip: () => void;
  photoUri: string | null;
}) {
  const insets = useSafeAreaInsets();
  const { height, phone, short, width } = useLayoutSize();
  // The step scrolls under a transparent header, so it clears the notch too.
  const paddingTop =
    insets.top + (phone ? layout.headerHeightPhone : layout.headerHeight);
  // Same bottom gap as OnboardingStep, so Continue holds its place between steps.
  const paddingBottom = short || width > height ? spacing.md : spacing.lg;

  const pickPhoto = async (source: "camera" | "library") => {
    try {
      if (Platform.OS !== "web") {
        const permission =
          source === "camera"
            ? await ImagePicker.requestCameraPermissionsAsync()
            : await ImagePicker.requestMediaLibraryPermissionsAsync();
        if (!permission.granted) return;
      }
      const result =
        source === "camera"
          ? await ImagePicker.launchCameraAsync({
              mediaTypes: ["images"],
              quality: 0.8,
            })
          : await ImagePicker.launchImageLibraryAsync({
              mediaTypes: ["images"],
              quality: 0.8,
            });
      if (!result.canceled && result.assets[0]) {
        onChangePhoto(result.assets[0].uri);
      }
    } catch (cause) {
      console.error("Failed to pick the dream image", cause);
    }
  };

  return (
    <ScreenScaffold
      contentStyle={[styles.content, { paddingBottom, paddingTop }]}
      style={styles.screen}
    >
      <StepRow row={0} style={styles.row}>
        <DreamNameLabel name={name} />
        <AppText align="center" variant="screenTitle">
          See your dream
        </AppText>
        <AppText align="center" style={styles.subtitle} variant="subtitle">
          Add an image of the life you&rsquo;re creating.
        </AppText>
      </StepRow>

      <StepRow row={1} style={styles.row}>
        <Pressable
          accessibilityLabel={photoUri ? "Change the photo" : "Add a photo"}
          accessibilityRole="button"
          onPress={() => pickPhoto("library")}
          style={({ pressed: isPressed }) => [
            styles.photoFrame,
            phone && styles.photoFramePhone,
            isPressed && pressed,
          ]}
        >
          {photoUri ? (
            <Image
              contentFit="cover"
              source={{ uri: photoUri }}
              style={styles.photo}
              transition={PHOTO_FADE_MS}
            />
          ) : (
            <View style={styles.photoPlaceholder}>
              <ImageIcon
                color={colors.textSecondary}
                size={96}
                strokeWidth={1.3}
              />
              <AppText align="center" variant="cardTitle">
                Add a photo
              </AppText>
            </View>
          )}
        </Pressable>
      </StepRow>

      <StepRow row={2} style={styles.sourceRow}>
        <AppButton
          accessibilityLabel="Choose from gallery"
          density={phone ? "compact" : "default"}
          icon={<GalleryGlyph />}
          iconPosition="before"
          label={phone ? "Gallery" : "Choose from gallery"}
          onPress={() => pickPhoto("library")}
          style={[styles.sourceButton, phone && styles.sourceButtonPhone]}
          variant="secondary"
        />
        {Platform.OS !== "web" ? (
          <AppButton
            accessibilityLabel="Take a photo"
            density={phone ? "compact" : "default"}
            icon={<CameraGlyph />}
            iconPosition="before"
            label={phone ? "Camera" : "Take a photo"}
            onPress={() => pickPhoto("camera")}
            style={[styles.sourceButton, phone && styles.sourceButtonPhone]}
            variant="secondary"
          />
        ) : null}
      </StepRow>

      {/* A full button row for a feature that does not exist yet. */}
      {phone ? null : (
        <StepRow row={3} style={styles.row}>
          <HintRow
            style={styles.hint}
            text="Choose an image that makes your future feel real."
          />
        </StepRow>
      )}

      <StepRow row={3} style={styles.bottomRow}>
        <AppButton label="Skip for now" onPress={onSkip} variant="ghost" />
      </StepRow>

      <StepRow row={4} style={styles.row}>
        <AppButton
          disabled={photoUri === null}
          icon={<ArrowRightIcon color={colors.textOnPrimary} />}
          label="Continue"
          onPress={onContinue}
          size="lg"
          style={styles.continueButton}
          variant="primary"
        />
      </StepRow>
    </ScreenScaffold>
  );
}

const styles = StyleSheet.create({
  /** Pushes Skip and Continue to the bottom; collapses when the step scrolls. */
  bottomRow: {
    marginTop: "auto",
  },
  content: {
    alignItems: "center",
    flexGrow: 1,
  },
  continueButton: {
    alignSelf: "stretch",
    marginTop: spacing.sm,
  },
  hint: {
    marginVertical: spacing.sm,
  },
  photo: {
    borderRadius: radius.card,
    height: "100%",
    width: "100%",
  },
  /** The vision frame: tall rounded rect with a gold edge and soft glow. */
  photoFrame: {
    alignSelf: "center",
    aspectRatio: 0.78,
    backgroundColor: colors.surfaceDeep,
    borderColor: colors.primary,
    borderRadius: radius.card,
    borderWidth: 1.6,
    marginTop: spacing.xl,
    maxWidth: 420,
    overflow: "hidden",
    ...shadowStyle({
      color: colors.primary,
      elevation: 10,
      opacity: 0.35,
      radius: 22,
    }),
    width: "86%",
  },
  /** 346 x 443 pt at 402 pt wide leaves no room for the buttons below. */
  photoFramePhone: {
    aspectRatio: 0.95,
    width: "78%",
  },
  photoPlaceholder: {
    alignItems: "center",
    flex: 1,
    gap: spacing.md,
    justifyContent: "center",
  },
  row: {
    alignSelf: "stretch",
  },
  screen: {
    backgroundColor: colors.transparent,
  },
  sourceButton: {
    flex: 1,
    minWidth: 220,
  },
  /** Two-up at 370 pt: ~177 pt each, so the 220 pt floor has to go. */
  sourceButtonPhone: {
    minWidth: 0,
  },
  sourceRow: {
    alignSelf: "stretch",
    flexDirection: "row",
    flexWrap: "wrap",
    gap: spacing.md,
    marginBottom: spacing.sm,
    marginTop: spacing.xl,
  },
  subtitle: {
    marginTop: spacing.sm,
  },
});
