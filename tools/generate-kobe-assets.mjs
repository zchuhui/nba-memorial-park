import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";
import * as THREE from "three";
import { GLTFExporter } from "three/examples/jsm/exporters/GLTFExporter.js";

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const sourceRoot = path.join(projectRoot, "assets", "source", "kobe");
const stagingRoot = path.join(projectRoot, "assets", "staging", "kobe");
const environmentMurals = [
  { id: "career-timeline", source: "career-timeline-panorama-v2.png" },
  { id: "spirit-stories", source: "spirit-stories-panorama-v2.png" },
  { id: "quiet-memorial", source: "quiet-memorial-panorama-v2.png" },
];

class NodeFileReader {
  result = null;
  error = null;
  onloadend = null;

  readAsArrayBuffer(blob) {
    blob.arrayBuffer()
      .then((buffer) => {
        this.result = buffer;
        this.onloadend?.({ target: this });
      })
      .catch((error) => {
        this.error = error;
        this.onloadend?.({ target: this });
      });
  }

  readAsDataURL(blob) {
    blob.arrayBuffer()
      .then((buffer) => {
        const mime = blob.type || "application/octet-stream";
        this.result = `data:${mime};base64,${Buffer.from(buffer).toString("base64")}`;
        this.onloadend?.({ target: this });
      })
      .catch((error) => {
        this.error = error;
        this.onloadend?.({ target: this });
      });
  }
}

globalThis.FileReader = NodeFileReader;

function createLimb(group, name, start, end, radius, material, radialSegments) {
  const startVector = new THREE.Vector3(...start);
  const endVector = new THREE.Vector3(...end);
  const direction = endVector.clone().sub(startVector);
  const geometry = new THREE.CapsuleGeometry(radius, Math.max(0.05, direction.length() - radius * 2), 4, radialSegments);
  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = name;
  mesh.position.copy(startVector).add(endVector).multiplyScalar(0.5);
  mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), direction.normalize());
  mesh.castShadow = true;
  group.add(mesh);
}

function addJerseyNumber(group, material, z, rotationY) {
  const number = new THREE.Group();
  number.name = z > 0 ? "number_24_front" : "number_24_back";
  number.position.set(0, 3.42, z);
  number.rotation.y = rotationY;
  const horizontal = new THREE.BoxGeometry(0.25, 0.045, 0.025);
  const vertical = new THREE.BoxGeometry(0.045, 0.25, 0.025);
  const bars = [
    [-0.22, 0.28, horizontal], [-0.12, 0.16, vertical], [-0.22, 0.02, horizontal], [-0.32, -0.11, vertical], [-0.22, -0.24, horizontal],
    [0.15, 0.16, vertical], [0.35, 0.16, vertical], [0.25, 0.02, horizontal], [0.35, -0.11, vertical],
  ];
  bars.forEach(([x, y, geometry], index) => {
    const bar = new THREE.Mesh(geometry, material);
    bar.name = `number_bar_${index}`;
    bar.position.set(x, y, 0);
    number.add(bar);
  });
  group.add(number);
}

function createStatue(lod) {
  const high = lod === 0;
  const radialSegments = high ? 20 : 10;
  const sphereSegments = high ? 32 : 16;
  const scene = new THREE.Scene();
  scene.name = `kobe_memorial_statue_lod${lod}`;

  const bronze = new THREE.MeshStandardMaterial({ name: "memorial_bronze", color: 0x9d7334, metalness: 0.82, roughness: 0.28 });
  const darkBronze = new THREE.MeshStandardMaterial({ name: "shadow_bronze", color: 0x342718, metalness: 0.68, roughness: 0.4 });
  const purple = new THREE.MeshStandardMaterial({ name: "jersey_purple", color: 0x32135f, metalness: 0.35, roughness: 0.42 });
  const gold = new THREE.MeshStandardMaterial({ name: "championship_gold", color: 0xd3a546, emissive: 0x432701, emissiveIntensity: 0.24, metalness: 0.78, roughness: 0.22 });
  const basketball = new THREE.MeshStandardMaterial({ name: "basketball", color: 0xb95b20, roughness: 0.62, metalness: 0.05 });

  const monument = new THREE.Group();
  monument.name = "sculpture_root";

  const plinth = new THREE.Mesh(new THREE.CylinderGeometry(1.62, 1.86, 0.62, radialSegments), darkBronze);
  plinth.name = "memorial_plinth";
  plinth.position.y = 0.31;
  plinth.castShadow = true;
  plinth.receiveShadow = true;
  monument.add(plinth);

  const ringBase = new THREE.Mesh(new THREE.TorusGeometry(1.45, 0.06, 6, radialSegments), gold);
  ringBase.name = "eternal_ring";
  ringBase.rotation.x = Math.PI / 2;
  ringBase.position.y = 0.64;
  monument.add(ringBase);

  createLimb(monument, "left_lower_leg", [-0.32, 0.78, 0.02], [-0.54, 1.58, -0.02], 0.18, bronze, radialSegments);
  createLimb(monument, "left_upper_leg", [-0.54, 1.58, -0.02], [-0.36, 2.58, 0], 0.24, bronze, radialSegments);
  createLimb(monument, "right_lower_leg", [0.77, 1.02, 0.48], [0.7, 1.78, 0.28], 0.17, bronze, radialSegments);
  createLimb(monument, "right_upper_leg", [0.7, 1.78, 0.28], [0.35, 2.58, 0], 0.24, bronze, radialSegments);

  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.61, 0.95, 6, radialSegments), purple);
  torso.name = "number_24_torso";
  torso.position.set(0, 3.33, 0);
  torso.scale.set(1, 1, 0.66);
  torso.rotation.z = -0.08;
  torso.castShadow = true;
  monument.add(torso);

  const jerseyHem = new THREE.Mesh(new THREE.TorusGeometry(0.48, 0.045, 6, radialSegments), gold);
  jerseyHem.name = "jersey_gold_hem";
  jerseyHem.rotation.x = Math.PI / 2;
  jerseyHem.position.set(0, 2.84, 0);
  monument.add(jerseyHem);

  const collar = new THREE.Mesh(new THREE.TorusGeometry(0.21, 0.035, 6, radialSegments), gold);
  collar.name = "jersey_collar";
  collar.rotation.x = Math.PI / 2;
  collar.position.set(-0.03, 4.02, 0.02);
  monument.add(collar);

  addJerseyNumber(monument, gold, 0.43, 0);
  addJerseyNumber(monument, gold, -0.43, Math.PI);

  const leftShort = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.27, 0.62, radialSegments), purple);
  leftShort.name = "left_short";
  leftShort.position.set(-0.3, 2.62, 0);
  leftShort.rotation.z = -0.08;
  monument.add(leftShort);
  const rightShort = leftShort.clone();
  rightShort.name = "right_short";
  rightShort.position.x = 0.3;
  rightShort.rotation.z = 0.08;
  monument.add(rightShort);

  const waistBand = new THREE.Mesh(new THREE.TorusGeometry(0.5, 0.06, 6, radialSegments), gold);
  waistBand.name = "gold_waist_detail";
  waistBand.rotation.x = Math.PI / 2;
  waistBand.position.set(0, 2.78, 0);
  monument.add(waistBand);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.34, sphereSegments, Math.max(8, sphereSegments / 2)), bronze);
  head.name = "portrait_head";
  head.position.set(-0.04, 4.48, 0.02);
  head.scale.set(0.84, 1.05, 0.9);
  head.castShadow = true;
  monument.add(head);

  const leftEar = new THREE.Mesh(new THREE.SphereGeometry(0.085, 12, 8), bronze);
  leftEar.name = "left_ear";
  leftEar.position.set(-0.31, 4.49, 0.02);
  leftEar.scale.set(0.55, 1, 0.65);
  monument.add(leftEar);
  const rightEar = leftEar.clone();
  rightEar.name = "right_ear";
  rightEar.position.x = 0.23;
  monument.add(rightEar);
  if (high) {
    const nose = new THREE.Mesh(new THREE.ConeGeometry(0.075, 0.2, 10), bronze);
    nose.name = "portrait_nose";
    nose.position.set(-0.04, 4.48, 0.31);
    nose.rotation.x = Math.PI / 2;
    monument.add(nose);
    const brow = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.035, 0.04), darkBronze);
    brow.name = "portrait_brow";
    brow.position.set(-0.04, 4.59, 0.305);
    monument.add(brow);
    const mouth = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.018, 0.025), darkBronze);
    mouth.name = "portrait_mouth";
    mouth.position.set(-0.04, 4.37, 0.31);
    monument.add(mouth);
  }

  createLimb(monument, "left_upper_arm", [-0.55, 3.82, 0], [-0.84, 4.46, 0.02], 0.17, bronze, radialSegments);
  createLimb(monument, "left_forearm", [-0.84, 4.46, 0.02], [-0.5, 5.13, 0.02], 0.14, bronze, radialSegments);
  createLimb(monument, "right_upper_arm", [0.53, 3.82, 0], [0.9, 4.5, 0.04], 0.18, bronze, radialSegments);
  createLimb(monument, "right_forearm", [0.9, 4.5, 0.04], [0.48, 5.16, 0.03], 0.14, bronze, radialSegments);

  const leftHand = new THREE.Mesh(new THREE.SphereGeometry(0.17, sphereSegments, Math.max(8, sphereSegments / 2)), bronze);
  leftHand.name = "left_hand";
  leftHand.position.set(-0.5, 5.15, 0.03);
  leftHand.scale.set(0.72, 1.12, 0.58);
  monument.add(leftHand);
  const rightHand = leftHand.clone();
  rightHand.name = "right_hand";
  rightHand.position.x = 0.48;
  monument.add(rightHand);

  const ball = new THREE.Mesh(new THREE.SphereGeometry(0.42, sphereSegments, Math.max(8, sphereSegments / 2)), basketball);
  ball.name = "basketball_focus";
  ball.position.set(0, 5.48, 0.04);
  ball.castShadow = true;
  monument.add(ball);

  if (high) {
    for (const rotation of [[Math.PI / 2, 0, 0], [0, Math.PI / 2, 0], [0, 0, Math.PI / 2]]) {
      const seam = new THREE.Mesh(new THREE.TorusGeometry(0.425, 0.012, 5, radialSegments), darkBronze);
      seam.name = "basketball_seam";
      seam.position.copy(ball.position);
      seam.rotation.set(...rotation);
      monument.add(seam);
    }
  }

  const leftShoe = new THREE.Mesh(new THREE.CapsuleGeometry(0.2, 0.42, 4, radialSegments), darkBronze);
  leftShoe.name = "left_shoe";
  leftShoe.position.set(-0.42, 0.66, 0.22);
  leftShoe.rotation.x = Math.PI / 2;
  leftShoe.rotation.z = -0.18;
  leftShoe.scale.set(1, 1, 0.68);
  monument.add(leftShoe);
  const rightShoe = leftShoe.clone();
  rightShoe.name = "right_shoe";
  rightShoe.position.set(0.82, 0.9, 0.68);
  rightShoe.rotation.z = 0.08;
  monument.add(rightShoe);

  for (let index = 0; index < 5; index += 1) {
    const halo = new THREE.Mesh(new THREE.TorusGeometry(0.34, 0.035, 5, radialSegments), gold);
    halo.name = `championship_halo_${index + 1}`;
    halo.position.set((index - 2) * 0.88, 3.2 + Math.abs(index - 2) * 0.22, -0.72);
    monument.add(halo);
  }

  scene.add(monument);
  scene.updateMatrixWorld(true);
  return scene;
}

async function exportBinary(scene, outputPath) {
  const exporter = new GLTFExporter();
  const result = await exporter.parseAsync(scene, {
    binary: true,
    onlyVisible: true,
    trs: false,
  });
  if (!(result instanceof ArrayBuffer)) throw new Error("Expected binary GLB export");
  await writeFile(outputPath, Buffer.from(result));
}

function createMuralGltf(imageFileName) {
  const positions = new Float32Array([-7, -3.5, 0, 7, -3.5, 0, 7, 3.5, 0, -7, 3.5, 0]);
  const normals = new Float32Array([0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1]);
  const uvs = new Float32Array([0, 0, 1, 0, 1, 1, 0, 1]);
  const indices = new Uint16Array([0, 1, 2, 0, 2, 3]);
  const binary = Buffer.concat([
    Buffer.from(positions.buffer),
    Buffer.from(normals.buffer),
    Buffer.from(uvs.buffer),
    Buffer.from(indices.buffer),
  ]);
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
await exportBinary(createStatue(0), path.join(stagingRoot, "kobe-statue-lod0.glb"));
await exportBinary(createStatue(1), path.join(stagingRoot, "kobe-statue-lod1.glb"));
for (const mural of environmentMurals) {
  const sourcePath = path.join(sourceRoot, mural.source);
  const imageName = `${mural.id}.png`;
  await readFile(sourcePath);
  await sharp(sourcePath).resize(2048, 1024, { fit: "cover" }).png({ compressionLevel: 9 }).toFile(path.join(stagingRoot, imageName));
  await writeFile(path.join(stagingRoot, `${mural.id}.gltf`), `${JSON.stringify(createMuralGltf(imageName), null, 2)}\n`);
}
console.log("Generated Kobe source assets in assets/staging/kobe.");
