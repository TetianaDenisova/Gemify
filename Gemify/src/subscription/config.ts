/**
 * Everyone gets Premium for free while paid plans are switched off: no limits,
 * no Apple billing. Flip to `false` to bring subscriptions back.
 */
export const PREMIUM_FOR_ALL = true;

export const PREMIUM_TEST_MODE =
  !PREMIUM_FOR_ALL && process.env.EXPO_PUBLIC_PREMIUM_TEST_MODE === "true";

export const PREMIUM_PRODUCT_ID =
  process.env.EXPO_PUBLIC_APPLE_PREMIUM_PRODUCT_ID || "com.gemify.app.premium.monthly";

export const PREMIUM_MONTHLY_PRICE = "$8.99";

export const PRIVACY_URL = process.env.EXPO_PUBLIC_PRIVACY_URL || "";
export const TERMS_URL = process.env.EXPO_PUBLIC_TERMS_URL || "";
