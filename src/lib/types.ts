export type Variant = {
  readonly language: string;
  readonly workflowStep: string | null;
  readonly lastModified: string;
};

export type Item = {
  readonly id: string;
  readonly codename: string;
  readonly name: string;
  readonly type: string;
  readonly collection: string;
  /** True when a URL slug element is filled in, so the item is probably a page of its own. */
  readonly hasUrl: boolean;
  readonly variants: ReadonlyArray<Variant>;
};

/** "from" uses "to". */
export type Reference = {
  readonly from: string;
  readonly to: string;
  readonly language: string;
  /** Null when only the used-in endpoint reported the reference, because it doesn't name the field. */
  readonly field: string | null;
};

export type Snapshot = {
  readonly source: "sample" | "live";
  readonly environmentId: string | null;
  readonly scannedAt: string;
  readonly languages: ReadonlyArray<string>;
  readonly items: ReadonlyArray<Item>;
  readonly references: ReadonlyArray<Reference>;
};
