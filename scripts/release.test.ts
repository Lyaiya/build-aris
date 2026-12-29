import { describe, expect, test } from "bun:test";
import { pruneLatest } from "./release.ts";
import type { LatestMap, TargetConfig } from "./types.ts";

const makeTarget = (name: string): TargetConfig => ({
  name,
  ref: "latest",
  build: "echo build",
  artifact: "dist/*",
});

const entry = (name: string) => ({
  version: "v1.0.0",
  asset: `${name}-v1.0.0.zip`,
  sha256: "abc123",
});

describe("pruneLatest", () => {
  test("removes stale target keys and preserves active entries", () => {
    const latest: LatestMap = {
      active: entry("active"),
      stale: entry("stale"),
    };

    const result = pruneLatest(latest, [makeTarget("active")]);

    expect(result.latest).toEqual({ active: entry("active") });
    expect(result.removed).toEqual(["stale"]);
  });

  test("returns unchanged entries when all keys are active", () => {
    const latest: LatestMap = {
      a: entry("a"),
      b: entry("b"),
    };

    const result = pruneLatest(latest, [makeTarget("a"), makeTarget("b")]);

    expect(result.latest).toEqual(latest);
    expect(result.removed).toEqual([]);
  });

  test("handles empty latest map", () => {
    const result = pruneLatest({}, [makeTarget("active")]);

    expect(result.latest).toEqual({});
    expect(result.removed).toEqual([]);
  });
});
