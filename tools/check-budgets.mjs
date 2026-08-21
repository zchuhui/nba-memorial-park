import { loadManifests } from "./manifest-utils.mjs";

const limits = {
  mobileCritical: 4 * 1024 * 1024,
  mobileTotal: 18 * 1024 * 1024,
};
const { zones } = await loadManifests();
const errors = [];

for (const manifest of zones) {
  const critical = manifest.zone.bundles
    .filter((bundle) => bundle.priority === "critical" && bundle.profile !== "desktop")
    .reduce((total, bundle) => total + bundle.byteSize, 0);
  const total = manifest.zone.bundles
    .filter((bundle) => bundle.profile !== "desktop")
    .reduce((sum, bundle) => sum + bundle.byteSize, 0);
  if (critical > limits.mobileCritical) errors.push(`${manifest.zone.id}: critical ${(critical / 1024 / 1024).toFixed(2)} MB exceeds 4 MB`);
  if (total > limits.mobileTotal) errors.push(`${manifest.zone.id}: total ${(total / 1024 / 1024).toFixed(2)} MB exceeds 18 MB`);
  console.log(`${manifest.zone.id}: critical=${critical} bytes total=${total} bytes`);
}

if (errors.length > 0) {
  console.error(errors.map((error) => `- ${error}`).join("\n"));
  process.exitCode = 1;
}
