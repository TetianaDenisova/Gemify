import { StyleSheet } from "react-native";

import { AppInput } from "@/shared/components";
import { colors } from "@/theme/colors";

import { DreamNameLabel } from "./DreamNameLabel";
import { OnboardingStep } from "./OnboardingStep";

const DESCRIPTION_MAX_LENGTH = 300;

export function DescribeStep({
  description,
  name,
  onChangeDescription,
  onContinue,
}: {
  description: string;
  name: string;
  onChangeDescription: (description: string) => void;
  onContinue: () => void;
}) {
  return (
    <OnboardingStep
      aboveTitle={<DreamNameLabel name={name} />}
      hint={"Be vivid. Be honest. Be you.\nThere's no right or wrong here."}
      onContinue={onContinue}
      title={"Describe\nyour dream"}
    >
      {(compactLayout) => (
        <AppInput
          accessibilityLabel="Describe your future reality"
          containerStyle={styles.inputContainer}
          inputStyle={{ minHeight: compactLayout ? 98 : 128 }}
          maxLength={DESCRIPTION_MAX_LENGTH}
          multiline
          onChangeText={onChangeDescription}
          placeholder="Write your future..."
          selectionColor={colors.primary}
          showCounter
          value={description}
        />
      )}
    </OnboardingStep>
  );
}

const styles = StyleSheet.create({
  inputContainer: {
    width: "100%",
  },
});
