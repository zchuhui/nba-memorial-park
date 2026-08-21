import { useEffect, useMemo, useRef } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { CapsuleCollider, CuboidCollider, Physics, RigidBody, type RapierRigidBody } from "@react-three/rapier";
import * as THREE from "three";
import type { ZoneManifest } from "@nba-memorial/contracts";
import { ResourceDiagnostics, ZoneResourceScope } from "@nba-memorial/world-engine";
import { getMovement, resetMovement, setMovement } from "./controls";

type Vector3Tuple = [number, number, number];

interface WorldExperienceProps {
  manifest: ZoneManifest;
  diagnostics: ResourceDiagnostics;
  autoTarget?: Vector3Tuple;
  reducedMotion: boolean;
  onNearExit: (near: boolean) => void;
  onNearExhibit: (near: boolean) => void;
  onPrefetch: (zoneId: string) => void;
  onTourReached: () => void;
  onExhibitOpen: () => void;
  onRuntimeMessage: (message: string) => void;
}

interface OwnedZoneResources {
  floorGeometry: THREE.BoxGeometry;
  floorMaterial: THREE.MeshStandardMaterial;
  structureGeometry: THREE.BoxGeometry;
  structureMaterial: THREE.MeshStandardMaterial;
  accentMaterial: THREE.MeshStandardMaterial;
  sculptureGeometry: THREE.IcosahedronGeometry;
  sculptureMaterial: THREE.MeshPhysicalMaterial;
  scope: ZoneResourceScope;
}

function createZoneResources(zoneId: string, diagnostics: ResourceDiagnostics): OwnedZoneResources {
  const scope = new ZoneResourceScope(zoneId, diagnostics);
  const gallery = zoneId === "memorial-gallery";
  return {
    floorGeometry: scope.track(new THREE.BoxGeometry(gallery ? 20 : 24, 0.2, gallery ? 22 : 26)),
    floorMaterial: scope.track(
      new THREE.MeshStandardMaterial({ color: gallery ? "#121622" : "#20283a", roughness: 0.82, metalness: 0.12 }),
    ),
    structureGeometry: scope.track(new THREE.BoxGeometry(1, 1, 1)),
    structureMaterial: scope.track(
      new THREE.MeshStandardMaterial({ color: gallery ? "#242a39" : "#44506a", roughness: 0.74 }),
    ),
    accentMaterial: scope.track(
      new THREE.MeshStandardMaterial({ color: gallery ? "#d8a84e" : "#87a8ff", emissive: gallery ? "#7b4d08" : "#1c3f8c", emissiveIntensity: 0.9 }),
    ),
    sculptureGeometry: scope.track(new THREE.IcosahedronGeometry(1.45, 2)),
    sculptureMaterial: scope.track(
      new THREE.MeshPhysicalMaterial({ color: "#d8b56a", metalness: 0.72, roughness: 0.28, clearcoat: 0.35 }),
    ),
    scope,
  };
}

function ZoneGeometry({
  manifest,
  diagnostics,
  onExhibitOpen,
}: Pick<WorldExperienceProps, "manifest" | "diagnostics" | "onExhibitOpen">) {
  const resources = useMemo(() => createZoneResources(manifest.zone.id, diagnostics), [diagnostics, manifest.zone.id]);

  useEffect(() => () => resources.scope.dispose(), [resources]);

  if (manifest.zone.id === "park-entry") {
    return (
      <group dispose={null}>
        <mesh geometry={resources.floorGeometry} material={resources.floorMaterial} position={[0, -0.1, 0]} receiveShadow />
        {[-8, -4, 4, 8].map((x) => (
          <mesh key={x} geometry={resources.structureGeometry} material={resources.structureMaterial} position={[x, 1.3, -1]} scale={[0.6, 2.6, 0.6]} castShadow />
        ))}
        <mesh geometry={resources.structureGeometry} material={resources.structureMaterial} position={[-3, 2.5, -9]} scale={[1, 5, 1]} castShadow />
        <mesh geometry={resources.structureGeometry} material={resources.structureMaterial} position={[3, 2.5, -9]} scale={[1, 5, 1]} castShadow />
        <mesh geometry={resources.structureGeometry} material={resources.accentMaterial} position={[0, 4.6, -9]} scale={[7, 0.45, 1]} castShadow />
        <mesh geometry={resources.structureGeometry} material={resources.accentMaterial} position={[0, 1.8, -9.45]} scale={[4.5, 3.4, 0.08]} />
      </group>
    );
  }

  return (
    <group dispose={null}>
      <mesh geometry={resources.floorGeometry} material={resources.floorMaterial} position={[0, -0.1, 0]} receiveShadow />
      <mesh geometry={resources.structureGeometry} material={resources.structureMaterial} position={[0, 3, -11]} scale={[20, 6, 0.3]} receiveShadow />
      <mesh geometry={resources.structureGeometry} material={resources.structureMaterial} position={[-10, 3, 0]} scale={[0.3, 6, 22]} receiveShadow />
      <mesh geometry={resources.structureGeometry} material={resources.structureMaterial} position={[10, 3, 0]} scale={[0.3, 6, 22]} receiveShadow />
      <mesh geometry={resources.structureGeometry} material={resources.structureMaterial} position={[0, 0.4, -4]} scale={[3.6, 0.8, 3.6]} castShadow />
      <mesh
        geometry={resources.sculptureGeometry}
        material={resources.sculptureMaterial}
        position={[0, 2.2, -4]}
        scale={[0.72, 1.35, 0.72]}
        castShadow
        onClick={(event) => {
          event.stopPropagation();
          onExhibitOpen();
        }}
      />
      <mesh geometry={resources.structureGeometry} material={resources.accentMaterial} position={[0, 0.05, 9.4]} scale={[5, 0.08, 1]} />
    </group>
  );
}

function ZoneColliders({ manifest }: { manifest: ZoneManifest }) {
  const { min, max } = manifest.zone.bounds;
  const width = max[0] - min[0];
  const depth = max[2] - min[2];
  return (
    <RigidBody type="fixed" colliders={false}>
      <CuboidCollider args={[width / 2, 0.1, depth / 2]} position={[0, -0.1, 0]} />
      <CuboidCollider args={[width / 2, 2.5, 0.15]} position={[0, 2.5, min[2]]} />
      <CuboidCollider args={[width / 2, 2.5, 0.15]} position={[0, 2.5, max[2]]} />
      <CuboidCollider args={[0.15, 2.5, depth / 2]} position={[min[0], 2.5, 0]} />
      <CuboidCollider args={[0.15, 2.5, depth / 2]} position={[max[0], 2.5, 0]} />
      {manifest.zone.id === "memorial-gallery" && <CuboidCollider args={[1.8, 0.4, 1.8]} position={[0, 0.4, -4]} />}
    </RigidBody>
  );
}

interface PlayerControllerProps extends Pick<WorldExperienceProps, "autoTarget" | "onNearExit" | "onNearExhibit" | "onPrefetch" | "onTourReached"> {
  manifest: ZoneManifest;
}

function PlayerController({ manifest, autoTarget, onNearExit, onNearExhibit, onPrefetch, onTourReached }: PlayerControllerProps) {
  const body = useRef<RapierRigidBody>(null);
  const yaw = useRef(0);
  const pitch = useRef(-0.04);
  const lastTouch = useRef<{ id: number; x: number; y: number } | undefined>(undefined);
  const proximity = useRef({ exit: false, exhibit: false, prefetched: false, tourReached: false });
  const { camera, gl } = useThree();

  useEffect(() => {
    const keyMap: Record<string, Parameters<typeof setMovement>[0]> = {
      KeyW: "forward",
      ArrowUp: "forward",
      KeyS: "backward",
      ArrowDown: "backward",
      KeyA: "left",
      ArrowLeft: "left",
      KeyD: "right",
      ArrowRight: "right",
    };
    const onKey = (event: KeyboardEvent, active: boolean) => {
      const direction = keyMap[event.code];
      if (direction) setMovement(direction, active);
    };
    const onKeyDown = (event: KeyboardEvent) => onKey(event, true);
    const onKeyUp = (event: KeyboardEvent) => onKey(event, false);
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    return () => {
      resetMovement();
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
    };
  }, []);

  useEffect(() => {
    const canvas = gl.domElement;
    const requestLock = () => {
      if (window.matchMedia("(pointer: fine)").matches && document.pointerLockElement !== canvas) {
        void canvas.requestPointerLock();
      }
    };
    const onMouseMove = (event: MouseEvent) => {
      if (document.pointerLockElement !== canvas) return;
      yaw.current -= event.movementX * 0.0022;
      pitch.current = THREE.MathUtils.clamp(pitch.current - event.movementY * 0.0018, -1.15, 1.15);
    };
    const onPointerDown = (event: PointerEvent) => {
      if (event.pointerType === "touch") lastTouch.current = { id: event.pointerId, x: event.clientX, y: event.clientY };
    };
    const onPointerMove = (event: PointerEvent) => {
      const touch = lastTouch.current;
      if (!touch || touch.id !== event.pointerId) return;
      yaw.current -= (event.clientX - touch.x) * 0.006;
      pitch.current = THREE.MathUtils.clamp(pitch.current - (event.clientY - touch.y) * 0.004, -1.05, 1.05);
      lastTouch.current = { id: event.pointerId, x: event.clientX, y: event.clientY };
    };
    const onPointerUp = (event: PointerEvent) => {
      if (lastTouch.current?.id === event.pointerId) lastTouch.current = undefined;
    };
    canvas.addEventListener("click", requestLock);
    canvas.addEventListener("pointerdown", onPointerDown);
    canvas.addEventListener("pointermove", onPointerMove);
    canvas.addEventListener("pointerup", onPointerUp);
    document.addEventListener("mousemove", onMouseMove);
    return () => {
      canvas.removeEventListener("click", requestLock);
      canvas.removeEventListener("pointerdown", onPointerDown);
      canvas.removeEventListener("pointermove", onPointerMove);
      canvas.removeEventListener("pointerup", onPointerUp);
      document.removeEventListener("mousemove", onMouseMove);
    };
  }, [gl]);

  useEffect(() => {
    proximity.current = { exit: false, exhibit: false, prefetched: false, tourReached: false };
    onNearExit(false);
    onNearExhibit(false);
  }, [manifest.zone.id, autoTarget, onNearExhibit, onNearExit]);

  useFrame(() => {
    const rigidBody = body.current;
    if (!rigidBody) return;
    const position = rigidBody.translation();
    const velocity = rigidBody.linvel();
    const movement = getMovement();
    let localX = Number(movement.right) - Number(movement.left);
    let localZ = Number(movement.backward) - Number(movement.forward);

    let autoDirection: { x: number; z: number } | undefined;
    if (autoTarget) {
      const dx = autoTarget[0] - position.x;
      const dz = autoTarget[2] - position.z;
      const distance = Math.hypot(dx, dz);
      if (distance > 0.9) {
        autoDirection = { x: dx / distance, z: dz / distance };
        yaw.current = Math.atan2(-autoDirection.x, -autoDirection.z);
      } else if (!proximity.current.tourReached) {
        proximity.current.tourReached = true;
        onTourReached();
      }
    }

    const length = Math.hypot(localX, localZ) || 1;
    const normalizedX = localX / length;
    const normalizedZ = localZ / length;
    const worldX = autoDirection?.x ?? normalizedX * Math.cos(yaw.current) + normalizedZ * Math.sin(yaw.current);
    const worldZ = autoDirection?.z ?? -normalizedX * Math.sin(yaw.current) + normalizedZ * Math.cos(yaw.current);
    const speed = autoTarget ? 2.3 : 3.6;
    rigidBody.setLinvel({ x: worldX * speed, y: velocity.y, z: worldZ * speed }, true);

    camera.position.set(position.x, position.y + 0.62, position.z);
    camera.rotation.set(pitch.current, yaw.current, 0, "YXZ");

    const exit = manifest.zone.exits[0];
    if (exit) {
      const exitDistance = Math.hypot(position.x - exit.position[0], position.z - exit.position[2]);
      const nearExit = exitDistance < 2.3;
      if (nearExit !== proximity.current.exit) {
        proximity.current.exit = nearExit;
        onNearExit(nearExit);
      }
      if (exitDistance < exit.prefetchAt && !proximity.current.prefetched) {
        proximity.current.prefetched = true;
        onPrefetch(exit.to);
      }
    }

    if (manifest.zone.exhibits.length > 0) {
      const exhibitDistance = Math.hypot(position.x, position.z + 4);
      const nearExhibit = exhibitDistance < 3.4;
      if (nearExhibit !== proximity.current.exhibit) {
        proximity.current.exhibit = nearExhibit;
        onNearExhibit(nearExhibit);
      }
    }
  });

  return (
    <RigidBody
      ref={body}
      position={manifest.zone.spawn}
      colliders={false}
      enabledRotations={[false, false, false]}
      linearDamping={8}
      canSleep={false}
    >
      <CapsuleCollider args={[0.5, 0.35]} friction={0} />
    </RigidBody>
  );
}

function RuntimeMonitor({ onMessage }: { onMessage: (message: string) => void }) {
  const { gl, scene, camera } = useThree();
  const samples = useRef<number[]>([]);
  const lastReport = useRef(performance.now());

  useEffect(() => {
    const compileFrame = window.requestAnimationFrame(() => {
      try {
        gl.compile(scene, camera);
      } catch {
        onMessage("Shader 预热不可用，已回退到按需编译。");
      }
    });
    const canvas = gl.domElement;
    const onContextLost = (event: Event) => {
      event.preventDefault();
      onMessage("WebGL 上下文已丢失，建议切换 2D 导览。 ");
    };
    canvas.addEventListener("webglcontextlost", onContextLost);
    return () => {
      window.cancelAnimationFrame(compileFrame);
      canvas.removeEventListener("webglcontextlost", onContextLost);
    };
  }, [camera, gl, onMessage, scene]);

  useFrame((_, delta) => {
    samples.current.push(delta * 1000);
    const now = performance.now();
    if (now - lastReport.current > 3000 && samples.current.length > 0) {
      const sorted = [...samples.current].sort((a, b) => a - b);
      const p95 = sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * 0.95))] ?? 0;
      onMessage(`运行稳定 · p95 ${p95.toFixed(1)} ms · ${gl.info.render.calls} draw calls`);
      samples.current = [];
      lastReport.current = now;
    }
  });
  return null;
}

export function WorldExperience(props: WorldExperienceProps) {
  const mobile = window.matchMedia("(pointer: coarse)").matches;
  const profile = mobile ? props.manifest.zone.qualityProfiles.mobile : props.manifest.zone.qualityProfiles.desktop;

  return (
    <Canvas
      key={props.manifest.zone.id}
      camera={{ fov: 62, near: 0.1, far: 80, position: props.manifest.zone.spawn }}
      dpr={[1, profile.pixelRatioMax]}
      shadows={profile.shadows ? "basic" : false}
      gl={{ antialias: !mobile, powerPreference: "high-performance" }}
    >
      <color attach="background" args={[props.manifest.zone.id === "park-entry" ? "#111827" : "#080a10"]} />
      <fog attach="fog" args={[props.manifest.zone.id === "park-entry" ? "#111827" : "#080a10", 13, 42]} />
      <ambientLight intensity={props.manifest.zone.id === "park-entry" ? 1.15 : 0.55} />
      <directionalLight position={[6, 11, 5]} intensity={2.2} castShadow={profile.shadows} shadow-mapSize={[1024, 1024]} />
      {props.manifest.zone.id === "memorial-gallery" && <pointLight position={[0, 4.8, -4]} color="#e7b253" intensity={42} distance={12} />}
      <Physics gravity={[0, -18, 0]}>
        <ZoneColliders manifest={props.manifest} />
        <ZoneGeometry manifest={props.manifest} diagnostics={props.diagnostics} onExhibitOpen={props.onExhibitOpen} />
        <PlayerController
          manifest={props.manifest}
          autoTarget={props.autoTarget}
          onNearExit={props.onNearExit}
          onNearExhibit={props.onNearExhibit}
          onPrefetch={props.onPrefetch}
          onTourReached={props.onTourReached}
        />
      </Physics>
      <RuntimeMonitor onMessage={props.onRuntimeMessage} />
    </Canvas>
  );
}
