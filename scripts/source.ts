import { mkdirSync } from "node:fs";
import { $ } from "bun";
import { z } from "zod";
import { REF, SOURCE_TYPE, UpstreamReleaseSchema, type ProjectSource } from "./types.ts";

export async function resolveVersion(
  source: ProjectSource,
  ref: string,
  projectDir: string,
): Promise<string> {
  if (source.type === SOURCE_TYPE.CMD) {
    const version = (
      await $`${{ raw: source.value }}`.env({ ...process.env, PROJECT_DIR: projectDir }).text()
    ).trim();
    if (!version) {
      throw new Error(`Resolved empty version from source.cmd: ${source.value}`);
    }
    return version;
  }

  switch (ref) {
    case REF.LATEST: {
      const endpoint = `repos/${source.value}/releases/latest`;
      return UpstreamReleaseSchema.parse(await $`gh api ${endpoint}`.json()).tag_name;
    }
    case REF.PRELATEST: {
      const endpoint = `repos/${source.value}/releases`;
      const releases = z.array(UpstreamReleaseSchema).parse(await $`gh api ${endpoint}`.json());
      const match = releases.find((r) => r.prerelease);
      if (!match) throw new Error(`No prerelease found in ${source.value}`);
      return match.tag_name;
    }
    default:
      return ref;
  }
}

export async function prepareSource(
  source: ProjectSource,
  version: string,
  destDir: string,
): Promise<void> {
  if (source.type === SOURCE_TYPE.GITHUB) {
    console.log(`Cloning ${source.value}@${version}...`);
    await $`git clone --depth 1 --branch ${version} https://github.com/${source.value}.git ${destDir}`;
  } else {
    mkdirSync(destDir, { recursive: true });
  }
}
