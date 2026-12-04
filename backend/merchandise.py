"""Product selection and validation for photographic outfits."""
import math
from functools import cached_property

from .catalog import photo_catalog


PRODUCT_METADATA_FIELDS = ('markets', 'season', 'price_usd', 'available')


class Merchandise:
    @cached_property
    def products(self):
        items = {}
        for p in photo_catalog()['products'].values():
            items[p['id']] = dict(id=p['id'], sku=p['sku'], name=p['name'], edition='photo', slot=p['slot'])
        return items

    @cached_property
    def looks(self):
        data = photo_catalog()
        return {look['id']: [data['products'][k]['id'] for k in look['items']] for look in data['looks']}

    def catalog_response(self, pool=None):
        ids = pool['photo'] if pool is not None else self.products
        metadata = pool.get('metadata', {}) if pool else {}
        products = []
        for key in ids:
            details = metadata.get(key, {})
            products.append(dict(self.products[key], **{field: details[field]
                                                        for field in PRODUCT_METADATA_FIELDS if field in details}))
        return dict(products=products, looks={key: self.looks[key] for key in self.photo_looks(pool)})

    def read_config(self, cfg):
        # Older saved activities can have an additional, retired product list.
        pool = cfg.get('gameplay_rules', {}).get('product_pool')
        if isinstance(pool, dict) and 'three_d' in pool:
            pool.pop('three_d')
            if isinstance(pool.get('metadata'), dict):
                pool['metadata'] = {k: v for k, v in pool['metadata'].items() if k in self.products}
            if not pool.get('photo'):
                cfg['gameplay_rules'].pop('product_pool')
        return cfg

    def photo_looks(self, pool):
        if pool is None:
            return self.looks.keys()
        allowed = set(pool['photo'])
        return [lid for lid, items in self.looks.items() if allowed.issuperset(items)]

    def validate(self, cfg):
        rules = cfg.get('gameplay_rules', {})
        if 'product_pool' not in rules:
            return
        pool = rules['product_pool']
        if cfg.get('gameplay') != 'style_slot' or not isinstance(pool, dict) or set(pool) - {'photo','metadata'}:
            raise ValueError('商品池只适用于穿搭活动，请检查商品池字段。')
        metadata = pool.get('metadata', {})
        if not isinstance(metadata, dict):
            raise ValueError('商品资料必须以商品编号为键。')
        for key, m in metadata.items():
            if key not in self.products or not isinstance(m, dict) or set(m) - set(PRODUCT_METADATA_FIELDS):
                raise ValueError(f'未知商品或不支持的资料字段：{key}')
            markets = m.get('markets', [])
            if not isinstance(markets,list) or len(markets)>100 or any(not isinstance(s,str) or not 1<=len(s)<=12 for s in markets):
                raise ValueError(f'{key} 的市场须为站点代码列表。')
            if 'season' in m and (not isinstance(m['season'],str) or len(m['season'])>40):
                raise ValueError(f'{key} 的季节格式无效。')
            price = m.get('price_usd', 0)
            if type(price) not in (float,int) or not 0<=price<=10000000 or not math.isfinite(price):
                raise ValueError(f'{key} 的美元价格无效。')
            if 'available' in m and type(m['available']) is not bool:
                raise ValueError(f'{key} 的可售状态必须为 true 或 false。')
        ids = pool.get('photo')
        if not isinstance(ids, list) or len(ids) > len(self.products):
            raise ValueError('需要 AI 写实商品编号列表。')
        for key in ids:
            if not isinstance(key, str) or key not in self.products:
                raise ValueError(f'未知商品编号：{key}')
            m = metadata.get(key, {})
            if m.get('available') is False or (m.get('markets') and cfg.get('region') not in m['markets']):
                raise ValueError(f'{key} 已标记停售或不适用于当前站点，请取消勾选。')
        if len(set(ids)) != len(ids):
            raise ValueError('商品清单存在重复编号。')
        if not self.photo_looks(pool):
            raise ValueError('写实商品池至少需要一套完整造型，检查上衣与下装（或连衣裙）、鞋、袜和配件，或添加一套造型。')
