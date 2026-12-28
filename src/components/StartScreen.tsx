import { useEffect, useState } from "react";
import { isPossibleApiKey, type ScanProgress } from "../lib/scan.ts";

const environmentIdPattern = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

type Props = {
  /** Set when the app runs inside Kontent.ai, which provides the ID. */
  readonly environmentId: string | null;
  readonly progress: ScanProgress | null;
  readonly error: string | null;
  /** Set after the environment refused a scan because the key is missing or wrong. */
  readonly needsKey: boolean;
  readonly onScan: (environmentId: string, apiKey: string | null) => void;
  readonly onCancel: () => void;
  readonly onSample: () => void;
};

const describeProgress = ({ stage, done, total }: ScanProgress): string =>
  stage === "reading"
    ? `Reading published content: ${done} items so far`
    : `Checking what uses each item: ${done} of ${total}`;

export const StartScreen = (props: Props) => {
  const { environmentId, progress, error, needsKey, onScan, onCancel, onSample } = props;
  const [typedId, setTypedId] = useState("");
  const [showInvalid, setShowInvalid] = useState(false);
  const [usesKey, setUsesKey] = useState(needsKey);
  const [typedKey, setTypedKey] = useState("");
  const [showInvalidKey, setShowInvalidKey] = useState(false);

  useEffect(() => {
    if (needsKey) {
      setUsesKey(true);
    }
  }, [needsKey]);

  const submit = () => {
    const id = environmentId ?? typedId.trim();
    const isValid = environmentIdPattern.test(id);
    const apiKey = usesKey ? typedKey.trim() : null;
    const isKeyValid = apiKey === null || isPossibleApiKey(apiKey);
    setShowInvalid(!isValid);
    setShowInvalidKey(!isKeyValid);
    if (isValid && isKeyValid) {
      onScan(id, apiKey);
    }
  };

  return (
    <main className="ie-start">
      <h1>Content impact explorer</h1>
      <p>See what depends on a piece of content before you change it, and what nothing uses.</p>
      {progress ? (
        <div className="section ie-start-box">
          <p role="status">{describeProgress(progress)}</p>
          <progress value={progress.total ? progress.done : undefined} max={progress.total ?? 1} />
          <button type="button" className="button secondary no-caps" onClick={onCancel}>
            Cancel
          </button>
        </div>
      ) : (
        <form
          className="section ie-start-box"
          onSubmit={(event) => {
            event.preventDefault();
            submit();
          }}
        >
          {!environmentId && (
            <div>
              <label className="input-label" htmlFor="environment-id">
                Environment ID
              </label>
              <input
                id="environment-id"
                className="input"
                type="text"
                value={typedId}
                aria-invalid={showInvalid}
                aria-describedby="environment-id-caption"
                onChange={(event) => {
                  setTypedId(event.target.value);
                  setShowInvalid(false);
                }}
              />
              <span
                id="environment-id-caption"
                className={showInvalid ? "input-caption invalid" : "input-caption"}
              >
                {showInvalid
                  ? "Enter the full ID, for example 00000000-0000-0000-0000-000000000000."
                  : "Find it in Environment settings > General."}
              </span>
            </div>
          )}
          <label className="ie-check">
            <input
              type="checkbox"
              checked={usesKey}
              onChange={(event) => {
                setUsesKey(event.target.checked);
                setTypedKey("");
                setShowInvalidKey(false);
              }}
            />
            This environment uses secure access
          </label>
          {usesKey ? (
            <div>
              <label className="input-label" htmlFor="api-key">
                Delivery API key
              </label>
              <input
                id="api-key"
                className="input"
                type="password"
                autoComplete="off"
                spellCheck={false}
                value={typedKey}
                aria-invalid={showInvalidKey}
                aria-describedby="api-key-caption"
                onChange={(event) => {
                  setTypedKey(event.target.value);
                  setShowInvalidKey(false);
                }}
              />
              <span
                id="api-key-caption"
                className={showInvalidKey ? "input-caption invalid" : "input-caption"}
              >
                {showInvalidKey
                  ? "Paste the whole key, without spaces or line breaks."
                  : "Use a key with only the secure access permission. The app sends it only to Kontent.ai and forgets it when you close or reload the app."}
              </span>
            </div>
          ) : null}
          {error !== null && (
            <p className="input-caption invalid" role="alert">
              {error}
            </p>
          )}
          <div className="ie-start-actions">
            <button type="submit" className="button no-caps">
              Scan published content
            </button>
            <button type="button" className="button secondary no-caps" onClick={onSample}>
              Use sample data
            </button>
          </div>
          <p className="ie-hint">
            The scan only reads published content. It never changes anything.
          </p>
        </form>
      )}
    </main>
  );
};
