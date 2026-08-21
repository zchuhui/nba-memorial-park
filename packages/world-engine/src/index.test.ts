import { describe, expect, it, vi } from "vitest";
import { ResourceDiagnostics, ZoneResourceScope } from "./index";

describe("ZoneResourceScope", () => {
  it("disposes every tracked resource exactly once", () => {
    const diagnostics = new ResourceDiagnostics();
    const dispose = vi.fn();
    const scope = new ZoneResourceScope("park-entry", diagnostics);
    const resource = { dispose };

    scope.track(resource);
    scope.track(resource);
    expect(diagnostics.snapshot()).toEqual({ active: 1, acquired: 1, disposed: 0, scopes: 1 });

    scope.dispose();
    scope.dispose();

    expect(dispose).toHaveBeenCalledOnce();
    expect(diagnostics.snapshot()).toEqual({ active: 0, acquired: 1, disposed: 1, scopes: 0 });
  });
});
