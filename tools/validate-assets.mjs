import path from "node:path";
import { loadManifests, inspectAsset, readJson, webPublicRoot } from "./manifest-utils.mjs";

const checksumPattern = /^sha256:[a-f0-9]{64}$/;
const { world, zones } = await loadManifests();
const errors = [];
const knownZones = new Set(world.zones.map((zone) => zone.id));
const athleteCatalog = await readJson(path.join(webPublicRoot, "content", "athletes.json"));

if (athleteCatalog.releaseId !== world.releaseId) errors.push("athlete catalog: releaseId mismatch");
if (!Array.isArray(athleteCatalog.athletes) || athleteCatalog.athletes.length === 0) {
  errors.push("athlete catalog: athletes must be a non-empty array");
} else {
  const athleteIds = new Set();
  for (const athlete of athleteCatalog.athletes) {
    if (athleteIds.has(athlete.id)) errors.push(`athlete catalog: duplicate id ${athlete.id}`);
    athleteIds.add(athlete.id);
    if (athlete.status === "open" && (!athlete.zoneId || !knownZones.has(athlete.zoneId))) {
      errors.push(`athlete catalog/${athlete.id}: open venue must reference a known zone`);
    }
  }
}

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
  const exhibitIds = new Set();
  for (const exhibit of zone.exhibits ?? []) {
    if (exhibitIds.has(exhibit.id)) errors.push(`${zone.id}: duplicate exhibit ${exhibit.id}`);
    exhibitIds.add(exhibit.id);
  }
  for (const exhibit of zone.exhibits ?? []) {
    if (exhibit.unlockAfter && !exhibitIds.has(exhibit.unlockAfter)) {
      errors.push(`${zone.id}/${exhibit.id}: unknown unlock prerequisite ${exhibit.unlockAfter}`);
    }
  }
  for (const bundle of zone.bundles) {
    for (const dependency of bundle.dependencies ?? []) {
      if (!bundleIds.has(dependency)) errors.push(`${zone.id}/${bundle.id}: unknown dependency ${dependency}`);
    }
  }
}

if (errors.length > 0) {
  console.error(errors.map((error) => `- ${error}`).join("\n"));
  process.exitCode = 1;
} else {
  console.log(`Validated ${zones.length} zone manifests and ${athleteCatalog.athletes.length} athlete venues for ${world.releaseId}.`);
}
