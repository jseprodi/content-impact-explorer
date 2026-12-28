import type { Item, Reference, Snapshot, Variant } from "./types.ts";

const DELIVERY_URL = "https://deliver.kontent.ai";
const PAGE_SIZE = 500;
const MIN_PAGE_SIZE = 25;
const CONCURRENCY = 8;
/** 25 requests per second is 1,500 per minute, below the documented 2,000 uncached per minute. */
const MIN_REQUEST_GAP_MS = 40;
const MAX_ATTEMPTS = 5;

export type ScanProgress = {
  readonly stage: "reading" | "checking";
  readonly done: number;
  readonly total: number | null;
};

type ScanOptions = {
  /** Only environments with secure access need one. It is sent to the Delivery API and nowhere else. */
  readonly apiKey?: string | null;
  readonly onProgress?: (progress: ScanProgress) => void;
  readonly signal?: AbortSignal;
  readonly fetchFn?: typeof fetch;
  readonly wait?: (ms: number) => Promise<void>;
};

type ApiElement = {
  readonly type: string;
  readonly name: string;
  readonly value?: unknown;
  readonly modular_content?: ReadonlyArray<string>;
  readonly links?: Readonly<Record<string, { readonly codename: string }>>;
};

type ApiItem = {
  readonly system: {
    readonly id: string;
    readonly name: string;
    readonly codename: string;
    readonly language: string;
    readonly type: string;
    readonly collection: string;
    readonly workflow_step?: string | null;
    readonly last_modified: string;
  };
  readonly elements: Readonly<Record<string, ApiElement>>;
};

type ItemsResponse = {
  readonly items: ReadonlyArray<ApiItem>;
  readonly modular_content: Readonly<Record<string, ApiItem>>;
  readonly pagination: { readonly next_page: string };
};

export class ScanError extends Error {
  readonly status: number;

  constructor(status: number, message: string) {
    super(message);
    this.name = "ScanError";
    this.status = status;
  }
}

/** True when the environment refused the scan because the key is missing or wrong. */
export const isKeyProblem = (reason: unknown): boolean =>
  reason instanceof ScanError && (reason.status === 401 || reason.status === 403);

/** Keys are plain visible characters. Anything else would make the browser reject the request. */
export const isPossibleApiKey = (apiKey: string): boolean => /^[!-~]+$/.test(apiKey);

const describeFailure = (status: number, hasKey: boolean): string => {
  switch (status) {
    case 401:
    case 403:
      return hasKey
        ? "Kontent.ai didn't accept this API key. Check that it is a Delivery API key with the secure access permission, that it covers this environment and that it hasn't expired."
        : "This environment has secure access turned on. Enter a Delivery API key to read its published content.";
    case 404:
      return "No environment with this ID was found. Copy the ID from Environment settings > General.";
    case 429:
      return "Kontent.ai is limiting requests to this environment right now. Wait a minute, then scan again.";
    default:
      return `Kontent.ai returned an unexpected response (${status}). Try scanning again.`;
  }
};

const createClient = (environmentId: string, options: ScanOptions) => {
  const fetchFn = options.fetchFn ?? (async (input, init) => await fetch(input, init));
  const wait =
    options.wait ??
    (async (ms) => {
      await new Promise<void>((resolve) => {
        setTimeout(resolve, ms);
      });
    });
  let nextSlot = 0;

  const waitForSlot = async () => {
    const now = Date.now();
    const slot = Math.max(now, nextSlot);
    nextSlot = slot + MIN_REQUEST_GAP_MS;
    if (slot > now) {
      await wait(slot - now);
    }
  };

  return async <T>(
    path: string,
    headers: Readonly<Record<string, string>> = {},
  ): Promise<{ readonly body: T; readonly continuation: string | null }> => {
    for (let attempt = 1; ; attempt++) {
      options.signal?.throwIfAborted();
      await waitForSlot();
      const response = await fetchFn(`${DELIVERY_URL}/${environmentId}${path}`, {
        headers: options.apiKey
          ? { ...headers, Authorization: `Bearer ${options.apiKey}` }
          : headers,
        signal: options.signal,
      });
      if (response.ok) {
        return {
          body: (await response.json()) as T,
          continuation: response.headers.get("X-Continuation"),
        };
      }
      const canRetry = response.status === 429 || response.status >= 500;
      if (!canRetry || attempt >= MAX_ATTEMPTS) {
        throw new ScanError(
          response.status,
          describeFailure(response.status, Boolean(options.apiKey)),
        );
      }
      const retryAfter = Number(response.headers.get("Retry-After"));
      await wait(retryAfter > 0 ? retryAfter * 1000 : 500 * 2 ** attempt);
    }
  };
};

type Client = ReturnType<typeof createClient>;

/**
 * Finds what an item points to. Components inside rich text aren't items of their own,
 * so whatever they point to counts as a reference from the item that contains them.
 */
export const extractReferences = (
  item: ApiItem,
  modularContent: Readonly<Record<string, ApiItem>>,
): ReadonlyArray<Reference> => {
  const found = new Map<string, Reference>();
  const visitedComponents = new Set<string>();

  const visit = (elements: ApiItem["elements"], topLevelField: string | null) => {
    for (const element of Object.values(elements)) {
      const field = topLevelField ?? element.name;
      const targets =
        element.type === "modular_content"
          ? ((element.value ?? []) as ReadonlyArray<string>)
          : element.type === "rich_text"
            ? [
                ...(element.modular_content ?? []),
                ...Object.values(element.links ?? {}).map((link) => link.codename),
              ]
            : [];

      for (const target of targets) {
        // Requests use depth=0, so modular_content holds components only, never linked items.
        const component = modularContent[target];
        if (!component) {
          found.set(`${target}|${field}`, {
            from: item.system.codename,
            to: target,
            language: item.system.language,
            field,
          });
        } else if (!visitedComponents.has(target)) {
          visitedComponents.add(target);
          visit(component.elements, field);
        }
      }
    }
  };

  visit(item.elements, null);
  return [...found.values()];
};

const hasUrlSlug = (item: ApiItem): boolean =>
  Object.values(item.elements).some(
    (element) => element.type === "url_slug" && Boolean(element.value),
  );

const readLanguage = async (
  client: Client,
  language: string,
  onItems: (response: ItemsResponse) => void,
) => {
  let skip = 0;
  let limit = PAGE_SIZE;

  for (;;) {
    const query = new URLSearchParams({
      language,
      // Without this filter the API also returns fallback content from other languages.
      "system.language": language,
      depth: "0",
      order: "system.codename[asc]",
      limit: String(limit),
      skip: String(skip),
    });
    try {
      const { body } = await client<ItemsResponse>(`/items?${query}`);
      onItems(body);
      if (!body.pagination.next_page) {
        return;
      }
      skip += body.items.length;
    } catch (error) {
      // Pages with many components can exceed the API's response size limit.
      const canShrink = error instanceof ScanError && error.status === 400 && limit > MIN_PAGE_SIZE;
      if (!canShrink) {
        throw error;
      }
      limit = Math.max(MIN_PAGE_SIZE, Math.floor(limit / 2));
    }
  }
};

const readUsedIn = async (
  client: Client,
  codename: string,
  languages: ReadonlyArray<string>,
): Promise<ReadonlyArray<Reference>> => {
  const query = new URLSearchParams({ "system.language[in]": languages.join(",") });
  const references: Reference[] = [];
  let continuation: string | null = null;

  do {
    const page: Awaited<ReturnType<typeof client<{ items: ReadonlyArray<ApiItem> }>>> =
      await client(
        `/items/${encodeURIComponent(codename)}/used-in?${query}`,
        continuation ? { "X-Continuation": continuation } : {},
      );
    references.push(
      ...page.body.items.map(({ system }) => ({
        from: system.codename,
        to: codename,
        language: system.language,
        field: null,
      })),
    );
    continuation = page.continuation;
  } while (continuation);

  return references;
};

const runPool = async <T>(
  inputs: ReadonlyArray<T>,
  worker: (input: T) => Promise<void>,
): Promise<void> => {
  const queue = [...inputs];
  const runWorker = async () => {
    for (let input = queue.shift(); input !== undefined; input = queue.shift()) {
      await worker(input);
    }
  };
  await Promise.all(Array.from({ length: CONCURRENCY }, runWorker));
};

/** Reads published content only. Never writes anything. */
export const scanEnvironment = async (
  environmentId: string,
  options: ScanOptions = {},
): Promise<Snapshot> => {
  const client = createClient(environmentId, options);
  const { body } = await client<{
    readonly languages: ReadonlyArray<{ readonly system: { readonly codename: string } }>;
  }>("/languages");
  const languages = body.languages.map((language) => language.system.codename);

  const items = new Map<string, Item>();
  const references: Reference[] = [];

  for (const language of languages) {
    await readLanguage(client, language, (page) => {
      for (const apiItem of page.items) {
        const { system } = apiItem;
        const existing = items.get(system.codename);
        const variant: Variant = {
          language: system.language,
          workflowStep: system.workflow_step ?? null,
          lastModified: system.last_modified,
        };
        items.set(system.codename, {
          id: system.id,
          codename: system.codename,
          name: existing?.name ?? system.name,
          type: system.type,
          collection: system.collection,
          hasUrl: (existing?.hasUrl ?? false) || hasUrlSlug(apiItem),
          variants: [...(existing?.variants ?? []), variant],
        });
        references.push(...extractReferences(apiItem, page.modular_content));
      }
      options.onProgress?.({ stage: "reading", done: items.size, total: null });
    });
  }

  // The content names the field but leaves out linked items that aren't published in the same
  // language. The used-in endpoint reports those too, so it decides what counts as used.
  const known = new Set(references.map((r) => `${r.from}|${r.to}|${r.language}`));
  const codenames = [...items.keys()];
  let done = 0;
  options.onProgress?.({ stage: "checking", done, total: codenames.length });
  await runPool(codenames, async (codename) => {
    const reported = await readUsedIn(client, codename, languages);
    references.push(...reported.filter((r) => !known.has(`${r.from}|${r.to}|${r.language}`)));
    done++;
    options.onProgress?.({ stage: "checking", done, total: codenames.length });
  });

  return {
    source: "live",
    environmentId,
    scannedAt: new Date().toISOString(),
    languages,
    items: [...items.values()],
    references,
  };
};
