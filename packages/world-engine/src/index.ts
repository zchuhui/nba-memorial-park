import {
  athleteCatalogSchema,
  worldManifestSchema,
  zoneManifestSchema,
  type AthleteCatalog,
  type WorldManifest,
  type ZoneManifest,
} from "@nba-memorial/contracts";

export interface DisposableResource {
  dispose(): void;
}

export interface ResourceSnapshot {
  active: number;
  acquired: number;
  disposed: number;
  scopes: number;
}

type SnapshotListener = (snapshot: ResourceSnapshot) => void;

export class ResourceDiagnostics {
  private active = 0;
  private acquired = 0;
  private disposed = 0;
  private scopes = 0;
  private readonly listeners = new Set<SnapshotListener>();

  subscribe(listener: SnapshotListener): () => void {
    this.listeners.add(listener);
    listener(this.snapshot());
    return () => this.listeners.delete(listener);
  }

  scopeOpened(): void {
    this.scopes += 1;
    this.emit();
  }

  resourceAcquired(): void {
    this.active += 1;
    this.acquired += 1;
    this.emit();
  }

  resourceDisposed(): void {
    this.active -= 1;
    this.disposed += 1;
    this.emit();
  }

  scopeClosed(): void {
    this.scopes -= 1;
    this.emit();
  }

  snapshot(): ResourceSnapshot {
    return { active: this.active, acquired: this.acquired, disposed: this.disposed, scopes: this.scopes };
  }

  private emit(): void {
    const snapshot = this.snapshot();
    this.listeners.forEach((listener) => listener(snapshot));
  }
}

export class ZoneResourceScope {
  private readonly resources = new Set<DisposableResource>();
  private closed = false;

  constructor(
    readonly zoneId: string,
    private readonly diagnostics: ResourceDiagnostics,
  ) {
    diagnostics.scopeOpened();
  }

  track<T extends DisposableResource>(resource: T): T {
    if (this.closed) throw new Error(`Zone resource scope ${this.zoneId} is already closed`);
    if (!this.resources.has(resource)) {
      this.resources.add(resource);
      this.diagnostics.resourceAcquired();
    }
    return resource;
  }

  dispose(): void {
    if (this.closed) return;
    this.closed = true;
    for (const resource of this.resources) {
      resource.dispose();
      this.diagnostics.resourceDisposed();
    }
    this.resources.clear();
    this.diagnostics.scopeClosed();
  }
}

export class ManifestRepository {
  private world: WorldManifest | undefined;
  private athleteCatalog: AthleteCatalog | undefined;
  private readonly zones = new Map<string, ZoneManifest>();
  private readonly pending = new Map<string, Promise<ZoneManifest>>();

  constructor(private readonly baseUrl = "/manifests") {}

  async loadWorld(signal?: AbortSignal): Promise<WorldManifest> {
    if (this.world) return this.world;
    const response = await fetch(`${this.baseUrl}/world.json`, { signal });
    if (!response.ok) throw new Error(`World manifest request failed: ${response.status}`);
    this.world = worldManifestSchema.parse(await response.json());
    return this.world;
  }

  async loadAthleteCatalog(signal?: AbortSignal): Promise<AthleteCatalog> {
    if (this.athleteCatalog) return this.athleteCatalog;
    const response = await fetch("/content/athletes.json", { signal });
    if (!response.ok) throw new Error(`Athlete catalog request failed: ${response.status}`);
    const catalog = athleteCatalogSchema.parse(await response.json());
    const world = await this.loadWorld(signal);
    if (catalog.releaseId !== world.releaseId) {
      throw new Error(`Athlete catalog release mismatch: expected ${world.releaseId}, got ${catalog.releaseId}`);
    }
    this.athleteCatalog = catalog;
    return catalog;
  }

  async loadZone(zoneId: string, signal?: AbortSignal): Promise<ZoneManifest> {
    const cached = this.zones.get(zoneId);
    if (cached) return cached;
    const inFlight = this.pending.get(zoneId);
    if (inFlight) return inFlight;

    const request = this.fetchZone(zoneId, signal).finally(() => this.pending.delete(zoneId));
    this.pending.set(zoneId, request);
    return request;
  }

  hasZone(zoneId: string): boolean {
    return this.zones.has(zoneId);
  }

  private async fetchZone(zoneId: string, signal?: AbortSignal): Promise<ZoneManifest> {
    const world = await this.loadWorld(signal);
    const entry = world.zones.find((zone) => zone.id === zoneId);
    if (!entry) throw new Error(`Unknown zone: ${zoneId}`);
    const response = await fetch(entry.manifestUrl, { signal });
    if (!response.ok) throw new Error(`Zone manifest request failed: ${response.status}`);
    const manifest = zoneManifestSchema.parse(await response.json());
    if (manifest.releaseId !== world.releaseId) {
      throw new Error(`Release mismatch for ${zoneId}: expected ${world.releaseId}, got ${manifest.releaseId}`);
    }
    this.zones.set(zoneId, manifest);
    return manifest;
  }
}
