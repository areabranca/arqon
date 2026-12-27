"""Generate closed solids on a shared grid. All coordinates here are millimetres."""

from itertools import product


def shape(row, openings):
    lo, hi = row["min"], row["max"]
    if row["kind"] == "room":
        return [
            (x, y, lo[2] + 1)
            for x, y in ((lo[0], lo[1]), (hi[0], lo[1]), (hi[0], hi[1]), (lo[0], hi[1]))
        ], [(0, 1, 2, 3)]
    axis = 0 if hi[0] - lo[0] > hi[1] - lo[1] else 1
    grid = [[lo[i], hi[i]] for i in range(3)]
    if len(openings) > 96:
        raise ValueError("Too many cuts on a single wall")
    for i in (axis, 2):
        grid[i] = sorted(
            set(grid[i] + [o[k][i] for o in openings for k in ("min", "max")])
        )
    cells = set(product(*(range(len(g) - 1) for g in grid)))
    for op in openings:
        for u in range(
            grid[axis].index(op["min"][axis]), grid[axis].index(op["max"][axis])
        ):
            for z in range(grid[2].index(op["min"][2]), grid[2].index(op["max"][2])):
                key = (u, 0, z) if axis == 0 else (0, u, z)
                if key not in cells:
                    raise ValueError("Overlapping wall cuts")
                cells.remove(key)
    if not cells:
        raise ValueError("Opening removes the entire wall")
    indices, faces = {}, []
    for cell in sorted(cells):
        for i in range(3):
            for side in (-1, 1):
                other = list(cell)
                other[i] += side
                if tuple(other) in cells:
                    continue
                face = []
                for a, b in ((0, 0), (1, 0), (1, 1), (0, 1)):
                    c = list(cell)
                    c[i] += int(side > 0)
                    c[(i + 1) % 3] += a
                    c[(i + 2) % 3] += b
                    point = tuple(grid[k][c[k]] for k in range(3))
                    face.append(indices.setdefault(point, len(indices)))
                faces.append(face if side > 0 else face[::-1])
    return list(indices), faces


def joinery(row):
    """Recess visual infill inside the full-depth nominal host opening."""
    lo, hi = row["min"], row["max"]
    u = 0 if hi[0] - lo[0] > hi[1] - lo[1] else 1
    v = 1 - u
    middle = (lo[v] + hi[v]) / 2
    width, height, depth = hi[u] - lo[u], hi[2] - lo[2], hi[v] - lo[v]
    rail = min(54, width / 6, height / 6)
    window = row["kind"] == "window"
    bottom = rail if window else 0
    panels = max(1, round(width / 1350)) if window else 1
    pitch = (width - rail) / panels
    points, faces, materials = [], [], []

    def box(x0, x1, z0, z1, thickness, slot):
        a, b = list(lo), list(hi)
        a[u], b[u] = lo[u] + x0, lo[u] + x1
        a[2], b[2] = lo[2] + z0, lo[2] + z1
        a[v], b[v] = middle - thickness / 2, middle + thickness / 2
        verts, quads = shape(dict(kind="solid", min=a, max=b), [])
        faces.extend([[len(points) + i for i in q] for q in quads])
        points.extend(verts)
        materials.extend([slot] * len(quads))

    frame = min(85, depth)
    box(0, width, height - rail, height, frame, 1)
    if window:
        box(0, width, 0, bottom, frame, 1)
    for i in range(panels + 1):
        box(i * pitch, i * pitch + rail, bottom, height - rail, frame, 1)
        if i < panels:
            box(
                i * pitch + rail,
                (i + 1) * pitch,
                bottom,
                height - rail,
                min(depth, 12 if window else 45),
                0,
            )
    return points, faces, materials
