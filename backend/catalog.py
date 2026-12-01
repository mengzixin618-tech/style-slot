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
    top, bottom, shoes = items
    shoe_styles = {
        'C025': ('周末漫步', '厚底把轮廓轻轻托高'),
        'C026': ('街角赴约', '尖头低跟把视线收向脚尖'),
        'C027': ('宅家派对', '毛绒鞋把出街造型拉回周末客厅'),
        'C028': ('城市漫游', '短靴给裤脚或裙摆留下一道利落的边线'),
        'C029': ('假日散步', '编织凉鞋给这身搭配留一点透气感'),
        'C030': ('赶场计划', '跑鞋给这套造型加上随时出发的速度感'),
    }
    mood, detail = shoe_styles.get(shoes['item_id'], ('今日出街', '鞋履收住全身轮廓'))
    outfits = {('C007','C006'): '冬日迪斯科', ('C008','C006'): '旋转舞池',
               ('C004','C002'): '缎面赴约', ('C014','C012'): '街头快递员'}
    title = outfits.get((top['item_id'], bottom['item_id']), top['color'] + mood)
    contrast = ('沿用同一色调' if top['color'] == bottom['color'] else '换一个色调接住上身')
    text = f"{top['name_zh']}先定调，{bottom['name_zh']}{contrast}。脚上的{shoes['name_zh']}，{detail}。"
    colors = {x['color'] for x in items}
    return {'outfit_title': title, 'style_tag': mood,
            'rarity_label': 'SSR' if len(colors) == 1 else 'SR' if len(colors) == 2 else 'R',
            'commentary': text,
            'share_caption': f'我的「{title}」选了{shoes["name_zh"]}，你会配哪双？',
            'source': 'preset', 'label': '预设趣味评语', 'rarity_affects_rewards': False}
