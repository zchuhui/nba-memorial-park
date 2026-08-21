import { useEffect, useMemo, useRef, useState } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { CapsuleCollider, CuboidCollider, Physics, RigidBody, type RapierRigidBody } from "@react-three/rapier";
import * as THREE from "three";
import { KTX2Loader } from "three/examples/jsm/loaders/KTX2Loader.js";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/examples/jsm/libs/meshopt_decoder.module.js";
import type { ZoneManifest } from "@nba-memorial/contracts";
import { ResourceDiagnostics, ZoneResourceScope } from "@nba-memorial/world-engine";
import { getMovement, resetMovement, setMovement } from "./controls";

type Vector3Tuple = [number, number, number];

interface WorldExperienceProps {
  manifest: ZoneManifest;
  diagnostics: ResourceDiagnostics;
  autoTarget?: Vector3Tuple;
  reducedMotion: boolean;
  completedExhibitIds: string[];
  activeExhibitId?: string;
  championshipsComplete: boolean;
  onNearExit: (near: boolean) => void;
  onNearExhibit: (exhibitId?: string) => void;
  onPrefetch: (zoneId: string) => void;
  onTourReached: () => void;
  onExhibitOpen: (exhibitId: string) => void;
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
  beamGeometry: THREE.CylinderGeometry;
  beamDormantMaterial: THREE.MeshStandardMaterial;
  beamActiveMaterial: THREE.MeshBasicMaterial;
  glassMaterial: THREE.MeshPhysicalMaterial;
  darkMaterial: THREE.MeshStandardMaterial;
  scope: ZoneResourceScope;
}

function createZoneResources(zoneId: string, diagnostics: ResourceDiagnostics): OwnedZoneResources {
  const scope = new ZoneResourceScope(zoneId, diagnostics);
  const gallery = zoneId === "memorial-gallery";
  return {
    floorGeometry: scope.track(new THREE.BoxGeometry(gallery ? 18 : 24, 0.2, gallery ? 63 : 26)),
    floorMaterial: scope.track(
      new THREE.MeshStandardMaterial({ color: gallery ? "#1b2030" : "#20283a", roughness: 0.72, metalness: 0.16 }),
    ),
    structureGeometry: scope.track(new THREE.BoxGeometry(1, 1, 1)),
    structureMaterial: scope.track(
      new THREE.MeshStandardMaterial({ color: gallery ? "#3a4254" : "#44506a", roughness: 0.66 }),
    ),
    accentMaterial: scope.track(
      new THREE.MeshStandardMaterial({ color: gallery ? "#d8a84e" : "#87a8ff", emissive: gallery ? "#7b4d08" : "#1c3f8c", emissiveIntensity: 0.9 }),
    ),
    sculptureGeometry: scope.track(new THREE.IcosahedronGeometry(1.45, 2)),
    sculptureMaterial: scope.track(
      new THREE.MeshPhysicalMaterial({ color: "#d8b56a", metalness: 0.72, roughness: 0.28, clearcoat: 0.35 }),
    ),
    beamGeometry: scope.track(new THREE.CylinderGeometry(0.28, 0.48, 7.2, 24, 1, true)),
    beamDormantMaterial: scope.track(new THREE.MeshStandardMaterial({ color: "#2c2a32", roughness: 0.42, metalness: 0.62 })),
    beamActiveMaterial: scope.track(new THREE.MeshBasicMaterial({ color: "#ffe0a0", transparent: true, opacity: 0.28, blending: THREE.AdditiveBlending, depthWrite: false })),
    glassMaterial: scope.track(new THREE.MeshPhysicalMaterial({ color: "#5a4972", emissive: "#291642", emissiveIntensity: 0.8, transparent: true, opacity: 0.68, roughness: 0.12, metalness: 0.18, transmission: 0.1 })),
    darkMaterial: scope.track(new THREE.MeshStandardMaterial({ color: "#171b25", roughness: 0.46, metalness: 0.38 })),
    scope,
  };
}

function ZoneGeometry({
  manifest,
  diagnostics,
  completedExhibitIds,
  championshipsComplete,
  onExhibitOpen,
}: Pick<WorldExperienceProps, "manifest" | "diagnostics" | "completedExhibitIds" | "championshipsComplete" | "onExhibitOpen">) {
  const resources = useMemo(() => createZoneResources(manifest.zone.id, diagnostics), [diagnostics, manifest.zone.id]);
  const completed = useMemo(() => new Set(completedExhibitIds), [completedExhibitIds]);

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

  const timeline = manifest.zone.exhibits.filter((exhibit) => exhibit.section === "timeline");
  const honors = manifest.zone.exhibits.filter((exhibit) => exhibit.section === "championships");
  const spirit = manifest.zone.exhibits.filter((exhibit) => exhibit.section === "spirit");
  const memorial = manifest.zone.exhibits.find((exhibit) => exhibit.section === "memorial");

  return (
    <group dispose={null}>
      <mesh geometry={resources.floorGeometry} material={resources.floorMaterial} position={[0, -0.1, -20.5]} receiveShadow />
      <mesh geometry={resources.structureGeometry} material={resources.accentMaterial} position={[0, 0.015, -20.5]} scale={[0.08, 0.025, 61]} />
      <mesh geometry={resources.structureGeometry} material={resources.glassMaterial} position={[-3.9, 0.01, -20.5]} scale={[0.035, 0.018, 61]} />
      <mesh geometry={resources.structureGeometry} material={resources.glassMaterial} position={[3.9, 0.01, -20.5]} scale={[0.035, 0.018, 61]} />
      <mesh geometry={resources.structureGeometry} material={resources.darkMaterial} position={[-9, 3, -20.5]} scale={[0.35, 6, 63]} receiveShadow />
      <mesh geometry={resources.structureGeometry} material={resources.darkMaterial} position={[9, 3, -20.5]} scale={[0.35, 6, 63]} receiveShadow />
      {Array.from({ length: 16 }, (_, index) => 9 - index * 4).map((z, index) => (
        <group key={`ceiling-${z}`}>
          <mesh geometry={resources.structureGeometry} material={resources.structureMaterial} position={[0, 5.85, z]} scale={[18, 0.16, 0.22]} />
          {index % 4 === 0 && <pointLight position={[0, 5.3, z]} color={z < -40 ? "#e7ddcc" : "#bda4e8"} intensity={z < -40 ? 3 : 5} distance={11} />}
        </group>
      ))}
      {[5, -15, -27, -40, -51].map((z) => (
        <group key={`arch-${z}`}>
          <mesh geometry={resources.structureGeometry} material={resources.structureMaterial} position={[-7.7, 3, z]} scale={[2.1, 6, 0.42]} />
          <mesh geometry={resources.structureGeometry} material={resources.structureMaterial} position={[7.7, 3, z]} scale={[2.1, 6, 0.42]} />
          <mesh geometry={resources.structureGeometry} material={resources.accentMaterial} position={[0, 5.35, z]} scale={[13.4, 0.28, 0.48]} />
        </group>
      ))}

      {timeline.map((exhibit, index) => {
        const left = exhibit.position[0] < 0;
        const unlocked = !exhibit.unlockAfter || completed.has(exhibit.unlockAfter);
        const done = completed.has(exhibit.id);
        return (
          <group
            key={exhibit.id}
            position={[left ? -8.45 : 8.45, 2.35, exhibit.position[2]]}
            onClick={(event) => { event.stopPropagation(); onExhibitOpen(exhibit.id); }}
          >
            <mesh geometry={resources.structureGeometry} material={resources.darkMaterial} scale={[0.28, 3.9, 2.85]} castShadow />
            <mesh geometry={resources.structureGeometry} material={done ? resources.accentMaterial : unlocked ? resources.glassMaterial : resources.structureMaterial} position={[left ? 0.22 : -0.22, 0, 0]} scale={[0.08, 3.25, 2.35]} />
            <mesh geometry={resources.sculptureGeometry} material={done ? resources.sculptureMaterial : resources.structureMaterial} position={[left ? 0.52 : -0.52, 0.15, 0]} scale={[0.15, 0.68, 0.68]} />
            {unlocked && <pointLight position={[left ? 0.8 : -0.8, 0.6, 0]} color={done ? "#f5ca72" : "#8265c7"} intensity={done ? 6 : 2.4} distance={4} />}
          </group>
        );
      })}

      <mesh geometry={resources.structureGeometry} material={resources.darkMaterial} position={[0, 0.22, -20]} scale={[15.5, 0.44, 7.5]} receiveShadow />
      {honors.map((exhibit) => {
        const done = completed.has(exhibit.id);
        const unlocked = !exhibit.unlockAfter || completed.has(exhibit.unlockAfter);
        return (
          <group key={exhibit.id} position={[exhibit.position[0], 0, exhibit.position[2]]} onClick={(event) => { event.stopPropagation(); onExhibitOpen(exhibit.id); }}>
            <mesh geometry={resources.structureGeometry} material={resources.darkMaterial} position={[0, 0.28, 0]} scale={[1.45, 0.56, 1.45]} castShadow />
            <mesh geometry={resources.beamGeometry} material={done ? resources.beamActiveMaterial : resources.beamDormantMaterial} position={[0, 3.75, 0]} scale={[unlocked ? 1 : 0.72, 1, unlocked ? 1 : 0.72]} />
            <mesh geometry={resources.sculptureGeometry} material={done ? resources.sculptureMaterial : resources.structureMaterial} position={[0, 0.85, 0]} scale={[0.28, 0.28, 0.28]} />
            {done && <pointLight position={[0, 4.2, 0]} color="#ffd78a" intensity={15} distance={7} />}
          </group>
        );
      })}

      {!championshipsComplete && (
        <group position={[0, 2.7, -27]}>
          <mesh geometry={resources.structureGeometry} material={resources.glassMaterial} scale={[13.6, 5.25, 0.18]} />
          {[-4.5, -2.25, 0, 2.25, 4.5].map((x, index) => (
            <mesh key={x} geometry={resources.beamGeometry} material={completed.has(honors[index]?.id ?? "") ? resources.beamActiveMaterial : resources.beamDormantMaterial} position={[x, 0.15, 0]} scale={[0.35, 0.72, 0.35]} />
          ))}
        </group>
      )}
      {championshipsComplete && <mesh geometry={resources.structureGeometry} material={resources.accentMaterial} position={[0, 0.04, -27]} scale={[8, 0.07, 2.2]} />}

      {spirit.map((exhibit) => {
        const left = exhibit.position[0] < 0;
        const done = completed.has(exhibit.id);
        return (
          <group key={exhibit.id} position={[left ? -8.3 : 8.3, 2.25, exhibit.position[2]]} onClick={(event) => { event.stopPropagation(); onExhibitOpen(exhibit.id); }}>
            <mesh geometry={resources.structureGeometry} material={resources.darkMaterial} scale={[0.42, 4.1, 3.4]} castShadow />
            <mesh geometry={resources.structureGeometry} material={done ? resources.accentMaterial : resources.glassMaterial} position={[left ? 0.34 : -0.34, 0, 0]} scale={[0.08, 3.45, 2.75]} />
            {championshipsComplete && <pointLight position={[left ? 0.8 : -0.8, 1, 0]} color={done ? "#f3c66f" : "#74649b"} intensity={done ? 5 : 2} distance={5} />}
          </group>
        );
      })}

      {memorial && (
        <group position={[0, 0, -46]} onClick={(event) => { event.stopPropagation(); onExhibitOpen(memorial.id); }}>
          <mesh geometry={resources.structureGeometry} material={resources.darkMaterial} position={[0, 0.35, 0]} scale={[6.4, 0.7, 2.2]} castShadow receiveShadow />
          <mesh geometry={resources.structureGeometry} material={resources.glassMaterial} position={[0, 1.1, 0]} scale={[4.8, 0.16, 1.1]} />
          {[-2, -1.2, -0.4, 0.4, 1.2, 2].map((x) => (
            <group key={x} position={[x, 1.35, 0]}>
              <mesh geometry={resources.sculptureGeometry} material={resources.sculptureMaterial} scale={[0.08, 0.18, 0.08]} />
            </group>
          ))}
          <pointLight position={[0, 2, 0]} color="#ffe4b5" intensity={2.4} distance={6} />
          <mesh geometry={resources.structureGeometry} material={resources.structureMaterial} position={[-6.3, 0.35, 1.5]} scale={[3.1, 0.7, 0.75]} />
          <mesh geometry={resources.structureGeometry} material={resources.structureMaterial} position={[6.3, 0.35, 1.5]} scale={[3.1, 0.7, 0.75]} />
        </group>
      )}
      <mesh geometry={resources.structureGeometry} material={resources.accentMaterial} position={[0, 0.05, 9.4]} scale={[5, 0.08, 1]} />
    </group>
  );
}

function disposeObject(root: THREE.Object3D): void {
  root.traverse((object) => {
    if (!(object instanceof THREE.Mesh)) return;
    object.geometry.dispose();
    const materials = Array.isArray(object.material) ? object.material : [object.material];
    materials.forEach((material) => {
      for (const value of Object.values(material)) {
        if (value instanceof THREE.Texture) value.dispose();
      }
      material.dispose();
    });
  });
}

function trackObject(root: THREE.Object3D, scope: ZoneResourceScope): void {
  root.traverse((object) => {
    if (!(object instanceof THREE.Mesh)) return;
    scope.track(object.geometry);
    object.castShadow = true;
    object.receiveShadow = true;
    const materials = Array.isArray(object.material) ? object.material : [object.material];
    materials.forEach((material) => {
      scope.track(material);
      for (const value of Object.values(material)) {
        if (value instanceof THREE.Texture) scope.track(value);
      }
    });
  });
}

function KobeGalleryAssets({
  manifest,
  diagnostics,
  onRuntimeMessage,
}: Pick<WorldExperienceProps, "manifest" | "diagnostics" | "onRuntimeMessage">) {
  const gl = useThree((state) => state.gl);
  const [assets, setAssets] = useState<{ statue: THREE.Group; timeline: THREE.Group; spirit: THREE.Group; memorial: THREE.Group }>();
  const fallback = useMemo(() => createZoneResources(`${manifest.zone.id}-fallback`, diagnostics), [diagnostics, manifest.zone.id]);

  useEffect(() => () => fallback.scope.dispose(), [fallback]);

  useEffect(() => {
    const mobile = window.matchMedia("(pointer: coarse)").matches;
    const bundleIds = [mobile ? "kobe-statue-lod2" : "kobe-statue-lod0", "career-timeline", "spirit-stories", "quiet-memorial"];
    const bundles = bundleIds.map((id) => manifest.zone.bundles.find((bundle) => bundle.id === id));
    if (bundles.some((bundle) => !bundle)) {
      onRuntimeMessage("科比馆资源清单不完整，正在使用程序化替代展品。");
      return;
    }

    let cancelled = false;
    const scope = new ZoneResourceScope(`${manifest.zone.id}-published-assets`, diagnostics);
    const ktx2Loader = new KTX2Loader().setTranscoderPath("/basis/").detectSupport(gl);
    const loader = new GLTFLoader().setKTX2Loader(ktx2Loader).setMeshoptDecoder(MeshoptDecoder);

    void Promise.all(bundles.map((bundle) => loader.loadAsync(bundle!.url)))
      .then((gltfs) => {
        const [statueGltf, timelineGltf, spiritGltf, memorialGltf] = gltfs;
        if (!statueGltf || !timelineGltf || !spiritGltf || !memorialGltf) throw new Error("Published Kobe asset set is incomplete");
        const scenes = [statueGltf.scene, timelineGltf.scene, spiritGltf.scene, memorialGltf.scene];
        if (cancelled) {
          scenes.forEach(disposeObject);
          return;
        }
        scenes.forEach((scene) => trackObject(scene, scope));
        setAssets({ statue: statueGltf.scene, timeline: timelineGltf.scene, spirit: spiritGltf.scene, memorial: memorialGltf.scene });
        onRuntimeMessage(`四段式科比馆就绪 · ${mobile ? "移动端 LOD2" : "桌面端 LOD0"} · 角色与场景 KTX2`);
      })
      .catch((reason: unknown) => {
        if (!cancelled) {
          onRuntimeMessage(`科比馆资源回退：${reason instanceof Error ? reason.message : "未知加载错误"}`);
        }
      });

    return () => {
      cancelled = true;
      scope.dispose();
      ktx2Loader.dispose();
    };
  }, [diagnostics, gl, manifest, onRuntimeMessage]);

  if (!assets) {
    return (
      <group dispose={null}>
        <mesh geometry={fallback.structureGeometry} material={fallback.structureMaterial} position={[0, 0.4, -22.8]} scale={[3.6, 0.8, 3.6]} castShadow />
        <mesh
          geometry={fallback.sculptureGeometry}
          material={fallback.sculptureMaterial}
          position={[0, 2.2, -22.8]}
          scale={[0.72, 1.35, 0.72]}
          castShadow
        />
      </group>
    );
  }

  return (
    <group dispose={null}>
      <primitive object={assets.timeline} position={[-8.72, 3, -5]} rotation={[0, Math.PI / 2, 0]} scale={[1.45, 0.82, 1]} />
      <primitive object={assets.spirit} position={[8.72, 3, -33.5]} rotation={[0, -Math.PI / 2, 0]} scale={[1, 0.82, 1]} />
      <primitive object={assets.memorial} position={[0, 3, -51.72]} scale={[1.18, 0.82, 1]} />
      <group position={[0, 0, -23]} scale={[0.86, 0.86, 0.86]}><primitive object={assets.statue} /></group>
    </group>
  );
}

function ZoneColliders({ manifest, championshipsComplete }: { manifest: ZoneManifest; championshipsComplete: boolean }) {
  const { min, max } = manifest.zone.bounds;
  const width = max[0] - min[0];
  const depth = max[2] - min[2];
  const centerZ = (min[2] + max[2]) / 2;
  return (
    <RigidBody type="fixed" colliders={false}>
      <CuboidCollider args={[width / 2, 0.1, depth / 2]} position={[0, -0.1, centerZ]} />
      <CuboidCollider args={[width / 2, 2.5, 0.15]} position={[0, 2.5, min[2]]} />
      <CuboidCollider args={[width / 2, 2.5, 0.15]} position={[0, 2.5, max[2]]} />
      <CuboidCollider args={[0.15, 2.5, depth / 2]} position={[min[0], 2.5, centerZ]} />
      <CuboidCollider args={[0.15, 2.5, depth / 2]} position={[max[0], 2.5, centerZ]} />
      {manifest.zone.id === "memorial-gallery" && !championshipsComplete && <CuboidCollider args={[6.8, 2.7, 0.16]} position={[0, 2.7, -27]} />}
      {manifest.zone.id === "memorial-gallery" && <CuboidCollider args={[3.2, 0.35, 1.1]} position={[0, 0.35, -46]} />}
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
  const proximity = useRef<{ exit: boolean; exhibitId?: string; prefetched: boolean; tourReached: boolean }>({ exit: false, exhibitId: undefined, prefetched: false, tourReached: false });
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
    proximity.current = { exit: false, exhibitId: undefined, prefetched: false, tourReached: false };
    onNearExit(false);
    onNearExhibit(undefined);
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

    let nearestId: string | undefined;
    let nearestDistance = Number.POSITIVE_INFINITY;
    for (const exhibit of manifest.zone.exhibits) {
      const distance = Math.hypot(position.x - exhibit.position[0], position.z - exhibit.position[2]);
      if (distance < 2.8 && distance < nearestDistance) {
        nearestId = exhibit.id;
        nearestDistance = distance;
      }
    }
    if (nearestId !== proximity.current.exhibitId) {
      proximity.current.exhibitId = nearestId;
      onNearExhibit(nearestId);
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

function KobeAtmosphere({ manifest, activeExhibitId, reducedMotion }: Pick<WorldExperienceProps, "manifest" | "activeExhibitId" | "reducedMotion">) {
  const { scene } = useThree();
  const exhibit = manifest.zone.exhibits.find((item) => item.id === activeExhibitId);
  const palette = {
    timeline: { background: "#0b1020", accent: "#6e72a8" },
    championships: { background: "#170f08", accent: "#ffd183" },
    spirit: { background: "#100d14", accent: "#9b7ec5" },
    memorial: { background: "#171716", accent: "#ead9bd" },
  }[exhibit?.section ?? "timeline"];
  const target = useMemo(() => new THREE.Color(palette.background), [palette.background]);

  useFrame((_, delta) => {
    const factor = reducedMotion ? 1 : 1 - Math.exp(-delta * 1.8);
    if (scene.background instanceof THREE.Color) scene.background.lerp(target, factor);
    if (scene.fog instanceof THREE.Fog) scene.fog.color.lerp(target, factor);
  });

  return <pointLight position={[0, 4.8, exhibit?.position[2] ?? -18]} color={palette.accent} intensity={exhibit ? 18 : 7} distance={16} />;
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
      shadows={profile.shadows && props.manifest.zone.id === "park-entry" ? "basic" : false}
      gl={{ antialias: !mobile, powerPreference: "high-performance" }}
    >
      <color attach="background" args={[props.manifest.zone.id === "park-entry" ? "#111827" : "#080a10"]} />
      <fog attach="fog" args={[props.manifest.zone.id === "park-entry" ? "#111827" : "#080a10", 13, 42]} />
      <ambientLight intensity={props.manifest.zone.id === "park-entry" ? 1.15 : 1.05} />
      {props.manifest.zone.id === "memorial-gallery" && <hemisphereLight color="#8793bd" groundColor="#24170f" intensity={1.35} />}
      {props.manifest.zone.id === "memorial-gallery" && <pointLight color="#ffd2ae" position={[2.8, 5.6, -19]} intensity={28} distance={10} decay={2} />}
      {props.manifest.zone.id === "memorial-gallery" && <pointLight color="#8675d8" position={[-3.2, 5.1, -24.8]} intensity={18} distance={8} decay={2} />}
      <directionalLight position={[6, 11, 5]} intensity={props.manifest.zone.id === "park-entry" ? 2.2 : 3.2} castShadow={profile.shadows && props.manifest.zone.id === "park-entry"} shadow-mapSize={[1024, 1024]} />
      {props.manifest.zone.id === "memorial-gallery" && <KobeAtmosphere manifest={props.manifest} activeExhibitId={props.activeExhibitId} reducedMotion={props.reducedMotion} />}
      <Physics gravity={[0, -18, 0]}>
        <ZoneColliders manifest={props.manifest} championshipsComplete={props.championshipsComplete} />
        <ZoneGeometry
          manifest={props.manifest}
          diagnostics={props.diagnostics}
          completedExhibitIds={props.completedExhibitIds}
          championshipsComplete={props.championshipsComplete}
          onExhibitOpen={props.onExhibitOpen}
        />
        {props.manifest.zone.id === "memorial-gallery" && (
          <KobeGalleryAssets
            manifest={props.manifest}
            diagnostics={props.diagnostics}
            onRuntimeMessage={props.onRuntimeMessage}
          />
        )}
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
