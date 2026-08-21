import importlib
import os
import sys

import bpy
from mathutils import Vector


def dynamic_import(package_suffix, symbol):
    for module_name in sys.modules:
        if module_name.endswith(package_suffix):
            module = importlib.import_module(module_name)
            return getattr(module, symbol)
    raise RuntimeError(f"MPFB module not loaded: {package_suffix}")


HumanService = dynamic_import("mpfb.services.humanservice", "HumanService")
TargetService = dynamic_import("mpfb.services.targetservice", "TargetService")
LocationService = dynamic_import("mpfb.services.locationservice", "LocationService")
HumanObjectProperties = dynamic_import("mpfb.entities.objectproperties", "HumanObjectProperties")

for obj in list(bpy.data.objects):
    bpy.data.objects.remove(obj, do_unlink=True)

human = HumanService.create_human()
human.name = "Kobe_BaseMesh"

macro_values = {
    "gender": 1.0,
    "age": 0.60,
    "muscle": 0.78,
    "weight": 0.46,
    "height": 0.90,
    "proportions": 0.78,
    "african": 0.88,
    "asian": 0.02,
    "caucasian": 0.10,
}
for key, value in macro_values.items():
    HumanObjectProperties.set_value(key, value, entity_reference=human)
TargetService.reapply_macro_details(human)

targets_root = LocationService.get_mpfb_data("targets")
likeness_targets = {
    "head/head-oval.target.gz": 0.72,
    "head/head-scale-vert-incr.target.gz": 0.22,
    "head/head-scale-horiz-decr.target.gz": 0.12,
    "forehead/forehead-temple-decr.target.gz": 0.18,
    "cheek/l-cheek-bones-incr.target.gz": 0.34,
    "cheek/r-cheek-bones-incr.target.gz": 0.34,
    "chin/chin-height-incr.target.gz": 0.18,
    "chin/chin-prominent-incr.target.gz": 0.12,
    "chin/chin-width-decr.target.gz": 0.08,
    "nose/nose-scale-vert-incr.target.gz": 0.26,
    "nose/nose-width2-incr.target.gz": 0.22,
    "nose/nose-nostrils-width-incr.target.gz": 0.20,
    "nose/nose-point-width-incr.target.gz": 0.16,
    "nose/nose-base-down.target.gz": 0.10,
    "mouth/mouth-scale-horiz-incr.target.gz": 0.12,
    "mouth/mouth-upperlip-volume-incr.target.gz": 0.10,
    "mouth/mouth-lowerlip-volume-incr.target.gz": 0.13,
    "eyes/l-eye-height1-decr.target.gz": 0.12,
    "eyes/r-eye-height1-decr.target.gz": 0.12,
    "ears/l-ear-scale-decr.target.gz": 0.08,
    "ears/r-ear-scale-decr.target.gz": 0.08,
}
for relative_path, weight in likeness_targets.items():
    full_path = os.path.join(targets_root, *relative_path.split("/"))
    if os.path.exists(full_path):
        TargetService.load_target(human, full_path, weight=weight)
    else:
        print(f"MISSING_TARGET {relative_path}")

rig = HumanService.add_builtin_rig(human, "game_engine")
rig.name = "Kobe_GameRig"

world_corners = [human.matrix_world @ Vector(human.bound_box[index]) for index in range(8)]
mins = [min(corner[axis] for corner in world_corners) for axis in range(3)]
maxs = [max(corner[axis] for corner in world_corners) for axis in range(3)]
print("KOBE_BASE_BOUNDS", mins, maxs)
print("KOBE_BASE_DIMENSIONS", tuple(human.dimensions))
print("KOBE_BASE_VERTICES", len(human.data.vertices), "POLYGONS", len(human.data.polygons))
print("KOBE_BASE_VERTEX_GROUPS", sorted(group.name for group in human.vertex_groups))
for group_name in ["body", "helper-tights", "helper-skirt", "helper-hair"]:
    group = human.vertex_groups.get(group_name)
    if group is None:
        continue
    vertices = []
    for vertex in human.data.vertices:
        if any(item.group == group.index and item.weight > 0.001 for item in vertex.groups):
            vertices.append(vertex.co)
    if vertices:
        print(
            "KOBE_GROUP_BOUNDS",
            group_name,
            len(vertices),
            [min(value[axis] for value in vertices) for axis in range(3)],
            [max(value[axis] for value in vertices) for axis in range(3)],
        )
print("KOBE_RIG_BONES", sorted(bone.name for bone in rig.data.bones))
for bone_name in ["pelvis", "spine_01", "spine_02", "spine_03", "clavicle_l", "upperarm_l", "lowerarm_l", "hand_l", "thigh_l", "calf_l", "foot_l"]:
    bone = rig.data.bones.get(bone_name)
    if bone:
        print("KOBE_BONE", bone_name, tuple(bone.head_local), tuple(bone.tail_local), tuple(bone.vector))

project_root = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
output_dir = os.path.join(project_root, "assets", "work", "kobe", "blender")
os.makedirs(output_dir, exist_ok=True)
bpy.ops.wm.save_as_mainfile(filepath=os.path.join(output_dir, "kobe-base-probe.blend"))
