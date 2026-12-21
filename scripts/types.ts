import { z } from "zod";

export const REF = {
  LATEST: "latest",
  PRELATEST: "prelatest",
} as const;

export const SOURCE_TYPE = {
  GITHUB: "github",
  CMD: "cmd",
} as const;

const TargetConfigSchema = z.object({
  name: z.string(),
  ref: z.string().default(REF.LATEST),
  build: z.string(),
  artifact: z.string(),
});

const ProjectHooksSchema = z.object({
  setup: z.string().optional(),
  pre_build: z.string().optional(),
  post_build: z.string().optional(),
});

const ProjectSourceSchema = z.object({
  type: z.enum(SOURCE_TYPE),
  value: z.string(),
});

export const ProjectConfigSchema = z.object({
  tag: z.string(),
  source: ProjectSourceSchema,
  hooks: ProjectHooksSchema.optional(),
  targets: z.array(TargetConfigSchema),
});

export const UpstreamReleaseSchema = z.object({
  tag_name: z.string(),
  prerelease: z.boolean(),
});

const LatestEntrySchema = z.object({
  version: z.string(),
  asset: z.string(),
  sha256: z.string(),
});

export const LatestMapSchema = z.record(z.string(), LatestEntrySchema);

const ReleaseAssetSchema = z.object({
  name: z.string(),
  updatedAt: z.string(),
});

export const ReleaseAssetsResponseSchema = z.object({
  assets: z.array(ReleaseAssetSchema).default([]),
});

export type TargetConfig = z.infer<typeof TargetConfigSchema>;
export type ProjectHooks = z.infer<typeof ProjectHooksSchema>;
export type ProjectSource = z.infer<typeof ProjectSourceSchema>;
export type ProjectConfig = z.infer<typeof ProjectConfigSchema>;
export type LatestMap = z.infer<typeof LatestMapSchema>;
export type ReleaseAsset = z.infer<typeof ReleaseAssetSchema>;

export interface BuiltArtifact {
  target: TargetConfig;
  assetName: string;
  assetPath: string;
}
