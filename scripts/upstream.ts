import { $ } from "bun";
import { z } from "zod";
import { REF, UpstreamReleaseSchema } from "./types.ts";

export async function resolveUpstreamTag(upstream: string, ref: string): Promise<string> {
  switch (ref) {
    case REF.LATEST: {
      const endpoint = `repos/${upstream}/releases/latest`;
      return UpstreamReleaseSchema.parse(await $`gh api ${endpoint}`.json()).tag_name;
    }
    case REF.PRELATEST: {
      const endpoint = `repos/${upstream}/releases`;
      const releases = z.array(UpstreamReleaseSchema).parse(await $`gh api ${endpoint}`.json());
      const match = releases.find((r) => r.prerelease);
      if (!match) throw new Error(`No prerelease found in ${upstream}`);
      return match.tag_name;
    }
    default:
      return ref;
  }
}

export async function cloneUpstream(upstream: string, upstreamTag: string, destDir: string): Promise<void> {
  console.log(`Cloning ${upstream}@${upstreamTag}...`);
  await $`git clone --depth 1 --branch ${upstreamTag} https://github.com/${upstream}.git ${destDir}`;
}
