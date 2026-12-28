import type { Snapshot } from "./types.ts";

const keyFor = (environmentId: string) => `impact-explorer:v1:${environmentId}`;

export const loadSnapshot = (environmentId: string): Snapshot | null => {
  try {
    const key = keyFor(environmentId);
    const stored = sessionStorage.getItem(key) ?? localStorage.getItem(key);
    return stored ? (JSON.parse(stored) as Snapshot) : null;
  } catch {
    return null;
  }
};

/**
 * Saving is a convenience: blocked storage or a project over the quota must not break the app.
 * Scans that needed an API key cover restricted content, so they last only until the tab closes.
 */
export const saveSnapshot = (snapshot: Snapshot, isRestricted: boolean) => {
  if (!snapshot.environmentId) {
    return;
  }
  const key = keyFor(snapshot.environmentId);
  try {
    // An older copy must not outlive this scan in the other storage.
    sessionStorage.removeItem(key);
    localStorage.removeItem(key);
    (isRestricted ? sessionStorage : localStorage).setItem(key, JSON.stringify(snapshot));
  } catch {
    console.warn("The scan is too large to save in this browser, or storage is blocked.");
  }
};
