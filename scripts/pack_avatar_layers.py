"""Package registered PNG rotations, or extract lightweight anchors from the installed wardrobe."""
import argparse
import hashlib
import json
import math
from pathlib import Path

from PIL import Image, ImageChops, ImageDraw, ImageFilter

ROOT = Path(__file__).resolve().parents[1] / 'frontend/assets/ai-wardrobe'
MANIFEST = 'avatar-layers.manifest.json'


def save_sheet(root, key, images, angles, box):
    x, y, w, h = box
    cols = min(8, len(images))
    sheet = Image.new('RGBA', (cols*w, math.ceil(len(images)/cols)*h))
    for i, im in enumerate(images):
        sheet.paste(im, (i%cols*w, i//cols*h))
    folder = root/'avatar-layers'
    folder.mkdir(exist_ok=True)
    import io
    data = io.BytesIO()
    sheet.save(data, format='WEBP', quality=94, alpha_quality=100, method=4)
    content = data.getvalue()
    digest = hashlib.sha256(content).hexdigest()[:12]
    path = folder/f'{key}-{digest}.webp'
    if not path.exists():
        path.write_bytes(content)
    return dict(src=path.relative_to(root).as_posix(), rect=box, angles=angles, columns=cols)


def write_manifest(root, data):
    p=root/MANIFEST
    tmp=p.with_suffix('.tmp')
    tmp.write_text(json.dumps(data,ensure_ascii=False,indent=2)+'\n',encoding='utf8')
    tmp.replace(p)


def clean_neck(image, rect, size):
    """Keep collar-connected pixels above the shoulders of a captured shirt."""
    alpha = image.getchannel('A')
    mask = alpha.point(lambda value: 255 if value > 48 else 0)
    x, y, w, h = rect
    chest = round(size[1] * .29) - y
    if not 0 <= chest < h:
        return image
    row = mask.crop((0, chest, w, chest+1)).getbbox()
    if not row:
        return image
    seeds = [i for i in range(row[0], row[2]) if mask.getpixel((i, chest))]
    ImageDraw.floodfill(mask, (min(seeds, key=lambda i: abs(i+x-size[0]/2)), chest), 128)
    connected = mask.point(lambda v: 255 if v == 128 else 0).filter(ImageFilter.MaxFilter(5))
    cutoff = min(h, max(0, round(size[1]*.218)-y))
    connected.paste(255, (0, cutoff, w, h))
    image.putalpha(ImageChops.darker(alpha, connected))
    return image


def bootstrap(root):
    legacy=json.loads((root/'wearables/index.json').read_text(encoding='utf8'))
    old=root/MANIFEST
    manifest=json.loads(old.read_text(encoding='utf8')) if old.exists() else {
        'version':1,'size':[legacy['width'],legacy['height']], 'order':['body','shoes','bottom','top','hair'],
        'roles':{},'layers':{},'products':legacy['slots']}
    for key,rect in legacy['layers'].items():
        if manifest['layers'].get(key,{}).get('authored'):continue
        _,_,w,h=rect
        with Image.open(root/'wearables'/f'{key}.webp') as sheet:
            images=[sheet.crop((i*w,0,(i+1)*w,h)) for i in range(8)]
            if key.startswith('capture') and key.endswith('-upper'):
                images=[clean_neck(image, rect, manifest['size']) for image in images]
            anchors=save_sheet(root,key,images,list(range(0,360,45)),rect)
        steps=legacy['steps']
        detail=dict(src='wearables/'+key+'.webp',rect=rect,angles=[i*45/steps for i in range(8*steps)],
                    columns=8,layout='angle-columns',revision=legacy['hashes'][key])
        # For the photographic fallback, use the photographed anchors during
        # profile occlusion transitions. Newly supplied camera sequences replace this rule.
        if key.startswith(('limb-','capture','underarm-')) or legacy['slots'].get(key) in ('top','dress') or key=='plainTop':
            detail['omitAngles']=[i*45+j*45/steps for i in (1,2,5,6) for j in range(1,steps) if j!=steps//2]
        manifest['layers'][key]=dict(anchor=anchors,detail=detail)
    write_manifest(root,manifest)


def pngs(folder):
    paths=sorted(folder.glob('*.png'))
    if [p.name for p in paths]!=[f'{i:03}.png' for i in range(len(paths))]:
        raise ValueError(f'{folder}: use 000.png, 001.png, … with no missing frame')
    return paths


def read_frames(paths, size):
    frames=[]
    for path in paths:
        with Image.open(path) as im:
            if im.size!=tuple(size) or 'A' not in im.getbands():
                raise ValueError(f'{path}: expected RGBA, {size[0]} × {size[1]}')
            img=im.convert('RGBA')
            if img.getchannel('A').getextrema()[0]==255:raise ValueError(f'{path}: needs a transparent background')
            frames.append(img)
    return frames


def pack(root, source, check):
    data=json.loads((root/MANIFEST).read_text(encoding='utf8'))
    jobs=[]
    for folder in sorted(source.iterdir()):
        if not folder.is_dir():continue
        key=folder.name
        role=None
        if '--' in key:
            prefix,item=key.split('--',1)
            if prefix not in ('0','1','2','3'):raise ValueError(f'{key}: unknown model')
            role,item=int(prefix),item
        else:item=key
        if item not in data['layers'] and item not in ('body','hair'):raise ValueError(f'{item}: unknown layer')
        if item in ('body','hair') and role is None:raise ValueError('body/hair needs a model prefix')
        paths=pngs(folder)
        if len(paths) not in (8,24,36):raise ValueError(f'{key}: supply 8, 24 or 36 frames')
        full=read_frames(paths,data['size'])
        extra=folder/'anchors'
        refs=[]
        if extra.is_dir():
            refs=pngs(extra)
            if len(refs)!=8:raise ValueError(f'{key}/anchors needs eight views')
            anchors=read_frames(refs,data['size'])
        else:
            anchors=[full[round(i*len(full)/8)%len(full)] for i in range(8)]
        bounds=[box for im in full+anchors if (box:=im.getchannel('A').getbbox())]
        if not bounds:raise ValueError(f'{key}: empty sequence')
        x=min(b[0] for b in bounds);y=min(b[1] for b in bounds)
        r=max(b[2] for b in bounds);b=max(v[3] for v in bounds)
        jobs.append((key,item,role,(x,y,r,b),paths,refs))
    if not jobs:raise ValueError('No item directories found')
    if check:return len(jobs)
    for key,item,role,bounds,paths,refs in jobs:
        full=read_frames(paths,data['size'])
        anchors=read_frames(refs,data['size']) if refs else [full[round(i*len(full)/8)%len(full)] for i in range(8)]
        x,y,r,b=bounds;rect=[x,y,r-x,b-y]
        def sheet(images,angles):return save_sheet(root,key,[im.crop(bounds) for im in images],angles,rect)
        anchor=sheet(anchors,list(range(0,360,45)))
        angles=[360*i/len(full) for i in range(len(full))]
        data['layers'][key]=dict(anchor=anchor,detail=anchor if len(full)==8 else sheet(full,angles),authored=True)
        if role is not None:data['roles'].setdefault(str(role),{})[item]=key
    write_manifest(root,data)
    return len(jobs)


if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--root',type=Path,default=ROOT)
    group=parser.add_mutually_exclusive_group(required=True)
    group.add_argument('--bootstrap',action='store_true')
    group.add_argument('--input',type=Path)
    parser.add_argument('--check',action='store_true')
    args=parser.parse_args()
    if args.bootstrap:bootstrap(args.root)
    else:print('Validated layers:',pack(args.root,args.input,args.check))

