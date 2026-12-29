#!/usr/bin/env bun
import { appendFileSync, mkdirSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { buildTarget, runSetup } from "./build.ts";
import { discoverProjectFiles, loadProject } from "./config.ts";
import { fetchLatestJson, pruneLatest, publishArtifact, uploadLatestJson } from "./release.ts";
import { prepareSource, resolveVersion } from "./source.ts";
import type { TargetConfig } from "./types.ts";

function appendStepSummary(tag: string, rows: string[]): void {
  const summaryPath = process.env.GITHUB_STEP_SUMMARY;
  if (!summaryPath || rows.length === 0) return;

  const md = [
    `### Published release \`${tag}\``,
    "",
    "| Target | Version | Asset | SHA256 |",
    "| --- | --- | --- | --- |",
    ...rows,
    "",
  ].join("\n");
  appendFileSync(summaryPath, `${md}\n`);
}

async function runProject(filePath: string): Promise<void> {
  const project = await loadProject(filePath);
  const projectDir = resolve(dirname(filePath));
  const { tag } = project;
  const force = process.env.FORCE === "true";

  let latest = await fetchLatestJson(tag);
  const resolvedRefs = new Map<string, string>();
  const pending: Array<{ target: TargetConfig; version: string }> = [];

  for (const target of project.targets) {
    let version = resolvedRefs.get(target.ref);
    if (!version) {
      version = await resolveVersion(project.source, target.ref, projectDir);
      resolvedRefs.set(target.ref, version);
      console.log(`Resolved ${project.source.value} (${target.ref}) -> ${version}`);
    }

    if (force || latest[target.name]?.version !== version) {
      pending.push({ target, version });
    } else {
      console.log(`Skipping '${target.name}': already at version ${version}`);
    }
  }

  const { latest: cleanedLatest, removed } = pruneLatest(latest, project.targets);

  if (pending.length === 0) {
    if (removed.length > 0) {
      console.log(`Pruning stale target(s) from latest.json for '${tag}': ${removed.join(", ")}`);
      await uploadLatestJson(tag, cleanedLatest);
    } else {
      console.log(`All targets for '${tag}' are up to date.`);
    }
    return;
  }

  latest = cleanedLatest;

  const workDir = mkdtempSync(join(tmpdir(), `build-aris-${tag}-`));
  const outDir = join(workDir, "out");
  mkdirSync(outDir, { recursive: true });

  const clonedDirs = new Map<string, string>();
  const summaryRows: string[] = [];

  try {
    for (const { target, version } of pending) {
      let upstreamDir = clonedDirs.get(version);
      if (!upstreamDir) {
        upstreamDir = join(workDir, `src-${clonedDirs.size}`);
        await prepareSource(project.source, version, upstreamDir);
        if (project.hooks?.setup) {
          await runSetup(project.hooks.setup, upstreamDir, projectDir);
        }
        clonedDirs.set(version, upstreamDir);
      }

      const built = await buildTarget(target, upstreamDir, outDir, version, projectDir, project.hooks);
      const published = await publishArtifact(project, built, version, latest);
      latest = published.latest;
      summaryRows.push(
        `| \`${target.name}\` | \`${version}\` | \`${built.assetName}\` | \`${published.sha256.slice(0, 12)}...\` |`,
      );
    }
  } finally {
    rmSync(workDir, { recursive: true, force: true });
  }

  appendStepSummary(tag, summaryRows);
}

const files = discoverProjectFiles();
if (files.length === 0) {
  throw new Error("No project manifests found in projects/*/manifest.json");
}

const failed: string[] = [];
for (const file of files) {
  console.log(`\n========== ${file} ==========`);
  try {
    await runProject(file);
  } catch (err) {
    console.error(`Failed processing ${file}:`, err);
    failed.push(file);
  }
}

if (failed.length > 0) {
  throw new Error(`Projects failed: ${failed.join(", ")}`);
}
