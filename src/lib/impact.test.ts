import { describe, expect, it } from "vitest";
import { sampleSnapshot } from "../data/sample.ts";
import { formatAge, toCsv } from "./format.ts";
import { buildIndex, countDirectUsers, getImpact, getUnusedItems } from "./impact.ts";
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

  it("returns null for an unknown item", () => {
    expect(getImpact(buildIndex(snapshot("a", "")), "z")).toBeNull();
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
