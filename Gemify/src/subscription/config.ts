import { Platform } from "react-native";

/** Free Premium with a switch to preview Basic, on any platform. */
export const PREMIUM_TEST_MODE =
  process.env.EXPO_PUBLIC_PREMIUM_TEST_MODE === "true";

/**
 * Premium is sold only through Apple. Where it cannot be bought (Android and
 * web) everyone has it for free, instead of limits with no way past them.
 */
export const PREMIUM_FOR_ALL = Platform.OS !== "ios" && !PREMIUM_TEST_MODE;

export const PREMIUM_PRODUCT_ID =
  process.env.EXPO_PUBLIC_APPLE_PREMIUM_PRODUCT_ID || "com.gemifyjourney.app.premium.monthly";

export const PREMIUM_MONTHLY_PRICE = "$8.99";

export const PRIVACY_URL = process.env.EXPO_PUBLIC_PRIVACY_URL || "";
export const TERMS_URL = process.env.EXPO_PUBLIC_TERMS_URL || "";
