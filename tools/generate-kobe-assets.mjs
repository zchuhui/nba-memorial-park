import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const sourceRoot = path.join(projectRoot, "assets", "source", "kobe");
const stagingRoot = path.join(projectRoot, "assets", "staging", "kobe");
const environmentMurals = [
  { id: "career-timeline", source: "career-timeline-panorama-v2.png" },
  { id: "spirit-stories", source: "spirit-stories-panorama-v2.png" },
  { id: "quiet-memorial", source: "quiet-memorial-panorama-v2.png" },
];

function createMuralGltf(imageFileName) {
  const positions = new Float32Array([-7, -3.5, 0, 7, -3.5, 0, 7, 3.5, 0, -7, 3.5, 0]);
  const normals = new Float32Array([0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1]);
  const uvs = new Float32Array([0, 0, 1, 0, 1, 1, 0, 1]);
  const indices = new Uint16Array([0, 1, 2, 0, 2, 3]);
  const binary = Buffer.concat([Buffer.from(positions.buffer), Buffer.from(normals.buffer), Buffer.from(uvs.buffer), Buffer.from(indices.buffer)]);
  return {
    asset: { version: "2.0", generator: "nba-memorial-park" },
    scene: 0,
    scenes: [{ nodes: [0], name: "kobe_mural_scene" }],
    nodes: [{ mesh: 0, name: "kobe_memorial_mural" }],
    meshes: [{ primitives: [{ attributes: { POSITION: 0, NORMAL: 1, TEXCOORD_0: 2 }, indices: 3, material: 0 }] }],
    materials: [{
      name: "mural_emissive",
      doubleSided: false,
      pbrMetallicRoughness: { baseColorTexture: { index: 0 }, metallicFactor: 0, roughnessFactor: 0.82 },
      emissiveTexture: { index: 0 },
      emissiveFactor: [0.42, 0.34, 0.22],
    }],
    textures: [{ sampler: 0, source: 0 }],
    samplers: [{ magFilter: 9729, minFilter: 9987, wrapS: 33071, wrapT: 33071 }],
    images: [{ uri: imageFileName }],
    buffers: [{ uri: `data:application/octet-stream;base64,${binary.toString("base64")}`, byteLength: binary.length }],
    bufferViews: [
      { buffer: 0, byteOffset: 0, byteLength: positions.byteLength, target: 34962 },
      { buffer: 0, byteOffset: positions.byteLength, byteLength: normals.byteLength, target: 34962 },
      { buffer: 0, byteOffset: positions.byteLength + normals.byteLength, byteLength: uvs.byteLength, target: 34962 },
      { buffer: 0, byteOffset: positions.byteLength + normals.byteLength + uvs.byteLength, byteLength: indices.byteLength, target: 34963 },
    ],
    accessors: [
      { bufferView: 0, componentType: 5126, count: 4, type: "VEC3", min: [-7, -3.5, 0], max: [7, 3.5, 0] },
      { bufferView: 1, componentType: 5126, count: 4, type: "VEC3" },
      { bufferView: 2, componentType: 5126, count: 4, type: "VEC2" },
      { bufferView: 3, componentType: 5123, count: 6, type: "SCALAR", min: [0], max: [3] },
    ],
  };
}

await mkdir(stagingRoot, { recursive: true });
for (const mural of environmentMurals) {
  const sourcePath = path.join(sourceRoot, mural.source);
  const imageName = `${mural.id}.png`;
  await readFile(sourcePath);
  await sharp(sourcePath).resize(2048, 1024, { fit: "cover" }).png({ compressionLevel: 9 }).toFile(path.join(stagingRoot, imageName));
  await writeFile(path.join(stagingRoot, `${mural.id}.gltf`), `${JSON.stringify(createMuralGltf(imageName), null, 2)}\n`);
}
console.log("Generated Kobe environment assets; Blender owns the character GLBs.");
