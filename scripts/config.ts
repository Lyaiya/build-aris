import { basename, join } from "node:path";
import { ProjectConfigSchema, type ProjectConfig } from "./types.ts";

export function discoverProjectFiles(): string[] {
  return Array.from(new Bun.Glob("*.json").scanSync({ cwd: "projects", onlyFiles: true }))
    .sort()
    .map((f) => join("projects", f));
}

export async function loadProject(filePath: string): Promise<ProjectConfig> {
  const project = ProjectConfigSchema.parse(await Bun.file(filePath).json());
  const expectedTag = basename(filePath, ".json");
  if (project.tag !== expectedTag) {
    throw new Error(`Invalid ${filePath}: 'tag' ('${project.tag}') must match filename '${expectedTag}.json'`);
  }
  return project;
}
