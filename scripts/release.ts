import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { $ } from "bun";
import {
  LatestMapSchema,
  ReleaseAssetsResponseSchema,
  type BuiltArtifact,
  type LatestMap,
  type ProjectConfig,
  type ReleaseAsset,
  type TargetConfig,
} from "./types.ts";

const KEEP_VERSIONS = 5;

async function sha256File(filePath: string): Promise<string> {
  const bytes = await Bun.file(filePath).bytes();
  if (bytes.byteLength === 0) {
    throw new Error(`Artifact is empty: ${filePath}`);
  }
  return new Bun.CryptoHasher("sha256").update(bytes).digest("hex");
}

function matchAssetOwner(assetName: string, targets: TargetConfig[]): string | undefined {
  // Match longest target name first so longer prefixes (e.g. -unhinted-beta-) win over shorter ones.
  const sorted = [...targets].sort((a, b) => b.name.length - a.name.length);
  return sorted.find((t) => assetName.startsWith(`${t.name}-`))?.name;
}

function selectPruneTargets(
  assets: ReleaseAsset[],
  targetName: string,
  targets: TargetConfig[],
  keep: number,
  latest: LatestMap,
): string[] {
  const protectedNames = new Set<string>(["latest.json"]);
  for (const entry of Object.values(latest)) {
    protectedNames.add(entry.asset);
  }

  return assets
    .filter((a) => matchAssetOwner(a.name, targets) === targetName)
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
    .slice(keep)
    .map((a) => a.name)
    .filter((name) => !protectedNames.has(name));
}

async function fetchReleaseAssets(tag: string): Promise<ReleaseAsset[] | null> {
  const res = await $`gh release view ${tag} --json assets`.nothrow().quiet();
  if (res.exitCode !== 0) {
    const msg = res.stderr.toString() || res.stdout.toString();
    if (/release not found/i.test(msg)) return null;
    throw new Error(`Error reading release '${tag}': ${msg.trim()}`);
  }
  return ReleaseAssetsResponseSchema.parse(res.json()).assets;
}

export function pruneLatest(
  latest: LatestMap,
  targets: TargetConfig[],
): { latest: LatestMap; removed: string[] } {
  const activeNames = new Set(targets.map((t) => t.name));
  const kept: LatestMap = {};
  const removed: string[] = [];
  for (const [name, entry] of Object.entries(latest)) {
    if (activeNames.has(name)) {
      kept[name] = entry;
    } else {
      removed.push(name);
    }
  }
  return { latest: kept, removed };
}

export async function uploadLatestJson(tag: string, latest: LatestMap): Promise<void> {
  const dir = mkdtempSync(join(tmpdir(), "build-aris-latest-"));
  try {
    const latestPath = join(dir, "latest.json");
    await Bun.write(latestPath, `${JSON.stringify(latest, null, 2)}\n`);
    await $`gh release upload ${tag} ${latestPath} --clobber`;
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

export async function fetchLatestJson(tag: string): Promise<LatestMap> {
  const assets = await fetchReleaseAssets(tag);
  if (!assets?.some((a) => a.name === "latest.json")) return {};
  return LatestMapSchema.parse(await $`gh release download ${tag} -p latest.json -O -`.json());
}

export async function publishArtifact(
  project: ProjectConfig,
  built: BuiltArtifact,
  version: string,
  currentLatest: LatestMap,
): Promise<{ sha256: string; latest: LatestMap }> {
  const sha256 = await sha256File(built.assetPath);

  if ((await fetchReleaseAssets(project.tag)) === null) {
    console.log(`Creating release '${project.tag}'...`);
    const notes = `Automated builds for \`${project.tag}\`.`;
    await $`gh release create ${project.tag} --title ${project.tag} --notes ${notes} --prerelease`;
  }

  // Upload the versioned artifact before updating latest.json so consumers never see a dangling reference.
  console.log(`Uploading '${built.assetName}' (sha256: ${sha256}) to release '${project.tag}'...`);
  await $`gh release upload ${project.tag} ${built.assetPath} --clobber`;

  const latest: LatestMap = {
    ...pruneLatest(currentLatest, project.targets).latest,
    [built.target.name]: { version, asset: built.assetName, sha256 },
  };

  console.log(`Updating latest.json in release '${project.tag}' for target '${built.target.name}'...`);
  await uploadLatestJson(project.tag, latest);

  const assets = (await fetchReleaseAssets(project.tag)) ?? [];
  for (const oldName of selectPruneTargets(assets, built.target.name, project.targets, KEEP_VERSIONS, latest)) {
    console.log(`Pruning old asset '${oldName}' from release '${project.tag}'...`);
    await $`gh release delete-asset ${project.tag} ${oldName} --yes`;
  }

  return { sha256, latest };
}
