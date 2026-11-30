import csv
import random


# Explicitly selected separates: dresses and full sets cannot be a single reel.
SLOTS = {'top': ['C003', 'C004', 'C007', 'C008', 'C010', 'C011', 'C013', 'C014', 'C015', 'C017', 'C018'],
         'bottom': ['C002', 'C006', 'C012', 'C016'], 'shoes': ['C025', 'C026', 'C027', 'C028', 'C029', 'C030']}


class Catalog:
    def __init__(self, path):
        with open(path, encoding='utf-8-sig', newline='') as f:
            rows = {r['item_id']: r for r in csv.DictReader(f)}
        self.pools = {}
        for slot, ids in SLOTS.items():
            self.pools[slot] = [dict(item_id=i, slot_type=slot, name_zh=rows[i]['name_zh'],
                                     name_en=rows[i]['name_en'], color=rows[i]['color'],
                                     price_usd=float(rows[i]['price_usd']), currency='USD',
                                     tags=rows[i]['tags'].split('|'), layer_svg=None) for i in ids]
        self.rng = random.SystemRandom()  # independent of the reward RNG

    def pick(self):
        return [self.rng.choice(self.pools[s]) for s in ('top', 'bottom', 'shoes')]


def commentary(items):
    names = '、'.join(x['name_zh'] for x in items)
    colors = {x['color'] for x in items}
    return {'outfit_title': '今日混搭主理人', 'style_tag': '街头混搭',
            'rarity_label': 'SSR' if len(colors) == 1 else 'SR' if len(colors) == 2 else 'R',
            'commentary': f'{names}，三件单品碰出今天的出街灵感。',
            'share_caption': '我的今日混搭已出炉，来试试你的穿搭灵感！',
            'source': 'preset', 'label': '预设趣味评语', 'rarity_affects_rewards': False}
