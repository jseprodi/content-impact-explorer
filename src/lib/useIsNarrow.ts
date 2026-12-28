import { useSyncExternalStore } from "react";

/** Keep in step with the max-width media query in index.css. */
const query = window.matchMedia("(max-width: 760px)");

const subscribe = (onChange: () => void) => {
  query.addEventListener("change", onChange);
  return () => query.removeEventListener("change", onChange);
};

export const useIsNarrow = (): boolean => useSyncExternalStore(subscribe, () => query.matches);
