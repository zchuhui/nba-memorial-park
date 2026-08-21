import { spawn } from "node:child_process";
import { mkdir, unlink } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { NodeIO } from "@gltf-transform/core";
import { ALL_EXTENSIONS } from "@gltf-transform/extensions";
import { ktx2 } from "ktx2-encoder/gltf-transform";
import { MeshoptDecoder, MeshoptEncoder } from "meshoptimizer";
import sharp from "sharp";

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const stagingRoot = path.join(projectRoot, "assets", "staging", "kobe");
const optimizedRoot = path.join(projectRoot, "assets", "optimized", "kobe");
const cliPath = path.join(projectRoot, "node_modules", "@gltf-transform", "cli", "bin", "cli.js");

await mkdir(optimizedRoot, { recursive: true });

async function run(args) {
  await new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [cliPath, ...args], {
      cwd: projectRoot,
      stdio: "inherit",
    });
    child.once("error", reject);
    child.once("exit", (code) => code === 0 ? resolve() : reject(new Error(`gltf-transform exited with ${code}`)));
  });
}

async function compressTextures(sourcePath, outputPath, options = {}) {
  const io = new NodeIO()
    .registerExtensions(ALL_EXTENSIONS)
    .registerDependencies({ "meshopt.decoder": MeshoptDecoder, "meshopt.encoder": MeshoptEncoder });
  const document = await io.read(sourcePath);
  const imageDecoder = async (buffer) => {
    const { data, info } = await sharp(buffer).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    return { data: new Uint8Array(data), width: info.width, height: info.height };
  };
  await document.transform(ktx2({
    isUASTC: options.isUASTC ?? true,
    qualityLevel: options.qualityLevel ?? 128,
    compressionLevel: options.compressionLevel ?? 3,
    needSupercompression: options.needSupercompression ?? false,
    generateMipmap: true,
    enableDebug: false,
    imageDecoder,
  }));
  await io.write(outputPath, document);
}

for (const lod of [0, 1, 2]) {
  const source = path.join(stagingRoot, `kobe-statue-lod${lod}.glb`);
  const meshOptimized = path.join(optimizedRoot, `kobe-statue-lod${lod}.mesh.glb`);
  const output = path.join(optimizedRoot, `kobe-statue-lod${lod}.glb`);
  await run(["optimize", source, meshOptimized, "--compress", "meshopt", "--texture-compress", "false", "--texture-size", lod === 0 ? "2048" : "1024", "--flatten", "true", "--join", "true", "--simplify", "false"]);
  await compressTextures(meshOptimized, output, {
    isUASTC: false,
    qualityLevel: lod === 0 ? 180 : lod === 1 ? 144 : 112,
    compressionLevel: 4,
  });
  await unlink(meshOptimized);
}
for (const id of ["career-timeline", "spirit-stories", "quiet-memorial"]) {
  await compressTextures(path.join(stagingRoot, `${id}.gltf`), path.join(optimizedRoot, `${id}.glb`));
}
console.log("Optimized Kobe LOD0/1/2 and murals with Meshopt/KTX2.");
