export const colors = {
  background: "#050811",
  backgroundSoft: "#0A1020",
  surface: "#0E1628",
  surfaceGlass: "rgba(14, 22, 40, 0.72)",
  surfaceCard: "rgba(6, 11, 26, 0.9)",
  surfaceDeep: "rgba(4, 8, 18, 0.72)",

  primary: "#F5B84B",
  primaryBright: "#FFE08F",
  primarySoft: "#D9962E",
  primaryDark: "#8A5A18",
  primaryGlow: "rgba(245, 184, 75, 0.45)",

  accentViolet: "#B78CFF",
  accentVioletStrong: "#B46AFF",
  accentVioletGlow: "rgba(183, 140, 255, 0.45)",
  accentPink: "#EF6FAF",
  /** Habit accents (water, meditation) — see src/data/habitVisuals.ts. */
  accentBlue: "#5AA9F5",
  accentGreen: "#3DBE8B",

  secondary: "#1B2F4A",
  secondaryDark: "#08111F",

  textPrimary: "#F6E8C8",
  textSecondary: "#B8A77F",
  textMuted: "#858574",
  textOnPrimary: "#1A0F04",
  textPlaceholder: "rgba(246, 232, 200, 0.5)",

  border: "rgba(245, 184, 75, 0.38)",
  borderFaint: "rgba(245, 184, 75, 0.28)",
  borderStrong: "rgba(245, 184, 75, 0.82)",
  borderSoft: "rgba(246, 232, 200, 0.12)",
  divider: "rgba(246, 232, 200, 0.08)",

  danger: "#B85C4A",

  /** Fog of war over an idle journey map: the veil and its drifting wisps. */
  fog: "#78829E",
  fogWisp: "#D6DBEC",

  overlayDark: "rgba(2, 5, 12, 0.65)",
  overlayLight: "rgba(255, 232, 170, 0.08)",
  scrim: "rgba(2, 5, 12, 0.72)",
  transparent: "transparent",
} as const;
