import { useEffect, useRef, useState } from "react";
import { describeFields, formatDate, humanize } from "../lib/format.ts";
import { type Impact, type ImpactNode, latestChange } from "../lib/impact.ts";

const CARD_WIDTH = 222;
const CARD_HEIGHT = 80;
const ROW_GAP = 10;
const COLUMN_GAP = 62;
const HEADER_HEIGHT = 44;
const MAX_PER_COLUMN = 10;

type Placed = { readonly node: ImpactNode; readonly x: number; readonly y: number };

type Props = {
  readonly impact: Impact;
  readonly collection: string | null;
  readonly onSelect: (codename: string) => void;
};

const columnTitle = (depth: number): string =>
  depth === 0 ? "If this changes" : depth === 1 ? "Uses it directly" : `${depth} levels away`;

/** The hovered item plus everything on its way back to the chosen item. */
const getPath = (impact: Impact, codename: string | null): ReadonlySet<string> => {
  const nodes = new Map(impact.nodes.map((node) => [node.item.codename, node]));
  const path = new Set<string>();
  const queue = codename && nodes.has(codename) ? [codename] : [];
  for (let next = queue.pop(); next !== undefined; next = queue.pop()) {
    if (!path.has(next)) {
      path.add(next);
      queue.push(...(nodes.get(next)?.via.map((reference) => reference.to) ?? []));
    }
  }
  return path;
};

export const ImpactMap = ({ impact, collection, onSelect }: Props) => {
  const [expanded, setExpanded] = useState<ReadonlySet<number>>(new Set());
  const [hovered, setHovered] = useState<string | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const rootCodename = impact.root.codename;

  const columns: ImpactNode[][] = [];
  for (const node of impact.nodes) {
    const column = columns[node.depth];
    if (column) {
      column.push(node);
    } else {
      columns[node.depth] = [node];
    }
  }
  const shown = columns.map((column, depth) =>
    expanded.has(depth) || column.length <= MAX_PER_COLUMN + 1
      ? column
      : // Items matching the collection filter come first, so shortening never hides them early.
        [...column]
          .sort(
            (a, b) =>
              Number(b.item.collection === collection) - Number(a.item.collection === collection),
          )
          .slice(0, MAX_PER_COLUMN),
  );
  const rowCounts = shown.map(
    (column, depth) => column.length + (column.length < (columns[depth]?.length ?? 0) ? 1 : 0),
  );
  const step = CARD_HEIGHT + ROW_GAP;
  const bodyHeight = Math.max(...rowCounts) * step;
  const columnTop = (depth: number) =>
    HEADER_HEIGHT + (bodyHeight - (rowCounts[depth] ?? 0) * step) / 2;
  const columnLeft = (depth: number) => depth * (CARD_WIDTH + COLUMN_GAP);

  const placed = new Map<string, Placed>(
    shown.flatMap((column, depth) =>
      column.map((node, row): [string, Placed] => [
        node.item.codename,
        { node, x: columnLeft(depth), y: columnTop(depth) + row * step },
      ]),
    ),
  );
  const path = getPath(impact, hovered);
  const width = columnLeft(columns.length) - COLUMN_GAP;
  const height = HEADER_HEIGHT + bodyHeight;
  const rootY = columnTop(0);

  const edges = [...placed.values()].flatMap(({ node, x, y }) =>
    [...new Set(node.via.map((reference) => reference.to))].flatMap((target) => {
      const to = placed.get(target);
      if (!to) {
        return [];
      }
      const startX = to.x + CARD_WIDTH;
      const startY = to.y + CARD_HEIGHT / 2;
      const endY = y + CARD_HEIGHT / 2;
      const middle = (startX + x) / 2;
      const isActive = path.has(node.item.codename) && path.has(target);
      return [
        {
          key: `${node.item.codename}>${target}`,
          d: `M${startX},${startY} C${middle},${startY} ${middle},${endY} ${x},${endY}`,
          state: isActive ? "active" : path.size > 0 ? "faded" : "normal",
        },
      ];
    }),
  );
  edges.sort((a, b) => Number(a.state === "active") - Number(b.state === "active"));

  // biome-ignore lint/correctness/useExhaustiveDependencies: recentre only when another item is chosen
  useEffect(() => {
    const area = scrollRef.current;
    area?.scrollTo({ left: 0, top: rootY + CARD_HEIGHT / 2 - area.clientHeight / 2 });
  }, [rootCodename]);

  return (
    <div className="ie-map" ref={scrollRef}>
      <div className="ie-map-canvas" style={{ width, height }}>
        <svg width={width} height={height} aria-hidden="true">
          {edges.map((edge) => (
            <path key={edge.key} d={edge.d} className={`ie-edge ${edge.state}`} />
          ))}
        </svg>
        <div className="ie-column-titles" style={{ height: HEADER_HEIGHT }}>
          {columns.map((column, depth) => (
            <h3
              // biome-ignore lint/suspicious/noArrayIndexKey: the index is the distance from the chosen item
              key={depth}
              className="ie-column-title"
              style={{ left: columnLeft(depth), width: CARD_WIDTH }}
            >
              {columnTitle(depth)}
              {depth > 0 && <span className="ie-count">{column.length}</span>}
            </h3>
          ))}
        </div>
        {[...placed.values()].map(({ node, x, y }) => {
          const { item, depth } = node;
          const isDimmed =
            path.size > 0
              ? !path.has(item.codename)
              : depth > 0 && collection !== null && item.collection !== collection;
          return (
            <button
              type="button"
              key={item.codename}
              className={`ie-card${depth === 0 ? " root" : ""}${isDimmed ? " dimmed" : ""}`}
              style={{ left: x, top: y, width: CARD_WIDTH, height: CARD_HEIGHT }}
              title={depth === 0 ? item.name : `${item.name}\nSee what uses this item`}
              onClick={() => onSelect(item.codename)}
              onMouseEnter={() => setHovered(depth === 0 ? null : item.codename)}
              onMouseLeave={() => setHovered(null)}
              onFocus={() => setHovered(depth === 0 ? null : item.codename)}
              onBlur={() => setHovered(null)}
            >
              <span className="ie-card-name">{item.name}</span>
              <span className="ie-card-meta">
                {humanize(item.type)} · {humanize(item.collection)}
              </span>
              <span className="ie-card-meta">
                {depth === 0
                  ? `Changed ${formatDate(latestChange(item))}`
                  : node.via.some((reference) => reference.field !== null)
                    ? `In: ${describeFields(node)}`
                    : describeFields(node)}
              </span>
            </button>
          );
        })}
        {shown.map((column, depth) => {
          const hidden = (columns[depth]?.length ?? 0) - column.length;
          return hidden > 0 ? (
            <button
              type="button"
              // biome-ignore lint/suspicious/noArrayIndexKey: the index is the distance from the chosen item
              key={depth}
              className="button secondary no-caps ie-more"
              style={{
                left: columnLeft(depth),
                top: columnTop(depth) + column.length * step,
                width: CARD_WIDTH,
              }}
              onClick={() => setExpanded(new Set([...expanded, depth]))}
            >
              Show {hidden} more
            </button>
          ) : null;
        })}
      </div>
    </div>
  );
};
