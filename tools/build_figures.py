"""Bake the hall's visitors: free rigged humans, posed, placed where the old box-figures stood.

  blender -b blender/hall_source.blend --python tools/build_figures.py
Writes public/models/figures.glb (static, decimated meshes; hall.js turns them into points).
Models: Mixamo characters + a Ready Player Me avatar from the three.js examples (free to use).
The .blend is not saved.
"""
import bpy, bmesh, math, os, urllib.request
from mathutils import Vector, Matrix

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
SRC = os.path.join(ROOT, 'blender', 'humans')
OUT = os.path.join(ROOT, 'public', 'models', 'figures.glb')
URL = 'https://raw.githubusercontent.com/mrdoob/three.js/dev/examples/models/gltf/'
MODELS = ['Michelle.glb', 'Soldier.glb', 'Xbot.glb', 'readyplayer.me.glb']
SKIP = ('Icosphere', 'Eye', 'Teeth')  # bone widgets + inner bits the sampler would waste points on
KEEP = (0, 1, 6)  # the ones standing naturally; the walking and combat-idle poses looked fake frozen in place
FACES = 6000  # per figure after decimation; only the surface matters

# one per old figure, in order along the hall: (model, action source, action, frame, extra yaw°)
CAST = [
    ('Michelle', 'Xbot', 'idle', 10, 0),
    ('Xbot', 'Xbot', 'idle', 0, 0),
    ('readyplayer.me', 'Soldier', 'Idle', 30, 0),
    ('Soldier', 'Soldier', 'Idle', 20, 0),
    ('Xbot', 'Xbot', 'walk', 6, 0),
    ('Michelle', 'Soldier', 'Idle', 30, 0),
    ('readyplayer.me', 'Xbot', 'idle', 40, 0),
    ('Xbot', 'Soldier', 'Walk', 12, 0),
    ('Michelle', 'Xbot', 'walk', 15, 0),
    ('Soldier', 'Xbot', 'idle', 45, 0),
    ('Xbot', 'Soldier', 'Idle', 0, 180),
]

os.makedirs(SRC, exist_ok=True)
for m in MODELS:
    p = os.path.join(SRC, m)
    if not os.path.exists(p):
        urllib.request.urlretrieve(URL + m, p)


def figure_spots():
    """Old Figures mesh: 6 loose parts per figure (legs, torso, arms, head) -> base point, height."""
    o = bpy.data.objects['Figures']
    bm = bmesh.new(); bm.from_mesh(o.data)
    seen, parts = set(), []
    for v in bm.verts:
        if v.index in seen: continue
        stack, comp = [v], []
        seen.add(v.index)
        while stack:
            x = stack.pop(); comp.append(o.matrix_world @ x.co)
            for e in x.link_edges:
                w = e.other_vert(x)
                if w.index not in seen: seen.add(w.index); stack.append(w)
        parts.append(comp)
    spots = []
    for i in range(0, len(parts), 6):
        grp = parts[i:i + 6]
        pts = [p for c in grp for p in c]
        top = max(p.z for p in pts)
        head = next(c for c in grp if len(c) > 8)
        base = sum(head, Vector()) / len(head); base.z = 0
        spots.append((base, top))
    spots.sort(key=lambda s: s[0].y)
    bpy.data.objects.remove(o)
    return spots


def load(name):
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=os.path.join(SRC, name + '.glb'))
    objs = [o for o in bpy.data.objects if o not in before]
    arm = next(o for o in objs if o.type == 'ARMATURE')
    meshes = [o for o in objs if o.type == 'MESH' and not o.name.startswith(SKIP)]
    return {'arm': arm, 'meshes': meshes, 'objs': objs}


def pose(rig, act, frame):
    """Play one of the rig's own clips at a frame."""
    ad = rig['arm'].animation_data or rig['arm'].animation_data_create()
    ad.action = act
    ad.action_slot = act.slots[0]
    bpy.context.scene.frame_set(int(frame))


KEY = lambda n: n.replace('mixamorig:', '')
NEXT = ('Spine', 'Neck', 'HandMiddle1')  # which child a branching bone points at


def aim_child(pb):
    kids = [c for c in pb.children]
    if len(kids) == 1: return KEY(kids[0].name)
    return next((KEY(c.name) for p in NEXT for c in kids if KEY(c.name).endswith(p)), None)


def retarget(src, dst):
    """Aim every dst bone at the same child joint as its src counterpart. Bone rolls, guessed tails
    and rest poses differ between these rigs (Mixamo T-pose vs RPM A-pose), so only joint positions
    carry over; the pelvis also matches the hip-to-hip line, other twist is dropped."""
    sa, da = src['arm'], dst['arm']
    if da.animation_data: da.animation_data.action = None
    for pb in da.pose.bones: pb.matrix_basis.identity()
    bpy.context.view_layer.update()
    sp = {KEY(pb.name): pb for pb in sa.pose.bones}
    dp = {KEY(pb.name): pb for pb in da.pose.bones}
    sw, dw = sa.matrix_world.to_quaternion(), da.matrix_world.to_quaternion()
    sdir = lambda a, b: (sw @ (sp[b].head - sp[a].head)).normalized()
    ddir = lambda a, b: (dw @ (dp[b].head - dp[a].head)).normalized()

    def turn(pb, q):  # q in world space
        q = dw.inverted() @ q @ dw
        m = pb.matrix.copy()
        pb.matrix = Matrix.Translation(m.translation) @ q.to_matrix().to_4x4() @ m.to_3x3().to_4x4()
        bpy.context.view_layer.update()

    for pb in da.pose.bones:  # parents come before children
        k = KEY(pb.name); c = aim_child(pb)
        if k not in sp or not c or c not in sp: continue
        turn(pb, ddir(k, c).rotation_difference(sdir(k, c)))
        if k == 'Hips':
            up = sdir(k, c)
            proj = lambda v: (v - up * v.dot(up)).normalized()
            have, want = proj(ddir('LeftUpLeg', 'RightUpLeg')), proj(sdir('LeftUpLeg', 'RightUpLeg'))
            turn(pb, have.rotation_difference(want))


def bake(rig):
    dg = bpy.context.evaluated_depsgraph_get()
    bm = bmesh.new()
    for o in rig['meshes']:
        me = bpy.data.meshes.new_from_object(o.evaluated_get(dg), depsgraph=dg)
        me.transform(o.matrix_world)
        bm.from_mesh(me)
        bpy.data.meshes.remove(me)
    me = bpy.data.meshes.new('fig')
    bm.to_mesh(me); bm.free()
    return me


spots = figure_spots()
screens = [o.matrix_world.translation.copy() for o in bpy.data.objects if o.name.startswith('Screen_')]
assert len(spots) == len(CAST), (len(spots), len(CAST))

rigs = {}
for m in MODELS:
    name = m[:-4]
    before = set(bpy.data.actions)
    rigs[name] = load(name)
    for a in set(bpy.data.actions) - before: a['src'] = name

out = []
for i, ((base, top), (rig, src, actname, frame, yaw)) in enumerate(zip(spots, CAST)):
    act = next(a for a in bpy.data.actions if a.get('src') == src and a.name.split('.')[0] == actname)
    pose(rigs[src], act, frame)
    if rig != src: retarget(rigs[src], rigs[rig])
    me = bake(rigs[rig])
    ob = bpy.data.objects.new(f'Figures_{i:02d}', me)  # GLTFLoader strips '.', hall.js keys on 'Figures'
    bpy.context.scene.collection.objects.link(ob)
    # normalise: feet on the floor, centred, as tall as the figure it replaces
    xs = [v.co for v in me.vertices]
    lo = Vector((min(v.x for v in xs), min(v.y for v in xs), min(v.z for v in xs)))
    hi = Vector((max(v.x for v in xs), max(v.y for v in xs), max(v.z for v in xs)))
    s = top / (hi.z - lo.z)
    me.transform(Matrix.Translation(Vector(((lo.x + hi.x) / -2, (lo.y + hi.y) / -2, -lo.z))))
    me.transform(Matrix.Scale(s, 4))
    # glTF characters face -Y; turn each toward the nearest screen
    tgt = min(screens, key=lambda p: (p - base).length)
    d = (tgt - base); d.z = 0
    ang = math.atan2(d.x, -d.y) + math.radians(yaw)
    me.transform(Matrix.Rotation(ang, 4, 'Z'))
    ob.location = base
    dec = ob.modifiers.new('dec', 'DECIMATE')
    dec.ratio = min(1, FACES / max(1, len(me.polygons)))
    with bpy.context.temp_override(object=ob, active_object=ob, selected_objects=[ob]):
        bpy.ops.object.modifier_apply(modifier='dec')
    out.append(ob)
    print(f'figure {i}: {rig:15s} {src}:{actname}@{frame} h={top:.2f} faces={len(ob.data.polygons)}')

out = [out[i] for i in KEEP]
for o in list(bpy.data.objects):  # leave only the visitors (the .blend is never saved)
    if o not in out: bpy.data.objects.remove(o)
bpy.ops.export_scene.gltf(filepath=OUT, export_materials='NONE', export_normals=False, export_texcoords=False,
                          export_animations=False, export_skins=False, export_morph=False)
print('wrote', OUT, os.path.getsize(OUT) // 1024, 'KB')
