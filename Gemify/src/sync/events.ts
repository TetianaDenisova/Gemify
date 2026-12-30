/**
 * One-line notices around sync: that one brought new data in, and that a
 * screen would like one to run soon.
 *
 * Screens load through focus-refreshing hooks, which is enough while the user
 * is moving around the app — but a sync that lands on the screen already open
 * (the one on start, or on coming back to the foreground) would otherwise sit
 * there invisible until the next navigation.
 *
 * Deliberately dependency-free so any layer can import it without dragging
 * the sync engine along.
 */

type Listener = () => void;

const listeners = new Set<Listener>();
const requestListeners = new Set<Listener>();
const settledListeners = new Set<Listener>();

/** Returns the unsubscribe function. */
export function subscribeToSyncRequest(listener: Listener): () => void {
  requestListeners.add(listener);
  return () => {
    requestListeners.delete(listener);
  };
}

/**
 * Asks for a sync now instead of at the next automatic one. Screens call it
 * after saving or deleting something with photos. Does nothing signed out.
 */
export function requestSync(): void {
  for (const listener of [...requestListeners]) {
    listener();
  }
}

/** Returns the unsubscribe function. */
export function subscribeToSyncApplied(listener: Listener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function notifySyncApplied(): void {
  for (const listener of [...listeners]) {
    listener();
  }
}

/** Fires after every sync attempt, failed ones too. Returns unsubscribe. */
export function subscribeToSyncSettled(listener: Listener): () => void {
  settledListeners.add(listener);
  return () => {
    settledListeners.delete(listener);
  };
}

export function notifySyncSettled(): void {
  for (const listener of [...settledListeners]) {
    listener();
  }
}
