import { useState } from "react";
import type { ScanProgress } from "../lib/scan.ts";

const environmentIdPattern = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

type Props = {
  /** Set when the app runs inside Kontent.ai, which provides the ID. */
  readonly environmentId: string | null;
  readonly progress: ScanProgress | null;
  readonly error: string | null;
  readonly onScan: (environmentId: string) => void;
  readonly onCancel: () => void;
  readonly onSample: () => void;
};

const describeProgress = ({ stage, done, total }: ScanProgress): string =>
  stage === "reading"
    ? `Reading published content: ${done} items so far`
    : `Checking what uses each item: ${done} of ${total}`;

export const StartScreen = (props: Props) => {
  const { environmentId, progress, error, onScan, onCancel, onSample } = props;
  const [typedId, setTypedId] = useState("");
  const [showInvalid, setShowInvalid] = useState(false);

  const submit = () => {
    const id = environmentId ?? typedId.trim();
    const isValid = environmentIdPattern.test(id);
    setShowInvalid(!isValid);
    if (isValid) {
      onScan(id);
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
