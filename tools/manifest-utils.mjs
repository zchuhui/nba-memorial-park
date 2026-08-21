import { createHash } from "node:crypto";
import { readFile, readdir, stat } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
export const webPublicRoot = path.join(root, "apps", "web", "public");
export const manifestsRoot = path.join(webPublicRoot, "manifests");

export async function readJson(filePath) {
  return JSON.parse(await readFile(filePath, "utf8"));
}

export async function loadManifests() {
  const world = await readJson(path.join(manifestsRoot, "world.json"));
  const files = (await readdir(manifestsRoot)).filter((file) => file.endsWith(".json") && file !== "world.json");
  const zones = await Promise.all(files.map((file) => readJson(path.join(manifestsRoot, file))));
  return { world, zones };
}

export async function inspectAsset(url) {
  const relativePath = url.replace(/^\//, "");
  const absolutePath = path.resolve(webPublicRoot, relativePath);
  if (!absolutePath.startsWith(`${webPublicRoot}${path.sep}`)) throw new Error(`Asset escapes public root: ${url}`);
  const metadata = await stat(absolutePath);
  const bytes = await readFile(absolutePath);
  return {
    byteSize: metadata.size,
    checksum: `sha256:${createHash("sha256").update(bytes).digest("hex")}`,
  };
}
