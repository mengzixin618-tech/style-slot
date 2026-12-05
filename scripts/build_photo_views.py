"""Register original studio photos to the flat wardrobe and pack their clothing masks."""
import argparse
import json
from pathlib import Path

import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parents[1] / 'frontend/assets/ai-wardrobe'


def build(source):
    path = ROOT / 'avatar-layers.manifest.json'
    manifest = json.loads(path.read_text(encoding='utf8'))
    catalog = json.loads((ROOT / 'catalog.json').read_text(encoding='utf8'))
    target = ROOT / 'photo-masks'
    target.mkdir(exist_ok=True)
    registrations = {}
    for look in catalog['looks']:
        key = look['id']
        tiles = Image.new('L', (4 * 181, 2 * 241))
        views = []
        for i in range(8):
            with Image.open(source / f'{key}-{i}.png') as mask:
                small = mask.resize((181, 241), Image.Resampling.NEAREST)
                tiles.paste(small, (i % 4 * 181, i // 4 * 241))
                labels = np.asarray(mask)
            h, w = labels.shape
            feet = np.percentile(np.where(np.isin(labels, [9, 10, 12, 13]))[0], 99.8)
            head = np.percentile(np.where(np.isin(labels, [1, 2, 11]))[0], .5)
            ys, xs = np.where(np.isin(labels, [4, 7, 17]))
            shoulder = (ys > head + (feet-head)*.22) & (ys < head + (feet-head)*.32)
            center = np.median(xs[shoulder])
            views.append([round(center/w, 6), round(head/h, 6), round(feet/h, 6)])
        tiles.save(target / f'{key}.png', optimize=True)
        registrations[key] = views
    manifest['photoViews'] = registrations
    path.write_text(json.dumps(manifest, ensure_ascii=False, indent=2)+'\n', encoding='utf8')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('masks', type=Path)
    build(parser.parse_args().masks)
