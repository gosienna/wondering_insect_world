"""Cut the hollow out of the Meshy tree section and pack it for the game.

blender -b -P tools/bake_hollow.py -- "$HOME/Downloads/Meshy_AI_Hollow_Oak_Haven_20261228_texture.glb"

Writes assets/hollow-shape.js (contact volume) and assets/hollow-model.js
(visible mesh and textures). Coordinates are game units of 25 mm in the frame
of OakSurface.hollow: x right, y out of the bark, z down the trunk. The model's
own trunk curvature and leaf sprig are removed; the game bends the patch onto the oak.
"""
import base64, json, math, os, sys, tempfile
import bmesh, bpy
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree

SOURCE = sys.argv[sys.argv.index('--') + 1]
ASSETS = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'assets')
SCALE = 72                       # game units per model unit
AXIS, RADIUS, HOLE = (.21, .07), .59, -.06   # model trunk axis, its radius, hole height
REACH = (36, 40)                 # patch half-width and half-height
STEP, LOW, COUNT = .6, (-37.2, -36, -40.8), (125, 88, 137)
TRIANGLES = 90000


def pack(a):
    return base64.b64encode(np.ascontiguousarray(a).tobytes()).decode()


def blur(a, sigma):
    r = int(3 * sigma + 1)
    k = np.exp(-.5 * (np.arange(-r, r + 1) / sigma) ** 2)
    k /= k.sum()
    for axis in range(3):
        pad = [(0, 0)] * 3
        pad[axis] = (r, r)
        p = np.pad(a, pad, mode='edge')
        a = sum(w * np.take(p, range(i, i + a.shape[axis]), axis) for i, w in enumerate(k))
    return a


def new_object(name, mesh):
    o = bpy.data.objects.new(name, mesh)
    bpy.context.scene.collection.objects.link(o)
    return o


def keep_faces(bm, keep):
    bm.faces.ensure_lookup_table()
    bmesh.ops.delete(bm, geom=[f for f in bm.faces if not keep[f.index]], context='FACES')


def drop_crumbs(bm):
    seen, small = set(), []
    for v in bm.verts:
        if v in seen: continue
        stack, group = [v], [v]; seen.add(v)
        while stack:
            for e in stack.pop().link_edges:
                for w in e.verts:
                    if w not in seen: seen.add(w); stack.append(w); group.append(w)
        if len(group) < 900: small += group
    bmesh.ops.delete(bm, geom=small, context='VERTS')


def decimate(name, bm, triangles):
    mesh = bpy.data.meshes.new(name)
    bmesh.ops.triangulate(bm, faces=bm.faces)
    bm.to_mesh(mesh)
    o = new_object(name, mesh)
    m = o.modifiers.new('d', 'DECIMATE')
    m.ratio = min(1, triangles / len(mesh.polygons))
    result = bpy.data.meshes.new_from_object(o.evaluated_get(bpy.context.evaluated_depsgraph_get()))
    print(name, len(mesh.polygons), '->', len(result.polygons))
    return result


def arrays(mesh):
    """Weld corners that share a vertex and UV into one game vertex."""
    mesh.calc_loop_triangles()
    loops = np.array([t.loops[:] for t in mesh.loop_triangles]).ravel()
    vert = np.zeros(len(mesh.loops), int); mesh.loops.foreach_get('vertex_index', vert)
    uv = np.zeros(2 * len(mesh.loops)); mesh.uv_layers[0].uv.foreach_get('vector', uv)
    co = np.zeros(3 * len(mesh.vertices)); mesh.vertices.foreach_get('co', co)
    no = np.zeros(3 * len(mesh.vertices)); mesh.vertices.foreach_get('normal', no)
    uv = np.clip(np.round(uv.reshape(-1, 2) * 65535), 0, 65535).astype(np.uint16)
    key = np.c_[vert, uv][loops]
    unique, index = np.unique(key, axis=0, return_inverse=True)
    v = unique[:, 0]
    return co.reshape(-1, 3)[v], no.reshape(-1, 3)[v], unique[:, 1:].astype(np.uint16), index.ravel()


def occlusion(co, no, tree, rays=48):
    rng = np.random.default_rng(5)
    out = np.zeros(len(co))
    for i, (p, n) in enumerate(zip(co, no)):
        n = Vector(n)
        q = n.to_track_quat('Z', 'Y')
        u, a = rng.random(rays), rng.random(rays) * 2 * math.pi
        start = Vector(p) + n * .12
        for s, t in zip(u, a):
            d = q @ Vector((math.sqrt(s) * math.cos(t), math.sqrt(s) * math.sin(t), math.sqrt(1 - s)))
            out[i] += tree.ray_cast(start, d, 80)[0] is None
    return np.round(255 * out / rays).astype(np.uint8)


bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=SOURCE)
source = next(o for o in bpy.data.objects if o.type == 'MESH')
images = {i.name: i for i in bpy.data.images}
bm = bmesh.new(); bm.from_mesh(source.data)
bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-6)

raw = np.array([v.co[:] for v in bm.verts])
dx, back = raw[:, 0] - AXIS[0], raw[:, 1] - AXIS[1]
bark = np.sqrt(np.maximum(RADIUS ** 2 - dx ** 2, .02))
# Ease the outer half so the lip does not end in a cliff at either side.
flat = RADIUS - .8 * (RADIUS - bark)
local = SCALE * np.c_[dx, -back - flat, -(raw[:, 2] - HOLE)]
tri = np.array([[v.index for v in f.verts] for f in bm.faces])
centre = local[tri].mean(1)
reach = np.hypot(centre[:, 0] / REACH[0], centre[:, 2] / REACH[1])
radial = np.hypot(raw[:, 0] - AXIS[0], raw[:, 1] - AXIS[1])[tri].mean(1)
# Leaves and twigs are thin: a ray straight in, or straight out, leaves the
# solid almost at once. Bark flakes can be thin too, but only in small pieces.
sprig = np.zeros(len(tri), bool)
whole = BVHTree.FromBMesh(bm)
bm.faces.ensure_lookup_table()
for i in np.flatnonzero((radial > .655) & (centre[:, 0] < -10) & (centre[:, 2] < 6) & (back[tri].mean(1) < .1)):
    f = bm.faces[i]
    c = f.calc_center_median()
    into = -f.normal
    hit = whole.ray_cast(c + into * 1e-4, into, .035)[0]
    sprig[i] = hit is not None
left = set(np.flatnonzero(sprig).tolist())
while left:
    stack = [left.pop()]; group = stack[:]
    while stack:
        for e in bm.faces[stack.pop()].edges:
            for g in e.link_faces:
                if g.index in left:
                    left.remove(g.index); stack.append(g.index); group.append(g.index)
    if len(group) > 1500: print('sprig piece', len(group), centre[group].min(0).round(1), centre[group].max(0).round(1))
    else: sprig[group] = False
for v, p in zip(bm.verts, local):
    v.co = p
bm.normal_update()
patch = ~sprig & (back[tri].mean(1) < 0) & (centre[:, 1] > -38) & (centre[:, 1] < 14.8)

# Contact volume. Columns along y cross the wood an odd number of times when solid.
sx, sy, sz = (LOW[i] + STEP * np.arange(COUNT[i]) for i in range(3))
near = bm.copy(); near.faces.ensure_lookup_table()
keep_faces(near, patch & (reach < 1.25))
drop_crumbs(near)
tree = BVHTree.FromBMesh(near)
fine = np.zeros(COUNT)
for i, x in enumerate(sx):
    for k, z in enumerate(sz):
        hits, y = [], 40.
        while len(hits) < 24:
            h = tree.ray_cast(Vector((x + 1e-4, y, z + 1e-4)), Vector((0, -1, 0)))[0]
            if h is None:
                break
            hits.append(h.y); y = h.y - 1e-3
        solid = (np.array(hits)[None, :] > sy[:, None]).sum(1) % 2 == 1 if hits else sy < 0
        for j, y in enumerate(sy):
            d = tree.find_nearest(Vector((x, y, z)))[3]
            fine[i, j, k] = -d if solid[j] else d
print('volume', fine.min(), fine.max())
smooth = blur(np.clip(fine, -8, 8), 1.7 / STEP)[::2, ::2, ::2]

shape = dict(step=STEP, low=LOW, count=COUNT, reach=REACH,
             coarse=list(smooth.shape),
             fine=pack(np.round(np.clip(fine, -2.5, 2.5) * 50).astype(np.int8)),
             smooth=pack(np.round(smooth * 4000).astype('<i2')))
with open(os.path.join(ASSETS, 'hollow-shape.js'), 'w') as f:
    f.write('// Generated by tools/bake_hollow.py. Signed distances around the hollow.\nconst hollowShape='
            + json.dumps(shape, separators=(',', ':'))
            + "\nif(typeof module!=='undefined')module.exports=hollowShape\n")

visible = near.copy(); visible.faces.ensure_lookup_table()
c = np.array([f.calc_center_median()[:] for f in visible.faces])
keep_faces(visible, np.hypot(c[:, 0] / REACH[0], c[:, 2] / REACH[1]) < 1.01)
drop_crumbs(visible)
co, no, uv, index = arrays(decimate('bark', visible, TRIANGLES))
print('bounds', co.min(0), co.max(0), len(co))
bark = dict(position=pack(np.round(co * 400).astype('<i2')), uv=pack(uv.astype('<u2')),
            ao=pack(occlusion(co, no, tree)), index=pack(index.astype('<u4')))
# Note which texels are used.
used = np.zeros((2048, 2048), bool)
for a, b, d in uv[index].reshape(-1, 3, 2) / 65535 * 2047:
    lo, hi = np.floor(np.minimum(np.minimum(a, b), d)).astype(int), np.ceil(np.maximum(np.maximum(a, b), d)).astype(int)
    if (hi - lo).max() < 200: used[lo[1]:hi[1] + 1, lo[0]:hi[0] + 1] = True

grown = used.copy()
for s in range(-10, 11, 2):
    for t in range(-10, 11, 2):
        grown |= np.roll(used, (s, t), (0, 1))
print('texture used', grown.mean())
textures = {}
for key, name, flat, size in (('map', 'Image_0', None, 2048), ('normal', 'Image_2', (.5, .5, 1), 2048)):
    img = images[name]
    px = np.zeros(2048 * 2048 * 4, np.float32); img.pixels.foreach_get(px)
    px = px.reshape(2048, 2048, 4)
    px[~grown, :3] = flat or px[grown, :3].mean(0)
    out = bpy.data.images.new(key, 2048, 2048)
    out.colorspace_settings.name = img.colorspace_settings.name
    out.pixels.foreach_set(px.ravel())
    path = os.path.join(tempfile.mkdtemp(), key + '.webp')
    out.filepath_raw = path; out.file_format = 'WEBP'; out.save(quality=84)
    data = open(path, 'rb').read()
    print(key, len(data))
    textures[key] = 'data:image/webp;base64,' + base64.b64encode(data).decode()
with open(os.path.join(ASSETS, 'hollow-model.js'), 'w') as f:
    f.write('// Generated by tools/bake_hollow.py. Positions are 1/400 game unit.\nconst hollowModel='
            + json.dumps(dict(bark=bark, **textures), separators=(',', ':')) + '\n')
