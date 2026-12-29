import { StyleSheet } from "react-native";

import { AppInput } from "@/shared/components";
import { colors } from "@/theme/colors";
import { spacing } from "@/theme/theme";

import { OnboardingStep } from "./OnboardingStep";

const DREAM_NAME_MAX_LENGTH = 60;

export function NameStep({
  name,
  onChangeName,
  onContinue,
}: {
  name: string;
  onChangeName: (name: string) => void;
  onContinue: () => void;
}) {
  return (
    <OnboardingStep
      continueDisabled={!name.trim()}
      hint={
        "Keep it simple, poetic, or practical.\nThe name only needs to mean something to you."
      }
      onContinue={onContinue}
      subtitle="Write down the future you want to create. Give it a name, and let the journey begin."
      title={"Give your\ndream a name"}
    >
      <AppInput
        accessibilityLabel="Name your dream"
        containerStyle={styles.inputContainer}
        maxLength={DREAM_NAME_MAX_LENGTH}
        onChangeText={onChangeName}
        placeholder="My dream name is..."
        returnKeyType="next"
        selectionColor={colors.primary}
        value={name}
      />
    </OnboardingStep>
  );
}

const styles = StyleSheet.create({
  inputContainer: {
    marginBottom: spacing.sm,
    width: "100%",
  },
});
