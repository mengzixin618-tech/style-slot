"""Register reviewed side/rear layers in the turntable manifest.

Descriptor files map product keys to angles. Each angle contains a layer record
or an array of records for accessories with multiple depth planes. The worn
references and registered composites should be reviewed before publishing.
"""
import argparse
import json
from pathlib import Path
import re

from PIL import Image


ROOT = Path(__file__).resolve().parents[1]
WARDROBE = ROOT / 'frontend/assets/ai-wardrobe'
TURN = WARDROBE / 'turntable-hd'
MANIFEST = TURN / 'index.json'
CARDINAL = {90, 180, 270}
SIZES = ('small', 'medium', 'large')
DEPTH = {
    'bag-back': 10, 'socks': 20, 'shoe-ground': 24, 'shoes': 25,
    'bottom': 30, 'under-top': 35, 'top': 40, 'outerwear': 50,
    'bag': 60, 'hair': 65, 'hat': 70,
}


def read(path):
    return json.loads(path.read_text(encoding='utf-8-sig'))


def verify_layer(record, width, height):
    file = record['file']
    if not re.fullmatch(r'reviewed/[a-z0-9-]+.webp', file):
        raise ValueError(f'Invalid reviewed layer filename: {file}')
    x, y, w, h = record['rect']
    if not (0 <= x < width and 0 <= y < height and w > 0 and h > 0 and
            x+w <= width and y+h <= height):
        raise ValueError(f'Layer lies outside the turntable canvas: {file}')
    with Image.open(TURN / file) as image:
        if image.size != (w,h) or image.mode != 'RGBA' or not image.getchannel('A').getbbox():
            raise ValueError(f'Invalid transparent layer pixels: {file}')


def apply(manifest, descriptors):
    angles = manifest['angles']
    widths = manifest['size']
    slots = read(ROOT / 'public/assets/items.json')['items']
    for key, by_angle in descriptors.items():
        if key not in manifest['products']:
            raise ValueError(f'Unknown turntable product: {key}')
        patches = {}
        for angle, entry in by_angle.items():
            degree = int(angle)
            if degree not in angles or degree == 0:
                raise ValueError(f'Invalid non-front angle: {degree}')
            for record in entry if isinstance(entry,list) else [entry]:
                verify_layer(record,*widths)
                slot = record.get('slot',slots[key]['slot'])
                if slot not in DEPTH:
                    raise ValueError(f'Unregistered depth slot: {slot}')
                position = angles.index(degree)
                layers = patches.setdefault(slot,{'slot':slot,'when':key,
                                                   'frames':[None]*len(angles),
                                                   'rects':[None]*len(angles)})
                if layers['frames'][position] is not None:
                    raise ValueError(f'Duplicate {slot} layer for {key} at {degree}°')
                layers['frames'][position] = record['file']
                layers['rects'][position] = record['rect']
        # Only touched angles are replaced. This retains reviewed angles and
        # conditional companions from earlier batches.
        positions = {angles.index(int(angle)) for angle in by_angle}
        for layer in manifest['layers']:
            if layer.get('when') != key:
                continue
            for position in positions:
                layer['frames'][position] = None
                if layer.get('rects') is not None:
                    layer['rects'][position] = None
        manifest['layers'].extend(patches.values())
        for size in SIZES:
            approved=manifest['reviewed'][size].get(key,[])
            manifest['reviewed'][size][key]=sorted(set(approved)|{int(angle) for angle in by_angle})
    manifest['layers']=[layer for layer in manifest['layers'] if any(layer['frames'])]

    def depth(layer):
        if layer.get('requires') == ['top15','bottom7'] and not layer.get('when'):
            return 55
        key = layer.get('when')
        return DEPTH.get(layer.get('slot') or (slots[key]['slot'] if key else None),0)

    manifest['layers'].sort(key=depth)
    return manifest


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('descriptors', nargs='+', type=Path)
    parser.add_argument('--require-complete', action='store_true')
    args = parser.parse_args()
    manifest = read(MANIFEST)
    for path in args.descriptors:
        apply(manifest,read(path))
    if args.require_complete:
        for size in SIZES:
            for key in manifest['products']:
                if not CARDINAL.issubset(manifest['reviewed'][size].get(key,[])):
                    raise ValueError(f'{key} is incomplete for {size}')
    staged=MANIFEST.with_suffix('.json.tmp')
    staged.write_text(json.dumps(manifest,indent=2)+'\n',encoding='utf-8')
    staged.replace(MANIFEST)
