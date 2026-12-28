import { latestChange } from "./impact.ts";
import type { Item, Snapshot } from "./types.ts";

/** Same link format as the official @kontent-ai/smart-link SDK. */
export const getEditUrl = (
  snapshot: Snapshot,
  item: Item,
  preferredLanguage: string | null,
): string | null => {
  if (!snapshot.environmentId) {
    return null;
  }
  const variant =
    item.variants.find((v) => v.language === preferredLanguage) ??
    item.variants.find((v) => v.lastModified === latestChange(item));
  return variant
    ? `https://app.kontent.ai/goto/edit-item/project/${encodeURIComponent(snapshot.environmentId)}/variant-codename/${encodeURIComponent(variant.language)}/item/${encodeURIComponent(item.id)}`
    : null;
};
