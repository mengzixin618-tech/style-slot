"""Chelsea boot leather grain, elastic ribbing and welt stitching, in metres."""
import math

import bpy
import numpy as np


def grain_height(n):
    """Periodic hide grain. Narrow valleys separate irregular, gently raised cells."""
    rng = np.random.default_rng(114)
    cells = 37
    offsets = rng.uniform(.16, .84, (cells, cells, 2))
    y, x = np.mgrid[:n, :n] * cells / n
    gx, gy = np.floor(x).astype(int), np.floor(y).astype(int)
    best, second = np.full(x.shape, 8.0), np.full(x.shape, 8.0)
    for dx in range(-1, 2):
        for dy in range(-1, 2):
            centers = offsets[(gy + dy) % cells, (gx + dx) % cells]
            distance = np.hypot(gx + dx + centers[..., 0] - x, gy + dy + centers[..., 1] - y)
            second = np.minimum(second, np.maximum(best, distance))
            best = np.minimum(best, distance)
    relief = .000048 * (1 - np.exp(-10 * (second - best)))
    noise = rng.normal(0, 1, x.shape)
    for axis in (0, 1):
        noise = (np.roll(noise, 1, axis) + 2 * noise + np.roll(noise, -1, axis)) / 4
    return relief + .000014 * noise


def normal_tile(kind):
    name = 'Fine calfskin grain' if kind == 'upper' else 'Woven Chelsea elastic'
    if name in bpy.data.images:
        return bpy.data.images[name]
    n, repeat = 512, .083
    if kind == 'upper':
        height = grain_height(n)
    else:
        y, x = np.mgrid[:n, :n] / n * math.tau
        height = .00017 * np.cos(47 * x + .11 * np.sin(67 * y)) + .000026 * np.cos(78 * y)
    scale = 2 * repeat / n
    du = (np.roll(height, -1, 1) - np.roll(height, 1, 1)) / scale
    dv = (np.roll(height, -1, 0) - np.roll(height, 1, 0)) / scale
    direction = np.stack((-du, -dv, np.ones_like(du)), axis=2)
    direction /= np.linalg.norm(direction, axis=2, keepdims=True)
    rgba = np.ones((n, n, 4), np.float32)
    rgba[..., :3] = direction * .5 + .5
    im = bpy.data.images.new(name, width=n, height=n, alpha=False)
    im.colorspace_settings.name = 'Non-Color'
    im.pixels.foreach_set(rgba.ravel())
    im.pack()
    return im


def emboss(obj, material, kind):
    uv = obj.data.uv_layers.new(name='Leather grain 83mm')
    for polygon in obj.data.polygons:
        axis = max(range(3), key=lambda j: abs(polygon.normal[j]))
        a, b = [(1, 2), (0, 2), (0, 1)][axis]
        for i in polygon.loop_indices:
            pos = obj.data.vertices[obj.data.loops[i].vertex_index].co
            uv.data[i].uv = (pos[a] / .083, pos[b] / .083)
    nodes, links = material.node_tree.nodes, material.node_tree.links
    coords = nodes.new('ShaderNodeUVMap')
    coords.uv_map = uv.name
    sampler = nodes.new('ShaderNodeTexImage')
    sampler.image = normal_tile(kind)
    normal = nodes.new('ShaderNodeNormalMap')
    normal.inputs['Strength'].default_value = .78 if kind == 'upper' else .72
    normal.uv_map = uv.name
    links.new(coords.outputs['UV'], sampler.inputs['Vector'])
    links.new(sampler.outputs['Color'], normal.inputs['Color'])
    links.new(normal.outputs['Normal'], nodes.get('Principled BSDF').inputs['Normal'])


def shape_boot_upper(obj, model, foot_type, sewing, thread):
    from atelier_feet import calf_ring
    # Horizontal sections of a boot last. At toe height the front turns over
    # rapidly; the vamp becomes progressively steeper as it meets the shaft.
    sections = np.array([
        [.022, -.060, .205, 1.00], [.028, -.061, .205, 1.01], [.035, -.061, .201, 1.00],
        [.042, -.060, .190, .98], [.048, -.060, .173, .97], [.054, -.059, .146, .96],
        [.063, -.057, .120, .94], [.073, -.054, .098, .93], [.088, -.051, .078, .96],
        [.106, -.048, .062, .99], [.128, -.046, .051, 1.0], [.151, -.046, .049, 1.0],
        [.171, -.047, .052, 1.01],
    ])
    verts, faces = [], []
    axes = np.linspace(.022, .171, 64)
    n = 112
    item = obj['item']
    welt = bpy.data.materials['Welt ' + item]
    lining = bpy.data.materials['Lining ' + item]
    gusset = bpy.data.materials['Gusset_' + item]
    for side in ('Left', 'Right'):
        foot = foot_type(model, side)
        outline = foot.outline('chelsea', n=n)
        rows = []
        for z in axes:
            back, front, width = [np.interp(z, sections[:, 0], sections[:, i]) for i in (1, 2, 3)]
            shaft = np.clip((z - .054) / .054, 0, 1)
            shaft = shaft ** 2 * (3 - 2 * shaft)
            row = []
            for i, (x, y) in enumerate(outline):
                a = math.tau * i / n
                k = (1 - math.cos(a)) * .5
                xx = width * ((1 - shaft) * x + shaft * .0374 * math.sin(a))
                yy = back + k * (front - back)
                # A small amount of toe spring, and shallow side flex at the vamp.
                spring = .008 * max(0, (y - .14) / .075) ** 2 * max(0, 1 - (z - .022) / .04)
                flex = .0007 * math.sin(yy * 210 + abs(xx) * 32) * math.exp(-((yy - .091) / .031) ** 2)
                lip = .006 * math.cos(2 * a) * max(0, (z - .142) / .029)
                p=foot.at(xx, yy, z + spring + lip + flex)
                # The calf leans differently on each posed leg. Size the shaft
                # around its actual elliptical section, including the side gore.
                if z>.078:
                    px,py=calf_ring(model,side,p.z,[0,math.pi/2])
                    dx,dy=p.x-py.x,p.y-px.y
                    radius=math.hypot(dx/(px.x-py.x+.0035),dy/(py.y-px.y+.0035))
                    gain=max(0,1/max(.20,radius)-1)*min(1,(z-.078)/.030)
                    p.x+=dx*gain
                    p.y+=dy*gain
                row.append(p)
            rows.append(row)
        start = len(verts)
        verts.extend(tuple(p) for row in rows for p in row)
        for j in range(len(rows) - 1):
            for i in range(n):
                a, b = start + j * n + i, start + j * n + (i + 1) % n
                faces.append((a, a + n, b + n, b))
        sewing.piping(welt, rows[0], .00165, closed=True)
        sewing.piping(lining, rows[-1], .00125, closed=True)
        inner = [foot.at(.032 * math.sin(math.tau*i/n), .002 - .042 * math.cos(math.tau*i/n), .119) for i in range(n)]
        sewing.surface(lining, [list(reversed(rows[-1])), list(reversed(inner))], cap=False)
        sewing.surface(lining, [inner, [foot.at(.0001 * math.sin(math.tau*i/n), .0001 * math.cos(math.tau*i/n), .105) for i in range(n)]])
        # The heel pull and elastic side gores follow the surface of this exact last.
        pull = []
        for a in np.linspace(0, 2 * math.pi, 29):
            pull.append([foot.at(dx, -.044 - .005 * math.cos(a), .175 + .014 * math.sin(a)) for dx in (-.006, .006)])
        sewing.surface(welt, pull, loop=False)
        for sign in (1, -1):
            panel = []
            for t in np.linspace(0, 1, 23):
                row = []
                for u in np.linspace(-1, 1, 21):
                    theta = (1.53 + u * (.32 + .30 * t)) * sign
                    z = .085 + .082 * t + .009 * u * u * (1 - t)
                    k = np.interp(z, axes, np.arange(len(rows)))
                    j = min(int(k), len(rows) - 2)
                    ix = theta * n / math.tau % n
                    i = int(ix)
                    def ring_point(r):
                        return rows[r][i].lerp(rows[r][(i + 1) % n], ix - i)
                    point = ring_point(j).lerp(ring_point(j + 1), k - j)
                    row.append(point + foot.s * (.00085 * sign))
                panel.append(row)
            sewing.surface(gusset, panel if sign > 0 else panel[::-1], loop=False)
            for points in ([r[0] for r in panel], panel[0], [r[-1] for r in panel]):
                sewing.piping(welt, points, .00078)
        # Double topstitch along the curved quarter, set just above the leather.
        for sign in (1, -1):
            for delta in (0, .013):
                seam = []
                for j in range(4, len(rows) - 3):
                    t = j / (len(rows) - 1)
                    a = (1.98 + .66 * math.cos(t * math.pi) + delta) * sign
                    ix = int(round(a * n / math.tau)) % n
                    seam.append(rows[j][ix] + foot.s * (.00038 * sign))
                for i in range(0, len(seam) - 1, 2):
                    sewing.piping(thread, [seam[i], seam[i].lerp(seam[i + 1], .9)], .00033, sides=5)
    mesh = bpy.data.meshes.new('Fitted calfskin last')
    mesh.from_pydata(verts, [], faces)
    mesh.update()
    for face in mesh.polygons:
        face.use_smooth = True
    material = obj.active_material
    mesh.materials.append(material)
    obj.data = mesh


def finish_boots(model, foot_type, sewing_type, flat):
    for item in ('C028', 'boots'):
        thread = flat('Waxed boot thread ' + item, 'a27e74' if item == 'C028' else '846347', .78)
        sewing = sewing_type('shoes', item)
        for obj in list(bpy.context.scene.objects):
            if obj.get('slot') != 'shoes' or obj.get('item') != item:
                continue
            mat = obj.active_material
            if mat and mat.name == 'Upper_' + item:
                shape_boot_upper(obj, model, foot_type, sewing, thread)
                emboss(obj, mat, 'upper')
            elif mat and mat.name in ('Gusset_' + item, 'Lining ' + item, 'Welt ' + item):
                bpy.data.objects.remove(obj, do_unlink=True)
        for side in ('Left', 'Right'):
            foot = foot_type(model, side)
            ring = []
            for x, y in foot.outline('chelsea', n=240):
                z = .0250 + .008 * max(0, (y - .14) / .075) ** 2
                ring.append(foot.at(x * 1.022, y, z))
            lengths = np.r_[0., np.cumsum([(ring[(i + 1) % len(ring)] - p).length for i, p in enumerate(ring)])]
            def follow(distance):
                distance %= lengths[-1]
                i = int(np.searchsorted(lengths, distance, side='right') - 1)
                part = (distance - lengths[i]) / (lengths[i + 1] - lengths[i])
                return ring[i].lerp(ring[(i + 1) % len(ring)], part)
            count = round(lengths[-1] / .0052)
            for i in range(count):
                start = i * lengths[-1] / count
                stitch = [follow(start + step) for step in (0, .00155, .0031)]
                stitch[1].z += .00025
                sewing.piping(thread, stitch, .00043, sides=5)
        sewing.flush()
        for obj in bpy.context.scene.objects:
            if obj.get('item') == item and obj.active_material and obj.active_material.name == 'Gusset_' + item:
                emboss(obj, obj.active_material, 'elastic')
