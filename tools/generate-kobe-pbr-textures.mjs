import { mkdir } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const outputRoot = path.join(projectRoot, "assets", "source", "kobe", "textures");
await mkdir(outputRoot, { recursive: true });

const size = 1024;
const weave = [];
for (let offset = -size; offset < size * 2; offset += 12) {
  weave.push(`<path d="M ${offset} 0 L ${offset + size} ${size}" stroke="#6d50a2" stroke-width="2" opacity="0.22"/>`);
  weave.push(`<path d="M ${offset + size} 0 L ${offset} ${size}" stroke="#13052e" stroke-width="1" opacity="0.2"/>`);
}
const jerseySvg = `<svg width="${size}" height="${size}" xmlns="http://www.w3.org/2000/svg"><rect width="100%" height="100%" fill="#28105a"/>${weave.join("")}</svg>`;
await sharp(Buffer.from(jerseySvg)).png({ compressionLevel: 9 }).toFile(path.join(outputRoot, "jersey-basecolor.png"));

const normalWeave = [];
for (let offset = -size; offset < size * 2; offset += 12) {
  normalWeave.push(`<path d="M ${offset} 0 L ${offset + size} ${size}" stroke="#8a78ff" stroke-width="2" opacity="0.42"/>`);
  normalWeave.push(`<path d="M ${offset + size} 0 L ${offset} ${size}" stroke="#7688ff" stroke-width="2" opacity="0.36"/>`);
}
const normalSvg = `<svg width="${size}" height="${size}" xmlns="http://www.w3.org/2000/svg"><rect width="100%" height="100%" fill="#8080ff"/>${normalWeave.join("")}</svg>`;
await sharp(Buffer.from(normalSvg)).png({ compressionLevel: 9 }).toFile(path.join(outputRoot, "jersey-normal.png"));
await sharp({ create: { width: size, height: size, channels: 3, background: "#c9c9c9" } }).png().toFile(path.join(outputRoot, "jersey-roughness.png"));

let seed = 24;
const random = () => {
  seed = (seed * 1664525 + 1013904223) >>> 0;
  return seed / 0xffffffff;
};
const pebbles = [];
for (let index = 0; index < 6200; index += 1) {
  const x = Math.round(random() * size);
  const y = Math.round(random() * size);
  const radius = 0.7 + random() * 1.8;
  pebbles.push(`<circle cx="${x}" cy="${y}" r="${radius.toFixed(2)}" fill="#d47635" opacity="${(0.22 + random() * 0.28).toFixed(2)}"/>`);
}
const ballSvg = `<svg width="${size}" height="${size}" xmlns="http://www.w3.org/2000/svg"><rect width="100%" height="100%" fill="#a94c1f"/>${pebbles.join("")}</svg>`;
await sharp(Buffer.from(ballSvg)).png({ compressionLevel: 9 }).toFile(path.join(outputRoot, "basketball-basecolor.png"));
const ballNormalSvg = `<svg width="${size}" height="${size}" xmlns="http://www.w3.org/2000/svg"><rect width="100%" height="100%" fill="#8080ff"/>${pebbles.map((circle) => circle.replace(/fill="#[0-9a-f]+"/i, 'fill="#8585ff"')).join("")}</svg>`;
await sharp(Buffer.from(ballNormalSvg)).png({ compressionLevel: 9 }).toFile(path.join(outputRoot, "basketball-normal.png"));
await sharp({ create: { width: size, height: size, channels: 3, background: "#dedede" } }).png().toFile(path.join(outputRoot, "basketball-roughness.png"));

console.log("Generated Kobe jersey and basketball PBR textures.");
