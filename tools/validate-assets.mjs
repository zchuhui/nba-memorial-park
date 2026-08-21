import { loadManifests, inspectAsset } from "./manifest-utils.mjs";

const checksumPattern = /^sha256:[a-f0-9]{64}$/;
const { world, zones } = await loadManifests();
const errors = [];
const knownZones = new Set(world.zones.map((zone) => zone.id));

for (const zoneManifest of zones) {
  const zone = zoneManifest.zone;
  if (!knownZones.has(zone.id)) errors.push(`${zone.id}: missing from world manifest`);
  if (zoneManifest.releaseId !== world.releaseId) errors.push(`${zone.id}: releaseId mismatch`);

  const bundleIds = new Set();
  for (const bundle of zone.bundles) {
    if (bundleIds.has(bundle.id)) errors.push(`${zone.id}: duplicate bundle ${bundle.id}`);
    bundleIds.add(bundle.id);
    if (!checksumPattern.test(bundle.checksum)) errors.push(`${zone.id}/${bundle.id}: invalid checksum`);
    if (bundle.kind === "procedural") continue;
    try {
      const actual = await inspectAsset(bundle.url);
      if (actual.byteSize !== bundle.byteSize) errors.push(`${zone.id}/${bundle.id}: byteSize mismatch`);
      if (actual.checksum !== bundle.checksum) errors.push(`${zone.id}/${bundle.id}: checksum mismatch`);
    } catch (error) {
      errors.push(`${zone.id}/${bundle.id}: ${error instanceof Error ? error.message : String(error)}`);
    }
  }

  for (const exit of zone.exits) {
    if (!knownZones.has(exit.to)) errors.push(`${zone.id}: exit references unknown zone ${exit.to}`);
  }
}

if (errors.length > 0) {
  console.error(errors.map((error) => `- ${error}`).join("\n"));
  process.exitCode = 1;
} else {
  console.log(`Validated ${zones.length} zone manifests for ${world.releaseId}.`);
}
