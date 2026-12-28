import { useEffect, useMemo, useRef, useState } from "react";
import { CleanupView } from "./components/CleanupView.tsx";
import { ImpactView } from "./components/ImpactView.tsx";
import { StartScreen } from "./components/StartScreen.tsx";
import { type Host, useHost } from "./contexts/HostContext.ts";
import { sampleSnapshot } from "./data/sample.ts";
import { loadSnapshot, saveSnapshot } from "./lib/cache.ts";
import { formatAge, getItemNameFromTitle, isOldScan, plural } from "./lib/format.ts";
import { buildIndex, countDirectUsers, type ProjectIndex } from "./lib/impact.ts";
import { isKeyProblem, type ScanProgress, scanEnvironment } from "./lib/scan.ts";
import type { Snapshot } from "./lib/types.ts";

type View = "impact" | "cleanup";

/** The item open in the editor, or the only item ticked in the content list. */
const getHostItemId = (host: Host): string | null => {
  if (host.mode !== "kontent") {
    return null;
  }
  const { context } = host;
  if (context.currentPage === "itemEditor") {
    return context.contentItemId;
  }
  if (context.currentPage === "contentInventory") {
    const { selectAll, selectedItemIds } = context.itemListingSelection;
    return !selectAll && selectedItemIds.length === 1 ? (selectedItemIds[0] ?? null) : null;
  }
  return null;
};

const findMostUsed = (index: ProjectIndex): string | null =>
  [...index.itemsByCodename.keys()].reduce<string | null>(
    (best, codename) =>
      best === null || countDirectUsers(index, codename) > countDirectUsers(index, best)
        ? codename
        : best,
    null,
  );

const App = () => {
  const host = useHost();
  const environmentId = host.mode === "kontent" ? host.context.environmentId : null;
  const hostItemId = getHostItemId(host);

  const [snapshot, setSnapshot] = useState<Snapshot | null>(null);
  const [progress, setProgress] = useState<ScanProgress | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [needsKey, setNeedsKey] = useState(false);
  const [view, setView] = useState<View>("impact");
  const [history, setHistory] = useState<ReadonlyArray<string>>([]);
  const scanRef = useRef<AbortController | null>(null);
  // Kept in memory only, so closing or reloading the app forgets it. Never save or log it.
  const apiKeyRef = useRef<{ readonly environmentId: string; readonly value: string } | null>(null);

  const index = useMemo(() => (snapshot ? buildIndex(snapshot) : null), [snapshot]);
  const hostItemName =
    host.mode === "kontent" && host.context.currentPage === "itemEditor"
      ? getItemNameFromTitle(host.context.pageTitle)
      : null;
  const hostItem = snapshot?.items.find((item) => item.id === hostItemId) ?? null;
  const selected =
    history.at(-1) ?? hostItem?.codename ?? (index && !hostItemId ? findMostUsed(index) : null);

  useEffect(() => {
    if (environmentId) {
      setSnapshot(loadSnapshot(environmentId));
    }
  }, [environmentId]);

  // biome-ignore lint/correctness/useExhaustiveDependencies: opening another item in Kontent.ai restarts the trail
  useEffect(() => setHistory([]), [hostItemId]);

  useEffect(() => () => scanRef.current?.abort(), []);

  const show = (next: Snapshot) => {
    setSnapshot(next);
    setHistory([]);
    setError(null);
    setNeedsKey(false);
  };

  const scan = async (id: string) => {
    const apiKey = apiKeyRef.current?.environmentId === id ? apiKeyRef.current.value : null;
    scanRef.current?.abort();
    const controller = new AbortController();
    scanRef.current = controller;
    setError(null);
    setNeedsKey(false);
    setProgress({ stage: "reading", done: 0, total: null });
    try {
      const result = await scanEnvironment(id, {
        apiKey,
        signal: controller.signal,
        onProgress: setProgress,
      });
      saveSnapshot(result, apiKey !== null);
      show(result);
    } catch (reason) {
      if (!controller.signal.aborted) {
        console.error(reason);
        setNeedsKey(isKeyProblem(reason));
        setError(
          reason instanceof Error && reason.name === "ScanError"
            ? reason.message
            : "The scan couldn't reach Kontent.ai. Check your connection, then scan again.",
        );
      }
    } finally {
      if (scanRef.current === controller) {
        scanRef.current = null;
        setProgress(null);
      }
    }
  };

  if (host.mode === "loading") {
    return <div className="loader" role="status" aria-label="Loading" />;
  }

  if (!snapshot || !index) {
    return (
      <StartScreen
        environmentId={environmentId}
        progress={progress}
        error={error}
        needsKey={needsKey}
        onScan={(id, apiKey) => {
          apiKeyRef.current = apiKey ? { environmentId: id, value: apiKey } : null;
          void scan(id);
        }}
        onCancel={() => scanRef.current?.abort()}
        onSample={() => show(sampleSnapshot)}
      />
    );
  }

  const scannedId = snapshot.environmentId;
  return (
    <div className={`ie-app ${host.mode === "kontent" ? "embedded" : ""}`}>
      <header className="ie-header">
        <h1>Content impact explorer</h1>
        <div className="ie-tabs" role="tablist" aria-label="View">
          {(["impact", "cleanup"] as const).map((name) => (
            <button
              key={name}
              type="button"
              role="tab"
              aria-selected={view === name}
              onClick={() => setView(name)}
            >
              {name === "impact" ? "Impact" : "Cleanup"}
            </button>
          ))}
        </div>
        <div className="ie-source">
          <span className="ie-hint">
            {scannedId
              ? `${plural(snapshot.items.length, "published item")} · Scanned ${new Date(snapshot.scannedAt).toLocaleString("en-US", { dateStyle: "medium", timeStyle: "short" })}`
              : `Sample data · ${plural(snapshot.items.length, "fictional item")}`}
          </span>
          {scannedId !== null && (
            <button
              type="button"
              className="button secondary no-caps"
              disabled={progress !== null}
              onClick={() => void scan(scannedId)}
            >
              {progress ? "Scanning…" : "Scan again"}
            </button>
          )}
          <button
            type="button"
            className="button secondary no-caps"
            onClick={() => {
              scanRef.current?.abort();
              setSnapshot(null);
              setError(null);
              setNeedsKey(false);
            }}
          >
            Change source
          </button>
        </div>
      </header>
      {error !== null && (
        <p className="section info red ie-notice" role="alert">
          {error} You're still seeing the previous scan.{" "}
          {needsKey ? (
            <button type="button" className="ie-text-button" onClick={() => setSnapshot(null)}>
              Enter an API key
            </button>
          ) : null}
        </p>
      )}
      {error === null && scannedId !== null && isOldScan(snapshot.scannedAt) && (
        <div className="section info blue ie-notice ie-old-scan">
          <span>
            This scan was made {formatAge(snapshot.scannedAt)}, so recent changes may be missing.
          </span>
          <button
            type="button"
            className="ie-text-button"
            disabled={progress !== null}
            onClick={() => void scan(scannedId)}
          >
            {progress ? "Scanning…" : "Scan now"}
          </button>
        </div>
      )}
      {/* Only while the app is on the open item: it says nothing about items chosen in the app. */}
      {view === "impact" &&
        history.length === 0 &&
        hostItemId &&
        !hostItem &&
        snapshot.source === "live" && (
          <p className="section info blue ie-notice">
            {hostItemName ? `"${hostItemName}"` : "The item you have open"} isn't in this scan,
            probably because it isn't published. If you published it after the scan, scan again. You
            can also choose another item below.
          </p>
        )}
      {view === "impact" ? (
        <>
          {history.length > 0 && (
            <button
              type="button"
              className="ie-back"
              onClick={() => setHistory(history.slice(0, -1))}
            >
              ← Back to the previous item
            </button>
          )}
          <ImpactView
            snapshot={snapshot}
            index={index}
            selected={selected}
            onSelect={(codename) => {
              if (codename !== selected) {
                setHistory([...history, codename]);
              }
            }}
          />
        </>
      ) : (
        <CleanupView snapshot={snapshot} index={index} />
      )}
    </div>
  );
};

export default App;
