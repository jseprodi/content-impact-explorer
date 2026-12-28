import { useState } from "react";
import { describeFields, humanize, plural } from "../lib/format.ts";
import { buildTree, type Impact, type ImpactBranch } from "../lib/impact.ts";
import { getEditUrl } from "../lib/links.ts";
import type { Snapshot } from "../lib/types.ts";

const MAX_PER_GROUP = 10;

type Props = {
  readonly snapshot: Snapshot;
  readonly impact: Impact;
  readonly language: string | null;
  readonly collection: string | null;
  readonly onSelect: (codename: string) => void;
};

/** The impact map as an indented list, for windows too narrow to show the map's columns. */
export const ImpactList = ({ snapshot, impact, language, collection, onSelect }: Props) => {
  const [expanded, setExpanded] = useState<ReadonlySet<string>>(new Set());

  const renderGroup = (parent: string, branches: ReadonlyArray<ImpactBranch>) => {
    const shown =
      expanded.has(parent) || branches.length <= MAX_PER_GROUP + 1
        ? branches
        : branches.slice(0, MAX_PER_GROUP);
    return (
      <ul>
        {shown.map(({ node, isMatch, otherRoutes, children }) => {
          const { item } = node;
          const via = node.via.filter((reference) => reference.to === parent);
          const editUrl = getEditUrl(snapshot, item, language ?? via[0]?.language ?? null);
          const fields = describeFields({ ...node, via });
          const usage = [
            via.some((reference) => reference.field !== null) ? `In: ${fields}` : fields,
            ...(otherRoutes > 0 ? [`Also through ${plural(otherRoutes, "other item")}`] : []),
          ].join(" · ");
          return (
            <li key={item.codename}>
              <div className={isMatch ? "ie-list-row" : "ie-list-row dimmed"}>
                <button
                  type="button"
                  className="ie-list-main"
                  title="See what uses this item"
                  onClick={() => onSelect(item.codename)}
                >
                  <span className="ie-list-name">{item.name}</span>
                  <span className="ie-hint">
                    {humanize(item.type)} · {humanize(item.collection)}
                  </span>
                  <span className="ie-hint">{usage}</span>
                </button>
                {editUrl !== null && (
                  <a
                    className="ie-list-link"
                    href={editUrl}
                    target="_blank"
                    rel="noreferrer"
                    aria-label={`Open ${item.name} in Kontent.ai`}
                  >
                    Open
                  </a>
                )}
              </div>
              {children.length > 0 && renderGroup(item.codename, children)}
            </li>
          );
        })}
        {shown.length < branches.length && (
          <li>
            <button
              type="button"
              className="button secondary no-caps"
              onClick={() => setExpanded(new Set([...expanded, parent]))}
            >
              Show {branches.length - shown.length} more
            </button>
          </li>
        )}
      </ul>
    );
  };

  return (
    <div className="ie-list">
      <h3>Where it's used</h3>
      <p className="ie-hint">Indented items use the item above them.</p>
      {renderGroup(impact.root.codename, buildTree(impact, collection))}
    </div>
  );
};
