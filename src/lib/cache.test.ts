import { beforeEach, describe, expect, it, vi } from "vitest";
import { sampleSnapshot } from "../data/sample.ts";
import { loadSnapshot, saveSnapshot } from "./cache.ts";

const createStorage = () => {
  const values = new Map<string, string>();
  return {
    values,
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => void values.set(key, value),
    removeItem: (key: string) => void values.delete(key),
  };
};
const scan = (scannedAt: string) => ({ ...sampleSnapshot, environmentId: "env", scannedAt });

describe("saved scans", () => {
  const local = createStorage();
  const session = createStorage();

  beforeEach(() => {
    local.values.clear();
    session.values.clear();
    vi.stubGlobal("localStorage", local);
    vi.stubGlobal("sessionStorage", session);
  });

  it("keeps a restricted scan for the tab only and removes the older lasting copy", () => {
    saveSnapshot(scan("old"), false);
    expect([local.values.size, session.values.size]).toEqual([1, 0]);
    saveSnapshot(scan("new"), true);
    expect([local.values.size, session.values.size]).toEqual([0, 1]);
    expect(loadSnapshot("env")?.scannedAt).toBe("new");
  });

  it("replaces a restricted scan when the environment is public again", () => {
    saveSnapshot(scan("old"), true);
    saveSnapshot(scan("new"), false);
    expect([local.values.size, session.values.size]).toEqual([1, 0]);
    expect(loadSnapshot("env")?.scannedAt).toBe("new");
  });
});
