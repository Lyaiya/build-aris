import { copyFileSync } from "node:fs";
import { join } from "node:path";
import { $ } from "bun";
import type { BuiltArtifact, ProjectHooks, TargetConfig } from "./types.ts";

export async function runSetup(
  command: string,
  upstreamDir: string,
  projectDir: string,
): Promise<void> {
  console.log(`=== Setting up ${upstreamDir} ===`);
  console.log(`$ ${command}`);
  await $`${{ raw: command }}`
    .cwd(upstreamDir)
    .env({ ...process.env, PROJECT_DIR: projectDir });
}

export async function buildTarget(
  target: TargetConfig,
  upstreamDir: string,
  outDir: string,
  version: string,
  projectDir: string,
  hooks?: ProjectHooks,
): Promise<BuiltArtifact> {
  if (hooks?.pre_build) {
    console.log(`=== Pre-building ${target.name} (${version}) ===`);
    console.log(`$ ${hooks.pre_build}`);
    await $`${{ raw: hooks.pre_build }}`
      .cwd(upstreamDir)
      .env({ ...process.env, PROJECT_DIR: projectDir });
  }

  console.log(`=== Building ${target.name} (${version}) ===`);
  console.log(`$ ${target.build}`);
  await $`${{ raw: target.build }}`
    .cwd(upstreamDir)
    .env({ ...process.env, PROJECT_DIR: projectDir });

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

  if (hooks?.post_build) {
    console.log(`=== Post-building ${target.name} (${version}) ===`);
    console.log(`$ ${hooks.post_build}`);
    await $`${{ raw: hooks.post_build }}`
      .cwd(upstreamDir)
      .env({ ...process.env, PROJECT_DIR: projectDir, ARTIFACT_PATH: assetPath });
  }

  return { target, assetName, assetPath };
}
