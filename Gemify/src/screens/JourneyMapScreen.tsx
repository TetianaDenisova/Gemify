import * as ImagePicker from "expo-image-picker";
import { LinearGradient } from "expo-linear-gradient";
import { useFocusEffect, useLocalSearchParams, useRouter } from "expo-router";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  BackHandler,
  Image,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  TextInput,
  useWindowDimensions,
  View,
  type StyleProp,
  type TextStyle,
} from "react-native";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import Animated, {
  cancelAnimation,
  Easing,
  interpolate,
  runOnJS,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withTiming,
  type SharedValue,
} from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import {
  clampPhotoScale,
  DEFAULT_PHOTO_TRANSFORM,
  DreamPhoto,
  DreamPhotoAdjuster,
  type DreamPhotoTransform,
} from "@/components/DreamPhotoFrame";
import { CompletionCelebration } from "@/components/CompletionCelebration";
import { FogQuestSheet } from "@/components/FogQuestSheet";
import { FOG_LEVEL_DENSITY, JourneyFog } from "@/components/JourneyFog";
import { JourneyFogCard } from "@/components/JourneyFogCard";
import { JourneyMapControls } from "@/components/JourneyMapControls";
import { JourneyMapScroll } from "@/components/JourneyMapScroll";
import {
  JourneyMilestone,
  type JourneyMilestonePosition,
} from "@/components/JourneyMilestone";
import {
  MILESTONE_DETAIL_FIELDS,
  MilestoneDetailIcon,
  type MilestoneDetailKey,
} from "@/components/milestoneDetails";
import { AcceptQuestModal, TextPromptModal } from "@/components/QuestActions";
import { journeyMilestoneBoardLayout } from "@/data/journeyMilestoneBoardLayout";
import type {
  JourneyMilestoneBoardConfig,
  JourneyMilestoneData,
} from "@/data/journeyMilestones";
import {
  journeyPageConfig,
  type JourneyPageConfig,
} from "@/data/journeyPageConfig";
import {
  addTimelineMoment,
  completeMilestone,
  createQuest,
  deleteDream,
  deleteMilestone,
  getActiveMilestoneId,
  getDreamById,
  getDreams,
  getMilestones,
  getQuestProgressByMilestone,
  getQuests,
  insertMilestone,
  updateDream,
  updateMilestone,
  updateQuest,
  type Dream,
  type Milestone,
  type Quest,
} from "@/db";
import { useJourneyFog } from "@/hooks/useJourneyFog";
import {
  AppButton,
  AppInput,
  AppModal,
  AppText,
  ArrowRightIcon,
  Checkbox,
  Chip,
  CloseIcon,
  IconButton,
  MinusIcon,
  PencilIcon,
  PlusIcon,
  ProgressBar,
} from "@/shared/components";
import { useLayoutSize } from "@/hooks/useLayoutSize";
import { colors } from "@/theme/colors";
import { toDateKey } from "@/utils/dates";
import {
  deleteMemoryPhotos,
  persistMemoryPhoto,
} from "@/utils/memoryPhotos";
import {
  fontSizes,
  gradients,
  iconSizes,
  inputFocusReset,
  lineHeights,
  pressed as pressedStyle,
  radius,
  shadowStyle,
  shadows,
  spacing,
  typography,
  withOpacity,
} from "@/theme/theme";

type MilestoneModalMode = "view" | "edit" | "add";

type MilestoneModalState =
  | { milestone: JourneyMilestoneData; mode: "view" | "edit" }
  | { insertIndex: number; mode: "add" };

/** Editable milestone fields collected by the edit/add form. */
type MilestoneFormValues = {
  artifact: string;
  mentor: string;
  /** Draft step image (picker URI or the stored URI), null when absent. */
  photoUri: string | null;
  /** Draft framing of the step image (focus point + zoom). */
  photoTransform: DreamPhotoTransform;
  reward: string;
  state: string;
  title: string;
};

/** The milestone's text fields, each editable on its own from the card. */
type MilestoneTextFieldKey = "title" | MilestoneDetailKey;

type MilestoneQuestCounts = { completed: number; total: number };

type MilestoneModalProps = {
  onClose: () => void;
  onDelete: () => void;
  /** Switches the open read-only card into the editor. */
  onEdit: () => void;
  onOpenQuests: () => void;
  onSave: (values: MilestoneFormValues) => void;
  /** Saves one field from the read-only card, which stays open. */
  onSaveField: (key: MilestoneTextFieldKey, value: string) => void;
  onUncomplete: () => void;
  /** Quest counts for the shown milestone, null when unknown (add mode). */
  questProgress: MilestoneQuestCounts | null;
  state: MilestoneModalState | null;
  /** Total milestones on the path, for the "STEP N OF M" eyebrow. */
  stepCount: number;
};

const JOURNEY_MAP_SOURCE = require("../../assets/journey/level2.png");
const PLUS_SOURCE = require("../../assets/journey/plus.png");
const PLUS_IMAGE_SIZE = 52;
const PLUS_TOUCH_SIZE = 60;
const GUIDED_HINT_WIDTH = 276;
const SHIMMER_DURATION = 2200;
const SHIMMER_PAUSE = 2500;
/** Swiping between dreams on the map. */
const SWIPE_ACTIVATION = 20;
const SWIPE_COMMIT_RATIO = 0.25;
const SWIPE_COMMIT_VELOCITY = 600;
const SWIPE_EDGE_RESISTANCE = 0.25;
const SWIPE_DURATION = 200;
/** Bespoke night-sky gradient behind the milestone sheet (feature art). */
const SHEET_GRADIENT = ["#0A1325", "#050A15", "#08101F"] as const;

const EMPTY_MILESTONE_FORM: MilestoneFormValues = {
  artifact: "",
  mentor: "",
  photoUri: null,
  photoTransform: DEFAULT_PHOTO_TRANSFORM,
  reward: "",
  state: "",
  title: "",
};

/** Board visuals applied to milestones created from the map editor. */
const NEW_MILESTONE_VISUALS: Omit<JourneyMilestoneBoardConfig, "milestoneId"> = {
  glowIntensity: 0.8,
  opacity: 0.9,
  rotation: 0,
  size: 100,
  tilt: 0.26,
  variant: "simple",
  x: 0.5,
  y: 0.7,
};

/** Eases a cancelled or failed dream swipe back into place. */
function settleSwipe(offset: SharedValue<number>) {
  offset.value = withTiming(0, { duration: SWIPE_DURATION });
}

/** Slides a freshly loaded dream's map in from `from` px. */
function enterSwipe(offset: SharedValue<number>, from: number) {
  offset.value = from;
  offset.value = withTiming(0, {
    duration: SWIPE_DURATION,
    easing: Easing.out(Easing.cubic),
  });
}

function clampNormalized(value: number) {
  return Math.min(Math.max(value, 0), 1);
}

function getCastleMilestoneY(config: JourneyPageConfig) {
  return clampNormalized(config.castleApproachY + config.castleClearance);
}

function getJourneyPathPosition(
  index: number,
  milestoneCount: number,
  config: JourneyPageConfig,
): JourneyMilestonePosition {
  const pathStartY = clampNormalized(config.pathStartY);
  const castleY = getCastleMilestoneY(config);
  const x = clampNormalized(config.pathX);

  if (milestoneCount <= 1) {
    return {
      x,
      y: castleY,
    };
  }

  const progress = index / (milestoneCount - 1);
  const y = pathStartY - progress * (pathStartY - castleY);

  return {
    x,
    y,
  };
}

/**
 * Share of the gap between the active milestone and the nearest completed
 * one below it that the fog still reaches into.
 */
const FOG_CLEAR_SHARE = 0.75;

/**
 * Normalized map y where the fog has thinned to nothing: just above the
 * nearest completed milestone under the active one, so the road already
 * walked stays clear — else the bottom of the map.
 */
function getFogClearY(activeY: number, completedYs: readonly number[]) {
  const below = completedYs.filter((y) => y > activeY);
  if (below.length === 0) return 1;
  return activeY + (Math.min(...below) - activeY) * FOG_CLEAR_SHARE;
}

function getMinimumMapHeight(
  milestoneCount: number,
  config: JourneyPageConfig,
) {
  if (milestoneCount <= 1) {
    return 0;
  }

  const availablePath = Math.abs(config.pathStartY - getCastleMilestoneY(config));

  return ((milestoneCount - 1) * config.minSpacing) / availablePath;
}

function QuestButtonShimmer() {
  const [buttonWidth, setButtonWidth] = useState(0);
  const progress = useSharedValue(0);

  useEffect(() => {
    progress.value = withRepeat(
      withSequence(
        withTiming(1, {
          duration: SHIMMER_DURATION,
          easing: Easing.inOut(Easing.cubic),
        }),
        withDelay(SHIMMER_PAUSE, withTiming(0, { duration: 0 })),
      ),
      -1,
      false,
    );

    return () => cancelAnimation(progress);
  }, [progress]);

  const streakWidth = buttonWidth * 0.26;
  const travelStart = -streakWidth * 1.6;
  const travelEnd = buttonWidth + streakWidth * 0.6;

  const bloomStyle = useAnimatedStyle(() => ({
    opacity: interpolate(
      progress.value,
      [0, 0.08, 0.82, 1],
      [0, 0.2, 0.2, 0],
    ),
    transform: [
      {
        translateX:
          interpolate(progress.value, [0, 1], [travelStart, travelEnd]) -
          streakWidth * 0.18,
      },
      { rotate: "-24deg" },
    ],
  }));

  const streakStyle = useAnimatedStyle(() => ({
    opacity: interpolate(
      progress.value,
      [0, 0.08, 0.88, 1],
      [0, 0.62, 0.62, 0],
    ),
    transform: [
      {
        translateX: interpolate(
          progress.value,
          [0, 1],
          [travelStart, travelEnd],
        ),
      },
      { rotate: "-24deg" },
    ],
  }));

  return (
    <View
      onLayout={({ nativeEvent }) =>
        setButtonWidth(nativeEvent.layout.width)
      }
      style={[styles.shimmerClip, { pointerEvents: "none" }]}
    >
      {buttonWidth > 0 ? (
        <>
          <Animated.View
            style={[
              styles.shimmerBloom,
              { width: streakWidth * 1.45 },
              bloomStyle,
            ]}
          >
            <LinearGradient
              colors={gradients.shimmer}
              end={{ x: 1, y: 0.5 }}
              locations={[0, 0.35, 0.56, 1]}
              start={{ x: 0, y: 0.5 }}
              style={StyleSheet.absoluteFill}
            />
          </Animated.View>

          <Animated.View
            style={[styles.shimmerStreak, { width: streakWidth }, streakStyle]}
          >
            <LinearGradient
              colors={[
                colors.transparent,
                colors.overlayLight,
                colors.primaryGlow,
                colors.overlayLight,
                colors.transparent,
              ]}
              end={{ x: 1, y: 0.5 }}
              locations={[0, 0.28, 0.5, 0.72, 1]}
              start={{ x: 0, y: 0.5 }}
              style={StyleSheet.absoluteFill}
            />
          </Animated.View>
        </>
      ) : null}
    </View>
  );
}

type MilestoneFieldInputProps = {
  autoFocus?: boolean;
  multiline?: boolean;
  onChangeText: (text: string) => void;
  onSubmitEditing?: () => void;
  placeholder: string;
  style?: StyleProp<TextStyle>;
  value: string;
};

/** Serif value input with the thin underline used by the milestone form. */
function MilestoneFieldInput({
  autoFocus = false,
  multiline = false,
  onChangeText,
  onSubmitEditing,
  placeholder,
  style,
  value,
}: MilestoneFieldInputProps) {
  const [focused, setFocused] = useState(false);

  return (
    <TextInput
      autoFocus={autoFocus}
      onBlur={() => setFocused(false)}
      onChangeText={onChangeText}
      onFocus={() => setFocused(true)}
      onSubmitEditing={onSubmitEditing}
      returnKeyType={onSubmitEditing ? "done" : undefined}
      placeholder={placeholder}
      placeholderTextColor={colors.textPlaceholder}
      multiline={multiline}
      scrollEnabled={multiline}
      style={[styles.fieldInput, focused && styles.fieldInputFocused, style]}
      textAlignVertical={multiline ? "top" : "auto"}
      value={value}
    />
  );
}

function MilestoneModal({
  onClose,
  onDelete,
  onEdit,
  onOpenQuests,
  onSave,
  onSaveField,
  onUncomplete,
  questProgress,
  state,
  stepCount,
}: MilestoneModalProps) {
  const insets = useSafeAreaInsets();
  const { height, phone, short, width } = useLayoutSize();
  const [draft, setDraft] = useState<MilestoneFormValues>(EMPTY_MILESTONE_FORM);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [lastState, setLastState] = useState<MilestoneModalState | null>(null);
  // Adding a step asks only for its name; the details stay folded away
  // until the user opts in (or comes back to the card later).
  const [showDetails, setShowDetails] = useState(false);
  // The one field being filled in from the read-only card.
  const [fieldEdit, setFieldEdit] = useState<{
    key: MilestoneTextFieldKey;
    value: string;
  } | null>(null);

  const initialValues: MilestoneFormValues =
    state === null || state.mode === "add"
      ? EMPTY_MILESTONE_FORM
      : {
          artifact: state.milestone.artifact ?? "",
          mentor: state.milestone.mentor ?? "",
          photoUri: state.milestone.photoUri ?? null,
          photoTransform: {
            focusX: state.milestone.photoFocusX ?? 0.5,
            focusY: state.milestone.photoFocusY ?? 0.5,
            scale: state.milestone.photoScale ?? 1,
          },
          reward: state.milestone.reward ?? "",
          state: state.milestone.state,
          title: state.milestone.title,
        };

  // Reset the form whenever the modal opens for a different milestone/slot.
  if (state !== lastState) {
    setLastState(state);
    setConfirmDelete(false);
    setFieldEdit(null);
    setShowDetails(state?.mode !== "add");
    if (state) {
      setDraft(initialValues);
    }
  }

  const pickStepPhoto = async () => {
    try {
      if (Platform.OS !== "web") {
        const permission =
          await ImagePicker.requestMediaLibraryPermissionsAsync();
        if (!permission.granted) return;
      }
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ["images"],
        quality: 0.8,
      });
      if (!result.canceled && result.assets[0]) {
        setDraft((current) => ({
          ...current,
          photoUri: result.assets[0].uri,
          // A fresh photo starts from the plain centered cover fit.
          photoTransform: DEFAULT_PHOTO_TRANSFORM,
        }));
      }
    } catch (cause) {
      console.error("Failed to pick the milestone image", cause);
    }
  };

  const setDraftTransform = (photoTransform: DreamPhotoTransform) =>
    setDraft((current) => ({ ...current, photoTransform }));

  const zoomStepPhoto = (factor: number) =>
    setDraft((current) => ({
      ...current,
      photoTransform: {
        ...current.photoTransform,
        scale: clampPhotoScale(current.photoTransform.scale * factor),
      },
    }));

  const mode: MilestoneModalMode = state?.mode ?? "view";
  const milestone = state && state.mode !== "add" ? state.milestone : null;
  const displayNumber =
    state?.mode === "add" ? state.insertIndex + 1 : milestone?.id ?? 0;
  // Adding inserts a new step, so the path is one longer than it is now.
  const stepTotal = state?.mode === "add" ? stepCount + 1 : stepCount;
  const isCompact = width < 520;
  const isShort = short;
  // The sheet is the whole task on a phone, so it may take more of the
  // screen than the tablet-compact branch allows.
  const sheetMaxHeight = Math.min(
    height - Math.max(insets.top, 10),
    height * (phone ? 0.8 : isCompact ? 0.72 : 0.82),
  );
  const sheetBottomPadding = Math.max(insets.bottom + 14, isCompact ? 18 : 22);

  const isDirty =
    MILESTONE_DETAIL_FIELDS.some(
      (field) => draft[field.key] !== initialValues[field.key],
    ) ||
    draft.title !== initialValues.title ||
    draft.photoUri !== initialValues.photoUri ||
    draft.photoTransform.focusX !== initialValues.photoTransform.focusX ||
    draft.photoTransform.focusY !== initialValues.photoTransform.focusY ||
    draft.photoTransform.scale !== initialValues.photoTransform.scale;
  // The title identifies the milestone; all supporting details are optional.
  const requiredComplete = draft.title.trim().length > 0;
  const canSave =
    mode === "add" ? requiredComplete : isDirty && requiredComplete;

  const setDraftField = (key: keyof MilestoneFormValues, text: string) =>
    setDraft((current) => ({ ...current, [key]: text }));

  // Read-only view hides optional sections (artifact, mentor, reward) the
  // user left empty; add/edit modes always show every field for input.
  const visibleFields =
    mode === "view"
      ? MILESTONE_DETAIL_FIELDS.filter(
          (field) => (milestone?.[field.key] ?? "").trim().length > 0,
        )
      : MILESTONE_DETAIL_FIELDS;
  // Details the user skipped while adding the step — offered back as a
  // gentle "complete this step" prompt on the read-only card.
  const missingFields =
    mode === "view"
      ? MILESTONE_DETAIL_FIELDS.filter(
          (field) => (milestone?.[field.key] ?? "").trim().length === 0,
        )
      : [];
  const quickAdd = mode === "add" && !showDetails;
  const submitTitle = () => {
    if (requiredComplete) onSave(draft);
  };
  const openFieldEdit = (key: MilestoneTextFieldKey) =>
    setFieldEdit({ key, value: milestone?.[key] ?? "" });
  const fieldEditMeta = fieldEdit
    ? MILESTONE_DETAIL_FIELDS.find((field) => field.key === fieldEdit.key)
    : undefined;
  const fieldEditValid =
    fieldEdit !== null &&
    (fieldEdit.key !== "title" || fieldEdit.value.trim().length > 0);
  const submitFieldEdit = () => {
    if (fieldEdit && fieldEditValid) {
      onSaveField(fieldEdit.key, fieldEdit.value.trim());
    }
  };

  return (
    <AppModal
      onClose={onClose}
      panelStyle={styles.modalPanel}
      variant="sheet"
      visible={state !== null}
    >
      {state ? (
        <KeyboardAvoidingView
          behavior={Platform.OS === "ios" ? "padding" : undefined}
        >
          <View style={styles.sheetShadow}>
            <LinearGradient
              colors={SHEET_GRADIENT}
              style={[
                styles.sheet,
                { maxHeight: sheetMaxHeight, paddingBottom: sheetBottomPadding },
                isCompact && styles.sheetCompact,
                isShort && styles.sheetShort,
              ]}
            >
              <IconButton
                accessibilityLabel="Close"
                icon={<CloseIcon size={26} strokeWidth={1.8} />}
                onPress={onClose}
                size="sm"
                style={[
                  styles.closeButton,
                  isCompact && styles.closeButtonCompact,
                ]}
              />

              <View
                style={[
                  styles.sheetHeader,
                  isShort && styles.sheetHeaderShort,
                ]}
              >
                <AppText color={colors.primary} variant="eyebrow">
                  STEP {displayNumber} OF {stepTotal}
                </AppText>

                {mode !== "view" ? (
                  <View style={styles.requiredInputRow}>
                    <MilestoneFieldInput
                      autoFocus={mode === "add"}
                      onChangeText={(text) => setDraftField("title", text)}
                      onSubmitEditing={quickAdd ? submitTitle : undefined}
                      placeholder={
                        mode === "add" ? "Name this step" : "Milestone title"
                      }
                      style={[
                        styles.titleInput,
                        styles.requiredInput,
                        isCompact && styles.modalTitleCompact,
                        isShort && styles.modalTitleShort,
                      ]}
                      value={draft.title}
                    />
                    <AppText
                      color={colors.primary}
                      style={styles.requiredMark}
                      variant="titleSm"
                    >
                      *
                    </AppText>
                  </View>
                ) : (
                  <Pressable
                    accessibilityHint="Edit the step name"
                    accessibilityRole="button"
                    onPress={() => openFieldEdit("title")}
                    style={({ pressed }) => pressed && pressedStyle}
                  >
                    <AppText
                      style={[
                        styles.modalTitle,
                        isCompact && styles.modalTitleCompact,
                        isShort && styles.modalTitleShort,
                      ]}
                      variant="title"
                    >
                      {milestone?.title}
                    </AppText>
                  </Pressable>
                )}

                {mode === "view" &&
                questProgress &&
                questProgress.total > 0 ? (
                  <View style={styles.questProgressRow}>
                    {questProgress.completed === questProgress.total ? (
                      <Checkbox
                        appearance="outline"
                        checked
                        shape="circle"
                        size={26}
                      />
                    ) : null}
                    <AppText color={colors.textMuted} variant="caption">
                      {questProgress.completed} of {questProgress.total}{" "}
                      quests
                    </AppText>
                    <ProgressBar
                      glow
                      style={styles.questProgressBar}
                      value={
                        (questProgress.completed / questProgress.total) * 100
                      }
                    />
                  </View>
                ) : null}
              </View>

              <ScrollView
                bounces={false}
                contentContainerStyle={styles.detailContent}
                keyboardShouldPersistTaps="handled"
                showsVerticalScrollIndicator={false}
                style={styles.detailScroll}
              >
                {quickAdd ? (
                  <View style={styles.quickAddBlock}>
                    <Pressable
                      accessibilityLabel="Add details to this step now"
                      accessibilityRole="button"
                      hitSlop={spacing.sm}
                      onPress={() => setShowDetails(true)}
                      style={({ pressed }) => [
                        styles.quickAddMore,
                        pressed && pressedStyle,
                      ]}
                    >
                      <PlusIcon color={colors.primary} size={iconSizes.sm} />
                      <AppText color={colors.primary} variant="eyebrow">
                        ADD DETAILS NOW
                      </AppText>
                    </Pressable>
                  </View>
                ) : null}

                {quickAdd ? null : mode === "view" ? (
                  milestone?.photoUri ? (
                    <View
                      style={[
                        styles.stepPhotoFrame,
                        styles.stepPhotoFrameEditor,
                        isCompact && styles.stepPhotoFrameEditorCompact,
                        isShort && styles.stepPhotoFrameEditorShort,
                      ]}
                    >
                      <DreamPhoto
                        style={styles.stepPhoto}
                        transform={{
                          focusX: milestone.photoFocusX ?? 0.5,
                          focusY: milestone.photoFocusY ?? 0.5,
                          scale: milestone.photoScale ?? 1,
                        }}
                        uri={milestone.photoUri}
                      />
                    </View>
                  ) : null
                ) : draft.photoUri ? (
                  <>
                    <View
                      style={[
                        styles.stepPhotoFrame,
                        phone && { maxHeight: Math.round(height * 0.24) },
                      ]}
                    >
                      <DreamPhotoAdjuster
                        onChange={setDraftTransform}
                        style={StyleSheet.absoluteFill}
                        transform={draft.photoTransform}
                        uri={draft.photoUri}
                      />
                      <View style={styles.stepPhotoZoomControls}>
                        <Pressable
                          accessibilityLabel="Zoom the step photo out"
                          accessibilityRole="button"
                          onPress={() => zoomStepPhoto(1 / 1.25)}
                          style={({ pressed }) => [
                            styles.stepPhotoZoomButton,
                            pressed && pressedStyle,
                          ]}
                        >
                          <MinusIcon
                            color={colors.textPrimary}
                            size={iconSizes.sm}
                          />
                        </Pressable>
                        <Pressable
                          accessibilityLabel="Zoom the step photo in"
                          accessibilityRole="button"
                          onPress={() => zoomStepPhoto(1.25)}
                          style={({ pressed }) => [
                            styles.stepPhotoZoomButton,
                            pressed && pressedStyle,
                          ]}
                        >
                          <PlusIcon
                            color={colors.textPrimary}
                            size={iconSizes.sm}
                          />
                        </Pressable>
                      </View>
                      <Pressable
                        accessibilityLabel="Change the step photo"
                        accessibilityRole="button"
                        onPress={pickStepPhoto}
                        style={({ pressed }) => [
                          styles.stepPhotoEditBadge,
                          pressed && pressedStyle,
                        ]}
                      >
                        <PencilIcon
                          color={colors.textOnPrimary}
                          size={iconSizes.sm}
                        />
                      </Pressable>
                    </View>
                    <AppText
                      align="center"
                      color={colors.textMuted}
                      style={styles.stepPhotoHint}
                      variant="caption"
                    >
                      Drag the photo to choose its focus, zoom with − / +
                    </AppText>
                  </>
                ) : (
                  <Pressable
                    accessibilityLabel="Add a step photo"
                    accessibilityRole="button"
                    onPress={pickStepPhoto}
                    style={({ pressed }) => [
                      styles.stepPhotoFrame,
                      styles.stepPhotoFrameEditor,
                      isCompact && styles.stepPhotoFrameEditorCompact,
                      isShort && styles.stepPhotoFrameEditorShort,
                      pressed && pressedStyle,
                    ]}
                  >
                    <View style={styles.stepPhotoPlaceholder}>
                      <AppText
                        color={colors.textMuted}
                        variant="bodySmall"
                      >
                        Add a photo of this step
                      </AppText>
                    </View>
                    <View style={styles.stepPhotoEditBadge}>
                      <PencilIcon
                        color={colors.textOnPrimary}
                        size={iconSizes.sm}
                      />
                    </View>
                  </Pressable>
                )}

                {(quickAdd ? [] : visibleFields).map((field, index) => (
                  <Pressable
                    accessibilityHint={
                      mode === "view" ? `Edit ${field.shortLabel.toLowerCase()}` : undefined
                    }
                    disabled={mode !== "view"}
                    key={field.label}
                    onPress={() => openFieldEdit(field.key)}
                    style={({ pressed }) => [
                      pressed && pressedStyle,
                      styles.detailRow,
                      isCompact && styles.detailRowCompact,
                      isShort && styles.detailRowShort,
                      index === visibleFields.length - 1 &&
                        styles.lastDetailRow,
                    ]}
                  >
                    <View
                      style={[
                        styles.detailIcon,
                        isCompact && styles.detailIconCompact,
                      ]}
                    >
                      <MilestoneDetailIcon name={field.icon} />
                    </View>

                    <View
                      style={[
                        styles.detailCopy,
                        isCompact && styles.detailCopyCompact,
                      ]}
                    >
                      <AppText
                        style={isCompact && styles.sectionLabelCompact}
                        variant="eyebrow"
                      >
                        {field.label}
                        {mode !== "view" && field.required ? (
                          <AppText color={colors.primary} variant="eyebrow">
                            {" *"}
                          </AppText>
                        ) : null}
                      </AppText>
                      {mode === "view" ? (
                        <AppText
                          style={[
                            styles.detailValue,
                            isCompact && styles.detailValueCompact,
                          ]}
                          variant="titleSm"
                        >
                          {(milestone?.[field.key] ?? "") || field.placeholder}
                        </AppText>
                      ) : (
                        <MilestoneFieldInput
                          multiline
                          onChangeText={(text) =>
                            setDraftField(field.key, text)
                          }
                          placeholder={field.placeholder}
                          style={[
                            styles.fieldInputMultiline,
                            isCompact && styles.fieldInputCompact,
                            isCompact && styles.fieldInputMultilineCompact,
                            isShort && styles.fieldInputMultilineShort,
                          ]}
                          value={draft[field.key]}
                        />
                      )}
                      <AppText
                        style={isCompact && styles.descriptionCompact}
                        variant="bodySerif"
                      >
                        {field.description}
                      </AppText>
                    </View>
                  </Pressable>
                ))}

                {missingFields.length > 0 ? (
                  <View style={styles.completeCard}>
                    <AppText color={colors.primary} variant="eyebrow">
                      COMPLETE THIS STEP ·{" "}
                      {MILESTONE_DETAIL_FIELDS.length - missingFields.length} OF{" "}
                      {MILESTONE_DETAIL_FIELDS.length}
                    </AppText>
                    <AppText color={colors.textMuted} variant="bodySerif">
                      Now that you see the whole path, give this step a little
                      more shape.
                    </AppText>
                    <View style={styles.completeChips}>
                      {missingFields.map((field) => (
                        <Chip
                          accessibilityLabel={`Add ${field.shortLabel.toLowerCase()}`}
                          icon={
                            <MilestoneDetailIcon name={field.icon} size={18} />
                          }
                          key={field.key}
                          label={`+ ${field.shortLabel}`}
                          onPress={() => openFieldEdit(field.key)}
                          style={styles.completeChip}
                        />
                      ))}
                    </View>
                  </View>
                ) : null}

                {mode === "view" ? (
                  <Pressable
                    accessibilityLabel="Edit the whole step"
                    accessibilityRole="button"
                    hitSlop={spacing.sm}
                    onPress={onEdit}
                    style={({ pressed }) => [
                      styles.quickAddMore,
                      styles.editStepLink,
                      pressed && pressedStyle,
                    ]}
                  >
                    <PencilIcon color={colors.primary} size={iconSizes.sm} />
                    <AppText color={colors.primary} variant="eyebrow">
                      EDIT STEP · PHOTO · DELETE
                    </AppText>
                  </Pressable>
                ) : null}
              </ScrollView>

              {mode === "view" ? (
                <View style={styles.questButtonWrap}>
                  <AppButton
                    icon={
                      <ArrowRightIcon
                        color={colors.textOnPrimary}
                        size={isCompact ? 24 : 30}
                        strokeWidth={2.5}
                      />
                    }
                    label="Go to Quests"
                    onPress={onOpenQuests}
                    size={isCompact ? "md" : "lg"}
                  />
                  <View style={[styles.questShimmerOverlay, { pointerEvents: "none" }]}>
                    <QuestButtonShimmer />
                  </View>
                </View>
              ) : (
                <>
                  {mode === "edit" && milestone?.completed ? (
                    <AppButton
                      label="Uncomplete Milestone"
                      onPress={onUncomplete}
                      style={styles.uncompleteButton}
                      textStyle={styles.formActionLabel}
                      variant="secondary"
                    />
                  ) : null}
                  <View style={styles.formActionsRow}>
                    {mode === "edit" ? (
                      <AppButton
                        label="Delete Milestone"
                        onPress={() => setConfirmDelete(true)}
                        style={[styles.formActionButton, styles.deleteButton]}
                        textStyle={[styles.formActionLabel, styles.deleteLabel]}
                        variant="secondary"
                      />
                    ) : (
                      <AppButton
                        label="Cancel"
                        onPress={onClose}
                        style={styles.formActionButton}
                        textStyle={styles.formActionLabel}
                        variant="secondary"
                      />
                    )}
                    <AppButton
                      disabled={!canSave}
                      label={mode === "add" ? "Add Step" : "Save Changes"}
                      onPress={() => onSave(draft)}
                      style={styles.formActionButton}
                      textStyle={styles.formActionLabel}
                    />
                  </View>
                </>
              )}
            </LinearGradient>

            {fieldEdit ? (
              <View style={[styles.confirmOverlay, styles.fieldEditOverlay]}>
                <View style={styles.confirmCard}>
                  <AppText color={colors.primary} variant="eyebrow">
                    {fieldEditMeta?.label ?? "STEP NAME"}
                  </AppText>
                  <MilestoneFieldInput
                    autoFocus
                    multiline={fieldEdit.key !== "title"}
                    onChangeText={(value) =>
                      setFieldEdit((current) =>
                        current ? { ...current, value } : current,
                      )
                    }
                    onSubmitEditing={
                      fieldEdit.key === "title" ? submitFieldEdit : undefined
                    }
                    placeholder="Write it here…"
                    style={
                      fieldEdit.key === "title"
                        ? styles.titleInput
                        : styles.fieldInputMultiline
                    }
                    value={fieldEdit.value}
                  />
                  <View style={styles.confirmActionsRow}>
                    <AppButton
                      label="Cancel"
                      onPress={() => setFieldEdit(null)}
                      style={styles.formActionButton}
                      textStyle={styles.formActionLabel}
                      variant="secondary"
                    />
                    <AppButton
                      disabled={!fieldEditValid}
                      label="Save"
                      onPress={submitFieldEdit}
                      style={styles.formActionButton}
                      textStyle={styles.formActionLabel}
                    />
                  </View>
                </View>
              </View>
            ) : null}

            {confirmDelete ? (
              <View style={styles.confirmOverlay}>
                <View style={styles.confirmCard}>
                  <AppText align="center" variant="titleSm">
                    Delete this milestone?
                  </AppText>
                  <AppText
                    align="center"
                    style={styles.confirmBody}
                    variant="bodySerif"
                  >
                    “{milestone?.title}” and its details will be removed from
                    your path.
                  </AppText>
                  <View style={styles.confirmActionsRow}>
                    <AppButton
                      label="Cancel"
                      onPress={() => setConfirmDelete(false)}
                      style={styles.formActionButton}
                      textStyle={styles.formActionLabel}
                      variant="secondary"
                    />
                    <AppButton
                      label="Delete"
                      onPress={() => {
                        setConfirmDelete(false);
                        onDelete();
                      }}
                      style={[styles.formActionButton, styles.deleteButton]}
                      textStyle={[styles.formActionLabel, styles.deleteLabel]}
                      variant="secondary"
                    />
                  </View>
                </View>
              </View>
            ) : null}
          </View>
        </KeyboardAvoidingView>
      ) : null}
    </AppModal>
  );
}

type FirstStepModalProps = {
  onClose: () => void;
  onSave: (stepTitles: string[]) => void;
  visible: boolean;
};

/**
 * Shown when the guided dream initialization ends: offers to capture a few
 * tiny steps that become the first quests on the first milestone.
 */
function FirstStepModal({ onClose, onSave, visible }: FirstStepModalProps) {
  const [asking, setAsking] = useState(true);
  const [steps, setSteps] = useState<string[]>([]);
  const [draft, setDraft] = useState("");
  const [wasVisible, setWasVisible] = useState(false);

  // Reset to the question phase each time the modal opens.
  if (visible !== wasVisible) {
    setWasVisible(visible);
    if (visible) {
      setAsking(true);
      setSteps([]);
      setDraft("");
    }
  }

  const pendingSteps = draft.trim() ? [...steps, draft.trim()] : steps;

  return (
    <AppModal onClose={onClose} visible={visible}>
      <AppText align="center" variant="titleSm">
        Begin your journey
      </AppText>

      {asking ? (
        <>
          <AppText
            align="center"
            style={styles.firstStepBody}
            variant="bodySerif"
          >
            Would you like to add a small first step — a quest you can complete
            in just a few minutes — to begin your journey?
          </AppText>
          <View style={styles.formActionsRow}>
            <AppButton
              label="Not now"
              onPress={onClose}
              style={styles.formActionButton}
              textStyle={styles.formActionLabel}
              variant="secondary"
            />
            <AppButton
              label="Yes, add it"
              onPress={() => setAsking(false)}
              style={styles.formActionButton}
              textStyle={styles.formActionLabel}
            />
          </View>
        </>
      ) : (
        <>
          <AppText
            align="center"
            style={styles.firstStepBody}
            variant="bodySmall"
          >
            These become your first quests on your first milestone.
          </AppText>

          {steps.map((step, index) => (
            <View key={`${step}-${index}`} style={styles.firstStepRow}>
              <View style={styles.firstStepBullet} />
              <AppText
                numberOfLines={1}
                style={styles.firstStepTitle}
                variant="pill"
              >
                {step}
              </AppText>
              <IconButton
                accessibilityLabel={`Remove ${step}`}
                icon={<CloseIcon size={16} />}
                onPress={() =>
                  setSteps((current) =>
                    current.filter((_, stepIndex) => stepIndex !== index),
                  )
                }
                size="sm"
              />
            </View>
          ))}

          <AppInput
            containerStyle={styles.firstStepInput}
            label={steps.length === 0 ? "First tiny quest" : "Another tiny quest"}
            onChangeText={setDraft}
            placeholder="e.g. Write one sentence about why this matters"
            value={draft}
          />
          <AppButton
            disabled={!draft.trim()}
            label="+ Add another"
            onPress={() => {
              setSteps((current) => [...current, draft.trim()]);
              setDraft("");
            }}
            style={styles.firstStepAddButton}
            variant="ghost"
          />

          <View style={styles.formActionsRow}>
            <AppButton
              label="Cancel"
              onPress={onClose}
              style={styles.formActionButton}
              textStyle={styles.formActionLabel}
              variant="secondary"
            />
            <AppButton
              disabled={pendingSteps.length === 0}
              label="Save"
              onPress={() => onSave(pendingSteps)}
              style={styles.formActionButton}
              textStyle={styles.formActionLabel}
            />
          </View>
        </>
      )}
    </AppModal>
  );
}

/** DB milestone mapped to the board shape, keeping the DB id for mutations. */
function toJourneyData(milestone: Milestone): JourneyMilestoneData {
  const displayId = milestone.sequenceNumber + 1;
  const layout = journeyMilestoneBoardLayout.find(
    (config) => config.milestoneId === displayId,
  );
  const { milestoneId: _milestoneId, ...visuals } = layout ?? {
    milestoneId: displayId,
    ...NEW_MILESTONE_VISUALS,
  };

  return {
    ...visuals,
    active: true,
    artifact: milestone.artifact ?? undefined,
    completed: milestone.status === "completed",
    description: "",
    id: displayId,
    mentor: milestone.mentor ?? undefined,
    photoUri: milestone.photoUri,
    photoFocusX: milestone.photoFocusX,
    photoFocusY: milestone.photoFocusY,
    photoScale: milestone.photoScale,
    reward: milestone.reward ?? undefined,
    state: milestone.state ?? "",
    subtitle: "",
    title: milestone.title,
  };
}

export function GoalJourneyMapScreen() {
  const router = useRouter();
  // Goal-creation flow used to open the map in edit mode (?edit=1); it now
  // lands here right after the dream is created, with its id in the params.
  const { dreamId: dreamIdParam, edit } = useLocalSearchParams<{
    dreamId?: string;
    edit?: string;
  }>();
  const openedInEditFlow = edit === "1";
  const [dream, setDream] = useState<Dream | null>(null);
  const [dreamCompleted, setDreamCompleted] = useState(false);
  const [archiveError, setArchiveError] = useState<string | null>(null);
  const [dbMilestones, setDbMilestones] = useState<Milestone[]>([]);
  /** DB id of the dream's active milestone (the one Home shows). */
  const [activeMilestoneDbId, setActiveMilestoneDbId] = useState<
    number | null
  >(null);
  const [isEditMode, setIsEditMode] = useState(openedInEditFlow);
  // Guided reverse planning: the journey is built backwards from the dream —
  // one plus at a time, growing down from the castle. Ends with edit mode.
  const [isGuidedAdd, setIsGuidedAdd] = useState(openedInEditFlow);
  const [firstStepVisible, setFirstStepVisible] = useState(false);
  const [modalState, setModalState] = useState<MilestoneModalState | null>(
    null,
  );
  /** DB milestone id → quest counts, for the sheet's progress bar. */
  const [questCounts, setQuestCounts] = useState<
    Map<number, MilestoneQuestCounts>
  >(new Map());

  /** Active dreams (not archived, not completed), in swipe order. */
  const [swipeDreamIds, setSwipeDreamIds] = useState<number[]>([]);
  const { width: screenWidth } = useWindowDimensions();
  /** Horizontal offset of the map while swiping between dreams. */
  const swipeX = useSharedValue(0);
  /** Side the next loaded dream slides in from (1 = right, -1 = left). */
  const pendingEnterSide = useRef<0 | 1 | -1>(0);

  const loadJourney = useCallback(async () => {
    try {
      const activeDreams = await getDreams();
      const resolved = dreamIdParam
        ? await getDreamById(Number(dreamIdParam))
        : (activeDreams[0] ?? null);
      setSwipeDreamIds(activeDreams.map((entry) => entry.id));
      setDream(resolved);
      setDbMilestones(resolved ? await getMilestones(resolved.id) : []);
      setActiveMilestoneDbId(
        resolved ? await getActiveMilestoneId(resolved.id) : null,
      );
      const progress = resolved
        ? await getQuestProgressByMilestone(resolved.id)
        : [];
      setQuestCounts(
        new Map(
          progress.map((entry) => [
            entry.milestoneId,
            { completed: entry.completed, total: entry.total },
          ]),
        ),
      );
    } catch (cause) {
      console.error("Failed to load the journey", cause);
      // A swipe that slid the old map away must not leave the screen empty.
      pendingEnterSide.current = 0;
      settleSwipe(swipeX);
    }
  }, [dreamIdParam, swipeX]);

  // The swiped-to dream has loaded: slide its map in from the far side.
  const loadedDreamId = dream?.id;
  useEffect(() => {
    const side = pendingEnterSide.current;
    if (side === 0 || loadedDreamId === undefined) return;
    pendingEnterSide.current = 0;
    enterSwipe(swipeX, side * screenWidth);
  }, [loadedDreamId, screenWidth, swipeX]);

  const switchDream = useCallback(
    (targetId: number, enterSide: 1 | -1) => {
      pendingEnterSide.current = enterSide;
      setIsEditMode(false);
      setIsGuidedAdd(false);
      setFirstStepVisible(false);
      setDreamCompleted(false);
      // Clearing `edit` ends the goal-creation flow for the next dream.
      router.setParams({ dreamId: String(targetId), edit: "" });
    },
    [router],
  );

  const swipeIndex = dream ? swipeDreamIds.indexOf(dream.id) : -1;
  const previousDreamId =
    swipeIndex > 0 ? swipeDreamIds[swipeIndex - 1] : null;
  const nextDreamId =
    swipeIndex >= 0 && swipeIndex < swipeDreamIds.length - 1
      ? swipeDreamIds[swipeIndex + 1]
      : null;
  const canSwipeDreams =
    swipeIndex >= 0 &&
    swipeDreamIds.length > 1 &&
    !isEditMode &&
    modalState === null;

  // Horizontal swipe between dreams. The map itself only scrolls vertically,
  // so a mostly-horizontal drag is free for this; a vertical one fails it and
  // stays with the ScrollView. Past either end the map rubber-bands back.
  // The lint sees shared-value access in the worklet closures as a render-time
  // ref read, but the value is only touched on the UI thread mid-gesture.
  /* eslint-disable react-hooks/refs, react-hooks/immutability */
  const swipeGesture = useMemo(
    () =>
      Gesture.Pan()
        .enabled(canSwipeDreams)
        .activeOffsetX([-SWIPE_ACTIVATION, SWIPE_ACTIVATION])
        .failOffsetY([-SWIPE_ACTIVATION, SWIPE_ACTIVATION])
        .onUpdate((event) => {
          const blocked =
            (event.translationX > 0 && previousDreamId === null) ||
            (event.translationX < 0 && nextDreamId === null);
          swipeX.value = blocked
            ? event.translationX * SWIPE_EDGE_RESISTANCE
            : event.translationX;
        })
        .onEnd((event) => {
          const threshold = screenWidth * SWIPE_COMMIT_RATIO;
          const toNext =
            nextDreamId !== null &&
            (event.translationX < -threshold ||
              event.velocityX < -SWIPE_COMMIT_VELOCITY);
          const toPrevious =
            previousDreamId !== null &&
            (event.translationX > threshold ||
              event.velocityX > SWIPE_COMMIT_VELOCITY);
          const targetId = toNext
            ? nextDreamId
            : toPrevious
              ? previousDreamId
              : null;
          if (targetId === null) {
            swipeX.value = withTiming(0, { duration: SWIPE_DURATION });
            return;
          }
          swipeX.value = withTiming(
            (toNext ? -1 : 1) * screenWidth,
            { duration: SWIPE_DURATION, easing: Easing.in(Easing.cubic) },
            (finished) => {
              if (finished) runOnJS(switchDream)(targetId, toNext ? 1 : -1);
            },
          );
        }),
    [
      canSwipeDreams,
      nextDreamId,
      previousDreamId,
      screenWidth,
      swipeX,
      switchDream,
    ],
  );
  /* eslint-enable react-hooks/refs, react-hooks/immutability */

  const swipeStyle = useAnimatedStyle(() => ({
    opacity: interpolate(
      Math.abs(swipeX.value),
      [0, screenWidth],
      [1, 0.3],
      "clamp",
    ),
    transform: [{ translateX: swipeX.value }],
  }));

  useFocusEffect(
    useCallback(() => {
      loadJourney();
    }, [loadJourney]),
  );

  // Android's hardware back matches the header arrow: leaving the map lands
  // on Home, whichever screen opened it.
  useFocusEffect(
    useCallback(() => {
      const subscription = BackHandler.addEventListener(
        "hardwareBackPress",
        () => {
          router.dismissTo("/");
          return true;
        },
      );
      return () => subscription.remove();
    }, [router]),
  );

  const { phone } = useLayoutSize();
  const milestones = useMemo(
    () => dbMilestones.map(toJourneyData),
    [dbMilestones],
  );
  // The chosen active milestone, else the first unfinished one (the same
  // fallback the repository applies).
  const activeMilestone = dbMilestones.find(
    (milestone) => milestone.id === activeMilestoneDbId,
  );
  const nextMilestoneId = activeMilestone
    ? activeMilestone.sequenceNumber + 1
    : milestones.find((milestone) => !milestone.completed)?.id;
  // On a phone, completed steps settle at the bottom of the path and the open
  // ones climb toward the castle. Only the drawing order changes — ids, badge
  // numbers and "STEP n OF m" keep the real sequence. Edit mode keeps pure
  // sequence order so every "+" sits between the milestones it inserts into.
  const displayMilestones = useMemo(
    () =>
      phone && !isEditMode
        ? [
            ...milestones.filter((milestone) => milestone.completed),
            ...milestones.filter((milestone) => !milestone.completed),
          ]
        : milestones,
    [isEditMode, milestones, phone],
  );
  /** Board display id (sequence + 1) → DB row id, for mutations. */
  const dbIdByDisplayId = useMemo(
    () =>
      new Map(
        dbMilestones.map((milestone) => [
          milestone.sequenceNumber + 1,
          milestone.id,
        ]),
      ),
    [dbMilestones],
  );

  const currentConfig = journeyPageConfig;
  const layoutAnchorCount = isEditMode ? milestones.length + 1 : milestones.length;
  const minimumMapHeight = useMemo(
    () => getMinimumMapHeight(layoutAnchorCount, currentConfig),
    [currentConfig, layoutAnchorCount],
  );
  const positions = useMemo<readonly JourneyMilestonePosition[]>(
    () =>
      displayMilestones.map((_, index) =>
        isEditMode
          ? getJourneyPathPosition(
              index + 0.5,
              displayMilestones.length + 1,
              currentConfig,
            )
          : getJourneyPathPosition(
              index,
              displayMilestones.length,
              currentConfig,
            ),
      ),
    [currentConfig, displayMilestones, isEditMode],
  );
  const insertSlots =
    isEditMode && !isGuidedAdd
      ? Array.from({ length: milestones.length + 1 }, (_, index) => index)
      : [];
  const guidedPlusPosition = useMemo(
    () => getJourneyPathPosition(0, milestones.length + 1, currentConfig),
    [currentConfig, milestones.length],
  );
  /** Add circles use whole steps; edit-mode milestones sit halfway between. */
  const getInsertSlotPosition = useCallback(
    (slot: number) =>
      getJourneyPathPosition(slot, milestones.length + 1, currentConfig),
    [currentConfig, milestones.length],
  );

  const openDreamId = dream?.id ?? null;
  const openQuests = useCallback(
    (displayId: number | null) => {
      const dbId =
        displayId !== null ? dbIdByDisplayId.get(displayId) : undefined;
      router.push({
        pathname: "/milestone-quests",
        params: {
          milestoneId: dbId !== undefined ? String(dbId) : "",
          dreamId: openDreamId !== null ? String(openDreamId) : "",
        },
      });
    },
    [dbIdByDisplayId, openDreamId, router],
  );

  // Stable identity so memoized JourneyMilestone rows can skip re-rendering.
  // The active milestone is where the work happens, so it opens its quests
  // straight away — that screen shows its details too. Every other step
  // (and any step in edit mode) opens the detail sheet.
  const handleMilestonePress = useCallback(
    (milestone: JourneyMilestoneData) => {
      if (
        !isEditMode &&
        !milestone.completed &&
        milestone.id === nextMilestoneId
      ) {
        openQuests(milestone.id);
        return;
      }
      setModalState({ milestone, mode: isEditMode ? "edit" : "view" });
    },
    [isEditMode, nextMilestoneId, openQuests],
  );

  // Fog of war: idle days thicken a fog over the road ahead of the active
  // milestone; each completed quest or habit lifts it one level.
  const { acknowledgeLift, fog } = useJourneyFog(dream?.id ?? null);
  // The map opens on the active milestone, so it is in plain view.
  const activeMapIndex = displayMilestones.findIndex(
    (milestone) => milestone.id === nextMilestoneId,
  );
  const fogMilestoneIndex = displayMilestones.findIndex(
    (milestone) => milestone.id === nextMilestoneId && !milestone.completed,
  );
  const fogMilestone =
    dbMilestones.find(
      (milestone) => milestone.sequenceNumber + 1 === nextMilestoneId,
    ) ?? null;
  const showFog =
    fog !== null &&
    dream !== null &&
    !dream.isArchived &&
    !dream.isCompleted &&
    !isEditMode &&
    fogMilestoneIndex >= 0 &&
    (fog.level > 0 || fog.liftedFrom !== null);
  const fogClearY = useMemo(
    () =>
      fogMilestoneIndex < 0
        ? 1
        : getFogClearY(
            positions[fogMilestoneIndex].y,
            displayMilestones.flatMap((milestone, index) =>
              milestone.completed ? [positions[index].y] : [],
            ),
          ),
    [displayMilestones, fogMilestoneIndex, positions],
  );
  /** "dreamId:level" of the fog card hidden this visit, if any. */
  const [fogCardHiddenFor, setFogCardHiddenFor] = useState<string | null>(
    null,
  );
  const fogCardKey = fog ? `${fog.dreamId}:${fog.level}` : "";
  const [fogSheetVisible, setFogSheetVisible] = useState(false);
  const [fogQuests, setFogQuests] = useState<Quest[]>([]);
  const [fogDoneCount, setFogDoneCount] = useState(0);
  const [fogAcceptQuest, setFogAcceptQuest] = useState<Quest | null>(null);
  const [fogNewQuestVisible, setFogNewQuestVisible] = useState(false);

  // Each visit to the map shows the fog's message again.
  useFocusEffect(
    useCallback(() => {
      setFogCardHiddenFor(null);
    }, []),
  );

  const hideFogCard = useCallback(() => {
    acknowledgeLift();
    setFogCardHiddenFor(fogCardKey);
  }, [acknowledgeLift, fogCardKey]);

  const openFogQuests = async () => {
    if (!fogMilestone) return;
    try {
      const quests = await getQuests(fogMilestone.id);
      setFogQuests(quests.filter((quest) => !quest.isDone));
      setFogDoneCount(quests.filter((quest) => quest.isDone).length);
      setFogSheetVisible(true);
    } catch (cause) {
      console.error("Failed to load the milestone's quests", cause);
    }
  };

  const handleFogAccept = async (date: string, time: string | null) => {
    const quest = fogAcceptQuest;
    setFogAcceptQuest(null);
    if (!quest) return;
    try {
      await updateQuest(quest.id, {
        isPlanned: true,
        scheduledDate: date,
        scheduledTime: time,
      });
      await openFogQuests();
    } catch (cause) {
      console.error("Failed to accept the quest", cause);
    }
  };

  // With no open quests left, the sheet offers to finish the milestone; the
  // map reloads and the fog moves on to the next one.
  const handleFogCompleteMilestone = async () => {
    setFogSheetVisible(false);
    if (!fogMilestone) return;
    try {
      await completeMilestone(fogMilestone.id);
      await addTimelineMoment({
        dreamId: fogMilestone.dreamId,
        iconKey: "milestoneCompleted",
        label: fogMilestone.title,
        occurredOn: toDateKey(new Date()),
      });
      await loadJourney();
    } catch (cause) {
      console.error("Failed to complete the milestone", cause);
    }
  };

  const handleFogNewQuest = async (title: string) => {
    setFogNewQuestVisible(false);
    if (!fogMilestone) return;
    try {
      await createQuest(fogMilestone.id, title);
      await loadJourney();
      await openFogQuests();
    } catch (cause) {
      console.error("Failed to add the quest", cause);
    }
  };

  const handleSave = async (values: MilestoneFormValues) => {
    if (!modalState || !dream) {
      return;
    }

    try {
      if (modalState.mode === "add") {
        const storedPhoto = values.photoUri
          ? await persistMemoryPhoto(values.photoUri)
          : null;
        await insertMilestone(dream.id, modalState.insertIndex, {
          title: values.title,
          state: values.state,
          artifact: values.artifact,
          mentor: values.mentor,
          reward: values.reward,
          photoUri: storedPhoto,
          photoFocusX: values.photoTransform.focusX,
          photoFocusY: values.photoTransform.focusY,
          photoScale: values.photoTransform.scale,
        });
      } else {
        const dbId = dbIdByDisplayId.get(modalState.milestone.id);
        if (dbId !== undefined) {
          const previousPhoto = modalState.milestone.photoUri ?? null;
          let storedPhoto = previousPhoto;
          if (values.photoUri !== previousPhoto) {
            storedPhoto = values.photoUri
              ? await persistMemoryPhoto(values.photoUri)
              : null;
            if (previousPhoto) {
              await deleteMemoryPhotos([previousPhoto]);
            }
          }
          await updateMilestone(dbId, {
            title: values.title,
            state: values.state,
            artifact: values.artifact,
            mentor: values.mentor,
            reward: values.reward,
            photoUri: storedPhoto,
            photoFocusX: values.photoTransform.focusX,
            photoFocusY: values.photoTransform.focusY,
            photoScale: values.photoTransform.scale,
          });
        }
      }
      await loadJourney();
    } catch (cause) {
      console.error("Failed to save the milestone", cause);
    }

    setModalState(null);
  };

  // One field from the read-only card: saved on its own, card stays open.
  const handleSaveField = async (key: MilestoneTextFieldKey, value: string) => {
    if (!modalState || modalState.mode === "add") return;
    const shown = modalState.milestone;
    try {
      const dbId = dbIdByDisplayId.get(shown.id);
      if (dbId === undefined) return;
      await updateMilestone(dbId, { [key]: value });
      await loadJourney();
      setModalState({ milestone: { ...shown, [key]: value }, mode: "view" });
    } catch (cause) {
      console.error("Failed to save the milestone field", cause);
    }
  };

  const handleDelete = async () => {
    if (!modalState || modalState.mode !== "edit") {
      return;
    }

    try {
      const dbId = dbIdByDisplayId.get(modalState.milestone.id);
      if (dbId !== undefined) {
        await deleteMilestone(dbId);
        const photo = modalState.milestone.photoUri;
        if (photo) {
          await deleteMemoryPhotos([photo]);
        }
      }
      await loadJourney();
    } catch (cause) {
      console.error("Failed to delete the milestone", cause);
    }
    setModalState(null);
  };

  const handleUncomplete = async () => {
    if (!modalState || modalState.mode !== "edit") return;

    try {
      const dbId = dbIdByDisplayId.get(modalState.milestone.id);
      if (dbId !== undefined) {
        await updateMilestone(dbId, { status: "active" });
      }
      await loadJourney();
      setModalState(null);
    } catch (cause) {
      console.error("Failed to uncomplete the milestone", cause);
    }
  };

  const handleSaveDream = async (
    name: string,
    vision: string,
    photoUri: string | null,
    photoTransform: DreamPhotoTransform,
  ) => {
    if (!dream) return;
    try {
      let storedPhoto = dream.photoUri;
      if (photoUri !== dream.photoUri) {
        storedPhoto = photoUri ? await persistMemoryPhoto(photoUri) : null;
        if (dream.photoUri) {
          await deleteMemoryPhotos([dream.photoUri]);
        }
      }
      const updated = await updateDream(dream.id, {
        title: name,
        visionStatement: vision || null,
        photoUri: storedPhoto,
        photoFocusX: photoTransform.focusX,
        photoFocusY: photoTransform.focusY,
        photoScale: photoTransform.scale,
      });
      if (updated) setDream(updated);
    } catch (cause) {
      console.error("Failed to save the dream", cause);
    }
  };

  const handleSaveFirstSteps = async (stepTitles: string[]) => {
    const firstMilestone = dbMilestones[0];
    if (firstMilestone) {
      try {
        for (const title of stepTitles) {
          await createQuest(firstMilestone.id, title);
        }
      } catch (cause) {
        console.error("Failed to save the first steps", cause);
      }
    }
    setFirstStepVisible(false);
  };

  // Finishing a dream keeps everything (memories included) and takes it off
  // the daily screens; the celebration then offers to capture the moment.
  const handleCompleteDream = async () => {
    if (!dream) return;
    try {
      const updated = await updateDream(dream.id, { isCompleted: true });
      if (updated) setDream(updated);
      setDreamCompleted(true);
    } catch (cause) {
      console.error("Failed to complete the dream", cause);
    }
  };

  // "Add a Memory" lands on the Memories tab with the add form open for
  // this dream, prefilled with its name — the same deep link the milestone
  // celebration uses.
  const handleDreamMemory = () => {
    setDreamCompleted(false);
    router.navigate({
      pathname: "/memories",
      params: {
        addMemory: String(Date.now()),
        goalKey: dream ? String(dream.id) : "",
        memoryName: dream?.title ?? "",
      },
    });
  };

  const handleCompletionClose = () => {
    setDreamCompleted(false);
    router.dismissTo("/");
  };

  const handleDeleteDream = async () => {
    if (!dream) return;
    try {
      await deleteDream(dream.id);
      const photos = [
        dream.photoUri,
        ...dbMilestones.map((milestone) => milestone.photoUri),
      ].filter((uri): uri is string => uri !== null);
      if (photos.length > 0) {
        await deleteMemoryPhotos(photos);
      }
      router.dismissTo("/");
    } catch (cause) {
      console.error("Failed to delete the dream", cause);
    }
  };

  const handleArchiveDream = async () => {
    if (!dream) return;
    try {
      const updated = await updateDream(dream.id, { isArchived: true });
      if (!updated) throw new Error("This dream is no longer available.");
      router.dismissTo("/");
    } catch (cause) {
      setArchiveError(cause instanceof Error ? cause.message : "Failed to archive the dream.");
    }
  };

  return (
    <View style={styles.screen}>
      <GestureDetector gesture={swipeGesture}>
        <Animated.View style={[styles.swipePage, swipeStyle]}>
      <JourneyMapScroll
        enabled={modalState === null}
        focusY={activeMapIndex >= 0 ? positions[activeMapIndex].y : undefined}
        minImageHeight={minimumMapHeight}
        showAtmosphere={false}
        source={JOURNEY_MAP_SOURCE}
      >
        {({
          imageHeight,
          imageWidth,
          visibleImageLeft,
          visibleImageRight,
        }) => (
          <>
            {/* Under the milestones: the fog veils the map, never the
                markers, their numbers or their labels. */}
            {showFog && fog ? (
              <JourneyFog
                clearY={fogClearY * imageHeight}
                focus={{
                  x: positions[fogMilestoneIndex].x * imageWidth,
                  y: positions[fogMilestoneIndex].y * imageHeight,
                }}
                imageWidth={imageWidth}
                key={fog.dreamId}
                level={fog.level}
                liftedFrom={fog.liftedFrom}
                visibleImageLeft={visibleImageLeft}
                visibleImageRight={visibleImageRight}
              />
            ) : null}

            {displayMilestones.map((milestone, index) => (
              <JourneyMilestone
                animateLight={milestone.id === nextMilestoneId}
                emphasis={
                  milestone.completed
                    ? "completed"
                    : isEditMode
                      ? "open"
                      : milestone.id === nextMilestoneId
                        ? "active"
                        : "upcoming"
                }
                imageHeight={imageHeight}
                imageWidth={imageWidth}
                key={milestone.id}
                // Alternate by drawn position, so a sorted path still zigzags.
                labelSide={index % 2 === 0 ? "right" : "left"}
                milestone={milestone}
                onPress={handleMilestonePress}
                position={positions[index]}
                questProgress={
                  milestone.id === nextMilestoneId
                    ? questCounts.get(dbIdByDisplayId.get(milestone.id) ?? -1)
                    : undefined
                }
                // Every milestone but the current one sinks into the fog.
                veil={
                  showFog && fog && index !== fogMilestoneIndex
                    ? FOG_LEVEL_DENSITY[fog.level]
                    : 0
                }
                veilFrom={
                  showFog && fog?.liftedFrom != null && index !== fogMilestoneIndex
                    ? FOG_LEVEL_DENSITY[fog.liftedFrom]
                    : null
                }
                visibleImageLeft={visibleImageLeft}
                visibleImageRight={visibleImageRight}
              />
            ))}

            {insertSlots.map((slot) => {
              const slotPosition = getInsertSlotPosition(slot);

              return (
                <Pressable
                  accessibilityLabel={`Add milestone at position ${slot + 1}`}
                  accessibilityRole="button"
                  hitSlop={8}
                  key={`insert-${slot}`}
                  onPress={() =>
                    setModalState({ insertIndex: slot, mode: "add" })
                  }
                  style={({ pressed }) => [
                    styles.plusButton,
                    {
                      left:
                        slotPosition.x * imageWidth - PLUS_TOUCH_SIZE / 2,
                      top:
                        slotPosition.y * imageHeight - PLUS_TOUCH_SIZE / 2,
                    },
                    pressed && pressedStyle,
                  ]}
                >
                  <Image
                    resizeMode="contain"
                    source={PLUS_SOURCE}
                    style={styles.plusImage}
                  />
                </Pressable>
              );
            })}

            {isEditMode && isGuidedAdd ? (
              <>
                <Pressable
                  accessibilityLabel="Add the milestone that comes before"
                  accessibilityRole="button"
                  hitSlop={8}
                  onPress={() =>
                    setModalState({ insertIndex: 0, mode: "add" })
                  }
                  style={({ pressed }) => [
                    styles.plusButton,
                    {
                      left:
                        guidedPlusPosition.x * imageWidth -
                        PLUS_TOUCH_SIZE / 2,
                      top:
                        guidedPlusPosition.y * imageHeight -
                        PLUS_TOUCH_SIZE / 2,
                    },
                    pressed && pressedStyle,
                  ]}
                >
                  <Image
                    resizeMode="contain"
                    source={PLUS_SOURCE}
                    style={styles.plusImage}
                  />
                </Pressable>
                <View
                  style={[
                    styles.guidedHint,
                    {
                      pointerEvents: "none",
                      left:
                        guidedPlusPosition.x * imageWidth -
                        GUIDED_HINT_WIDTH / 2,
                      top:
                        guidedPlusPosition.y * imageHeight +
                        PLUS_TOUCH_SIZE / 2 +
                        6,
                    },
                  ]}
                >
                  <AppText
                    align="center"
                    color={colors.textPrimary}
                    variant="bodySerif"
                  >
                    {milestones.length === 0
                      ? dream?.title?.trim()
                        ? `What's the final milestone before your dream “${dream.title.trim()}” becomes reality?`
                        : "What's the final milestone before your dream becomes reality?"
                      : `What happened before “${milestones[0].title}”?`}
                  </AppText>
                </View>
              </>
            ) : null}
          </>
        )}
      </JourneyMapScroll>
        </Animated.View>
      </GestureDetector>


      {showFog && fog && fogCardHiddenFor !== fogCardKey ? (
        <JourneyFogCard
          compact={fogSheetVisible}
          idleDays={fog.idleDays}
          key={fogCardKey}
          level={fog.level}
          liftedFrom={fog.liftedFrom}
          onChooseQuest={openFogQuests}
          onDismiss={hideFogCard}
          onOpenHabits={() => router.navigate("/habits")}
        />
      ) : null}

      <JourneyMapControls
        // A different dream starts the controls fresh (daily intro, sheets).
        key={dream?.id ?? "none"}
        dreamId={dream?.id}
        dreamName={dream?.title ?? ""}
        editMode={isEditMode}
        photoTransform={
          dream
            ? {
                focusX: dream.photoFocusX,
                focusY: dream.photoFocusY,
                scale: dream.photoScale,
              }
            : undefined
        }
        photoUri={dream?.photoUri ?? null}
        onCompleteDream={handleCompleteDream}
        onArchiveDream={handleArchiveDream}
        onActiveMilestoneChange={loadJourney}
        onDeleteDream={handleDeleteDream}
        onEnterEditMode={() => {
          setIsEditMode(true);
          // An empty journey restarts the guided backwards build.
          if (dbMilestones.length === 0) setIsGuidedAdd(true);
        }}
        onExitEditMode={() => {
          // Leaving the guided initialization with a path in place is the
          // moment to offer a tiny first quest.
          if (isGuidedAdd && dbMilestones.length > 0) {
            setFirstStepVisible(true);
          }
          setIsEditMode(false);
          setIsGuidedAdd(false);
        }}
        onSaveDream={handleSaveDream}
        showDeleteDream={!openedInEditFlow}
        visionStatement={dream?.visionStatement ?? ""}
      />

      <CompletionCelebration
        art={JOURNEY_MAP_SOURCE}
        closeLabel="Skip"
        onAddMemory={handleDreamMemory}
        onClose={handleCompletionClose}
        subtitle={`You’ve completed ${dream?.title ?? ""}`}
        title="Dream Complete!"
        visible={dreamCompleted}
      />

      <AppModal visible={archiveError !== null} onClose={() => setArchiveError(null)}>
        <AppText variant="cardTitle">Could not archive dream</AppText>
        <AppText style={{ marginVertical: spacing.md }}>{archiveError}</AppText>
        <AppButton label="OK" onPress={() => setArchiveError(null)} />
      </AppModal>

      <MilestoneModal
        onClose={() => setModalState(null)}
        onDelete={handleDelete}
        onEdit={() => {
          if (modalState?.mode === "view") {
            setModalState({ milestone: modalState.milestone, mode: "edit" });
          }
        }}
        onOpenQuests={() => {
          const displayId =
            modalState && modalState.mode !== "add"
              ? modalState.milestone.id
              : null;
          setModalState(null);
          openQuests(displayId);
        }}
        onSave={handleSave}
        onSaveField={handleSaveField}
        onUncomplete={handleUncomplete}
        questProgress={
          modalState && modalState.mode !== "add"
            ? (questCounts.get(
                dbIdByDisplayId.get(modalState.milestone.id) ?? -1,
              ) ?? null)
            : null
        }
        state={modalState}
        stepCount={milestones.length}
      />

      <FirstStepModal
        onClose={() => setFirstStepVisible(false)}
        onSave={handleSaveFirstSteps}
        visible={firstStepVisible}
      />

      <FogQuestSheet
        doneCount={fogDoneCount}
        milestoneTitle={fogMilestone?.title ?? ""}
        onAccept={(quest) => {
          setFogSheetVisible(false);
          setFogAcceptQuest(quest);
        }}
        onClose={() => setFogSheetVisible(false)}
        onCompleteMilestone={handleFogCompleteMilestone}
        onCreate={() => {
          setFogSheetVisible(false);
          setFogNewQuestVisible(true);
        }}
        quests={fogQuests}
        visible={fogSheetVisible}
      />

      {fogAcceptQuest ? (
        <AcceptQuestModal
          key={fogAcceptQuest.id}
          onAccept={handleFogAccept}
          onClose={() => setFogAcceptQuest(null)}
        />
      ) : null}

      <TextPromptModal
        onClose={() => setFogNewQuestVisible(false)}
        onSubmit={handleFogNewQuest}
        placeholder="Quest title..."
        title="Add a quest"
        visible={fogNewQuestVisible}
      />
    </View>
  );
}

export default GoalJourneyMapScreen;

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.background,
  },
  swipePage: {
    flex: 1,
  },
  modalPanel: {
    backgroundColor: colors.transparent,
    borderWidth: 0,
    padding: 0,
    paddingHorizontal: spacing.sm,
  },
  sheetShadow: {
    width: "100%",
    borderRadius: radius.sheet,
    backgroundColor: colors.backgroundSoft,
    ...shadowStyle({
      color: colors.background,
      elevation: 12,
      offsetY: 18,
      opacity: 0.48,
      radius: 28,
    }),
  },
  sheet: {
    overflow: "hidden",
    borderRadius: radius.sheet,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    paddingHorizontal: 30,
    paddingTop: 44,
  },
  sheetCompact: {
    paddingHorizontal: 28,
    paddingTop: 28,
  },
  sheetShort: {
    paddingHorizontal: 22,
    paddingTop: 24,
  },
  sheetHeader: {
    paddingBottom: spacing.md,
    paddingRight: 52,
  },
  sheetHeaderShort: {
    paddingBottom: spacing.sm,
  },
  modalTitle: {
    marginTop: spacing.xs,
  },
  questProgressRow: {
    alignItems: "center",
    flexDirection: "row",
    gap: spacing.sm,
    marginTop: spacing.sm,
  },
  questProgressBar: {
    width: 96,
  },
  /** Landscape step image, framed like the mock's wide photo card. */
  stepPhotoFrame: {
    aspectRatio: 2,
    backgroundColor: colors.surfaceDeep,
    borderColor: colors.border,
    borderRadius: radius.card,
    borderWidth: 1,
    marginBottom: spacing.sm,
    overflow: "hidden",
  },
  stepPhotoFrameEditor: {
    aspectRatio: undefined,
    height: 112,
  },
  stepPhotoFrameEditorCompact: {
    height: 92,
  },
  stepPhotoFrameEditorShort: {
    height: 78,
  },
  stepPhoto: {
    height: "100%",
    width: "100%",
  },
  stepPhotoPlaceholder: {
    alignItems: "center",
    flex: 1,
    justifyContent: "center",
  },
  /** Gold pencil badge signalling the photo is editable. */
  stepPhotoEditBadge: {
    alignItems: "center",
    backgroundColor: colors.primary,
    borderRadius: radius.round,
    bottom: spacing.sm,
    height: 36,
    justifyContent: "center",
    position: "absolute",
    right: spacing.sm,
    width: 36,
    ...shadows.softDark,
  },
  /** How-to line under the adjustable step photo. */
  stepPhotoHint: {
    marginBottom: spacing.sm,
    marginTop: -spacing.xs / 2,
  },
  /** Quiet − / + pair opposite the pencil badge. */
  stepPhotoZoomControls: {
    bottom: spacing.sm,
    flexDirection: "row",
    gap: spacing.sm,
    left: spacing.sm,
    position: "absolute",
  },
  stepPhotoZoomButton: {
    alignItems: "center",
    backgroundColor: withOpacity(colors.surfaceDeep, 0.8),
    borderColor: colors.borderStrong,
    borderRadius: radius.round,
    borderWidth: 1,
    height: 36,
    justifyContent: "center",
    width: 36,
  },
  modalTitleCompact: {
    fontSize: fontSizes.xxxl,
    lineHeight: lineHeights.xxxl,
  },
  modalTitleShort: {
    fontSize: fontSizes.xxl,
    lineHeight: lineHeights.xxl,
  },
  closeButton: {
    position: "absolute",
    right: 22,
    top: 34,
    zIndex: 3,
  },
  closeButtonCompact: {
    right: 18,
    top: 28,
  },
  detailScroll: {
    flexShrink: 1,
    marginTop: 0,
  },
  detailContent: {
    paddingBottom: 10,
  },
  detailRow: {
    flexDirection: "row",
    borderBottomWidth: 1,
    borderBottomColor: colors.borderSoft,
    paddingBottom: 17,
    paddingTop: 18,
  },
  detailRowCompact: {
    paddingBottom: 10,
    paddingTop: 11,
  },
  detailRowShort: {
    paddingBottom: 8,
    paddingTop: 8,
  },
  lastDetailRow: {
    borderBottomWidth: 0,
    paddingBottom: 18,
  },
  detailIcon: {
    width: 44,
    alignItems: "center",
    paddingTop: 3,
  },
  detailIconCompact: {
    width: 36,
  },
  detailCopy: {
    flex: 1,
    paddingLeft: 12,
  },
  detailCopyCompact: {
    paddingLeft: 6,
  },
  sectionLabelCompact: {
    fontSize: fontSizes.xxs,
    letterSpacing: 1.2,
    lineHeight: lineHeights.xxs,
  },
  detailValue: {
    marginTop: spacing.xs,
  },
  detailValueCompact: {
    fontSize: fontSizes.sm,
    lineHeight: lineHeights.sm,
    marginTop: 2,
  },
  descriptionCompact: {
    fontSize: fontSizes.xs,
    lineHeight: lineHeights.xs,
    marginTop: 1,
  },
  fieldInput: {
    ...typography.titleSm,
    ...inputFocusReset,
    borderBottomColor: colors.borderSoft,
    borderBottomWidth: 1,
    marginTop: spacing.xs,
    paddingBottom: spacing.xs,
    paddingTop: 0,
    paddingHorizontal: 0,
  },
  fieldInputMultiline: {
    minHeight: 74,
    paddingBottom: spacing.xs,
  },
  fieldInputFocused: {
    borderBottomColor: colors.primary,
  },
  fieldInputCompact: {
    fontSize: fontSizes.sm,
    lineHeight: lineHeights.sm,
    marginTop: 2,
  },
  fieldInputMultilineCompact: {
    minHeight: 62,
  },
  fieldInputMultilineShort: {
    minHeight: 52,
  },
  titleInput: {
    ...typography.title,
    borderBottomColor: colors.borderSoft,
    borderBottomWidth: 1,
    paddingBottom: 2,
    paddingTop: 0,
    paddingHorizontal: 0,
  },
  requiredInputRow: {
    alignItems: "center",
    flexDirection: "row",
  },
  /** Add mode before details are opened: reassurance + opt-in link. */
  quickAddBlock: {
    gap: spacing.md,
    paddingBottom: spacing.sm,
    paddingTop: spacing.md,
  },
  quickAddMore: {
    alignItems: "center",
    alignSelf: "flex-start",
    flexDirection: "row",
    gap: spacing.xs,
  },
  /** Read-only card prompt listing the details still left empty. */
  completeCard: {
    backgroundColor: colors.surfaceGlass,
    borderColor: colors.borderSoft,
    borderRadius: radius.card,
    borderWidth: 1,
    gap: spacing.sm,
    marginTop: spacing.md,
    padding: spacing.md,
  },
  completeChips: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: spacing.sm,
    marginTop: spacing.xs,
  },
  completeChip: {
    minHeight: 40,
  },
  requiredInput: {
    flex: 1,
  },
  requiredMark: {
    marginLeft: spacing.xs,
  },
  formActionsRow: {
    flexDirection: "row",
    gap: spacing.md,
    marginTop: spacing.sm,
  },
  formActionButton: {
    flex: 1,
    paddingHorizontal: spacing.sm,
  },
  formActionLabel: {
    fontSize: fontSizes.lg,
    lineHeight: lineHeights.lg,
  },
  uncompleteButton: {
    marginTop: spacing.sm,
  },
  deleteButton: {
    borderColor: colors.danger,
  },
  deleteLabel: {
    color: colors.danger,
  },
  confirmOverlay: {
    ...StyleSheet.absoluteFill,
    alignItems: "center",
    backgroundColor: colors.scrim,
    borderRadius: radius.sheet,
    justifyContent: "center",
    padding: spacing.lg,
    zIndex: 10,
  },
  /** The one-field editor sits at the top, clear of the keyboard. */
  fieldEditOverlay: {
    justifyContent: "flex-start",
  },
  editStepLink: {
    alignSelf: "center",
    marginTop: spacing.md,
  },
  confirmCard: {
    backgroundColor: colors.surfaceCard,
    borderColor: colors.border,
    borderRadius: radius.card,
    borderWidth: 1,
    padding: spacing.lg,
    width: "100%",
    ...shadows.softDark,
  },
  confirmBody: {
    marginTop: spacing.sm,
  },
  confirmActionsRow: {
    flexDirection: "row",
    gap: spacing.md,
    marginTop: spacing.lg,
  },
  questButtonWrap: {
    marginTop: 2,
  },
  questShimmerOverlay: {
    ...StyleSheet.absoluteFill,
    borderRadius: radius.md,
    overflow: "hidden",
  },
  shimmerClip: {
    ...StyleSheet.absoluteFill,
    overflow: "hidden",
  },
  plusButton: {
    position: "absolute",
    width: PLUS_TOUCH_SIZE,
    height: PLUS_TOUCH_SIZE,
    alignItems: "center",
    justifyContent: "center",
    zIndex: 30,
  },
  plusImage: {
    width: PLUS_IMAGE_SIZE,
    height: PLUS_IMAGE_SIZE,
  },
  firstStepBody: {
    marginTop: spacing.sm,
  },
  firstStepRow: {
    alignItems: "center",
    flexDirection: "row",
    gap: spacing.sm,
    marginTop: spacing.sm,
  },
  firstStepBullet: {
    backgroundColor: colors.primary,
    borderRadius: radius.round,
    height: 6,
    width: 6,
  },
  firstStepTitle: {
    flex: 1,
  },
  firstStepInput: {
    marginTop: spacing.md,
  },
  firstStepAddButton: {
    alignSelf: "center",
    marginTop: spacing.xs,
  },
  guidedHint: {
    position: "absolute",
    width: GUIDED_HINT_WIDTH,
    backgroundColor: colors.surfaceDeep,
    borderColor: colors.borderSoft,
    borderRadius: radius.md,
    borderWidth: 1,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs + 2,
    zIndex: 30,
    ...shadows.softDark,
  },
  shimmerBloom: {
    position: "absolute",
    top: -32,
    bottom: -32,
  },
  shimmerStreak: {
    position: "absolute",
    top: -28,
    bottom: -28,
  },
});
