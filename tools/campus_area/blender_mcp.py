"""Read selected exported batches in temporary Blender data, without opening the file."""
from contextlib import contextmanager
from pathlib import Path

import bpy
from mathutils.bvhtree import BVHTree
import numpy as np


@contextmanager
def batches(blend, *names):
    """Use exact manifest batch names. Do not retain Blender references outside the block."""
    if not names:
        raise ValueError("Select at least one batch")
    with bpy.data.temp_data() as temp:
        with temp.libraries.load(str(Path(blend).resolve())) as (src, dst):
            missing = set(names) - set(src.objects)
            if missing:
                raise KeyError(sorted(missing))
            dst.objects = list(names)
        yield {obj.name: obj.data for obj in dst.objects}


def cast(blend, names, rays):
    """Nearest triangle along each (origin, direction, distance) in east/north/up metres."""
    hits = [None] * len(rays)
    with batches(blend, *names) as meshes:
        for name, mesh in meshes.items():
            vertices = np.empty(len(mesh.vertices) * 3, dtype=np.float32)
            indices = np.empty(len(mesh.loops), dtype=np.int32)
            mesh.vertices.foreach_get("co", vertices)
            mesh.loops.foreach_get("vertex_index", indices)
            if len(indices) != 3*len(mesh.polygons):
                raise ValueError("Expected a triangulated export")
            tree = BVHTree.FromPolygons(vertices.reshape(-1, 3), indices.reshape(-1, 3),
                                        all_triangles=True)
            for i, (origin, direction, limit) in enumerate(rays):
                point, normal, face, distance = tree.ray_cast(origin, direction, limit)
                if point is not None and (hits[i] is None or distance < hits[i]["distance"]):
                    hits[i] = dict(batch=name, face=face, point=list(point),
                                   normal=list(normal), distance=distance)
    return hits
