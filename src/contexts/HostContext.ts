import type { CustomAppContext } from "@kontent-ai/custom-app-sdk";
import { useEffect, useState } from "react";

export type Host =
  | { readonly mode: "loading" }
  | { readonly mode: "standalone" }
  | { readonly mode: "kontent"; readonly context: CustomAppContext };

const RESPONSE_TIMEOUT_MS = 5000;

/**
 * Follows the Kontent.ai page around the app, as in the custom app starter.
 * Opened outside Kontent.ai, the app still works with sample data or a typed environment ID.
 */
export const useHost = (): Host => {
  const [host, setHost] = useState<Host>({ mode: "loading" });

  useEffect(() => {
    if (window.self === window.top) {
      setHost({ mode: "standalone" });
      return;
    }

    let isActive = true;
    let unsubscribe: (() => Promise<void>) | null = null;
    // Another site's iframe never answers the SDK, so don't wait forever.
    const timeout = setTimeout(() => {
      setHost((current) => (current.mode === "loading" ? { mode: "standalone" } : current));
    }, RESPONSE_TIMEOUT_MS);

    const subscribe = async () => {
      // The SDK throws on import outside an iframe, so it is loaded only here.
      const { observeCustomAppContext } = await import("@kontent-ai/custom-app-sdk");
      const response = await observeCustomAppContext((context) => {
        if (isActive) {
          setHost({ mode: "kontent", context });
        }
      });
      if (response.isError) {
        throw new Error(`${response.code}: ${response.description}`);
      }
      if (!isActive) {
        void response.unsubscribe();
        return;
      }
      unsubscribe = response.unsubscribe;
      setHost({ mode: "kontent", context: response.context });
      // Don't call setPopupSize to widen the dialog: Kontent.ai keeps the position it calculated
      // for the default size (30% wide, bottom right), so a wider dialog runs off the screen.
    };

    subscribe().catch((error: unknown) => {
      console.error("Kontent.ai context is not available.", error);
      if (isActive) {
        setHost((current) => (current.mode === "loading" ? { mode: "standalone" } : current));
      }
    });

    return () => {
      isActive = false;
      clearTimeout(timeout);
      void unsubscribe?.();
    };
  }, []);

  return host;
};
