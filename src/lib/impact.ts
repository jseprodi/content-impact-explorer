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
  /** Affected items with a URL slug, which are probably pages of their own. */
  readonly ownUrlCount: number;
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

/** Names of the items that each item uses: the opposite direction of `usagesByTarget`. */
export const getUsedNames = (index: ProjectIndex): ReadonlyMap<string, ReadonlyArray<string>> => {
  const targetsBySource = new Map<string, Set<string>>();
  for (const [target, usages] of index.usagesByTarget) {
    for (const { from } of usages) {
      targetsBySource.set(from, (targetsBySource.get(from) ?? new Set()).add(target));
    }
  }
  return new Map(
    [...targetsBySource].map(([source, targets]) => [
      source,
      [...targets]
        .map((target) => index.itemsByCodename.get(target)?.name ?? target)
        .sort((a, b) => a.localeCompare(b)),
    ]),
  );
};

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
    ownUrlCount: affected.filter((node) => node.item.hasUrl).length,
    collections: [...new Set(affected.map((node) => node.item.collection))].sort((a, b) =>
      a.localeCompare(b),
    ),
  };
};

export type ImpactBranch = {
  readonly node: ImpactNode;
  /** False for an item kept only because it leads to one in the chosen collection. */
  readonly isMatch: boolean;
  /** How many other items one level closer this item also uses. */
  readonly otherRoutes: number;
  readonly children: ReadonlyArray<ImpactBranch>;
};

/** The affected items as a tree. Each appears once, under the first item it is reached through. */
export const buildTree = (
  impact: Impact,
  collection: string | null = null,
): ReadonlyArray<ImpactBranch> => {
  const childrenByParent = new Map<string, ImpactNode[]>();
  for (const node of impact.nodes) {
    const parent = node.via[0]?.to;
    if (parent !== undefined) {
      const siblings = childrenByParent.get(parent);
      if (siblings) {
        siblings.push(node);
      } else {
        childrenByParent.set(parent, [node]);
      }
    }
  }
  const getBranches = (parent: string): ReadonlyArray<ImpactBranch> =>
    (childrenByParent.get(parent) ?? []).flatMap((node) => {
      const children = getBranches(node.item.codename);
      const isMatch = collection === null || node.item.collection === collection;
      const otherRoutes = new Set(node.via.map((reference) => reference.to)).size - 1;
      return isMatch || children.length > 0 ? [{ node, isMatch, otherRoutes, children }] : [];
    });
  return getBranches(impact.root.codename);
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
