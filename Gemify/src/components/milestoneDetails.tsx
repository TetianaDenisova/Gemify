import Svg, { Circle, Line, Path, Rect } from "react-native-svg";

import { colors } from "@/theme/colors";

export type MilestoneDetailIconName = "artifact" | "state" | "mentor" | "reward";

export type MilestoneDetailKey = "artifact" | "state" | "mentor" | "reward";

export type MilestoneDetailField = {
  description: string;
  icon: MilestoneDetailIconName;
  key: MilestoneDetailKey;
  label: string;
  placeholder: string;
  required?: boolean;
  /** One-word name for compact prompts (e.g. the "complete this step" chips). */
  shortLabel: string;
};

/** The four optional facets of a milestone, in the order the editor lists them. */
export const MILESTONE_DETAIL_FIELDS: readonly MilestoneDetailField[] = [
  {
    description: "",
    icon: "state",
    key: "state",
    label: "HOW I WANT TO FEEL ALONG THE WAY",
    placeholder: "How do you want to feel at this stage?",
    shortLabel: "Feeling",
  },
  {
    description:
      "",
    icon: "artifact",
    key: "artifact",
    label: "PROOF I’VE ACHIEVED IT",
    placeholder: "What will show that your goal has been achieved?",
    shortLabel: "Proof",
  },
  {
    description: "",
    icon: "mentor",
    key: "mentor",
    label: "WHO WILL HELP ME",
    placeholder: "Who can guide and support you?",
    shortLabel: "Helper",
  },
  {
    description: "",
    icon: "reward",
    key: "reward",
    label: "MY REWARD FOR ACHIEVING IT",
    placeholder: "How will you reward your progress?",
    shortLabel: "Reward",
  },
];

export function MilestoneDetailIcon({
  name,
  size = 30,
}: {
  name: MilestoneDetailIconName;
  size?: number;
}) {
  const stroke = colors.primary;

  if (name === "artifact") {
    return (
      <Svg height={size} viewBox="0 0 48 48" width={size}>
        <Path
          d="M24 4 L29.2 18.8 L44 24 L29.2 29.2 L24 44 L18.8 29.2 L4 24 L18.8 18.8 Z"
          fill={stroke}
          opacity={0.96}
        />
      </Svg>
    );
  }

  if (name === "state") {
    return (
      <Svg height={size} viewBox="0 0 48 48" width={size}>
        <Path
          d="M24 7 C31 13 34 20 31 29 C28 36 20 36 17 29 C14 20 17 13 24 7 Z"
          fill="none"
          stroke={stroke}
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeWidth={2.8}
        />
        <Path
          d="M15 18 C8 20 6 27 9 33 C13 40 22 39 24 32"
          fill="none"
          stroke={stroke}
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeWidth={2.8}
        />
        <Path
          d="M33 18 C40 20 42 27 39 33 C35 40 26 39 24 32"
          fill="none"
          stroke={stroke}
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeWidth={2.8}
        />
        <Line
          stroke={stroke}
          strokeLinecap="round"
          strokeWidth={2.8}
          x1={24}
          x2={24}
          y1={32}
          y2={41}
        />
      </Svg>
    );
  }

  if (name === "mentor") {
    return (
      <Svg height={size} viewBox="0 0 48 48" width={size}>
        <Circle
          cx={24}
          cy={15}
          fill="none"
          r={6.5}
          stroke={stroke}
          strokeWidth={3}
        />
        <Path
          d="M11 41 C11 31.5 16.5 25.5 24 25.5 C31.5 25.5 37 31.5 37 41 Z"
          fill="none"
          stroke={stroke}
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeWidth={3}
        />
      </Svg>
    );
  }

  return (
    <Svg height={size} viewBox="0 0 48 48" width={size}>
      <Rect
        fill="none"
        height={27}
        rx={3}
        stroke={stroke}
        strokeWidth={3}
        width={30}
        x={9}
        y={17}
      />
      <Path
        d="M7 17 H41 V24 H7 Z"
        fill="none"
        stroke={stroke}
        strokeLinejoin="round"
        strokeWidth={3}
      />
      <Path
        d="M24 17 V44"
        fill="none"
        stroke={stroke}
        strokeLinecap="round"
        strokeWidth={3}
      />
      <Path
        d="M24 17 C17 10 14 7 11 10 C8.5 12.5 11 17 18 17"
        fill="none"
        stroke={stroke}
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth={3}
      />
      <Path
        d="M24 17 C31 10 34 7 37 10 C39.5 12.5 37 17 30 17"
        fill="none"
        stroke={stroke}
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth={3}
      />
    </Svg>
  );
}
