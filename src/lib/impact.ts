import type { Item, Reference, Snapshot } from "./types.ts";

export type ImpactNode = {
  readonly item: Item;
  /** 0 is the chosen item, 1 uses it directly, 2 uses something that uses it, and so on. */
  readonly depth: number;
  /** References that connect this item to items one level closer to the chosen item. */
  readonly via: ReadonlyArray<Reference>;
};

export type Impact = {
  readonly root: Item;
  readonly nodes: ReadonlyArray<ImpactNode>;
  readonly directCount: number;
  readonly totalCount: number;
  readonly collections: ReadonlyArray<string>;
};

export type ProjectIndex = {
  readonly itemsByCodename: ReadonlyMap<string, Item>;
  readonly usagesByTarget: ReadonlyMap<string, ReadonlyArray<Reference>>;
};

export const buildIndex = (snapshot: Snapshot): ProjectIndex => {
  const itemsByCodename = new Map(snapshot.items.map((item) => [item.codename, item]));
  const usagesByTarget = new Map<string, Reference[]>();

  for (const reference of snapshot.references) {
    const isUsable =
      reference.from !== reference.to &&
      itemsByCodename.has(reference.from) &&
      itemsByCodename.has(reference.to);
    if (!isUsable) {
      continue;
    }
    const existing = usagesByTarget.get(reference.to);
    if (existing) {
      existing.push(reference);
    } else {
      usagesByTarget.set(reference.to, [reference]);
    }
  }

  return { itemsByCodename, usagesByTarget };
};

export const countDirectUsers = (index: ProjectIndex, codename: string): number =>
  new Set((index.usagesByTarget.get(codename) ?? []).map((r) => r.from)).size;

/** Walks references backwards, level by level. Each item appears once, so loops always end. */
export const getImpact = (
  index: ProjectIndex,
  rootCodename: string,
  language: string | null = null,
): Impact | null => {
  const root = index.itemsByCodename.get(rootCodename);
  if (!root) {
    return null;
  }

  const visited = new Set([rootCodename]);
  const nodes: ImpactNode[] = [{ item: root, depth: 0, via: [] }];
  let currentLevel: ReadonlyArray<string> = [rootCodename];

  for (let depth = 1; currentLevel.length > 0; depth++) {
    const found = new Map<string, Reference[]>();
    for (const target of currentLevel) {
      for (const reference of index.usagesByTarget.get(target) ?? []) {
        if (visited.has(reference.from) || (language && reference.language !== language)) {
          continue;
        }
        const existing = found.get(reference.from);
        if (existing) {
          existing.push(reference);
        } else {
          found.set(reference.from, [reference]);
        }
      }
    }

    const level = [...found].flatMap(([codename, via]) => {
      const item = index.itemsByCodename.get(codename);
      return item ? [{ item, depth, via }] : [];
    });
    level.sort((a, b) => a.item.name.localeCompare(b.item.name));

    for (const node of level) {
      visited.add(node.item.codename);
    }
    nodes.push(...level);
    currentLevel = level.map((node) => node.item.codename);
  }

  const affected = nodes.slice(1);
  return {
    root,
    nodes,
    directCount: affected.filter((node) => node.depth === 1).length,
    totalCount: affected.length,
    collections: [...new Set(affected.map((node) => node.item.collection))].sort((a, b) =>
      a.localeCompare(b),
    ),
  };
};

/** ISO dates in the same format sort correctly as text. */
export const latestChange = (item: Item): string =>
  item.variants
    .map((variant) => variant.lastModified)
    .sort((a, b) => a.localeCompare(b))
    .at(-1) ?? "";

/** Published items that no other published item uses, longest untouched first. */
export const getUnusedItems = (index: ProjectIndex): ReadonlyArray<Item> =>
  [...index.itemsByCodename.values()]
    .filter((item) => !index.usagesByTarget.has(item.codename))
    .sort((a, b) => latestChange(a).localeCompare(latestChange(b)));
