import { Stack, useFocusEffect } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { BackHandler, Keyboard, StyleSheet, View } from "react-native";
import { Easing, useSharedValue, withTiming } from "react-native-reanimated";

import { DescribeStep } from "@/components/dream-flow/DescribeStep";
import { DreamFlowScene } from "@/components/dream-flow/DreamFlowScene";
import { FeelingStep } from "@/components/dream-flow/FeelingStep";
import { NameStep } from "@/components/dream-flow/NameStep";
import { PhotoStep } from "@/components/dream-flow/PhotoStep";
import { StepConstellation } from "@/components/dream-flow/StepConstellation";
import {
  CLOCK_MS,
  SCENE_MS,
  StepLayer,
} from "@/components/dream-flow/transition";
import { ScreenHeader } from "@/shared/components";
import { colors } from "@/theme/colors";

const STEP = { name: 0, describe: 1, photo: 2, feeling: 3 } as const;
const STEPS = Object.values(STEP);

/**
 * Dream creation: four steps on one screen, so the background can stay put
 * (and pan) while the steps slide over it, and going back keeps the draft.
 */
export default function CreateGoalScreen() {
  const [{ from, to }, setSteps] = useState<{ from: number; to: number }>({
    from: STEP.name,
    to: STEP.name,
  });
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [photoUri, setPhotoUri] = useState<string | null>(null);
  const [feelings, setFeelings] = useState<string[]>([]);

  const movedAt = useRef(0);

  const clock = useSharedValue(CLOCK_MS);
  const fromStep = useSharedValue<number>(STEP.name);
  const toStep = useSharedValue<number>(STEP.name);
  const position = useSharedValue<number>(STEP.name);

  // Starts after the new step is mounted, so mounting it costs no frames.
  useEffect(() => {
    if (from === to) return;
    fromStep.value = from;
    toStep.value = to;
    clock.value = 0;
    clock.value = withTiming(CLOCK_MS, {
      duration: CLOCK_MS,
      easing: Easing.linear,
    });
    position.value = withTiming(to, {
      duration: SCENE_MS,
      easing: Easing.inOut(Easing.cubic),
    });
  }, [clock, from, fromStep, position, to, toStep]);

  const goTo = (next: number) => {
    // A second tap while the steps are still passing each other is ignored.
    const now = Date.now();
    if (now - movedAt.current < SCENE_MS) return;
    movedAt.current = now;
    Keyboard.dismiss();
    setSteps({ from: to, to: next });
  };

  const goBack = () => goTo(to - 1);

  const canStepBack = to > STEP.name;
  useFocusEffect(
    useCallback(() => {
      if (!canStepBack) return;
      const subscription = BackHandler.addEventListener(
        "hardwareBackPress",
        () => {
          const now = Date.now();
          if (now - movedAt.current >= SCENE_MS) {
            movedAt.current = now;
            Keyboard.dismiss();
            setSteps((steps) => ({ from: steps.to, to: steps.to - 1 }));
          }
          return true;
        },
      );
      return () => subscription.remove();
    }, [canStepBack]),
  );

  const renderStep = (step: number) => {
    switch (step) {
      case STEP.name:
        return (
          <NameStep
            name={name}
            onChangeName={setName}
            onContinue={() => goTo(STEP.describe)}
          />
        );
      case STEP.describe:
        return (
          <DescribeStep
            description={description}
            name={name.trim()}
            onChangeDescription={setDescription}
            onContinue={() => goTo(STEP.photo)}
          />
        );
      case STEP.photo:
        return (
          <PhotoStep
            name={name.trim()}
            onChangePhoto={setPhotoUri}
            onContinue={() => goTo(STEP.feeling)}
            onSkip={() => {
              setPhotoUri(null);
              goTo(STEP.feeling);
            }}
            photoUri={photoUri}
          />
        );
      default:
        return (
          <FeelingStep
            description={description}
            name={name}
            onChangeSelected={setFeelings}
            photoUri={photoUri}
            selected={feelings}
          />
        );
    }
  };

  return (
    <View style={styles.root}>
      {/* The iOS edge swipe would drop the whole draft past the first step. */}
      <Stack.Screen options={{ gestureEnabled: !canStepBack }} />
      <ScreenHeader
        asStackHeader
        centerSlot={<StepConstellation position={position} step={to} />}
        onBack={canStepBack ? goBack : undefined}
      />
      <DreamFlowScene position={position} />
      {STEPS.filter((step) => step === from || step === to).map((step) => (
        <StepLayer
          active={step === to}
          index={step}
          key={step}
          transition={{ clock, from: fromStep, to: toStep }}
        >
          {renderStep(step)}
        </StepLayer>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    backgroundColor: colors.background,
    flex: 1,
    overflow: "hidden",
  },
});
