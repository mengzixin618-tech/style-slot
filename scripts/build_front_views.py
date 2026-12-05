"""Extract flat, front-facing photographic cutouts. No turntable or generated side views."""
import argparse
import json
from functools import lru_cache
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageOps


ROOT = Path(__file__).resolve().parents[1] / 'frontend/assets/ai-wardrobe'
OUT = ROOT / 'front-views'
W, H = 543, 724
HEADS = [33, 30, 31, 20]
DONORS = dict(top1=28, top4=31, top5=16, top6=20, top8=19, top9=12, top10=8, top15=1,
              bottom1=21, bottom2=19, bottom6=29, bottom7=1, bottom11=26, bottom12=6,
              bottom14=27, bottom15=16, dress2=39, dress4=38, dress11=37, dress13=36,
              shoes0=1, shoes1=5, shoes3=9, shoes6=7, shoes7=3, shoes9=13, shoes13=26,
              shoes15=18, socks0=13, socks3=5, socks6=26, socks7=10, socks10=1,
              socks12=2, socks14=23, socks15=3, acc0=1, acc1=34, acc8=35, acc13=37,
              acc3=5, acc4=9, acc9=2, acc15=7)


def build(masks):
    OUT.mkdir(exist_ok=True)
    index = json.loads((ROOT/'wearables/index.json').read_text())
    locations = {}
    hands, bag_grips = {}, {}

    @lru_cache(None)
    def plate(idx):
        name = f'look{idx:02}-0'
        image = Image.open(ROOT/(name+'.webp')).convert('RGB')
        matte = Image.open(masks/(name+'.png')).resize(image.size, Image.Resampling.NEAREST)
        ids = np.asarray(matte)
        head = np.percentile(np.where(np.isin(ids, [1, 2, 11]))[0], .5)
        foot = np.percentile(np.where(np.isin(ids, [9, 10]))[0], 99.8)
        y, x = np.where(np.isin(ids, [4, 7, 17]))
        center = np.median(x[(y > head+.22*(foot-head)) & (y < head+.32*(foot-head))])
        scale = .924*H/(foot-head)
        transform = (1/scale, 0, center-W*.5/scale, 0, 1/scale, head-H*.038/scale)
        rgb = image.transform((W,H), Image.Transform.AFFINE, transform, Image.Resampling.BICUBIC)
        labels = matte.transform((W,H), Image.Transform.AFFINE, transform, Image.Resampling.NEAREST)
        return np.asarray(rgb), np.asarray(labels)

    def save(key, rgb, mask):
        alpha = Image.fromarray(mask.astype('uint8')*255).filter(ImageFilter.GaussianBlur(.55))
        img = Image.fromarray(rgb); img.putalpha(alpha)
        bounds = alpha.getbbox()
        if not bounds:
            raise ValueError(f'Empty front photograph for {key}')
        img.crop(bounds).save(OUT/(key+'.webp'), quality=94, method=5)
        locations[key] = bounds[:2]

    y, x = np.ogrid[:H, :W]
    for role, idx in enumerate(HEADS):
        rgb, ids = plate(idx)
        face = (ids == 11) & (y < H*.22)
        neck_x = np.median(np.where(face)[1])
        neck = (y < H*.158) | (abs(x-neck_x) < W*.035)
        save(f'head-{role}', rgb, (face & neck) | ((ids == 2) & (y < H*.32)))

    for key, idx in {**DONORS,'plainTop':27,'plainBottom':27,'plainShoes':27}.items():
        slot = {'plainTop':'top','plainBottom':'bottom','plainShoes':'shoes'}.get(key,index['slots'].get(key))
        rgb, ids = plate(idx)
        if slot in ('dress','top','bottom'):
            upper = np.isin(ids,[4,7,17,14,15])
            lower = np.isin(ids,[5,6,8,12,13]) | (np.isin(ids,[9,10]) & (y < H*.913))
            mask = upper if slot=='top' else lower if slot=='bottom' else upper|lower
            skin = np.isin(ids,[12,13,14,15])
            if slot in ('top','dress'):
                grips = []
                for side in (x < W/2, x >= W/2):
                    yy, xx = np.where(np.isin(ids,[14,15]) & side & (y>H*.28) & (y<H*.63))
                    tip = np.percentile(yy,98)
                    fingers = (yy >= tip-13) & (yy <= tip)
                    grips.append([int(np.median(xx[fingers])),int(tip-8)])
                hands[key] = grips
            if key.startswith('plain'):
                light = np.asarray(ImageOps.grayscale(Image.fromarray(rgb)),dtype=float)
                value = (150+light*.38 if slot=='top' else 15+light*.66).astype('uint8')
                rgb = np.where(skin[:,:,None],rgb,np.repeat(value[:,:,None],3,axis=2))
            # Keep real photographic shading and the same skin tone across all wardrobe slots.
            source_tone = np.median(plate(idx)[0][(ids==11)&(y<H*.18)],axis=0)
            for role, portrait in enumerate(HEADS):
                face, labels = plate(portrait)
                tone = np.median(face[(labels==11)&(y<H*.18)],axis=0)
                adjusted = rgb.copy()
                adjusted[skin] = np.clip(rgb[skin].astype(float)+tone-source_tone,0,255)
                save(f'{role}-{key}', adjusted, mask)
        else:
            feet = np.isin(ids,[9,10])
            if slot in ('socks','shoes'):
                # Shoes and stocking cuffs share the footwear label in the source mattes.
                mask = feet & ((y < H*.907) if slot=='socks' else (y >= H*.903))
            else:
                mask = ids==(1 if slot=='hat' else 16)
                if slot=='bag':
                    # A tag or button on the opposite side may share the parser's bag label.
                    # Keep the bag body and its nearby strap, then attach the strap behind the fingers.
                    yy, xx = np.where(mask)
                    body = np.where(yy>=np.percentile(yy,55))[0]
                    seed = body[np.argmin(abs(xx[body]-np.median(xx[body])))]
                    region = Image.fromarray(mask.astype('uint8')*255).filter(ImageFilter.MaxFilter(13))
                    ImageDraw.floodfill(region,(int(xx[seed]),int(yy[seed])),100)
                    mask = mask & (np.asarray(region)==100)
                    yy, xx = np.where(mask)
                    strap = yy <= np.percentile(yy,1.2)
                    gx, gy = int(np.median(xx[strap])), int(np.median(yy[strap]))
                    bag_grips[key] = [gx,gy,int(gx>W/2)]
            save(key,rgb,mask)

    (OUT/'index.json').write_text(json.dumps(dict(size=[W,H],positions=locations,slots=index['slots'],
        targets=index['targets'],hands=hands,bagGrips=bag_grips),separators=(',',':')),encoding='utf8')


if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('masks',type=Path)
    build(parser.parse_args().masks)
