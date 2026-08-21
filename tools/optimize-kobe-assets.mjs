import { spawn } from "node:child_process";
import { mkdir } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { NodeIO } from "@gltf-transform/core";
import { ALL_EXTENSIONS } from "@gltf-transform/extensions";
import { ktx2 } from "ktx2-encoder/gltf-transform";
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

async function compressMural(id) {
  const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
  const document = await io.read(path.join(stagingRoot, `${id}.gltf`));
  const imageDecoder = async (buffer) => {
    const { data, info } = await sharp(buffer).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    return { data: new Uint8Array(data), width: info.width, height: info.height };
  };
  await document.transform(ktx2({
    isUASTC: true,
    generateMipmap: true,
    enableDebug: false,
    imageDecoder,
  }));
  await io.write(path.join(optimizedRoot, `${id}.glb`), document);
}

await run(["optimize", path.join(stagingRoot, "kobe-statue-lod0.glb"), path.join(optimizedRoot, "kobe-statue-lod0.glb"), "--compress", "meshopt", "--texture-compress", "false", "--flatten", "true", "--join", "true", "--simplify", "false"]);
await run(["optimize", path.join(stagingRoot, "kobe-statue-lod1.glb"), path.join(optimizedRoot, "kobe-statue-lod1.glb"), "--compress", "meshopt", "--texture-compress", "false", "--flatten", "true", "--join", "true", "--simplify", "false"]);
for (const id of ["career-timeline", "spirit-stories", "quiet-memorial"]) {
  await compressMural(id);
}
console.log("Optimized Kobe assets with Meshopt/KTX2.");
