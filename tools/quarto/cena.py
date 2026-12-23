# Monta o quarto no Blender (rodar com: blender -b -P cena.py -- <pasta dos modelos> <saida.blend> [previa.png]).
# Coordenadas no padrão do three.js: x = direita, y = cima, z = na direção de quem olha. V() converte pro Blender.
#
# Coleções:
#   casca  -> chão, paredes e madeira (textura repetida + mapa de luz)
#   moveis -> tudo que é parado (vai pra um atlas só)
#   brilho -> telas, LEDs e cúpulas (no site são materiais próprios)
#   luz_*  -> um grupo de luz por coleção; cada um vira um canal do mapa de luz

import bpy, bmesh, math, random, sys, os
from mathutils import Vector, Matrix, Euler

argv = sys.argv[sys.argv.index('--') + 1:]
PH, OUT = argv[0], argv[1]
PREVIEW = argv[2] if len(argv) > 2 else None
random.seed(11)

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene

def V(x, y, z): return Vector((x, -z, y))

def col(name):
    c = bpy.data.collections.get(name)
    if not c:
        c = bpy.data.collections.new(name)
        scene.collection.children.link(c)
    return c

for n in ('casca', 'moveis', 'brilho'): col(n)

def srgb(h):
    c = [int(h[i:i + 2], 16) / 255 for i in (1, 3, 5)]
    return tuple(x / 12.92 if x <= 0.04045 else ((x + 0.055) / 1.055) ** 2.4 for x in c)

# ---------- Materiais ----------

def mat(name, color='#808080', rough=0.6, metal=0.0, emit=None, power=1.0):
    m = bpy.data.materials.get(name)
    if m: return m
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = m.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = (*srgb(color), 1)
    b.inputs['Roughness'].default_value = rough
    b.inputs['Metallic'].default_value = metal
    if emit:
        b.inputs['Emission Color'].default_value = (*srgb(emit), 1)
        b.inputs['Emission Strength'].default_value = power
    return m

def tex_mat(name, folder, size, tint=None, sat=1.0, val=1.0, bump=1.0, rot=0):
    """Material com textura repetida, projetada em caixa (não precisa de UV)."""
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree; N = nt.nodes; L = nt.links
    b = N['Principled BSDF']
    co = N.new('ShaderNodeNewGeometry')
    mp = N.new('ShaderNodeMapping'); mp.inputs['Scale'].default_value = (1 / size,) * 3
    mp.inputs['Rotation'].default_value = (0, 0, rot)
    L.new(co.outputs['Position'], mp.inputs['Vector'])
    def img(kind, color):
        p = os.path.join(PH, folder, kind + '.jpg')
        if not os.path.exists(p): return None
        n = N.new('ShaderNodeTexImage'); n.image = bpy.data.images.load(p, check_existing=True)
        n.projection = 'BOX'; n.projection_blend = 0.15
        if not color: n.image.colorspace_settings.name = 'Non-Color'
        L.new(mp.outputs['Vector'], n.inputs['Vector'])
        return n
    d = img('Diffuse', True)
    hsv = N.new('ShaderNodeHueSaturation'); hsv.inputs['Saturation'].default_value = sat; hsv.inputs['Value'].default_value = val
    L.new(d.outputs['Color'], hsv.inputs['Color'])
    out = hsv.outputs['Color']
    if tint:
        mx = N.new('ShaderNodeMix'); mx.data_type = 'RGBA'; mx.blend_type = 'MULTIPLY'; mx.inputs[0].default_value = 1
        L.new(out, mx.inputs[6]); mx.inputs[7].default_value = (*srgb(tint), 1); out = mx.outputs[2]
    L.new(out, b.inputs['Base Color'])
    r = img('Rough', False)
    if r: L.new(r.outputs['Color'], b.inputs['Roughness'])
    return m

M = {
    'preto': mat('preto', '#17181d', 0.45),
    'grafite': mat('grafite', '#2a2c36', 0.4, 0.6),
    'aco': mat('aco', '#1b1c21', 0.35, 0.7),
    'branco': mat('branco', '#e9e9ee', 0.35),
    'tecla': mat('tecla', '#2b2d38', 0.6),
    'tecla2': mat('tecla2', '#8b6fd6', 0.6),
    'papel': mat('papel', '#e8e2d4', 0.9),
    'ceramica': mat('ceramica', '#e7503f', 0.3),
    'cafe': mat('cafe', '#2a150c', 0.2),
    'moldura': mat('moldura', '#d9d4cb', 0.5),
    'cortina': mat('cortina', '#7d78a8', 0.95),
    'latao': mat('latao', '#b98a4a', 0.3, 0.9),
    'pcb': mat('pcb', '#1c2433', 0.6),
    'nogueira': tex_mat('nogueira', 'black_walnut_veneer_01', 1.4, val=1.05, sat=1.05),
    'piso': tex_mat('piso', 'herringbone_parquet', 1.6, val=0.95, sat=0.95),
    'reboco': tex_mat('reboco', 'painted_plaster_wall', 2.0, tint='#8a86c0', sat=0.25, val=1.35),
    'tapete': tex_mat('tapete', 'curly_teddy_natural', 0.7, tint='#cfc6e8', sat=0.4, val=1.15),
    }

# ---------- Formas ----------

def link(ob, c):
    for k in list(ob.users_collection): k.objects.unlink(ob)
    col(c).objects.link(ob)
    return ob

def mesh_obj(name, bm, material, c='moveis', smooth=False):
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free()
    ob = bpy.data.objects.new(name, me); col(c).objects.link(ob)
    if material: me.materials.append(material)
    if smooth:
        for p in me.polygons: p.use_smooth = True
    return ob

def box(name, w, h, d, material, x, y, z, rot=0, bevel=0.0, c='moveis', seg=2, tilt=0):
    bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1)
    bmesh.ops.scale(bm, vec=(w, d, h), verts=bm.verts)
    if bevel: bmesh.ops.bevel(bm, geom=bm.edges[:], offset=bevel, segments=seg, profile=0.5, affect='EDGES')
    ob = mesh_obj(name, bm, material, c, smooth=False)
    ob.location = V(x, y, z); ob.rotation_euler = Euler((tilt, 0, rot))
    if bevel and seg > 1: shade(ob)
    return ob

def shade(ob, angle=40):
    for p in ob.data.polygons: p.use_smooth = True
    ob.data.set_sharp_from_angle(angle=math.radians(angle))

def cyl(name, r, h, material, x, y, z, r2=None, seg=20, c='moveis', axis='y', smooth=True):
    bm = bmesh.new(); bmesh.ops.create_cone(bm, cap_ends=True, segments=seg, radius1=r, radius2=r if r2 is None else r2, depth=h)
    ob = mesh_obj(name, bm, material, c); ob.location = V(x, y, z)
    if axis == 'x': ob.rotation_euler = (0, math.pi / 2, 0)
    if axis == 'z': ob.rotation_euler = (math.pi / 2, 0, 0)
    if smooth: shade(ob)
    return ob

def ball(name, r, material, x, y, z, s=(1, 1, 1), c='moveis', sub=3, rot=(0, 0, 0)):
    """s e rot no padrão do three (x, y, z)."""
    bm = bmesh.new(); bmesh.ops.create_icosphere(bm, subdivisions=sub, radius=r)
    ob = mesh_obj(name, bm, material, c, smooth=True)
    ob.scale = (s[0], s[2], s[1]); ob.location = V(x, y, z); ob.rotation_euler = (rot[0], -rot[2], rot[1])
    return ob

def torus(name, R, r, material, x, y, z, rot=(0, 0, 0), c='moveis', seg=28, side=8):
    bpy.ops.mesh.primitive_torus_add(major_radius=R, minor_radius=r, major_segments=seg, minor_segments=side)
    ob = bpy.context.object; ob.name = name; link(ob, c); ob.data.materials.append(material); shade(ob, 80)
    ob.location = V(x, y, z); ob.rotation_euler = rot
    return ob

def tube(name, pts, r, material, c='moveis', res=3, cyclic=False, kind='POLY'):
    cu = bpy.data.curves.new(name, 'CURVE'); cu.dimensions = '3D'; cu.bevel_depth = r; cu.bevel_resolution = res; cu.use_fill_caps = True
    if kind == 'POLY':
        s = cu.splines.new('POLY'); s.points.add(len(pts) - 1)
        for p, q in zip(s.points, pts): p.co = (*V(*q), 1)
    else:
        s = cu.splines.new('NURBS'); s.points.add(len(pts) - 1); s.order_u = 3; s.use_endpoint_u = not cyclic; s.resolution_u = 4
        for p, q in zip(s.points, pts): p.co = (*V(*q), 1)
    s.use_cyclic_u = cyclic
    ob = bpy.data.objects.new(name, cu); col(c).objects.link(ob); cu.materials.append(material)
    bpy.context.view_layer.objects.active = ob; ob.select_set(True)
    bpy.ops.object.convert(target='MESH'); ob = bpy.context.object; ob.select_set(False); shade(ob, 60)
    return ob

def capsule(name, a, b, r1, r2, material, c='moveis', seg=16):
    """Membro arredondado entre dois pontos."""
    a, b = V(*a), V(*b); d = b - a
    bm = bmesh.new(); rings = []
    n = 5
    prof = [(-math.cos(i / n * math.pi / 2) * r1, math.sin(i / n * math.pi / 2) * r1) for i in range(n + 1)]
    prof += [(d.length + math.sin(i / n * math.pi / 2) * r2, math.cos(i / n * math.pi / 2) * r2) for i in range(n + 1)]
    for t, r in prof:
        rings.append([bm.verts.new((math.cos(k / seg * 2 * math.pi) * max(r, 1e-4), math.sin(k / seg * 2 * math.pi) * max(r, 1e-4), t)) for k in range(seg)])
    for p, q in zip(rings, rings[1:]):
        for k in range(seg): bm.faces.new((p[k], p[(k + 1) % seg], q[(k + 1) % seg], q[k]))
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5); bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    ob = mesh_obj(name, bm, material, c, smooth=True)
    ob.location = a; ob.rotation_euler = d.to_track_quat('Z', 'Y').to_euler()
    return ob

def model(folder, x, y, z, rot=0, scale=1.0, ratio=1.0, keep=None, tint=None, name=None):
    """Importa um modelo do Poly Haven com o apoio no centro da base."""
    before = set(bpy.data.objects)
    path = os.path.join(PH, folder, folder + '.gltf')
    bpy.ops.import_scene.gltf(filepath=path)
    obs = [o for o in bpy.data.objects if o not in before]
    bpy.context.view_layer.update()
    for o in obs: o.animation_data_clear()
    meshes = [o for o in obs if o.type == 'MESH' and (keep is None or keep(o))]
    for o in obs:
        if o.type == 'MESH' and o in meshes:
            mw = o.matrix_world.copy(); o.parent = None; o.data = o.data.copy(); o.data.transform(mw); o.matrix_world = Matrix()
    for o in obs:
        if o not in meshes: bpy.data.objects.remove(o)
    bpy.ops.object.select_all(action='DESELECT')
    for o in meshes: o.select_set(True)
    bpy.context.view_layer.objects.active = meshes[0]
    if len(meshes) > 1: bpy.ops.object.join()
    ob = bpy.context.object; ob.name = name or folder; ob.select_set(False)
    vs = [v.co for v in ob.data.vertices]
    mn = Vector([min(v[i] for v in vs) for i in range(3)]); mx = Vector([max(v[i] for v in vs) for i in range(3)])
    ob.data.transform(Matrix.Translation((-(mn.x + mx.x) / 2, -(mn.y + mx.y) / 2, -mn.z)))
    s = (scale,) * 3 if not isinstance(scale, tuple) else (scale[0], scale[2], scale[1])
    ob.rotation_mode = 'XYZ'; ob.scale = s; ob.location = V(x, y, z); ob.rotation_euler = (0, 0, rot)
    if ratio < 1:
        md = ob.modifiers.new('dec', 'DECIMATE'); md.ratio = ratio
        bpy.context.view_layer.objects.active = ob; bpy.ops.object.modifier_apply(modifier='dec')
    if tint:
        for m in ob.data.materials:
            nt = m.node_tree; b = next(n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED'); ln = b.inputs['Base Color'].links
            if not ln: continue
            src = ln[0].from_socket
            hsv = nt.nodes.new('ShaderNodeHueSaturation'); hsv.inputs['Saturation'].default_value = tint[1]; hsv.inputs['Value'].default_value = tint[2]
            mx2 = nt.nodes.new('ShaderNodeMix'); mx2.data_type = 'RGBA'; mx2.blend_type = 'MULTIPLY'; mx2.inputs[0].default_value = 1
            nt.links.new(src, hsv.inputs['Color']); nt.links.new(hsv.outputs['Color'], mx2.inputs[6]); mx2.inputs[7].default_value = (*srgb(tint[0]), 1)
            nt.links.new(mx2.outputs[2], b.inputs['Base Color'])
    if 'plant' in folder and 'custom_normal' in ob.data.attributes: ob.data.attributes.remove(ob.data.attributes['custom_normal'])
    link(ob, 'moveis')
    return ob, (mx - mn)

# ---------- Casca: chão, paredes, painel ripado ----------

H = 2.6
box('chao', 4.1, 0.12, 4.1, M['piso'], 1.95, -0.06, 1.95, c='casca')
WIN = dict(x0=2.55, x1=3.5, y0=0.95, y1=2.2)
def wall_piece(n, x0, x1, y0, y1): box(n, x1 - x0, y1 - y0, 0.1, M['reboco'], (x0 + x1) / 2, (y0 + y1) / 2, -0.05, c='casca')
wall_piece('pf1', -0.1, WIN['x0'], 0, H); wall_piece('pf2', WIN['x1'], 4.0, 0, H)
wall_piece('pf3', WIN['x0'], WIN['x1'], 0, WIN['y0']); wall_piece('pf4', WIN['x0'], WIN['x1'], WIN['y1'], H)
box('pe', 0.1, H, 4.0, M['reboco'], -0.05, H / 2, 2.0, c='casca')

# Painel de ripas de nogueira atrás da mesa
SLAT_X1 = 2.32
box('ripas_fundo', SLAT_X1, H - 0.22, 0.012, M['preto'], SLAT_X1 / 2, H / 2 + 0.0, 0.006, c='moveis')
n = 34
for i in range(n):
    box(f'ripa{i}', 0.038, H - 0.22, 0.028, M['nogueira'], 0.035 + i * (SLAT_X1 - 0.07) / (n - 1), H / 2, 0.026, c='casca')

rod = mat('rodape', '#cfcadf', 0.5)
box('rodape_f', 4.0 - SLAT_X1, 0.09, 0.016, rod, (4.0 + SLAT_X1) / 2, 0.045, 0.008, bevel=0.004, seg=1)
box('rodape_e', 0.016, 0.09, 3.96, rod, 0.008, 0.045, 2.02, bevel=0.004, seg=1)

# Janela
wx, wy = (WIN['x0'] + WIN['x1']) / 2, (WIN['y0'] + WIN['y1']) / 2
ww, wh = WIN['x1'] - WIN['x0'], WIN['y1'] - WIN['y0']
for s in (-1, 1):
    box('jan_v', 0.05, wh, 0.12, M['moldura'], wx + s * (ww / 2 - 0.025), wy, -0.04, bevel=0.006)
    box('jan_h', ww, 0.05, 0.12, M['moldura'], wx, wy + s * (wh / 2 - 0.025), -0.04, bevel=0.006)
box('jan_m', 0.03, wh, 0.04, M['moldura'], wx, wy, -0.05, bevel=0.004)
box('jan_m2', ww, 0.03, 0.04, M['moldura'], wx, wy + 0.12, -0.05, bevel=0.004)
box('peitoril', ww + 0.16, 0.035, 0.16, M['moldura'], wx, WIN['y0'] - 0.01, 0.05, bevel=0.006)

# Cortina: pano ondulado dos dois lados
def curtain(x0, x1, phase):
    bm = bmesh.new(); nx, ny = 46, 6; g = []
    for j in range(ny + 1):
        v = j / ny; row = []
        for i in range(nx + 1):
            u = i / nx
            pinch = 1 - 0.10 * math.sin(v * math.pi)
            x = (x0 + x1) / 2 + (u - 0.5) * (x1 - x0) * pinch
            z = 0.10 + 0.032 * math.sin(u * 34 + phase + v * 0.8) * (0.6 + 0.4 * v)
            row.append(bm.verts.new(V(x, 2.36 - v * 2.24, z)))
        g.append(row)
    for j in range(ny):
        for i in range(nx): bm.faces.new((g[j][i], g[j + 1][i], g[j + 1][i + 1], g[j][i + 1]))
    return mesh_obj('cortina', bm, M['cortina'], smooth=True)
curtain(2.36, 2.62, 0); curtain(3.42, 3.7, 1.5)
tube('varao', [(2.3, 2.38, 0.1), (3.76, 2.38, 0.1)], 0.011, M['latao'])
for x in (2.3, 3.76): ball('varao_p', 0.022, M['latao'], x, 2.38, 0.1, sub=2)

# ---------- Mesa ----------

DT = 0.76  # altura do tampo
box('tampo', 1.86, 0.035, 0.78, M['nogueira'], 1.15, DT - 0.0175, 0.45, bevel=0.006, c='casca')
for x in (0.32, 1.98):
    for z in (0.14, 0.76): box('pe_mesa', 0.045, DT - 0.035, 0.045, M['aco'], x, (DT - 0.035) / 2, z, bevel=0.004)
    box('pe_base', 0.045, 0.03, 0.7, M['aco'], x, 0.015, 0.45, bevel=0.004)
    box('pe_topo', 0.045, 0.03, 0.7, M['aco'], x, DT - 0.05, 0.45, bevel=0.004)
box('gaveteiro', 0.42, 0.13, 0.6, M['preto'], 1.7, DT - 0.105, 0.45, bevel=0.006)
box('gav_frente', 0.4, 0.1, 0.012, M['nogueira'], 1.7, DT - 0.105, 0.755, bevel=0.003, c='casca')
box('gav_puxador', 0.12, 0.012, 0.014, M['latao'], 1.7, DT - 0.085, 0.768)

MAT = mat('deskmat', '#2a2540', 0.95)
box('deskmat', 0.95, 0.004, 0.36, MAT, 1.24, DT + 0.002, 0.64, bevel=0.0015, seg=1)

# Teclado 75%: fileiras de teclas de verdade
kx, kz = 1.16, 0.65
box('teclado', 0.33, 0.016, 0.135, M['preto'], kx, DT + 0.012, kz, bevel=0.004)
accent = {(0, 0), (4, 5), (2, 12), (0, 13)}
for r in range(5):
    keys = 14 if r < 4 else 0
    for k in range(keys):
        box('tecla', 0.0185, 0.009, 0.0185, M['tecla2'] if (r, k) in accent else M['tecla'], kx - 0.1495 + k * 0.023, DT + 0.0245, kz - 0.048 + r * 0.024, bevel=0.0022, seg=1)
    if r == 4:
        for w, px in ((0.028, -0.144), (0.028, -0.112), (0.028, -0.08), (0.13, 0.004), (0.028, 0.088), (0.028, 0.12), (0.022, 0.148)):
            box('tecla', w, 0.009, 0.0185, M['tecla2'] if w > 0.1 else M['tecla'], kx + px, DT + 0.0245, kz + 0.048, bevel=0.0022, seg=1)
mouse = ball('mouse', 0.032, M['branco'], 1.45, DT + 0.012, 0.65, s=(1, 0.62, 1.75))
box('mouse_roda', 0.005, 0.012, 0.018, M['preto'], 1.45, DT + 0.03, 0.62, bevel=0.002)

# Caneca de café (o vapor é feito no site)
def lathe(name, prof, material, x, y, z, seg=24, c='moveis'):
    bm = bmesh.new(); rings = [[bm.verts.new((math.cos(k / seg * 2 * math.pi) * r, math.sin(k / seg * 2 * math.pi) * r, h)) for k in range(seg)] for r, h in prof]
    for p, q in zip(rings, rings[1:]):
        for k in range(seg): bm.faces.new((p[k], p[(k + 1) % seg], q[(k + 1) % seg], q[k]))
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-6)
    ob = mesh_obj(name, bm, material, c, smooth=True); ob.location = V(x, y, z); shade(ob, 50); return ob
MUG = (0.83, DT, 0.66)
lathe('caneca', [(0.0001, 0), (0.036, 0), (0.041, 0.006), (0.042, 0.095), (0.039, 0.097), (0.037, 0.094), (0.036, 0.075)], M['ceramica'], *MUG)
cyl('cafe', 0.0365, 0.002, M['cafe'], MUG[0], DT + 0.076, MUG[2])
torus('caneca_alca', 0.026, 0.006, M['ceramica'], MUG[0] - 0.05, DT + 0.05, MUG[2], rot=(math.pi / 2, 0, 0), seg=18)

# Fone no suporte
fx, fz = 0.42, 0.3
cyl('fone_base', 0.055, 0.012, M['preto'], fx, DT + 0.006, fz)
cyl('fone_haste', 0.008, 0.25, M['preto'], fx, DT + 0.13, fz)
arc = [(fx + 0.085 * math.cos(a), DT + 0.19 + 0.085 * math.sin(a), fz) for a in [math.pi * i / 12 for i in range(13)]]
tube('fone_arco', arc, 0.011, M['branco'])
for s in (-1, 1):
    cyl('fone_concha', 0.042, 0.035, M['branco'], fx + s * 0.085, DT + 0.165, fz, axis='x')
    torus('fone_espuma', 0.032, 0.012, M['preto'], fx + s * 0.063, DT + 0.165, fz, rot=(0, math.pi / 2, 0), seg=18)

# Monitores: dois de 24" empilhados + um na vertical colado à esquerda (o arranjo do Filipe)
MW, MH = 0.531, 0.299
def monitor(tag, x, y, z, rot=0, portrait=False):
    w, h = (MH, MW) if portrait else (MW, MH)
    box(f'mon_{tag}', w + 0.02, h + 0.02, 0.022, M['preto'], x, y, z, rot=rot, bevel=0.004)
    n = Vector((math.sin(rot), math.cos(rot)))
    box(f'mon_{tag}_costas', w * 0.5, h * 0.5, 0.03, M['preto'], x - n.x * 0.024, y, z - n.y * 0.024, rot=rot, bevel=0.01)
    bm = bmesh.new(); bmesh.ops.create_grid(bm, x_segments=1, y_segments=1, size=0.5)
    bmesh.ops.scale(bm, vec=(w, h, 1), verts=bm.verts)
    ob = mesh_obj(f'tela_{tag}', bm, mat('tela_' + tag, '#000000', 0.2, emit='#6f8cff', power=2.0), 'brilho')
    ob.location = V(x + n.x * 0.0125, y, z + n.y * 0.0125); ob.rotation_euler = (math.pi / 2, 0, rot)
    return ob
pairX = 1.22; botY = DT + 0.13 + (MH + 0.02) / 2; topY = botY + MH + 0.026; midY = (botY + topY) / 2
monitor('baixo', pairX, botY, 0.24); monitor('cima', pairX, topY, 0.24)
monitor('lado', pairX - (MW + 0.02) / 2 - (MH + 0.02) / 2 + 0.012, midY, 0.255, rot=0.28, portrait=True)
cyl('mon_poste', 0.017, topY - DT + 0.1, M['grafite'], pairX, (DT + topY + 0.1) / 2, 0.12)
box('mon_base', 0.12, 0.014, 0.12, M['grafite'], pairX, DT + 0.007, 0.12, bevel=0.003)
for y in (botY, topY): box('mon_braco', 0.05, 0.04, 0.1, M['grafite'], pairX, y, 0.17, bevel=0.006)
box('mon_braco_l', 0.36, 0.03, 0.03, M['grafite'], pairX - 0.2, midY, 0.16, rot=0.1, bevel=0.006)

# PC aquário
PC = dict(x=1.80, z=0.30, rot=-0.25, W=0.25, H=0.46, D=0.44)
def pc_box(name, w, h, d, m, lx, ly, lz, bevel=0.0, c='moveis'):
    cr, sr = math.cos(PC['rot']), math.sin(PC['rot'])
    return box(name, w, h, d, m, PC['x'] + lx * cr + lz * sr, DT + 0.012 + ly, PC['z'] - lx * sr + lz * cr, rot=PC['rot'], bevel=bevel, c=c)
W, HH, D = PC['W'], PC['H'], PC['D']
pc_box('pc_base', W, 0.02, D, M['preto'], 0, 0.01, 0, 0.004); pc_box('pc_topo', W, 0.02, D, M['preto'], 0, HH - 0.01, 0, 0.004)
pc_box('pc_lado', 0.012, HH, D, M['preto'], -W / 2 + 0.006, HH / 2, 0); pc_box('pc_tras', W, HH, 0.012, M['preto'], 0, HH / 2, -D / 2 + 0.006)
pc_box('pc_quina', 0.008, HH, 0.008, M['aco'], W / 2 - 0.004, HH / 2, D / 2 - 0.004)
pc_box('pc_placa', 0.006, HH * 0.74, D * 0.66, M['pcb'], -W / 2 + 0.016, HH * 0.56, -0.03)
pc_box('pc_gpu', 0.11, 0.045, 0.3, M['branco'], -0.05, HH * 0.42, -0.02, 0.006)
pc_box('pc_gpu2', 0.112, 0.012, 0.302, M['grafite'], -0.05, HH * 0.42 - 0.012, -0.02)
pc_box('pc_bloco', 0.03, 0.07, 0.07, M['grafite'], -W / 2 + 0.034, HH * 0.68, -0.02, 0.008)
for i in range(4): pc_box('pc_ram', 0.028, 0.10, 0.008, M['grafite'], -W / 2 + 0.032, HH * 0.68, 0.045 + i * 0.013)
for i, dz in enumerate((-0.045, 0.0)):
    cr, sr = math.cos(PC['rot']), math.sin(PC['rot'])
    p = [(-W / 2 + 0.05, HH * 0.70, -0.03 + i * 0.02), (0.0, HH * 0.74, dz), (0.03, HH * 0.86, dz), (0.03, HH * 0.95, dz)]
    tube('pc_mangueira', [(PC['x'] + a * cr + b * sr, DT + 0.012 + y, PC['z'] - a * sr + b * cr) for a, y, b in p], 0.007, M['preto'], kind='NURBS')

# Luminária articulada de verdade e plantinha
lampada, _ = model('desk_lamp_arm_01', 0.33, DT, 0.52, rot=2.2, scale=0.62, ratio=0.35)
model('potted_plant_04', 2.0, DT, 0.62, rot=0.5, scale=0.55, ratio=0.45)

# Cadeira
model('mid_century_lounge_chair', 0.74, 0, 1.36, rot=0.95, scale=0.86, ratio=1, tint=('#7a6aa0', 0.15, 2.6))

# ---------- Canto da TV ----------

rack, sz = model('modern_wooden_cabinet', 0.255, 0, 2.78, rot=math.pi / 2, scale=0.87, ratio=1, tint=('#ffffff', 0.95, 1.35))
CT = sz.z * 0.87
TV = dict(w=1.3, h=0.731, z=2.95); tvY = CT + 0.1 + TV['h'] / 2
box('tv', TV['w'] + 0.03, TV['h'] + 0.03, 0.03, M['preto'], 0.2, tvY, TV['z'], rot=math.pi / 2, bevel=0.005)
for s in (-1, 1): box('tv_pe', 0.02, 0.09, 0.2, M['preto'], 0.2, CT + 0.045, TV['z'] + s * 0.42, rot=math.pi / 2, bevel=0.004)
box('soundbar', 0.75, 0.05, 0.07, M['grafite'], 0.34, CT + 0.027, TV['z'], rot=math.pi / 2, bevel=0.012, seg=3)
bm = bmesh.new(); bmesh.ops.create_grid(bm, x_segments=1, y_segments=1, size=0.5); bmesh.ops.scale(bm, vec=(TV['w'], TV['h'], 1), verts=bm.verts)
t = mesh_obj('tela_tv', bm, mat('tela_tv', '#000000', 0.2, emit='#9db4ff', power=2.0), 'brilho')
t.location = V(0.2165, tvY, TV['z']); t.rotation_euler = (math.pi / 2, 0, math.pi / 2)

# Videogame: miolo preto e duas abas brancas curvas
CZ = 2.02
def fin(side):
    bm = bmesh.new(); ny, nz = 12, 8; g = []
    for j in range(ny + 1):
        v = j / ny; row = []
        for i in range(nz + 1):
            u = i / nz
            flare = 0.030 + 0.016 * (2 * v - 1) ** 2 + 0.012 * (u ** 2)
            top = 0.40 + 0.012 * math.sin(u * math.pi)
            row.append((side * flare, v * top, (u - 0.5) * 0.27))
        g.append(row)
    vs = [[bm.verts.new((a, -c_, b)) for a, b, c_ in row] for row in g]
    for j in range(ny):
        for i in range(nz): bm.faces.new((vs[j][i], vs[j + 1][i], vs[j + 1][i + 1], vs[j][i + 1]))
    ob = mesh_obj('ps_aba', bm, M['branco'], smooth=True)
    md = ob.modifiers.new('s', 'SOLIDIFY'); md.thickness = 0.008; md.offset = 0
    bpy.context.view_layer.objects.active = ob; bpy.ops.object.modifier_apply(modifier='s'); shade(ob, 45)
    ob.location = V(0.27, CT + 0.012, CZ); ob.rotation_euler = (0, 0, math.pi / 2)
fin(-1); fin(1)
box('ps_miolo', 0.052, 0.38, 0.245, M['preto'], 0.27, CT + 0.205, CZ, rot=math.pi / 2, bevel=0.008)
cyl('ps_base', 0.075, 0.012, M['preto'], 0.27, CT + 0.006, CZ)
box('ps_led', 0.062, 0.33, 0.003, mat('ps_led', '#000000', emit='#4aa3ff', power=6), 0.27 + 0.124, CT + 0.21, CZ, rot=math.pi / 2, c='brilho')
model('ceramic_vase_03', 0.24, CT, 3.7, scale=0.62, ratio=0.6)

# ---------- Estante, mesinha e plantas ----------

SX, SZ = 3.66, 0.30
est, es = model('steel_frame_shelves_02', SX, 0, SZ, scale=(0.92, 0.88, 0.82), ratio=1)
levels = [0.075, 0.545, 0.995, 1.445, 1.885]
spines = ['#c8443c', '#2f6f8f', '#e2b04a', '#4b4a7c', '#e8e2d4', '#3f8f6b', '#d9738c', '#24262f', '#8b6fd6', '#d98a3d', '#5fa8d3']
def books(x0, x1, y, z, lean=True):
    x = x0; i = 0
    while x < x1 - 0.02:
        w = random.uniform(0.018, 0.042); h = random.uniform(0.18, 0.265); d = random.uniform(0.13, 0.17)
        if x + w > x1: break
        m = mat(f'livro{random.randrange(len(spines))}', random.choice(spines), 0.7)
        t = 0.0
        box('livro', w - 0.0015, h, d, m, x + w / 2, y + h / 2, z + (0.17 - d) / 2, bevel=0.002, seg=1)
        box('livro_pag', w - 0.008, h - 0.008, d - 0.004, M['papel'], x + w / 2, y + h / 2 + 0.0008, z + (0.17 - d) / 2 - 0.003)
        x += w; i += 1
for i in range(len(spines)): mat(f'livro{i}', spines[i], 0.7)
LV = None
bpy.context.view_layer.update()
# alturas reais das prateleiras: acha as faces viradas pra cima
hs = sorted({round((est.matrix_world @ p.center).z, 2) for p in est.data.polygons if p.normal.z > 0.9 and p.area > 0.02})
lv = []
for h in hs:
    if not lv or h - lv[-1] > 0.15: lv.append(h)
    else: lv[-1] = max(lv[-1], h)
print('PRATELEIRAS', lv)
books(SX - 0.24, SX + 0.12, lv[1], SZ + 0.02); books(SX - 0.24, SX + 0.02, lv[2], SZ + 0.02); books(SX - 0.05, SX + 0.24, lv[0], SZ + 0.02)
for i, (w, c_) in enumerate(((0.2, 2), (0.185, 5), (0.17, 0))):
    box('livro_deitado', w, 0.03, 0.15, mat(f'livro{c_}', spines[c_]), SX - 0.13, lv[3] + 0.015 + i * 0.03, SZ + 0.03, rot=0.12 * i, bevel=0.002, seg=1)
model('Camera_01', SX + 0.13, lv[2], SZ + 0.08, rot=0.5, scale=0.95, ratio=0.22, keep=lambda o: 'strap' not in o.name.lower())

# Reator arc (aceno pro Homem de Ferro): anel de luz num suporte
RX, RY, RZ = SX + 0.1, lv[3] + 0.115, SZ + 0.09
cyl('reator_base', 0.05, 0.014, M['aco'], RX, lv[3] + 0.007, RZ - 0.01)
cyl('reator_corpo', 0.088, 0.03, M['grafite'], RX, RY, RZ, axis='z', seg=36)
torus('reator_aro', 0.088, 0.009, M['latao'], RX, RY, RZ + 0.014, rot=(math.pi / 2, 0, 0), seg=36)
for i in range(10):
    a = i / 10 * 2 * math.pi
    b = box('reator_bobina', 0.014, 0.03, 0.012, M['latao'], RX + math.cos(a) * 0.063, RY + math.sin(a) * 0.063, RZ + 0.02, c='moveis')
    b.rotation_euler = Euler((0, -(a - math.pi / 2), 0))
arcm = mat('reator', '#000000', emit='#a8e9ff', power=10)
torus('reator_luz', 0.063, 0.007, arcm, RX, RY, RZ + 0.017, rot=(math.pi / 2, 0, 0), c='brilho', seg=32)
cyl('reator_nucleo', 0.026, 0.008, arcm, RX, RY, RZ + 0.018, axis='z', c='brilho')

# Mesinha com luminária de globo
TX, TZ = 2.86, 0.36
_, ts = model('side_table_01', TX, 0, TZ, scale=(0.8, 0.95, 0.8), ratio=1)
TT = ts.z * 0.95
cyl('globo_base', 0.06, 0.02, M['latao'], TX + 0.08, TT + 0.01, TZ, seg=28)
cyl('globo_haste', 0.012, 0.06, M['latao'], TX + 0.08, TT + 0.045, TZ)
GLOBE = (TX + 0.08, TT + 0.175, TZ)
ball('globo', 0.11, mat('globo', '#000000', emit='#ffd2a0', power=8), *GLOBE, c='brilho', sub=4)
for i, (w, c_) in enumerate(((0.15, 3), (0.13, 6))): box('livro_mesa', w, 0.022, 0.11, mat(f'livro{c_}', spines[c_]), TX - 0.1, TT + 0.011 + i * 0.022, TZ + 0.04, rot=0.3 - i * 0.4, bevel=0.002, seg=1)
model('potted_plant_04', SX - 0.06, lv[4], SZ + 0.02, rot=2.0, scale=1.05, ratio=0.45)
model('potted_plant_02', 3.62, 0, 0.98, rot=1.0, scale=0.82, ratio=0.16)

# ---------- Tapete, puff e quadros ----------

RUG = (1.75, 2.72)
rug = cyl('tapete', 1.12, 0.022, M['tapete'], RUG[0], 0.011, RUG[1], seg=72)
faixa = mat('faixa', '#6d5fb0', 0.95)
for R_, w_ in ((0.98, 0.022), (0.90, 0.010)):
    t_ = torus('tapete_faixa', R_, w_, faixa, RUG[0], 0.0215, RUG[1], seg=72, side=6); t_.scale = (1, 1, 0.10)
torus('tapete_borda', 1.115, 0.013, M['tapete'], RUG[0], 0.013, RUG[1], seg=72, side=6)

_, ct = model('modern_coffee_table_01', 1.42, 0.022, 2.80, rot=math.pi / 2, scale=0.80)
MT = 0.022 + ct.z * 0.80
model('Ottoman_01', 2.28, 0.022, 2.78, rot=math.pi / 2 + 0.12, scale=0.74, tint=('#8a78b8', 0.2, 3.2))
for i, (w, c_) in enumerate(((0.21, 9), (0.18, 4))): box('livro_centro', w, 0.026, 0.15, mat(f'livro{c_}', spines[c_]), 1.40, MT + 0.013 + i * 0.026, 3.05, rot=0.2 + i * 0.35, bevel=0.002, seg=1)

def frame(tag, w, h, x, y, z, rot, m):
    fr = 0.022; n = Vector((math.sin(rot), math.cos(rot))); t = Vector((math.cos(rot), -math.sin(rot)))
    for s in (-1, 1):
        box('quadro', fr, h + fr, 0.022, m, x + t.x * s * w / 2, y, z + t.y * s * w / 2, rot=rot, bevel=0.003, seg=1)
        box('quadro', w + fr, fr, 0.022, m, x, y + s * h / 2, z, rot=rot, bevel=0.003, seg=1)
    bm = bmesh.new(); bmesh.ops.create_grid(bm, x_segments=1, y_segments=1, size=0.5); bmesh.ops.scale(bm, vec=(w, h, 1), verts=bm.verts)
    ob = mesh_obj(f'arte_{tag}', bm, mat('arte_' + tag, '#3a3550', 0.7), 'moveis'); uv = ob.data.uv_layers.new(name='UVMap')
    ob.location = V(x + n.x * 0.004, y, z + n.y * 0.004); ob.rotation_euler = (math.pi / 2, 0, rot)
    for l in ob.data.loops:
        c = ob.data.vertices[l.vertex_index].co; uv.data[l.index].uv = (c.x / w + 0.5, c.y / h + 0.5)
    return ob
frame('panda', 0.62, 0.62, 0.014, 1.78, 1.28, math.pi / 2, M['preto'])
frame('mars', 0.36, 0.36, 0.014, 1.95, 2.02, math.pi / 2, M['nogueira'])
frame('codigo', 0.36, 0.24, 0.014, 1.56, 2.02, math.pi / 2, M['latao'])

# Relógio de parede (os ponteiros são do site e marcam a hora de verdade)
CK = (0.02, 2.05, 3.0)
cyl('relogio', 0.15, 0.03, M['branco'], CK[0], CK[1], CK[2], axis='x', seg=40)
torus('relogio_aro', 0.15, 0.012, M['latao'], CK[0] + 0.012, CK[1], CK[2], rot=(0, math.pi / 2, 0), seg=40)
for i in range(12):
    a = i / 12 * 2 * math.pi; big = i % 3 == 0
    b = box('relogio_m', 0.01 if big else 0.005, 0.026 if big else 0.014, 0.003, M['preto'], CK[0] + 0.016, CK[1] + math.cos(a) * 0.122, CK[2] - math.sin(a) * 0.122, rot=math.pi / 2)
    b.rotation_euler = Euler((0, a, math.pi / 2), 'XYZ')

# Controle largado no tapete
def controle(x, y, z, rot):
    cr, sr = math.cos(rot), math.sin(rot); at = lambda a, b, c: (x + a * cr + c * sr, y + b, z - a * sr + c * cr)
    box('ctrl', 0.150, 0.030, 0.078, M['branco'], *at(0, 0.034, 0), rot=rot, bevel=0.013, seg=3)
    for q in (-1, 1):
        capsule('ctrl_g', at(q * 0.062, 0.032, 0.005), at(q * 0.083, 0.018, 0.058), 0.022, 0.016, M['branco'], seg=12)
        cyl('ctrl_a', 0.0125, 0.02, M['preto'], *at(q * 0.030, 0.052, 0.012), seg=14)
    box('ctrl_t', 0.05, 0.006, 0.026, M['preto'], *at(0, 0.050, -0.016), rot=rot, bevel=0.002)
controle(1.46, MT, 2.66, 1.1)

# Superfície grande e simples não precisa gastar espaço no atlas dos móveis
for o in list(col('moveis').objects):
    if o.name.split('.')[0] in ('ripas_fundo', 'cortina', 'rodape_f', 'rodape_e', 'tapete', 'tapete_borda', 'tapete_faixa', 'jan_v', 'jan_h', 'jan_m', 'jan_m2', 'peitoril'): link(o, 'casca')

# ---------- LEDs ----------

def led(name, a, b, color, r=0.009):
    return tube(name, [a, b], r, mat('led_' + name, '#000000', emit=color, power=14), 'brilho', res=1)
led('teto_f', (0.05, H - 0.06, 0.03), (3.98, H - 0.06, 0.03), '#bd93f9'); led('teto_e', (0.03, H - 0.06, 0.05), (0.03, H - 0.06, 3.98), '#bd93f9')
led('mesa', (0.3, DT - 0.045, 0.07), (2.0, DT - 0.045, 0.07), '#ff79c6'); led('rack', (0.03, 0.05, 1.8), (0.03, 0.05, 3.7), '#ff79c6')

# ---------- Grupos de luz (brancos: a cor é escolhida no site) ----------

def light(group, kind, loc, power, size=0.1, target=None, size_y=None, name='l'):
    d = bpy.data.lights.new(name, kind); d.energy = power
    if kind == 'AREA':
        d.size = size
        if size_y: d.shape = 'RECTANGLE'; d.size_y = size_y
    elif kind in ('POINT', 'SPOT'): d.shadow_soft_size = size
    elif kind == 'SUN': d.angle = size
    ob = bpy.data.objects.new(name, d); col('luz_' + group).objects.link(ob); ob.location = V(*loc)
    if target: ob.rotation_euler = (V(*target) - V(*loc)).to_track_quat('-Z', 'Y').to_euler()
    return ob
def strip(group, a, b, power, width=0.02, face=None):
    m = [(p + q) / 2 for p, q in zip(a, b)]; L_ = math.dist(a, b)
    o = light(group, 'AREA', m, power, L_, size_y=width)
    d = (V(*b) - V(*a)).normalized(); f = V(*face).normalized()
    o.rotation_euler = Matrix((d, (-f).cross(d), -f)).transposed().to_euler()

light('sol', 'SUN', (5.2, 5.2, -5.0), 6.0, 0.012, target=(2.6, 0.2, 1.4))
light('globo', 'POINT', GLOBE, 26, 0.11)
strip('led1', (0.1, H - 0.075, 0.05), (3.95, H - 0.075, 0.05), 26, face=(0, -1, 0.35)); strip('led1', (0.05, H - 0.075, 0.1), (0.05, H - 0.075, 3.95), 26, face=(0.35, -1, 0))
strip('led2', (0.3, DT - 0.06, 0.08), (2.0, DT - 0.06, 0.08), 12, face=(0, -1, 0.1)); strip('led2', (0.05, 0.07, 1.78), (0.05, 0.07, 3.78), 8, face=(0.2, 1, 0))
strip('led2', (0.3, DT + 0.03, 0.06), (2.0, DT + 0.03, 0.06), 9, face=(0, 1, -0.25))
light('tv', 'AREA', (0.225, tvY, TV['z']), 24, TV['h'], target=(2, tvY, TV['z']), size_y=TV['w'])
for tag, x, y, z, w, h, r in (('b', pairX, botY, 0.262, MW, MH, 0), ('c', pairX, topY, 0.262, MW, MH, 0), ('l', pairX - 0.42, midY, 0.275, MH, MW, 0.28)):
    o = light('monitores', 'AREA', (x, y, z), 5, w, size_y=h, target=(x + math.sin(r), y, z + math.cos(r)))
cr, sr = math.cos(PC['rot']), math.sin(PC['rot'])
for ly, lz, lx in ((0.07, 0.0, 0.03), (0.23, 0.04, 0.05), (0.37, -0.02, 0.02)): light('pc', 'POINT', (PC['x'] + lx * cr + lz * sr, DT + ly, PC['z'] - lx * sr + lz * cr), 3.2, 0.03)

# foco da luminária: acha a boca da cúpula (a parte mais alta e mais longe da base)
bpy.context.view_layer.update()
pts = [lampada.matrix_world @ v.co for v in lampada.data.vertices]
base = V(0.33, DT, 0.52); far = sorted(pts, key=lambda p: -((p - base).xy.length))[:60]
c0 = sum(far, Vector()) / len(far); print('LUMINARIA', [round(c, 3) for c in c0])
scene['lum'] = list(c0)
d = bpy.data.lights.new('lum', 'SPOT'); d.energy = 16; d.spot_size = 1.9; d.spot_blend = 0.6; d.shadow_soft_size = 0.03
o = bpy.data.objects.new('lum', d); col('luz_luminaria').objects.link(o); o.location = c0 + Vector((0, 0, -0.02)); o.rotation_euler = (0, 0, 0)

light('luminaria', 'POINT', (RX, RY, RZ + 0.13), 9, 0.06)   # reator: divide o canal com a luminária (um de cada lado do quarto)
scene['reator'] = [RX, RY, RZ]
scene['info'] = dict(cabTop=CT, tvY=tvY, tvZ=TV['z'], tableTop=TT, botY=botY, topY=topY, midY=midY, shelf=lv)
print('INFO', dict(scene['info']))

# ---------- Render de prévia ----------

scene.render.engine = 'CYCLES'
p = bpy.context.preferences.addons['cycles'].preferences; p.compute_device_type = 'OPTIX'; p.get_devices()
for dv in p.devices: dv.use = dv.type == 'OPTIX'
scene.cycles.device = 'GPU'; scene.cycles.samples = 96; scene.cycles.use_denoising = True; scene.cycles.denoiser = 'OPENIMAGEDENOISE'
w = bpy.data.worlds.new('mundo'); scene.world = w; w.use_nodes = True
w.node_tree.nodes['Background'].inputs[0].default_value = (0.10, 0.09, 0.2, 1); w.node_tree.nodes['Background'].inputs[1].default_value = 0.5
tints = dict(sol=('#8fa8ff', 0.25), globo=('#ffb070', 1), led1=('#b07bff', 1), led2=('#ff5fae', 1), tv=('#9db4ff', 1), monitores=('#8fb0ff', 1), pc=('#4fe0ff', 1), luminaria=('#ffc98a', 1))
for g, (c_, k) in tints.items():
    for o in col('luz_' + g).objects: o.data.color = srgb(c_); o.data.energy *= k
cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); scene.collection.objects.link(cam); scene.camera = cam
def look(pos, tgt, fov):
    cam.location = V(*pos); cam.rotation_euler = (V(*tgt) - V(*pos)).to_track_quat('-Z', 'Y').to_euler(); cam.data.sensor_fit = 'VERTICAL'; cam.data.angle = math.radians(fov)
dirv = Vector((1, 0.78, 1.05)).normalized(); tgt = Vector((1.75, 0.95, 1.85))
look(tgt + dirv * 10.6, tgt, 30)
scene.view_settings.view_transform = 'AgX'; scene.view_settings.exposure = 0.3
bpy.ops.wm.save_as_mainfile(filepath=OUT)
if PREVIEW:
    if os.environ.get('CLOSE'):
        scene.render.resolution_x, scene.render.resolution_y = 560, 435
        look((2.6, 1.9, 2.5), (1.2, 1.0, 0.3), 34)
        scene.render.filepath = PREVIEW.replace('.png', '-mesa.png'); bpy.ops.render.render(write_still=True)
print('PRONTO')
