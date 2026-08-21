import { z } from "zod";

export const localeSchema = z.enum(["zh-CN", "en-US"]);
export type Locale = z.infer<typeof localeSchema>;

export const localizedTextSchema = z.object({
  "zh-CN": z.string().min(1),
  "en-US": z.string().min(1).optional(),
});
export type LocalizedText = z.infer<typeof localizedTextSchema>;

const vector3Schema = z.tuple([z.number(), z.number(), z.number()]);

export const resourceBundleSchema = z.object({
  id: z.string().min(1),
  priority: z.enum(["critical", "near", "optional"]),
  kind: z.enum(["procedural", "glb", "audio", "video"]),
  url: z.string().min(1),
  byteSize: z.number().int().nonnegative(),
  checksum: z.string().regex(/^sha256:[a-f0-9]{64}$/),
  fallback: z.string().min(1).optional(),
  dependencies: z.array(z.string().min(1)).default([]),
});

export const storyCueSchema = z.object({
  at: z.number().nonnegative(),
  text: localizedTextSchema,
});

export const exhibitSchema = z.object({
  id: z.string().min(1),
  placementId: z.string().min(1),
  type: z.enum(["sculpture", "timeline", "memorial"]),
  title: localizedTextSchema,
  prompt: localizedTextSchema,
  story: z.object({
    heading: localizedTextSchema,
    durationSeconds: z.number().positive(),
    cues: z.array(storyCueSchema).min(1),
  }),
});

export const zoneManifestSchema = z.object({
  schemaVersion: z.literal(1),
  releaseId: z.string().min(1),
  worldVersion: z.string().min(1),
  minClientVersion: z.string().min(1),
  zone: z.object({
    id: z.string().min(1),
    title: localizedTextSchema,
    spawn: vector3Schema,
    bounds: z.object({ min: vector3Schema, max: vector3Schema }),
    bundles: z.array(resourceBundleSchema),
    exits: z.array(
      z.object({
        to: z.string().min(1),
        trigger: z.string().min(1),
        prefetchAt: z.number().positive(),
        position: vector3Schema,
      }),
    ),
    qualityProfiles: z.object({
      mobile: z.object({ pixelRatioMax: z.number().positive(), shadows: z.boolean() }),
      desktop: z.object({ pixelRatioMax: z.number().positive(), shadows: z.boolean() }),
    }),
    exhibits: z.array(exhibitSchema).default([]),
  }),
});
export type ZoneManifest = z.infer<typeof zoneManifestSchema>;
export type Exhibit = z.infer<typeof exhibitSchema>;

export const worldManifestSchema = z.object({
  schemaVersion: z.literal(1),
  releaseId: z.string().min(1),
  worldVersion: z.string().min(1),
  entryZoneId: z.string().min(1),
  zones: z.array(z.object({ id: z.string().min(1), manifestUrl: z.string().min(1) })).min(1),
});
export type WorldManifest = z.infer<typeof worldManifestSchema>;

export function pickLocale(value: LocalizedText, locale: Locale): string {
  return value[locale] ?? value["zh-CN"];
}
