# Grava a luz do quarto e exporta pro site.
# blender -b quarto.blend -P assar.py -- <pasta de saida> <resolucao> <amostras>
#
# Sai: albedo.png (cor dos móveis), luz_<grupo>_<casca|moveis>.npy (luz pura, sem cor), sondas.json e malhas.npz

import bpy, bmesh, math, sys, os, json, time
import numpy as np
from mathutils import Vector, Matrix
from mathutils.bvhtree import BVHTree

OUT, RES, SPP = sys.argv[sys.argv.index('--') + 1:][:3]
RES, SPP = int(RES), int(SPP)
os.makedirs(OUT, exist_ok=True)
scene = bpy.context.scene
C = bpy.data.collections
V = lambda x, y, z: Vector((x, -z, y))
GROUPS = ['sol', 'globo', 'led1', 'led2', 'tv', 'monitores', 'pc', 'luminaria']
t0 = time.time()
def log(*a): print(f'[{time.time() - t0:6.1f}s]', *a, flush=True)

# ---------- Metal vira cor pura (o brilho é feito no site) ----------
for m in bpy.data.materials:
    if not m.use_nodes: continue
    for b in [n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED']:
        for l in list(b.inputs['Metallic'].links): m.node_tree.links.remove(l)
        b.inputs['Metallic'].default_value = 0
        b.inputs['Emission Strength'].default_value = 0
        for l in list(b.inputs['Emission Strength'].links): m.node_tree.links.remove(l)

# ---------- Junta em duas malhas ----------
for o in list(C['moveis'].objects):
    if o.name.startswith('arte_'): C['moveis'].objects.unlink(o); C['casca'].objects.link(o)
def join(cname, name):
    bpy.ops.object.select_all(action='DESELECT')
    obs = [o for o in C[cname].objects if o.type == 'MESH']
    for o in obs:
        if o.data.users > 1: o.data = o.data.copy()
        # só os quadros têm UV que interessa; no resto ela é refeita
        if not o.name.startswith('arte_'):
            uv0 = o.data.uv_layers.active
            if uv0: uv0.name = 'orig'
            else: o.data.uv_layers.new(name='orig')
        else: o.data.uv_layers[0].name = 'orig'
        o.select_set(True)
    bpy.context.view_layer.objects.active = obs[0]
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    bpy.ops.object.join()
    o = bpy.context.object; o.name = name
    for l in [l.name for l in o.data.uv_layers if l.name != 'orig']: o.data.uv_layers.remove(o.data.uv_layers[l])
    return o
casca, moveis = join('casca', 'CASCA'), join('moveis', 'MOVEIS')
# cada malha com os seus materiais: a gravação escolhe a imagem pelo material
for i, m in enumerate(moveis.data.materials): moveis.data.materials[i] = m.copy()
log('faces', len(casca.data.polygons), len(moveis.data.polygons))

# ---------- Joga fora o que a câmera nunca vê ----------
cams = []
tgt = Vector((1.75, 0.95, 1.85))
for az in (-40, -20, 0, 20, 40):
    for el in (14, 34, 54):
        a = math.radians(43.6 + az); e = math.radians(el)
        cams.append(V(*(tgt + Vector((math.sin(math.pi / 2 - a) * math.cos(e), math.sin(e), math.cos(math.pi / 2 - a) * math.cos(e))) * 10)))
info = scene['info']
cams += [V(1.22, info['botY'] + 0.02, 0.86), V(1.8, info['tvY'], 2.95), V(1.5, 1.6, 1.9), V(2.4, 1.6, 2.4)]
bmA = bmesh.new()
for o in (casca, moveis): bmA.from_mesh(o.data)
bvh = BVHTree.FromBMesh(bmA); bmA.free()
import random
rng = random.Random(3)
def cull(o):
    # A normal do modelo é guardada em relação às faces vizinhas: apagar uma vizinha estraga as outras (vira mancha preta).
    # Por isso ela vai pra um atributo comum antes do corte e volta depois.
    me = o.data; a = np.empty(len(me.loops) * 3, np.float32); me.corner_normals.foreach_get('vector', a)
    me.attributes.new('nrm', 'FLOAT_VECTOR', 'CORNER').data.foreach_set('vector', a)
    bm = bmesh.new(); bm.from_mesh(me); bm.faces.ensure_lookup_table(); keep = set(); NRM = bm.loops.layers.float_vector['nrm']
    for f in list(bm.faces):
        c = f.calc_center_median(); n = f.normal.copy(); vs = [v.co for v in f.verts]
        pts = [c] + [c.lerp(v, 0.8) for v in vs]
        for _ in range(min(60, int(f.calc_area() / 0.0015))):  # face grande com coisa em cima: procura uma fresta visível
            k = rng.randrange(1, len(vs) - 1); a, b = rng.random(), rng.random()
            if a + b > 1: a, b = 1 - a, 1 - b
            pts.append(vs[0] + (vs[k] - vs[0]) * a + (vs[k + 1] - vs[0]) * b)
        # De que lado a câmera vê esta face? A gravação só ilumina a frente, e alguns modelos têm peça do avesso.
        front = back = 0
        for q in pts:
            for cam in cams:
                d = cam - q; side = n.dot(d)
                if (side > 0 and front) or (side <= 0 and back): continue
                if bvh.ray_cast(q + (n if side > 0 else -n) * 0.0005, d.normalized())[0] is None:
                    if side > 0: front = 1
                    else: back = 1
            if front: break
        if not (front or back): continue
        if not front:
            old = {l.vert: l[NRM].copy() for l in f.loops}; f.normal_flip()
            for l in f.loops: l[NRM] = -old[l.vert]
        keep.add(f)
    # vizinhas pequenas ficam também: evita furinho em superfície cheia de dobra
    front = keep
    for _ in range(3):
        front = {g for f in front for v in f.verts for g in v.link_faces if g not in keep and g.calc_area() < 0.0015 and any(g.normal.dot(c - g.calc_center_median()) > 0 for c in cams)}
        keep |= front
    bmesh.ops.delete(bm, geom=[f for f in bm.faces if f not in keep], context='FACES')
    bm.to_mesh(me); bm.free()
    a = np.empty(len(me.loops) * 3, np.float32); me.attributes['nrm'].data.foreach_get('vector', a)
    me.normals_split_custom_set(a.reshape(-1, 3).tolist()); me.attributes.remove(me.attributes['nrm'])
for o in (casca, moveis): cull(o)
log('visíveis', len(casca.data.polygons), len(moveis.data.polygons))

# ---------- UVs ----------
def unwrap(o, margin):
    me = o.data
    lm = me.uv_layers.new(name='lm'); me.uv_layers.active = lm
    me.uv_layers['orig'].active_render = True   # a textura do modelo é lida pela UV original; a gravação sai na nova
    bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active = o
    bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.smart_project(angle_limit=math.radians(70), island_margin=0, area_weight=0.6, correct_aspect=False, scale_to_bounds=False)
    bpy.ops.uv.average_islands_scale()
    bpy.ops.uv.pack_islands(rotate=True, margin_method='FRACTION', margin=margin, shape_method='AABB')
    bpy.ops.object.mode_set(mode='OBJECT')
unwrap(casca, 0.0025); log('uv casca'); unwrap(moveis, 0.0008); log('uv moveis')

# ---------- Cycles ----------
scene.render.engine = 'CYCLES'
p = bpy.context.preferences.addons['cycles'].preferences; p.compute_device_type = 'OPTIX'; p.get_devices()
for d in p.devices: d.use = d.type == 'OPTIX'
scene.cycles.device = 'GPU'; scene.cycles.use_adaptive_sampling = False
scene.cycles.max_bounces = 6; scene.cycles.diffuse_bounces = 5; scene.cycles.glossy_bounces = 1; scene.cycles.caustics_reflective = False
scene.cycles.sample_clamp_indirect = 4
scene.render.bake.margin = 6; scene.render.bake.margin_type = 'EXTEND'
W = scene.world.node_tree.nodes['Background']; W.inputs[0].default_value = (1, 1, 1, 1)
for o in C['brilho'].objects: o.hide_render = True   # quem ilumina são as luzes; as telas não podem tampar

BASE = dict(sol=0.25)  # desfaz o ajuste da prévia
for g in GROUPS:
    for o in C['luz_' + g].objects: o.data.color = (1, 1, 1); o.data.energy /= BASE.get(g, 1)

def target(o, img):
    for m in o.data.materials:
        nt = m.node_tree; n = nt.nodes.get('ASSAR') or nt.nodes.new('ShaderNodeTexImage'); n.name = 'ASSAR'; n.image = img
        for k in nt.nodes: k.select = False
        n.select = True; nt.nodes.active = n
def pixels(img):
    a = np.empty(img.size[0] * img.size[1] * 4, np.float32); img.pixels.foreach_get(a); return a.reshape(img.size[1], img.size[0], 4)

# Teto e paredes que faltam: só pra lua/sol entrarem pela janela, e não por cima da parede
def blocker(n, pts):
    me = bpy.data.meshes.new(n); me.from_pydata([V(*q) for q in pts], [], [(0, 1, 2, 3)]); o = bpy.data.objects.new(n, me); scene.collection.objects.link(o); return o
teto = blocker('teto', [(-0.2, 2.62, -0.2), (4.6, 2.62, -0.2), (4.6, 2.62, 4.6), (-0.2, 2.62, 4.6)])
lado = blocker('lado', [(4.05, 0, -0.2), (4.05, 2.7, -0.2), (4.05, 2.7, 4.6), (4.05, 0, 4.6)])

# Sonda: seis lados da luz no lugar do cubo (ele se mexe, então não usa mapa)
def probe(name, loc, size):
    bm = bmesh.new(); uv = bm.loops.layers.uv.new('lm'); s = size / 2
    dirs = [Vector(d) for d in ((1, 0, 0), (-1, 0, 0), (0, 0, 1), (0, 0, -1), (0, -1, 0), (0, 1, 0))]  # +x -x +y -y +z -z do three
    for i, n in enumerate(dirs):
        u = Vector((0, 0, 1)) if abs(n.z) < 0.5 else Vector((1, 0, 0)); w = n.cross(u)
        vs = [bm.verts.new(n * s + u * a * s + w * b * s) for a, b in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
        f = bm.faces.new(vs); f.normal_update()
        if f.normal.dot(n) < 0: f.normal_flip()
        for l in f.loops:
            k = vs.index(l.vert); a, b = ((0, 0), (1, 0), (1, 1), (0, 1))[k]; l[uv].uv = ((i + a) / 6, b)
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free()
    o = bpy.data.objects.new(name, me); scene.collection.objects.link(o); o.location = loc
    m = bpy.data.materials.new(name); m.use_nodes = True; me.materials.append(m); return o
CUBE = (0.80, 0.157, 3.60)
probes = {'cubo': probe('S_cubo', V(*CUBE), 0.30)}
P = {k: {} for k in probes}
for o in probes.values(): o.hide_render = True

def bake(obs, spp, **k):
    bpy.ops.object.select_all(action='DESELECT')
    for o in obs: o.select_set(True)
    bpy.context.view_layer.objects.active = obs[0]
    scene.cycles.samples = spp; bpy.ops.object.bake(use_clear=True, **k)

# ---------- Malhas ----------
def mesh_data(o, uvs=(), normals=False):
    me = o.data; me.calc_loop_triangles(); mw = o.matrix_world
    nl = len(me.loops); vi = np.empty(nl, np.int32); me.loops.foreach_get('vertex_index', vi)
    co = np.empty(len(me.vertices) * 3, np.float32); me.vertices.foreach_get('co', co); co = co.reshape(-1, 3)
    R = np.array(mw.to_3x3()); co = co @ R.T + np.array(mw.translation)
    cols = [np.stack([co[:, 0], co[:, 2], -co[:, 1]], 1)[vi]]
    for u in uvs:
        a = np.empty(nl * 2, np.float32); me.uv_layers[u].data.foreach_get('uv', a); cols.append(a.reshape(-1, 2))
    if normals:
        a = np.array([tuple(mw.to_3x3() @ n.vector) for n in me.corner_normals], np.float32); cols.append(np.stack([a[:, 0], a[:, 2], -a[:, 1]], 1))
    tri = np.array([t.loops[:] for t in me.loop_triangles], np.int32); tm = np.array([t.material_index for t in me.loop_triangles], np.int32)
    return np.concatenate(cols, 1), tri, tm, [m.name for m in me.materials]
D = {}
def put(n, *a):
    v, t, m, names = a; D[n + '_v'], D[n + '_t'], D[n + '_m'], D[n + '_n'] = v, t, m, np.array(names)
put('casca', *mesh_data(casca, ('orig', 'lm'), normals=True)); put('moveis', *mesh_data(moveis, ('lm',), normals=True))
for o in C['brilho'].objects: put('b_' + o.name, *mesh_data(o))
np.savez(f'{OUT}/malhas.npz', **D)
# ---------- Cor dos móveis ----------
W.inputs[1].default_value = 0
alb = bpy.data.images.new('ALBEDO', 3072, 3072, alpha=False); target(moveis, alb)
bake([moveis], 24, type='DIFFUSE', pass_filter={'COLOR'}); alb.filepath_raw = f'{OUT}/albedo.png'; alb.file_format = 'PNG'; alb.save(); log('albedo')
bpy.data.images.remove(alb)   # é grande: libera antes de abrir os mapas de luz

imgs = {n: bpy.data.images.new('L_' + n, RES, RES, float_buffer=True, alpha=False) for n in ('casca', 'moveis')}
pimg = {n: bpy.data.images.new('P_' + n, 96, 16, float_buffer=True, alpha=False) for n in probes}
for i in list(imgs.values()) + list(pimg.values()): i.colorspace_settings.name = 'Non-Color'
target(casca, imgs['casca']); target(moveis, imgs['moveis'])
for n, o in probes.items(): target(o, pimg[n])

LIT = dict(type='DIFFUSE', pass_filter={'DIRECT', 'INDIRECT'})
for g in ['amb'] + ([] if os.environ.get('SO_AMB') else GROUPS):
    for k in GROUPS:
        for o in C['luz_' + k].objects: o.hide_render = k != g
    W.inputs[1].default_value = 1.0 if g == 'amb' else 0.0
    teto.hide_render = lado.hide_render = g != 'sol'
    for o in probes.values(): o.hide_render = True
    bake([casca, moveis], SPP, **LIT)
    for n in imgs: np.save(f'{OUT}/luz_{g}_{n}.npy', pixels(imgs[n])[..., :3].astype(np.float16))
    for n, o in probes.items():
        o.hide_render = False; bake([o], 512, **LIT); o.hide_render = True
        a = pixels(pimg[n])[..., :3].mean(-1); P[n][g] = [round(float(a[3:13, i * 16 + 3:i * 16 + 13].mean()), 4) for i in range(6)]
    log('luz', g, 'máx', round(float(np.percentile(pixels(imgs['casca'])[..., :3], 99.5)), 3), P['cubo'][g])

inf = {k: (list(v) if hasattr(v, '__len__') else v) for k, v in dict(info).items()}
json.dump(dict(sondas=P, info=inf, cubo=CUBE, reator=list(scene['reator']), lum=[scene['lum'][0], scene['lum'][2], -scene['lum'][1]]), open(f'{OUT}/sondas.json', 'w'))
log('malhas', {k: D[k + '_t'].shape[0] for k in ('casca', 'moveis')}, 'verts', {k: D[k + '_v'].shape[0] for k in ('casca', 'moveis')})
print('ASSADO')
