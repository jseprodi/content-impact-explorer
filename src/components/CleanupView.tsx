import { useMemo, useState } from "react";
import {
  describeUses,
  downloadCsv,
  findRepeatedNames,
  formatAge,
  formatDate,
  humanize,
  plural,
  unusedRows,
} from "../lib/format.ts";
import { getUnusedItems, getUsedNames, latestChange, type ProjectIndex } from "../lib/impact.ts";
import { getEditUrl } from "../lib/links.ts";
import type { Item, Snapshot } from "../lib/types.ts";
import { Dropdown } from "./Dropdown.tsx";

const ageOptions = [
  { value: "0", label: "Any time" },
  { value: "6", label: "Over 6 months ago" },
  { value: "12", label: "Over 1 year ago" },
  { value: "24", label: "Over 2 years ago" },
] as const;

type Props = { readonly snapshot: Snapshot; readonly index: ProjectIndex };

export const CleanupView = ({ snapshot, index }: Props) => {
  const [includePages, setIncludePages] = useState(false);
  const [minimumAge, setMinimumAge] = useState("0");

  const unused = useMemo(() => getUnusedItems(index), [index]);
  const usedNames = useMemo(() => getUsedNames(index), [index]);
  const repeatedNames = useMemo(() => findRepeatedNames(index.itemsByCodename.values()), [index]);
  const pageCount = unused.filter((item) => item.hasUrl).length;
  const newestAllowed = new Date();
  newestAllowed.setMonth(newestAllowed.getMonth() - Number(minimumAge));
  const shown = unused.filter(
    (item) =>
      (includePages || !item.hasUrl) &&
      new Date(latestChange(item)).getTime() <= newestAllowed.getTime(),
  );
  const groups = new Map<string, Item[]>();
  for (const item of shown) {
    const group = groups.get(item.type);
    if (group) {
      group.push(item);
    } else {
      groups.set(item.type, [item]);
    }
  }

  return (
    <section className="ie-cleanup">
      <div className="ie-summary">
        <div>
          <h2>{plural(shown.length, "item")} to review</h2>
          <p className="ie-hint">
            No published item uses these, longest untouched first. Some of them use other items,
            which is noted under their name. Check each one before you retire it: a draft may use
            it, or a website or app may request it directly.
          </p>
        </div>
      </div>
      <div className="ie-toolbar">
        <Dropdown
          label="Last changed"
          value={minimumAge}
          onChange={setMinimumAge}
          options={ageOptions}
        />
        {pageCount > 0 && (
          <label className="ie-check">
            <input
              type="checkbox"
              checked={includePages}
              onChange={(event) => setIncludePages(event.target.checked)}
            />
            Include {plural(pageCount, "item")} with {pageCount === 1 ? "its" : "their"} own URL
          </label>
        )}
        {shown.length > 0 && (
          <button
            type="button"
            className="button secondary no-caps"
            onClick={() => downloadCsv("cleanup-review.csv", unusedRows(shown))}
          >
            Export {plural(shown.length, "item")}
          </button>
        )}
      </div>
      {shown.length === 0 && <p className="ie-empty">Nothing to review with these filters.</p>}
      {shown.length > 0 && (
        <div className="ie-table-wrap">
          <table className="ie-table">
            <thead>
              <tr>
                <th scope="col">Item</th>
                <th scope="col">Collection</th>
                <th scope="col">Languages</th>
                <th scope="col">Last changed</th>
              </tr>
            </thead>
            {[...groups].map(([type, items]) => (
              <tbody key={type}>
                <tr className="ie-group">
                  <th scope="rowgroup" colSpan={4}>
                    {humanize(type)} <span className="ie-count">{items.length}</span>
                  </th>
                </tr>
                {items.map((item) => {
                  const uses = usedNames.get(item.codename);
                  const editUrl = getEditUrl(snapshot, item, null);
                  return (
                    <tr key={item.codename}>
                      <td>
                        {editUrl ? (
                          <a href={editUrl} target="_blank" rel="noreferrer">
                            {item.name}
                          </a>
                        ) : (
                          item.name
                        )}
                        {repeatedNames.has(item.name) ? (
                          <span className="ie-hint ie-codename">{item.codename}</span>
                        ) : null}
                        {item.hasUrl ? <span className="ie-badge">Has its own URL</span> : null}
                        {uses ? (
                          <span className="ie-hint ie-uses">{describeUses(uses)}</span>
                        ) : null}
                      </td>
                      <td>{humanize(item.collection)}</td>
                      <td>{item.variants.map((variant) => variant.language).join(", ")}</td>
                      <td title={formatDate(latestChange(item))}>
                        {formatAge(latestChange(item))}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            ))}
          </table>
        </div>
      )}
    </section>
  );
};
