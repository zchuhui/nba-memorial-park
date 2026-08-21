import { createHash } from "node:crypto";
import { copyFile, mkdir, readFile, readdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const optimizedRoot = path.join(projectRoot, "assets", "optimized", "kobe");
const publicRoot = path.join(projectRoot, "apps", "web", "public");
const publishRoot = path.join(publicRoot, "assets", "sha256");
const manifestPath = path.join(publicRoot, "manifests", "memorial-gallery.json");
const basisSource = path.join(projectRoot, "apps", "web", "node_modules", "three", "examples", "jsm", "libs", "basis");
const basisTarget = path.join(publicRoot, "basis");

async function publish(fileName) {
  const source = path.join(optimizedRoot, fileName);
  const bytes = await readFile(source);
  const hash = createHash("sha256").update(bytes).digest("hex");
  const extension = path.extname(fileName);
  const publishedName = `${hash}${extension}`;
  await copyFile(source, path.join(publishRoot, publishedName));
  return {
    url: `/assets/sha256/${publishedName}`,
    byteSize: bytes.length,
    checksum: `sha256:${hash}`,
  };
}

await mkdir(publishRoot, { recursive: true });
await mkdir(basisTarget, { recursive: true });
for (const fileName of await readdir(basisSource)) {
  await copyFile(path.join(basisSource, fileName), path.join(basisTarget, fileName));
}

const [lod0, lod1, lod2, timeline, spirit, memorial] = await Promise.all([
  publish("kobe-statue-lod0.glb"),
  publish("kobe-statue-lod1.glb"),
  publish("kobe-statue-lod2.glb"),
  publish("career-timeline.glb"),
  publish("spirit-stories.glb"),
  publish("quiet-memorial.glb"),
]);
const manifest = JSON.parse(await readFile(manifestPath, "utf8"));
manifest.zone.bundles = [
  { id: "kobe-statue-lod2", priority: "critical", kind: "glb", profile: "mobile", ...lod2, dependencies: [] },
  { id: "career-timeline", priority: "critical", kind: "glb", profile: "all", ...timeline, dependencies: [] },
  { id: "kobe-statue-lod0", priority: "near", kind: "glb", profile: "desktop", ...lod0, dependencies: ["career-timeline"] },
  { id: "kobe-statue-lod1", priority: "optional", kind: "glb", profile: "all", ...lod1, dependencies: ["kobe-statue-lod2"] },
  { id: "spirit-stories", priority: "near", kind: "glb", profile: "all", ...spirit, dependencies: ["career-timeline"] },
  { id: "quiet-memorial", priority: "optional", kind: "glb", profile: "all", ...memorial, dependencies: ["spirit-stories"] },
];
await writeFile(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`);
console.log(`Published Kobe assets: LOD0=${lod0.byteSize}, LOD1=${lod1.byteSize}, LOD2=${lod2.byteSize}, timeline=${timeline.byteSize}, spirit=${spirit.byteSize}, memorial=${memorial.byteSize} bytes.`);
