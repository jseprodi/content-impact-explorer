import { describe, expect, it } from "vitest";
import { isKeyProblem, isPossibleApiKey, ScanError, scanEnvironment } from "./scan.ts";

const system = (codename: string, language = "en", extra = {}) => ({
  id: `id-${codename}`,
  name: codename.toUpperCase(),
  codename,
  language,
  type: "page",
  collection: "default",
  workflow_step: "published",
  last_modified: "2026-01-01T00:00:00Z",
  ...extra,
});
const linked = (...value: string[]) => ({ type: "modular_content", name: "Related", value });
const json = (body: unknown, headers = {}, status = 200) =>
  new Response(JSON.stringify(body), { status, headers });
const page = (items: unknown[], modular_content = {}, next_page = "") =>
  json({ items, modular_content, pagination: { next_page } });

const run = async (
  handler: (url: URL, init: RequestInit) => Response,
  waits: number[] = [],
  apiKey: string | null = null,
) =>
  await scanEnvironment("env", {
    apiKey,
    fetchFn: async (input, init) =>
      await Promise.resolve(handler(new URL(String(input)), init ?? {})),
    wait: async (ms) => {
      await Promise.resolve();
      waits.push(ms);
    },
  });
const languages = (...codenames: string[]) =>
  json({ languages: codenames.map((codename) => ({ system: { codename } })) });

describe("scanEnvironment", () => {
  it("reads linked items, rich text links and references inside nested components", async () => {
    const component = (codename: string, elements: object) => ({
      system: system(codename),
      elements,
    });
    const richText = (modular_content: string[], links = {}) => ({
      type: "rich_text",
      name: "Inner",
      value: "",
      modular_content,
      links,
    });
    const snapshot = await run((url) => {
      if (url.pathname.endsWith("/languages")) {
        return languages("en");
      }
      if (url.pathname.endsWith("/used-in")) {
        return json({ items: [] });
      }
      return page(
        [
          {
            system: system("a"),
            elements: {
              related: linked("b"),
              body: { ...richText(["c1"], { x: { codename: "c" } }), name: "Body" },
              slug: { type: "url_slug", name: "URL", value: "a" },
            },
          },
          ...["b", "c", "d"].map((c) => ({ system: system(c), elements: {} })),
        ],
        {
          c1: component("c1", { inner: richText(["c2"]) }),
          c2: component("c2", { inner: richText(["d", "c1"]) }),
        },
      );
    });
    expect(snapshot.references.map((r) => [r.from, r.to, r.field])).toEqual([
      ["a", "b", "Related"],
      ["a", "d", "Body"],
      ["a", "c", "Body"],
    ]);
    expect(snapshot.items).toHaveLength(4);
    expect(snapshot.items.find((i) => i.codename === "a")?.hasUrl).toBe(true);
  });

  it("merges languages and asks used-in about every language, following continuation", async () => {
    const usedInCalls: string[] = [];
    const snapshot = await run((url, init) => {
      if (url.pathname.endsWith("/languages")) {
        return languages("en", "es");
      }
      if (url.pathname.endsWith("/a/used-in")) {
        const token = new Headers(init.headers).get("X-Continuation");
        usedInCalls.push(`${url.searchParams.get("system.language[in]")}|${token}`);
        return token
          ? json({ items: [{ system: system("b", "es") }] })
          : json({ items: [{ system: system("b") }] }, { "X-Continuation": "next" });
      }
      if (url.pathname.endsWith("/used-in")) {
        return json({ items: [] });
      }
      const language = url.searchParams.get("system.language") ?? "";
      return page(["a", "b"].map((c) => ({ system: system(c, language), elements: {} })));
    });
    expect(snapshot.items).toHaveLength(2);
    expect(snapshot.items[0]?.variants.map((v) => v.language)).toEqual(["en", "es"]);
    expect(usedInCalls).toEqual(["en,es|null", "en,es|next"]);
    expect(snapshot.references.map((r) => [r.to, r.language, r.field])).toEqual([
      ["a", "en", null],
      ["a", "es", null],
    ]);
  });

  it("adds used-in references that the content leaves out, without repeating known ones", async () => {
    const snapshot = await run((url) => {
      if (url.pathname.endsWith("/languages")) {
        return languages("en");
      }
      if (url.pathname.endsWith("/b/used-in")) {
        return json({ items: [{ system: system("a") }, { system: system("c") }] });
      }
      if (url.pathname.endsWith("/used-in")) {
        return json({ items: [] });
      }
      return page([
        { system: system("a"), elements: { related: linked("b") } },
        { system: system("b"), elements: {} },
        { system: system("c"), elements: { related: linked() } },
      ]);
    });
    expect(snapshot.references.map((r) => [r.from, r.to, r.field])).toEqual([
      ["a", "b", "Related"],
      ["c", "b", null],
    ]);
  });

  it("pages through items and shrinks pages that are too large", async () => {
    const requests: string[] = [];
    const snapshot = await run((url) => {
      if (url.pathname.endsWith("/languages")) {
        return languages("en");
      }
      if (url.pathname.endsWith("/used-in")) {
        return json({ items: [] });
      }
      const { limit, skip } = Object.fromEntries(url.searchParams);
      requests.push(`${limit}/${skip}`);
      if (limit === "500") {
        return json({}, {}, 400);
      }
      return skip === "0"
        ? page([{ system: system("a"), elements: {} }], {}, "more")
        : page([{ system: system("b"), elements: {} }]);
    });
    expect(requests).toEqual(["500/0", "250/0", "250/1"]);
    expect(snapshot.items).toHaveLength(2);
  });

  it("waits as told when rate limited, then continues", async () => {
    const waits: number[] = [];
    let calls = 0;
    await run((url) => {
      if (url.pathname.endsWith("/languages")) {
        calls++;
        return calls === 1 ? json({}, { "Retry-After": "7" }, 429) : languages("en");
      }
      return page([]);
    }, waits);
    expect(waits).toContain(7000);
  });

  it("fails the whole scan instead of returning a partial result", async () => {
    const scan = run((url) => {
      if (url.pathname.endsWith("/languages")) {
        return languages("en");
      }
      if (url.pathname.endsWith("/used-in")) {
        return json({}, {}, 500);
      }
      return page([{ system: system("a"), elements: {} }]);
    });
    await expect(scan).rejects.toBeInstanceOf(ScanError);
  });

  it("sends the API key with every request, only to the Delivery API, and keeps it out of the result", async () => {
    const calls: Array<{ origin: string; url: string; authorization: string | null }> = [];
    const handler = (url: URL, init: RequestInit) => {
      const authorization = new Headers(init.headers).get("Authorization");
      calls.push({ origin: url.origin, url: url.href, authorization });
      if (url.pathname.endsWith("/languages")) {
        return languages("en");
      }
      return url.pathname.endsWith("/used-in")
        ? json({ items: [] })
        : page([{ system: system("a"), elements: {} }]);
    };
    const snapshot = await run(handler, [], "secret-key");
    expect(calls.length).toBeGreaterThanOrEqual(3);
    expect(new Set(calls.map((call) => call.origin))).toEqual(
      new Set(["https://deliver.kontent.ai"]),
    );
    expect(new Set(calls.map((call) => call.authorization))).toEqual(
      new Set(["Bearer secret-key"]),
    );
    expect(calls.some((call) => call.url.includes("secret-key"))).toBe(false);
    expect(JSON.stringify(snapshot)).not.toContain("secret-key");

    calls.length = 0;
    await run(handler);
    expect(new Set(calls.map((call) => call.authorization))).toEqual(new Set([null]));
  });

  it("says when a key is refused, without repeating it", async () => {
    const reason: unknown = await run(() => json({}, {}, 401), [], "secret-key").catch(
      (thrown: unknown) => thrown,
    );
    expect(isKeyProblem(reason)).toBe(true);
    expect(String(reason)).toContain("didn't accept this API key");
    expect(String(reason)).not.toContain("secret-key");
    expect(isKeyProblem(new ScanError(404, ""))).toBe(false);
  });

  it("rejects text that can't be a key", () => {
    expect(isPossibleApiKey("abc.DEF-123_x")).toBe(true);
    expect(["", "two words", "line\nbreak", "kľúč"].some(isPossibleApiKey)).toBe(false);
  });

  it("explains secure access", async () => {
    await expect(run(() => json({}, {}, 401))).rejects.toThrow("secure access");
  });
});
