import type { Snapshot } from "./types.ts";

const keyFor = (environmentId: string) => `impact-explorer:v1:${environmentId}`;

export const loadSnapshot = (environmentId: string): Snapshot | null => {
  try {
    const stored = localStorage.getItem(keyFor(environmentId));
    return stored ? (JSON.parse(stored) as Snapshot) : null;
  } catch {
    return null;
  }
};

/** Saving is a convenience: blocked storage or a project over the quota must not break the app. */
export const saveSnapshot = (snapshot: Snapshot) => {
  try {
    if (snapshot.environmentId) {
      localStorage.setItem(keyFor(snapshot.environmentId), JSON.stringify(snapshot));
    }
  } catch {
    console.warn("The scan is too large to save in this browser, or storage is blocked.");
  }
};
