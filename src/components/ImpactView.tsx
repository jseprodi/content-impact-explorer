import { useMemo, useState } from "react";
import { downloadCsv, formatDate, humanize, impactRows, plural } from "../lib/format.ts";
import { getImpact, latestChange, type ProjectIndex } from "../lib/impact.ts";
import { getEditUrl } from "../lib/links.ts";
import type { Snapshot } from "../lib/types.ts";
import { Dropdown } from "./Dropdown.tsx";
import { ImpactMap } from "./ImpactMap.tsx";
import { ItemPicker } from "./ItemPicker.tsx";

type Props = {
  readonly snapshot: Snapshot;
  readonly index: ProjectIndex;
  readonly selected: string | null;
  readonly onSelect: (codename: string) => void;
};

export const ImpactView = ({ snapshot, index, selected, onSelect }: Props) => {
  const [language, setLanguage] = useState("");
  const [collection, setCollection] = useState("");

  const impact = useMemo(
    () => (selected ? getImpact(index, selected, language || null) : null),
    [index, selected, language],
  );
  // A collection from the previous item may not exist in this chain.
  const activeCollection = impact?.collections.includes(collection) ? collection : "";
  const exported = (impact?.nodes.slice(1) ?? []).filter(
    (node) => !activeCollection || node.item.collection === activeCollection,
  );
  const editUrl = impact && getEditUrl(snapshot, impact.root, language || null);

  return (
    <div className="ie-impact">
      <ItemPicker index={index} selected={selected} onSelect={onSelect} />
      {impact ? (
        <section className="ie-main" aria-label="Impact">
          <div className="ie-summary">
            <div>
              <h2>{impact.root.name}</h2>
              <p className="ie-hint">
                {humanize(impact.root.type)} · {humanize(impact.root.collection)} · Changed{" "}
                {formatDate(latestChange(impact.root))}
                {editUrl !== null && (
                  <>
                    <span aria-hidden="true"> · </span>
                    <a href={editUrl} target="_blank" rel="noreferrer">
                      Open in Kontent.ai
                    </a>
                  </>
                )}
              </p>
            </div>
            <p className="ie-reach" aria-live="polite">
              {impact.totalCount === 0 ? (
                language ? (
                  `No published item uses this in ${language}.`
                ) : (
                  "No published item uses this."
                )
              ) : (
                <>
                  Used directly by <strong>{plural(impact.directCount, "item")}</strong>, reaching{" "}
                  <strong>{impact.totalCount}</strong> in total across{" "}
                  <strong>{plural(impact.collections.length, "collection")}</strong>
                </>
              )}
            </p>
          </div>
          <div className="ie-toolbar">
            {snapshot.languages.length > 1 && (
              <Dropdown
                label="Language"
                value={language}
                onChange={setLanguage}
                options={[
                  { value: "", label: "All languages" },
                  ...snapshot.languages.map((value) => ({ value, label: value })),
                ]}
              />
            )}
            {impact.collections.length > 1 && (
              <Dropdown
                label="Collection"
                value={activeCollection}
                onChange={setCollection}
                options={[
                  { value: "", label: "All collections" },
                  ...impact.collections.map((value) => ({ value, label: humanize(value) })),
                ]}
              />
            )}
            {impact.totalCount > 0 && (
              <button
                type="button"
                className="button secondary no-caps"
                onClick={() =>
                  downloadCsv(`impact-${impact.root.codename}.csv`, impactRows(exported))
                }
              >
                Export {plural(exported.length, "item")}
              </button>
            )}
          </div>
          <ImpactMap
            key={impact.root.codename}
            snapshot={snapshot}
            impact={impact}
            language={language || null}
            collection={activeCollection || null}
            onSelect={onSelect}
          />
        </section>
      ) : (
        <section className="ie-main ie-empty">
          <h2>Choose an item</h2>
          <p>Pick any item from the list to see everything that depends on it.</p>
        </section>
      )}
    </div>
  );
};
