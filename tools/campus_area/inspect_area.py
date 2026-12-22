"""Run with Blender --background --factory-startup --python-exit-code 1 --python ... -- DIR."""
import argparse
import json
import math
from pathlib import Path
import sys

import bpy
from mathutils import Matrix, Vector


def read(file):
    return json.loads(file.read_text(encoding="utf8"))


def save(file, data):
    with file.open("x", encoding="utf8") as output:
        json.dump(data, output, indent=2, allow_nan=False)


def ray(objects, pos, direction=(0, 0, -1), limit=1000):
    # GLB batches are already in world metres. Check this before using local rays.
    nearest = None
    for obj in objects:
        ok, point, normal, _ = obj.ray_cast(pos, direction, distance=limit)
        if ok:
            limit = (point - Vector(pos)).length
            nearest = dict(source=obj["source"], distance=limit, z=point.z, normal_z=normal.z)
    return nearest


def survey(profiles, meshes):
    pavement = [m for m in meshes if m["source"] in ("paths-surfaces", "campus-parking-lots")
                or m["source"].endswith("-asphalt")]
    ground = [m for m in meshes if m["source"] == "terrain-campus"]
    results = {}
    for key, profile in profiles.items():
        rows = profile.pop("rows")
        if profile["bridge"]:
            results[key] = dict(**profile, skipped="bridge")
            continue
        samples, peaks = [], {}
        profile["ends"] = [rows[0][1][:2], rows[-1][1][:2]]
        missing = 0

        def measure(metric, value, point):
            if metric not in peaks or abs(value) > abs(peaks[metric]["value"]):
                peaks[metric] = dict(value=round(value, 6), en=point[:2])

        for row in rows:
            top = []
            for e, n, walking in row:
                point = (e, n, 300)
                hit = ray(pavement, point)
                soil = ray(ground, point)
                h = hit["z"] if hit else None
                top.append(h)
                if h is None:
                    missing += 1
                    continue
                measure("surface_minus_walk_m", h-walking, point)
                if soil:
                    measure("terrain_minus_surface_m", soil["z"]-h, point)
                    if soil["z"] > h:
                        measure("terrain_above_m", soil["z"]-h, point)
            if top[0] is not None and top[2] is not None and profile["width"]:
                measure("crossfall_pct", 100*(top[2]-top[0])/profile["width"], row[1])
            for lane, h in enumerate(top):
                if h is None or not samples or samples[-1][lane] is None:
                    continue
                last = samples[-1][lane]
                measure("slope_pct", 100*(h-last)/profile["step"], row[lane])
                if len(samples) > 1 and samples[-2][lane] is not None:
                    measure("kink_m", h - 2*last + samples[-2][lane], rows[len(samples)-1][lane])
            samples.append(top)
        results[key] = dict(**profile, peaks=peaks, missing=missing, heights=samples)
    return results


def facades(views, meshes):
    # First-hit candidates only. Canopies and adjacent buildings can obstruct a ray.
    walls = [m for m in meshes if m["source"].startswith("buildings-") or
             m["source"].endswith(("-brick", "-siding", "-panel", "-glass", "-trim", "-roof"))]
    results = {}
    for key, view in views.items():
        if "target" not in view:
            continue
        eye, target = Vector(view["eye"]), Vector(view["target"])
        inward = (target-eye).normalized()
        z = view["z"]
        hit = ray(walls, (*eye, z), (*inward, 0), (target-eye).length+8)
        if hit:
            hit["setback_m"] = hit["distance"] - (target-eye).length
        roof = ray(walls, (*(target+inward*1.2), 300))
        results[key] = dict(feature=view["feature"], front=hit, overhead=roof)
    return results


def camera_pose(view, elevation, roof=None):
    if "centre" in view:
        return dict(location=[*view["centre"], 350], rotation=[0, 0, 0], span=view["span"])
    if elevation:
        target = Vector(view["target"])
        out = (Vector(view["eye"])-target).normalized()
        base = view["z"] - view["height"]
        height = max(10, roof["z"] - base if roof else 25)
        return dict(location=[*(target + 60*out), base + height*0.56],
                    rotation=[math.pi/2, 0, view["yaw"]], span=max(27, height*1.28+5), near=55)
    return dict(location=[*view["eye"], view["z"]],
                rotation=[math.pi/2 + view["pitch"], 0, view["yaw"]])


def prepare_camera(scene):
    camera = bpy.data.objects.new("Review", bpy.data.cameras.new("Review"))
    scene.collection.objects.link(camera)
    scene.camera = camera
    camera.data.clip_end = 1500
    camera.data.sensor_fit = "VERTICAL"
    camera.data.angle = math.radians(70)
    scene.render.engine = "BLENDER_WORKBENCH"
    scene.display.shading.light = "STUDIO"
    scene.display.shading.color_type = "VERTEX"
    scene.display.shading.show_cavity = True
    scene.world = bpy.data.worlds.new("Review background")
    scene.world.color = (0.61, 0.72, 0.82)
    scene.display.shading.background_type = "WORLD"
    scene.render.resolution_x = scene.render.resolution_y = 960
    scene.render.resolution_percentage = 100
    scene.render.image_settings.file_format = "PNG"
    scene.view_settings.view_transform = "Standard"
    for screen in bpy.data.screens:
        for area in screen.areas:
            if area.type == "VIEW_3D":
                space = area.spaces.active
                space.shading.color_type = "VERTEX"
                space.clip_end = 2500
                space.region_3d.view_perspective = "CAMERA"
    return camera


def main():
    if not bpy.app.background:
        raise RuntimeError("Run in a separate background Blender process")
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("folder", type=Path)
    parser.add_argument("--views", nargs="+", default=["plan"], help="Keys in views.json, or elev-b...")
    parser.add_argument("--replay", type=Path, help="Render exact poses from an earlier cameras.json")
    parser.add_argument("--out", type=Path, help="New inspection directory (default DIR/inspection)")
    args = parser.parse_args(sys.argv[sys.argv.index("--")+1:])
    folder = args.folder.resolve()
    out = args.out.resolve() if args.out else folder / "inspection"
    manifest = read(folder / "manifest.json")
    area = manifest["area"]
    views = read(folder / "views.json")
    out.mkdir(parents=True, exist_ok=False)
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.name = "Campus " + area
    bpy.ops.import_scene.gltf(filepath=str(folder / (area + ".glb")))
    meshes = [o for o in scene.objects if o.type == "MESH"]
    counts = {o.name: len(o.data.polygons) for o in meshes}
    if counts != {b["name"]: b["triangles"] for b in manifest["batches"]}:
        raise ValueError("Blender batch names or triangle counts changed during import")
    if any(o.matrix_world != Matrix.Identity(4) for o in meshes):
        raise ValueError("Unexpected transforms on imported geometry")
    profiles = survey(read(folder / "profiles.json"), meshes)
    faces = facades(views, meshes)
    save(out / "routes.json", profiles)
    save(out / "facades.json", faces)
    print(area, len(meshes), "meshes,", sum(counts.values()), "triangles,",
          len(faces), "facade samples,", len(profiles), "route segments")
    if args.replay:
        replay = read(args.replay)
        if replay["area"] != area:
            raise ValueError("Replay must use the same area")
        poses = replay["poses"]
    else:
        poses = {}
        for key in args.views:
            base = key.removeprefix("elev-")
            poses[key] = camera_pose(views[base], key != base, faces.get(base, {}).get("overhead"))
    save(out / "cameras.json", dict(area=area, poses=poses, replay=bool(args.replay)))
    camera = prepare_camera(scene)
    if not poses:
        raise ValueError("No cameras to render")
    for key, pose in poses.items():
        if not key.replace("-", "").isalnum():
            raise ValueError("Invalid view key")
        camera.location, camera.rotation_euler = pose["location"], pose["rotation"]
        camera.data.clip_start = pose.get("near", 0.05)
        camera.data.type = "ORTHO" if "span" in pose else "PERSP"
        if "span" in pose:
            camera.data.ortho_scale = pose["span"]
        scene.render.filepath = str(out / (key + ".png"))
        bpy.ops.render.render(write_still=True)
    scene.render.filepath = "//"
    bpy.ops.wm.save_as_mainfile(filepath=str(out / (area + ".blend")), compress=True)


if __name__ == "__main__":
    main()
