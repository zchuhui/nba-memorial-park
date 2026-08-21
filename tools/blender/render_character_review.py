import math
import os
import sys

import bpy
from mathutils import Vector


def look_at(obj, target):
    direction = Vector(target) - obj.location
    obj.rotation_euler = direction.to_track_quat("-Z", "Y").to_euler()


args = sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else []
if len(args) < 2:
    raise RuntimeError("Usage: render_character_review.py <blend-file> <output-prefix>")

blend_file = os.path.abspath(args[0])
output_prefix = os.path.abspath(args[1])
os.makedirs(os.path.dirname(output_prefix), exist_ok=True)
bpy.ops.wm.open_mainfile(filepath=blend_file)

scene = bpy.context.scene
scene.render.engine = "BLENDER_EEVEE"
scene.render.resolution_x = 720
scene.render.resolution_y = 960
scene.render.resolution_percentage = 100
scene.render.image_settings.file_format = "PNG"
scene.render.film_transparent = False
scene.world.color = (0.025, 0.03, 0.045)

for light_data in list(bpy.data.lights):
    bpy.data.lights.remove(light_data, do_unlink=True)

def area_light(name, location, energy, size, color):
    data = bpy.data.lights.new(name, "AREA")
    data.energy = energy
    data.shape = "DISK"
    data.size = size
    data.color = color
    obj = bpy.data.objects.new(name, data)
    bpy.context.collection.objects.link(obj)
    obj.location = location
    look_at(obj, (0, 0, 1.35))

area_light("Key", (-3.2, -4.2, 4.8), 1050, 3.0, (1.0, 0.78, 0.64))
area_light("Fill", (3.5, -2.2, 2.8), 650, 2.6, (0.58, 0.68, 1.0))
area_light("Rim", (1.5, 2.5, 4.0), 900, 2.2, (0.72, 0.62, 1.0))

camera_data = bpy.data.cameras.new("ReviewCamera")
camera = bpy.data.objects.new("ReviewCamera", camera_data)
bpy.context.collection.objects.link(camera)
scene.camera = camera
camera.data.lens = 72

views = {
    "front": ((0, -5.8, 1.35), (0, 0, 1.3)),
    "three-quarter": ((3.4, -4.4, 1.6), (0, 0, 1.35)),
    "profile": ((5.8, 0, 1.4), (0, 0, 1.3)),
}
for label, (position, target) in views.items():
    camera.location = position
    look_at(camera, target)
    scene.render.filepath = f"{output_prefix}-{label}.png"
    bpy.ops.render.render(write_still=True)
    print(f"REVIEW_RENDER {scene.render.filepath}")
