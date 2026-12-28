import { describe, expect, it } from "vitest";
import { sampleSnapshot } from "../data/sample.ts";
import { describeUses, formatAge, getItemNameFromTitle, isOldScan, toCsv } from "./format.ts";
import {
  buildIndex,
  buildTree,
  countDirectUsers,
  getImpact,
  getUnusedItems,
  getUsedNames,
  type ImpactBranch,
} from "./impact.ts";
import type { Snapshot } from "./types.ts";

const snapshot = (codenames: string, links: string): Snapshot => ({
  source: "sample",
  environmentId: null,
  scannedAt: "2026-01-01T00:00:00Z",
  languages: ["en", "es"],
  items: [...codenames].map((codename, i) => ({
    id: codename,
    codename,
    name: codename,
    type: "page",
    collection: codename === "a" ? "x" : "y",
    hasUrl: false,
    variants: [{ language: "en", workflowStep: null, lastModified: `202${i}-01-01T00:00:00Z` }],
  })),
  references: links
    .split(" ")
    .filter(Boolean)
    .map((link) => {
      const [path = "", language = "en"] = link.split(":");
      return { from: path.charAt(0), to: path.charAt(1), language, field: "Related" };
    }),
});

describe("getImpact", () => {
  it("follows the chain and gives each item its shortest distance", () => {
    const impact = getImpact(buildIndex(snapshot("abcd", "ba cb dc da")), "a");
    expect(impact?.nodes.map((n) => `${n.item.codename}${n.depth}`)).toEqual([
      "a0",
      "b1",
      "d1",
      "c2",
    ]);
    expect([impact?.directCount, impact?.totalCount]).toEqual([2, 3]);
  });

  it("ends when items reference each other", () => {
    expect(getImpact(buildIndex(snapshot("abc", "ab ba cb ac")), "a")?.totalCount).toBe(2);
  });

  it("limits the chain to one language", () => {
    const index = buildIndex(snapshot("abc", "ba:en ca:es"));
    expect(getImpact(index, "a", "es")?.nodes.map((n) => n.item.codename)).toEqual(["a", "c"]);
  });

  it("counts affected items with their own URL, but not the chosen item", () => {
    const base = snapshot("abc", "ba cb");
    const items = base.items.map((item) => ({ ...item, hasUrl: item.codename !== "b" }));
    expect(getImpact(buildIndex({ ...base, items }), "a")?.ownUrlCount).toBe(1);
  });

  it("returns null for an unknown item", () => {
    expect(getImpact(buildIndex(snapshot("a", "")), "z")).toBeNull();
  });
});

describe("buildTree", () => {
  const draw = (branches: ReadonlyArray<ImpactBranch>): string =>
    branches
      .map(
        ({ node, isMatch, otherRoutes, children }) =>
          `${node.item.codename}${isMatch ? "" : "?"}${"+".repeat(otherRoutes)}(${draw(children)})`,
      )
      .join(" ");
  const treeOf = (links: string, collection?: string) => {
    const impact = getImpact(buildIndex(snapshot("bacde", links)), "b");
    return impact && draw(buildTree(impact, collection));
  };

  it("nests each item once and counts its other routes", () => {
    expect(treeOf("cb db ec ed")).toBe("c(e+()) d()");
  });

  it("keeps items outside the collection only when they lead to a match", () => {
    expect(treeOf("cb db ac", "x")).toBe("c?(a())");
  });

  it("includes every affected item in the sample data", () => {
    const index = buildIndex(sampleSnapshot);
    const count = (branches: ReadonlyArray<ImpactBranch>): number =>
      branches.reduce((total, { children }) => total + 1 + count(children), 0);
    for (const codename of index.itemsByCodename.keys()) {
      const impact = getImpact(index, codename);
      expect(impact && count(buildTree(impact))).toBe(impact?.totalCount);
    }
  });
});

describe("getItemNameFromTitle", () => {
  it("reads the item name and ignores other titles", () => {
    expect(getItemNameFromTitle("The Midnight Echoes | Kontent.ai")).toBe("The Midnight Echoes");
    expect(getItemNameFromTitle("A | B | Kontent.ai")).toBe("A | B");
    expect(getItemNameFromTitle("Kontent.ai")).toBeNull();
  });
});

describe("isOldScan", () => {
  it("turns true after one day", () => {
    const scannedAt = "2026-01-01T12:00:00Z";
    expect(isOldScan(scannedAt, new Date("2026-01-02T11:59:00Z"))).toBe(false);
    expect(isOldScan(scannedAt, new Date("2026-01-02T12:00:00Z"))).toBe(true);
  });
});

describe("getUnusedItems", () => {
  it("lists oldest first, ignoring self-links and links to unpublished items", () => {
    const index = buildIndex(snapshot("abc", "aa bz cb"));
    expect(getUnusedItems(index).map((i) => i.codename)).toEqual(["a", "c"]);
  });

  it("counts an item once even when several fields use it", () => {
    expect(countDirectUsers(buildIndex(snapshot("ab", "ba ba:es")), "a")).toBe(1);
  });
});

describe("sample data", () => {
  const index = buildIndex(sampleSnapshot);

  it("only references items that exist", () => {
    for (const { from, to } of sampleSnapshot.references) {
      expect(index.itemsByCodename.has(from), from).toBe(true);
      expect(index.itemsByCodename.has(to), to).toBe(true);
    }
  });

  it("supports the demo story", () => {
    const impact = getImpact(index, "investment_risk_disclaimer");
    expect(impact?.directCount).toBeGreaterThanOrEqual(5);
    expect(impact?.totalCount).toBeGreaterThan(impact?.directCount ?? 0);
    expect(impact?.collections.length).toBeGreaterThanOrEqual(3);
    expect(getUnusedItems(index).filter((i) => !i.hasUrl).length).toBeGreaterThanOrEqual(5);
  });
});

describe("format", () => {
  it("escapes CSV and blocks formulas", () => {
    expect(toCsv([["=SUM(A1)", 'say "hi"', "a,b"]])).toBe(`'=SUM(A1),"say ""hi""","a,b"`);
  });

  it("describes age", () => {
    const now = new Date("2026-12-28T00:00:00Z");
    expect(formatAge("2026-12-27T00:00:00Z", now)).toBe("1 day ago");
    expect(formatAge("2023-12-01T00:00:00Z", now)).toBe("3 years ago");
  });
});

describe("items that use others but are unused themselves", () => {
  it("lists them as unused and names what they use", () => {
    const index = buildIndex(snapshot("abc", "ab ac"));
    expect(getUnusedItems(index).map((item) => item.codename)).toEqual(["a"]);
    expect(getUsedNames(index).get("a")).toHaveLength(2);
    expect(getUsedNames(index).has("b")).toBe(false);
  });

  it("shortens long lists", () => {
    expect(describeUses(["A"])).toBe("Uses A. No published item uses this one.");
    expect(describeUses(["A", "B", "C"])).toBe("Uses A, B and C. No published item uses this one.");
    expect(describeUses(["A", "B", "C", "D"])).toBe(
      "Uses A, B and 2 more. No published item uses this one.",
    );
  });
});
