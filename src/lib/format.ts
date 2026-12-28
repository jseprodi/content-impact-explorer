import { type ImpactNode, latestChange } from "./impact.ts";
import type { Item } from "./types.ts";

export const humanize = (codename: string): string => {
  const words = codename.replaceAll("_", " ").trim();
  return words.charAt(0).toUpperCase() + words.slice(1);
};

export const plural = (count: number, one: string, many = `${one}s`): string =>
  `${count.toLocaleString("en-US")} ${count === 1 ? one : many}`;

export const formatDate = (iso: string): string =>
  iso === ""
    ? "Unknown"
    : new Date(iso).toLocaleDateString("en-US", {
        year: "numeric",
        month: "short",
        day: "numeric",
        timeZone: "UTC",
      });

/** The editor's page title is "Item name | Kontent.ai", or just "Kontent.ai" while it loads. */
export const getItemNameFromTitle = (pageTitle: string): string | null =>
  pageTitle.match(/^(.+) \| Kontent\.ai$/)?.[1] ?? null;

/** Explains why an item that links to others can still be unused. */
export const describeUses = (names: ReadonlyArray<string>): string => {
  const shown = names.length > 3 ? names.slice(0, 2) : names;
  const rest = names.length - shown.length;
  const parts = rest > 0 ? [...shown, `${rest} more`] : shown;
  const list =
    parts.length > 1 ? `${parts.slice(0, -1).join(", ")} and ${parts.at(-1)}` : parts.join("");
  return `Uses ${list}. No published item uses this one.`;
};

/** Content has probably changed since a scan that is at least a day old. */
export const isOldScan = (scannedAt: string, now: Date = new Date()): boolean =>
  now.getTime() - new Date(scannedAt).getTime() >= 86_400_000;

export const formatAge = (iso: string, now: Date = new Date()): string => {
  const days = Math.floor((now.getTime() - new Date(iso).getTime()) / 86_400_000);
  if (days < 1) {
    return "today";
  }
  if (days < 60) {
    return `${plural(days, "day")} ago`;
  }
  return days < 730
    ? `${plural(Math.floor(days / 30.44), "month")} ago`
    : `${plural(Math.floor(days / 365.25), "year")} ago`;
};

/** Names that several items share, so the codename has to tell them apart. */
export const findRepeatedNames = (items: Iterable<Item>): ReadonlySet<string> => {
  const seen = new Set<string>();
  const repeated = new Set<string>();
  for (const { name } of items) {
    (seen.has(name) ? repeated : seen).add(name);
  }
  return repeated;
};

/** Field names that lead to an item, for example "Disclaimer, Related pages". */
export const describeFields = (node: ImpactNode): string => {
  const fields = [...new Set(node.via.flatMap((r) => (r.field === null ? [] : [r.field])))];
  return fields.length > 0 ? fields.join(", ") : "Field not reported";
};

const csvCell = (value: string): string => {
  // A leading =, +, - or @ would run as a formula when the file is opened in Excel.
  const safe = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
  return /[",\n\r]/.test(safe) ? `"${safe.replaceAll('"', '""')}"` : safe;
};

export const toCsv = (rows: ReadonlyArray<ReadonlyArray<string>>): string =>
  rows.map((row) => row.map(csvCell).join(",")).join("\r\n");

export const impactRows = (nodes: ReadonlyArray<ImpactNode>): ReadonlyArray<string[]> => [
  [
    "Item",
    "Codename",
    "Levels away",
    "Used in field",
    "Languages",
    "Content type",
    "Collection",
    "Last modified",
  ],
  ...nodes.map((node) => [
    node.item.name,
    node.item.codename,
    String(node.depth),
    describeFields(node),
    [...new Set(node.via.map((r) => r.language))].join("; "),
    humanize(node.item.type),
    humanize(node.item.collection),
    latestChange(node.item).slice(0, 10),
  ]),
];

export const unusedRows = (items: ReadonlyArray<Item>): ReadonlyArray<string[]> => [
  [
    "Item",
    "Codename",
    "Content type",
    "Collection",
    "Languages",
    "Has its own URL",
    "Last modified",
  ],
  ...items.map((item) => [
    item.name,
    item.codename,
    humanize(item.type),
    humanize(item.collection),
    item.variants.map((v) => v.language).join("; "),
    item.hasUrl ? "Yes" : "No",
    latestChange(item).slice(0, 10),
  ]),
];

export const downloadCsv = (fileName: string, rows: ReadonlyArray<ReadonlyArray<string>>) => {
  // The byte order mark makes Excel read accented characters correctly.
  const url = URL.createObjectURL(new Blob(["\uFEFF", toCsv(rows)], { type: "text/csv" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
};
