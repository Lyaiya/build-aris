import { copyFileSync } from "node:fs";
import { join } from "node:path";
import { $ } from "bun";
import type { BuiltArtifact, TargetConfig } from "./types.ts";

export async function buildTarget(
  target: TargetConfig,
  upstreamDir: string,
  outDir: string,
  version: string,
): Promise<BuiltArtifact> {
  console.log(`=== Building ${target.name} (${version}) ===`);
  console.log(`$ ${target.build}`);
  await $`${{ raw: target.build }}`.cwd(upstreamDir);

  const matches = Array.from(
    new Bun.Glob(target.artifact).scanSync({ cwd: upstreamDir, onlyFiles: true }),
  );
  if (matches.length !== 1) {
    throw new Error(
      `Expected exactly 1 artifact for '${target.name}' matching '${target.artifact}', found ${matches.length}: ${JSON.stringify(matches)}`,
    );
  }

  const ext = matches[0].match(/(\.tar\.[^.]+|\.[^.]+)$/)?.[0] ?? "";
  const assetName = `${target.name}-${version}${ext}`;
  const assetPath = join(outDir, assetName);
  copyFileSync(join(upstreamDir, matches[0]), assetPath);

  return { target, assetName, assetPath };
}
