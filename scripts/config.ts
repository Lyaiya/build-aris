import { basename, dirname, join } from "node:path";
import { ProjectConfigSchema, type ProjectConfig } from "./types.ts";

export function discoverProjectFiles(): string[] {
  return Array.from(new Bun.Glob("*/manifest.json").scanSync({ cwd: "projects", onlyFiles: true }))
    .sort()
    .map((f) => join("projects", f));
}

export async function loadProject(filePath: string): Promise<ProjectConfig> {
  const project = ProjectConfigSchema.parse(await Bun.file(filePath).json());
  const expectedTag = basename(dirname(filePath));
  if (project.tag !== expectedTag) {
    throw new Error(`Invalid ${filePath}: 'tag' ('${project.tag}') must match directory name '${expectedTag}'`);
  }
  return project;
}
