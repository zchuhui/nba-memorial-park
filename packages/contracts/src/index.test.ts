import { describe, expect, it } from "vitest";
import { athleteCatalogSchema, pickLocale, zoneManifestSchema } from "./index";

const checksum = `sha256:${"a".repeat(64)}`;

describe("zoneManifestSchema", () => {
  it("accepts a version-locked manifest", () => {
    const manifest = zoneManifestSchema.parse({
      schemaVersion: 1,
      releaseId: "release-graybox-001",
      worldVersion: "2026.08.1",
      minClientVersion: "0.1.0",
      zone: {
        id: "park-entry",
        title: { "zh-CN": "入口" },
        spawn: [0, 1, 8],
        bounds: { min: [-12, 0, -12], max: [12, 8, 12] },
        bundles: [
          {
            id: "shell",
            priority: "critical",
            kind: "procedural",
            url: "procedural://park-entry",
            byteSize: 0,
            checksum,
            dependencies: [],
          },
        ],
        exits: [],
        qualityProfiles: {
          mobile: { pixelRatioMax: 1.25, shadows: false },
          desktop: { pixelRatioMax: 1.75, shadows: true },
        },
        exhibits: [],
      },
    });

    expect(manifest.releaseId).toBe("release-graybox-001");
  });

  it("rejects a manifest without a valid content checksum", () => {
    expect(() =>
      zoneManifestSchema.parse({
        schemaVersion: 1,
        releaseId: "release-graybox-001",
        worldVersion: "2026.08.1",
        minClientVersion: "0.1.0",
        zone: {
          id: "bad",
          title: { "zh-CN": "坏数据" },
          spawn: [0, 1, 0],
          bounds: { min: [-1, 0, -1], max: [1, 1, 1] },
          bundles: [
            {
              id: "bad",
              priority: "critical",
              kind: "glb",
              url: "/bad.glb",
              byteSize: 12,
              checksum: "missing-prefix",
            },
          ],
          exits: [],
          qualityProfiles: {
            mobile: { pixelRatioMax: 1, shadows: false },
            desktop: { pixelRatioMax: 1, shadows: false },
          },
        },
      }),
    ).toThrow();
  });
});

describe("pickLocale", () => {
  it("falls back to Simplified Chinese", () => {
    expect(pickLocale({ "zh-CN": "纪念馆" }, "en-US")).toBe("纪念馆");
  });
});

describe("athleteCatalogSchema", () => {
  it("accepts an open venue and preserves its zone mapping", () => {
    const catalog = athleteCatalogSchema.parse({
      schemaVersion: 1,
      releaseId: "release-graybox-001",
      athletes: [{
        id: "kobe-bryant",
        slug: "kobe-bryant",
        displayName: { "zh-CN": "科比·布莱恩特", "en-US": "Kobe Bryant" },
        legacy: { "zh-CN": "曼巴精神", "en-US": "Mamba Mentality" },
        number: "24",
        accent: "#FDB927",
        status: "open",
        zoneId: "memorial-gallery",
      }],
    });

    expect(catalog.athletes[0]?.zoneId).toBe("memorial-gallery");
  });
});
