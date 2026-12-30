import { getSubscriptionState, initializeSubscription } from "./store";

export class PremiumRequiredError extends Error {
  constructor(message = "Upgrade to Premium to use this feature.") {
    super(message);
    this.name = "PremiumRequiredError";
  }
}

/** The App Store never said which plan this is — not the same as Basic. */
export class SubscriptionUnavailableError extends Error {
  constructor() {
    super("Could not reach the App Store to check your plan. Please try again.");
    this.name = "SubscriptionUnavailableError";
  }
}

const PLAN_CHECK_TIMEOUT_MS = 8000;

/**
 * Waits until the plan is known. StoreKit can leave a request unanswered, so
 * the wait is bounded: a save must end in a result or a message.
 */
export async function waitForPlan(): Promise<void> {
  if (getSubscriptionState().ready) return;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<void>((resolve) => {
    timer = setTimeout(resolve, PLAN_CHECK_TIMEOUT_MS);
  });
  await Promise.race([initializeSubscription(), timeout]);
  clearTimeout(timer);
  if (!getSubscriptionState().ready) throw new SubscriptionUnavailableError();
}

export async function requirePremium(message?: string): Promise<void> {
  await initializeSubscription();
  if (!getSubscriptionState().premium) throw new PremiumRequiredError(message);
}

export async function requireCreationAllowance(kind: "dream" | "habit", activeCount: number) {
  // The first one is free on every plan, so it never waits for the App Store.
  if (activeCount < 1) return;
  await waitForPlan();
  if (!getSubscriptionState().premium) {
    throw new PremiumRequiredError(`Basic includes 1 active ${kind}. Upgrade to Premium for unlimited ${kind}s.`);
  }
}
