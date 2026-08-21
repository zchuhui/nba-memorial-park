import importlib
import math
import os
import sys

import bmesh
import bpy
from mathutils import Matrix, Vector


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

PROJECT_ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
DATA_ROOT = LocationService.get_mpfb_data("")
ASSET_DATA_ROOT = os.path.join(
    PROJECT_ROOT,
    "tools",
    "vendor",
    "blender-profile",
    "extensions",
    ".user",
    "user_default",
    "mpfb",
    "data",
)
TEXTURE_ROOT = os.path.join(PROJECT_ROOT, "assets", "source", "kobe", "textures")
WORK_ROOT = os.path.join(PROJECT_ROOT, "assets", "work", "kobe", "blender")
STAGING_ROOT = os.path.join(PROJECT_ROOT, "assets", "staging", "kobe")
os.makedirs(WORK_ROOT, exist_ok=True)
os.makedirs(STAGING_ROOT, exist_ok=True)


def clear_scene():
    bpy.ops.object.mode_set(mode="OBJECT") if bpy.context.object and bpy.context.object.mode != "OBJECT" else None
    for obj in list(bpy.data.objects):
        bpy.data.objects.remove(obj, do_unlink=True)
    for collection in list(bpy.data.collections):
        if collection.name != "Collection":
            bpy.data.collections.remove(collection)


def target_path(relative_path):
    return os.path.join(LocationService.get_mpfb_data("targets"), *relative_path.split("/"))


def apply_likeness(human):
    # A photo-fitted approximation tuned toward Bryant's long oval head, pronounced
    # cheek structure, wide nose bridge and narrower eyes. These are editable targets,
    # not a claim of scan-derived identity accuracy.
    likeness_targets = {
        "head/head-oval.target.gz": 0.82,
        "head/head-scale-vert-incr.target.gz": 0.26,
        "head/head-scale-horiz-decr.target.gz": 0.14,
        "forehead/forehead-temple-decr.target.gz": 0.18,
        "cheek/l-cheek-bones-incr.target.gz": 0.38,
        "cheek/r-cheek-bones-incr.target.gz": 0.38,
        "cheek/l-cheek-inner-incr.target.gz": 0.14,
        "cheek/r-cheek-inner-incr.target.gz": 0.14,
        "chin/chin-height-incr.target.gz": 0.22,
        "chin/chin-prominent-incr.target.gz": 0.16,
        "chin/chin-width-decr.target.gz": 0.10,
        "jaw/l-jaw-angle-incr.target.gz": 0.10,
        "jaw/r-jaw-angle-incr.target.gz": 0.10,
        "nose/nose-scale-vert-incr.target.gz": 0.29,
        "nose/nose-width2-incr.target.gz": 0.24,
        "nose/nose-nostrils-width-incr.target.gz": 0.22,
        "nose/nose-point-width-incr.target.gz": 0.17,
        "nose/nose-base-down.target.gz": 0.11,
        "mouth/mouth-scale-horiz-incr.target.gz": 0.14,
        "mouth/mouth-upperlip-volume-incr.target.gz": 0.11,
        "mouth/mouth-lowerlip-volume-incr.target.gz": 0.14,
        "eyes/l-eye-height1-decr.target.gz": 0.14,
        "eyes/r-eye-height1-decr.target.gz": 0.14,
        "eyes/l-eye-scale-horiz-incr.target.gz": 0.06,
        "eyes/r-eye-scale-horiz-incr.target.gz": 0.06,
        "ears/l-ear-scale-decr.target.gz": 0.09,
        "ears/r-ear-scale-decr.target.gz": 0.09,
    }
    for relative_path, weight in likeness_targets.items():
        full_path = target_path(relative_path)
        if os.path.exists(full_path):
            TargetService.load_target(human, full_path, weight=weight)
        else:
            print(f"KOBE_TARGET_SKIPPED {relative_path}")


def create_character():
    human = HumanService.create_human()
    human.name = "Kobe_Bryant_Source"
    macro_values = {
        "gender": 1.0,
        "age": 0.58,
        "muscle": 0.82,
        "weight": 0.47,
        "height": 0.93,
        "proportions": 0.83,
        "african": 0.90,
        "asian": 0.01,
        "caucasian": 0.09,
    }
    for key, value in macro_values.items():
        HumanObjectProperties.set_value(key, value, entity_reference=human)
    TargetService.reapply_macro_details(human)
    apply_likeness(human)

    skin = os.path.join(ASSET_DATA_ROOT, "skins", "middleage_african_male", "middleage_african_male.mhmat")
    HumanService.set_character_skin(skin, human, skin_type="GAMEENGINE")
    rig = HumanService.add_builtin_rig(human, "game_engine")
    rig.name = "Kobe_GameRig"

    body_parts = [
        ("eyes", "low-poly", "low-poly.mhclo", "GAMEENGINE"),
        ("eyebrows", "eyebrow003", "eyebrow003.mhclo", "GAMEENGINE"),
        ("eyelashes", "eyelashes01", "eyelashes01.mhclo", "GAMEENGINE"),
        ("teeth", "teeth_base", "teeth_base.mhclo", "GAMEENGINE"),
        ("clothes", "shoes04", "shoes04.mhclo", "GAMEENGINE"),
        ("clothes", "toigo_camisole_top", "toigo_camisole_top.mhclo", "GAMEENGINE"),
        ("clothes", "elvs_male_swim_shorts1", "elvs_male_swim_shorts1.mhclo", "GAMEENGINE"),
    ]
    added = []
    for asset_type, folder, filename, material_type in body_parts:
        asset_path = os.path.join(ASSET_DATA_ROOT, asset_type, folder, filename)
        asset = HumanService.add_mhclo_asset(
            asset_path,
            human,
            asset_type=asset_type,
            subdiv_levels=0,
            material_type=material_type,
        )
        asset.name = f"Kobe_{asset_type}_{folder}"
        added.append(asset)
    return human, rig, added


def create_target(name, location):
    obj = bpy.data.objects.new(name, None)
    bpy.context.collection.objects.link(obj)
    obj.location = location
    obj.hide_render = True
    obj.hide_viewport = True
    return obj


def add_ik(rig, bone_name, target, chain_count, pole=None, pole_angle=0.0):
    pose_bone = rig.pose.bones.get(bone_name)
    if not pose_bone:
        raise RuntimeError(f"Missing rig bone {bone_name}")
    constraint = pose_bone.constraints.new("IK")
    constraint.name = f"Kobe_{bone_name}_IK"
    constraint.target = target
    constraint.chain_count = chain_count
    constraint.use_rotation = False
    if pole:
        constraint.pole_target = pole
        constraint.pole_angle = pole_angle
    return constraint


def add_track(rig, bone_name, target):
    pose_bone = rig.pose.bones.get(bone_name)
    if not pose_bone:
        raise RuntimeError(f"Missing rig bone {bone_name}")
    constraint = pose_bone.constraints.new("DAMPED_TRACK")
    constraint.name = f"Kobe_{bone_name}_Track"
    constraint.target = target
    constraint.track_axis = "TRACK_Y"
    return constraint


def point_bone_at(rig, bone_name, world_target):
    pose_bone = rig.pose.bones.get(bone_name)
    if not pose_bone:
        raise RuntimeError(f"Missing rig bone {bone_name}")
    target = rig.matrix_world.inverted() @ Vector(world_target)
    current = pose_bone.tail - pose_bone.head
    desired = target - pose_bone.head
    if desired.length < 0.0001:
        return
    rotation = current.rotation_difference(desired)
    pivot = Matrix.Translation(pose_bone.head) @ rotation.to_matrix().to_4x4() @ Matrix.Translation(-pose_bone.head)
    pose_bone.matrix = pivot @ pose_bone.matrix
    bpy.context.view_layer.update()


def pose_character(rig):
    rig.location.z = 0.04
    targets = [
        create_target("Pole_Elbow_L", (-0.74, -0.42, 1.16)),
        create_target("Pole_Elbow_R", (0.74, -0.42, 1.18)),
        create_target("Aim_Wrist_L", (-0.25, -0.18, 0.96)),
        create_target("Aim_Wrist_R", (0.38, -0.18, 1.02)),
        create_target("IK_Foot_L", (-0.17, -0.03, 0.08)),
        create_target("IK_Foot_R", (0.19, 0.04, 0.08)),
        create_target("Pole_Knee_L", (-0.18, -0.90, 0.68)),
        create_target("Pole_Knee_R", (0.20, -0.90, 0.70)),
    ]
    add_ik(rig, "foot_l", targets[4], 3, targets[6], 0.0)
    add_ik(rig, "foot_r", targets[5], 3, targets[7], 0.0)

    rotations = {
        "pelvis": (0, math.radians(1), math.radians(-2)),
        "spine_01": (math.radians(-1), 0, math.radians(1)),
        "spine_02": (math.radians(-2), 0, math.radians(1)),
        "spine_03": (math.radians(-1), 0, math.radians(-1)),
        "neck_01": (math.radians(1), 0, math.radians(1)),
        "head": (math.radians(2), 0, math.radians(2)),
    }
    for bone_name, rotation in rotations.items():
        bone = rig.pose.bones.get(bone_name)
        if bone:
            bone.rotation_mode = "XYZ"
            bone.rotation_euler = rotation
    bpy.context.view_layer.update()
    return targets


def image_node(nodes, path, colorspace):
    image = bpy.data.images.load(path, check_existing=True)
    image.colorspace_settings.name = colorspace
    node = nodes.new("ShaderNodeTexImage")
    node.image = image
    return node


def pbr_material(name, basecolor, normal=None, roughness=None, metallic=0.0, roughness_value=0.5):
    material = bpy.data.materials.new(name)
    material.use_nodes = True
    nodes = material.node_tree.nodes
    links = material.node_tree.links
    nodes.clear()
    output = nodes.new("ShaderNodeOutputMaterial")
    principled = nodes.new("ShaderNodeBsdfPrincipled")
    principled.inputs["Metallic"].default_value = metallic
    principled.inputs["Roughness"].default_value = roughness_value
    links.new(principled.outputs["BSDF"], output.inputs["Surface"])

    if isinstance(basecolor, str):
        color_node = image_node(nodes, basecolor, "sRGB")
        links.new(color_node.outputs["Color"], principled.inputs["Base Color"])
    else:
        principled.inputs["Base Color"].default_value = basecolor
    if normal:
        normal_image = image_node(nodes, normal, "Non-Color")
        normal_map = nodes.new("ShaderNodeNormalMap")
        normal_map.inputs["Strength"].default_value = 0.32
        links.new(normal_image.outputs["Color"], normal_map.inputs["Color"])
        links.new(normal_map.outputs["Normal"], principled.inputs["Normal"])
    if roughness:
        roughness_node = image_node(nodes, roughness, "Non-Color")
        links.new(roughness_node.outputs["Color"], principled.inputs["Roughness"])
    return material


def group_indices(source, group_name):
    group = source.vertex_groups.get(group_name)
    if not group:
        raise RuntimeError(f"Missing source vertex group {group_name}")
    return {
        vertex.index
        for vertex in source.data.vertices
        if any(membership.group == group.index and membership.weight > 0.001 for membership in vertex.groups)
    }


def optional_group_indices(source, group_names):
    indices = set()
    for group_name in group_names:
        group = source.vertex_groups.get(group_name)
        if not group:
            continue
        indices.update(
            vertex.index
            for vertex in source.data.vertices
            if any(membership.group == group.index and membership.weight > 0.10 for membership in vertex.groups)
        )
    return indices


def baked_subset(source, name, keep_indices, material=None, coordinate_filter=None):
    depsgraph = bpy.context.evaluated_depsgraph_get()
    evaluated = source.evaluated_get(depsgraph)
    mesh = bpy.data.meshes.new_from_object(evaluated, preserve_all_data_layers=True, depsgraph=depsgraph)
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)

    bm = bmesh.new()
    bm.from_mesh(mesh)
    bm.verts.ensure_lookup_table()
    delete = []
    for vertex in bm.verts:
        keep = vertex.index in keep_indices
        if keep and coordinate_filter is not None:
            keep = coordinate_filter(source.data.vertices[vertex.index].co)
        if not keep:
            delete.append(vertex)
    bmesh.ops.delete(bm, geom=delete, context="VERTS")
    bm.to_mesh(mesh)
    bm.free()
    mesh.update()

    for polygon in mesh.polygons:
        polygon.use_smooth = True
    if material:
        mesh.materials.clear()
        mesh.materials.append(material)
    return obj


def apply_modifier(obj, modifier):
    bpy.context.view_layer.objects.active = obj
    obj.select_set(True)
    bpy.ops.object.modifier_apply(modifier=modifier.name)
    obj.select_set(False)


def make_text(name, body, size, location, material, extrude=0.004):
    curve = bpy.data.curves.new(name, "FONT")
    curve.body = body
    curve.align_x = "CENTER"
    curve.align_y = "CENTER"
    curve.size = size
    curve.extrude = extrude
    curve.bevel_depth = 0.0015
    obj = bpy.data.objects.new(name, curve)
    bpy.context.collection.objects.link(obj)
    obj.location = location
    obj.rotation_euler = (math.radians(90), 0, 0)
    obj.data.materials.append(material)
    bpy.context.view_layer.objects.active = obj
    obj.select_set(True)
    bpy.ops.object.convert(target="MESH")
    obj.select_set(False)
    return obj


def follow_pose_bone(obj, rig, bone_name):
    pose_bone = rig.pose.bones.get(bone_name)
    if not pose_bone:
        return
    rest_to_pose = rig.matrix_world @ pose_bone.matrix @ pose_bone.bone.matrix_local.inverted() @ rig.matrix_world.inverted()
    obj.matrix_world = rest_to_pose @ obj.matrix_world


def create_ball(material):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=48, ring_count=32, location=(0.28, -0.02, 0.20), radius=0.125)
    ball = bpy.context.object
    ball.name = "Kobe_Basketball"
    ball.data.materials.append(material)
    for polygon in ball.data.polygons:
        polygon.use_smooth = True
    return ball


def create_plinth(gold_material, dark_material):
    bpy.ops.mesh.primitive_cylinder_add(vertices=64, radius=0.43, depth=0.09, location=(0, 0, 0.045))
    plinth = bpy.context.object
    plinth.name = "Kobe_Memorial_Plinth"
    plinth.data.materials.append(dark_material)
    bevel = plinth.modifiers.new("Plinth bevel", "BEVEL")
    bevel.width = 0.025
    bevel.segments = 3
    apply_modifier(plinth, bevel)
    bpy.ops.mesh.primitive_torus_add(major_radius=0.36, minor_radius=0.009, major_segments=64, minor_segments=8, location=(0, 0, 0.094))
    ring = bpy.context.object
    ring.name = "Kobe_Eternal_Ring"
    ring.data.materials.append(gold_material)
    return [plinth, ring]


def create_static_model(human, rig, accessories):
    # Mask modifiers alter vertex indices. Disable them before extracting body and
    # fabric subsets so the original MPFB group indices still address the same
    # evaluated vertices after the armature deformation.
    for modifier in human.modifiers:
        if modifier.type == "MASK":
            modifier.show_viewport = False
            modifier.show_render = False
    bpy.context.view_layer.update()
    jersey_material = pbr_material(
        "Kobe_Jersey_Purple_Mesh",
        os.path.join(TEXTURE_ROOT, "jersey-basecolor.png"),
        os.path.join(TEXTURE_ROOT, "jersey-normal.png"),
        os.path.join(TEXTURE_ROOT, "jersey-roughness.png"),
        roughness_value=0.58,
    )
    ball_material = pbr_material(
        "Kobe_Basketball_Leather",
        os.path.join(TEXTURE_ROOT, "basketball-basecolor.png"),
        os.path.join(TEXTURE_ROOT, "basketball-normal.png"),
        os.path.join(TEXTURE_ROOT, "basketball-roughness.png"),
        roughness_value=0.72,
    )
    gold_material = pbr_material("Kobe_Championship_Gold", (0.93, 0.61, 0.12, 1), metallic=0.7, roughness_value=0.25)
    white_material = pbr_material("Kobe_Jersey_Number", (0.98, 0.96, 0.90, 1), metallic=0.05, roughness_value=0.38)
    dark_material = pbr_material("Kobe_Plinth_Black", (0.015, 0.018, 0.025, 1), metallic=0.62, roughness_value=0.27)

    body_indices = group_indices(human, "body")
    covered_feet = optional_group_indices(human, ["foot_l", "foot_r", "toe_l", "toe_r"])
    body = baked_subset(human, "Kobe_Body", body_indices - covered_feet)
    baked_accessories = []
    for source in accessories:
        is_uniform = "camisole" in source.name or "swim_shorts" in source.name
        name = "Kobe_Lakers_Jersey" if "camisole" in source.name else "Kobe_Lakers_Shorts" if "swim_shorts" in source.name else source.name.replace("Source", "Baked")
        baked_accessories.append(
            baked_subset(
                source,
                name,
                set(range(len(source.data.vertices))),
                jersey_material if is_uniform else None,
            )
        )

    # Front lettering is intentionally part of the geometry so that the memorial
    # silhouette remains legible even when texture quality is reduced.
    labels = [
        make_text("Kobe_Lakers_Wordmark", "LAKERS", 0.085, (0, -0.228, 1.85), gold_material, 0.003),
        make_text("Kobe_Number_24", "24", 0.20, (0, -0.232, 1.67), white_material, 0.004),
    ]
    ball = create_ball(ball_material)
    plinth = create_plinth(gold_material, dark_material)
    objects = [body, *baked_accessories, *labels, ball, *plinth]

    # Scale the MakeHuman source from its nominal 1.67 m body height to Bryant's
    # 1.98 m playing height before export.
    for obj in objects:
        obj.location *= 1.188
        obj.scale = (1.188, 1.188, 1.188)
        bpy.context.view_layer.objects.active = obj
        obj.select_set(True)
        bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
        obj.select_set(False)
    return objects


def clone_for_lod(objects, ratio, collection_name):
    collection = bpy.data.collections.new(collection_name)
    bpy.context.scene.collection.children.link(collection)
    clones = []
    for source in objects:
        clone = source.copy()
        clone.data = source.data.copy()
        collection.objects.link(clone)
        clone.name = f"{source.name}_{collection_name}"
        if ratio < 0.999 and len(clone.data.polygons) > 700:
            decimate = clone.modifiers.new("Web LOD", "DECIMATE")
            decimate.ratio = ratio
            decimate.use_collapse_triangulate = True
            apply_modifier(clone, decimate)
        clones.append(clone)
    return collection, clones


def export_lod(objects, lod, ratio):
    collection, clones = clone_for_lod(objects, ratio, f"KOBE_LOD{lod}")
    bpy.ops.object.select_all(action="DESELECT")
    for obj in clones:
        obj.hide_render = False
        obj.hide_viewport = False
        obj.select_set(True)
    bpy.context.view_layer.objects.active = clones[0]
    output = os.path.join(STAGING_ROOT, f"kobe-statue-lod{lod}.glb")
    bpy.ops.export_scene.gltf(
        filepath=output,
        export_format="GLB",
        use_selection=True,
        export_apply=True,
        export_texcoords=True,
        export_normals=True,
        export_tangents=True,
        export_materials="EXPORT",
        export_image_format="AUTO",
        export_yup=True,
    )
    triangles = sum(len(obj.data.loop_triangles) for obj in clones)
    print(f"KOBE_EXPORTED lod={lod} ratio={ratio} path={output} objects={len(clones)} triangles={triangles}")
    for obj in clones:
        bpy.data.objects.remove(obj, do_unlink=True)
    bpy.data.collections.remove(collection)


clear_scene()
human, rig, accessories = create_character()
pose_targets = pose_character(rig)
bpy.context.view_layer.update()
static_objects = create_static_model(human, rig, accessories)

for obj in [human, rig, *accessories, *pose_targets]:
    obj.hide_render = True
    obj.hide_viewport = True

master_path = os.path.join(WORK_ROOT, "kobe-master.blend")
bpy.ops.wm.save_as_mainfile(filepath=master_path)
print(f"KOBE_MASTER_SAVED {master_path}")

export_lod(static_objects, 0, 1.0)
export_lod(static_objects, 1, 0.56)
export_lod(static_objects, 2, 0.28)
