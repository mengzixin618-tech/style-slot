from functools import lru_cache
from pathlib import Path
import json
import random


@lru_cache(maxsize=1)
def photo_catalog():
    path = Path(__file__).resolve().parents[1] / 'frontend/assets/ai-wardrobe/catalog.json'
    return json.loads(path.read_text(encoding='utf-8'))


class Catalog:
    def __init__(self):
        self.rng = random.SystemRandom()  # independent of the reward RNG

    def matching_photo_ids(self, look_ids, character_id=None, held_item_id=None):
        catalog = photo_catalog()
        if character_id is not None and (
            type(character_id) is not int
            or not any(character['id'] == character_id for character in catalog['characters'])
        ):
            raise ValueError('invalid_character')
        if held_item_id is not None and (
            not isinstance(held_item_id, str)
            or not any(item['id'] == held_item_id for item in catalog['products'].values())
        ):
            raise ValueError('invalid_held_item')
        allowed = set(look_ids)
        return [
            look['id'] for look in catalog['looks']
            if look['id'] in allowed
            and (character_id is None or look['model'] == character_id)
            and (held_item_id is None or any(catalog['products'][key]['id'] == held_item_id for key in look['items']))
        ]

    def photo_character(self, look_id):
        return next(look['model'] for look in photo_catalog()['looks'] if look['id'] == look_id)

    def pick_photo(self, look_ids=None):
        catalog = photo_catalog()
        looks = catalog['looks']
        if look_ids is not None:
            allowed = set(look_ids)
            looks = [look for look in looks if look['id'] in allowed]
        look = self.rng.choice(looks)
        items = []
        for key in look['items']:
            item = catalog['products'][key]
            items.append(dict(item_id=item['id'], slot_type=item['slot'], sku=item['sku'],
                              name_zh=item['name'], name_en=item['short_en'],
                              color=item['color'], tags=item['tags'], photo_key=key))
        return look['id'], items


PRESET_LABELS = {
    'zh': '预设趣味评语',
    'zh-hant': '預設趣味評語',
    'en': 'Preset Style Note',
    'fr': 'Note de style prédéfinie',
    'de': 'Voreingestellter Stilhinweis',
    'it': 'Nota di stile predefinita',
    'nl': 'Standaard stijlnotitie',
    'pl': 'Domyślna notatka stylu',
    'sv': 'Förvald stilkommentar',
    'ja': 'プリセット講評',
    'ko': '기본 스타일 노트',
    'th': 'คำแนะนำสไตล์พื้นฐาน',
    'id': 'Catatan gaya bawaan',
    'ms': 'Nota gaya pratetap',
    'vi': 'Nhận xét mặc định',
    'es': 'Nota de estilo predefinida',
    'pt': 'Nota de estilo predefinida',
    'ar': 'تعليق إطلالة افتراضي',
    'he': 'הערת סטייל מובנית',
    'pt-pt': 'Nota de estilo predefinida',
    'hi': 'प्रीसेट स्टाइल नोट',
    'fil': 'Nakatakdang tala sa porma',
}


def locale_bucket(locale):
    low = (locale or 'zh').strip().lower().replace('_', '-')
    if low in ('zh-tw', 'zh-hk', 'zh-mo', 'zh-hant') or low.startswith('zh-hant-'):
        return 'zh-hant'
    if low == 'pt-pt' or low.startswith('pt-pt-'):
        return 'pt-pt'
    base = low.split('-')[0] or 'zh'
    return 'fil' if base == 'tl' else base


def commentary(items, locale='zh'):
    lang = locale_bucket(locale)
    if items and 'photo_key' in items[0]:
        from ai_engine.commentary import preset_commentary
        return preset_commentary(items, locale=locale)
    top, bottom, shoes = items
    colors = {x['color'] for x in items}
    rarity = 'SSR' if len(colors) == 1 else 'SR' if len(colors) == 2 else 'R'

    if lang in ('zh', 'zh-hant'):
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
        return {'outfit_title': title, 'style_tag': mood,
                'rarity_label': rarity,
                'commentary': text,
                'share_caption': f'我的「{title}」选了{shoes["name_zh"]}，你会配哪双？',
                'source': 'preset', 'label': PRESET_LABELS[lang], 'locale': locale if lang == 'zh-hant' else 'zh', 'rarity_affects_rewards': False}

    t_name = top.get('name_en') or top.get('name_zh', '')
    b_name = bottom.get('name_en') or bottom.get('name_zh', '')
    s_name = shoes.get('name_en') or shoes.get('name_zh', '')
    same_tone = top.get('color') == bottom.get('color')

    templates = {
        'fr': {
            'mood': 'Allure Mix & Match',
            'title': 'Duo Éclat Urbain' if not same_tone else 'Silhouette Monochrome',
            'commentary': f"{t_name} donne le ton, {b_name} {'prolonge la même teinte' if same_tone else 'crée un contraste maîtrisé'}, et {s_name} signe la silhouette.",
            'share': f"Mon look « {'Silhouette Monochrome' if same_tone else 'Duo Éclat Urbain'} » avec {s_name} — quelle paire choisiriez-vous ?",
        },
        'de': {
            'mood': 'City Mix',
            'title': 'Ton-in-Ton Look' if same_tone else 'Kontrast-Styling',
            'commentary': f"{t_name} setzt den Akzent, {b_name} {'bleibt in derselben Farbfamilie' if same_tone else 'setzt einen frischen Kontrast'} und {s_name} rundet den Look ab.",
            'share': f"Mein Look mit {s_name} – welches Paar würdest du kombinieren?",
        },
        'it': {
            'mood': 'Mix Urbano',
            'title': 'Look Monocromo' if same_tone else 'Contrasto Stile',
            'commentary': f"{t_name} imposta il ritmo, {b_name} {'segue la stessa palette' if same_tone else 'aggiunge un contrasto deciso'} e {s_name} completa la silhouette.",
            'share': f"Il mio look con {s_name} — quali scarpe abbineresti?",
        },
        'nl': {
            'mood': 'Street Mix',
            'title': 'Ton-sur-Ton Look' if same_tone else 'Contrast Remix',
            'commentary': f"{t_name} zet de toon, {b_name} {'blijft in dezelfde tint' if same_tone else 'voegt een fris contrast toe'} en {s_name} maakt de outfit af.",
            'share': f"Mijn look met {s_name} — welk paar zou jij kiezen?",
        },
        'pl': {
            'mood': 'Miejski Mix',
            'title': 'Monochromatyczny Look' if same_tone else 'Kontrastowy Mix',
            'commentary': f"{t_name} nadaje ton, {b_name} {'utrzymuje spójną paletę' if same_tone else 'tworzy wyrazisty kontrast'}, a {s_name} domyka całość.",
            'share': f"Moja stylizacja z {s_name} — jakie buty byś dobrał?",
        },
        'sv': {
            'mood': 'City Mix',
            'title': 'Monokrom Look' if same_tone else 'Kontrast-Mix',
            'commentary': f"{t_name} sätter tonen, {b_name} {'håller samma färgskala' if same_tone else 'ger en fräsch kontrast'} och {s_name} fulländar stilen.",
            'share': f"Min look med {s_name} — vilket par skulle du välja?",
        },
        'ja': {
            'mood': 'ミックスコーデ',
            'title': 'ワントーンコーデ' if same_tone else 'コントラストコーデ',
            'commentary': f"{t_name}を主役に、{b_name}で{'同系色のまとまり' if same_tone else 'メリハリ'}を演出。足元の{s_name}が全体を軽やかに引き締めます。",
            'share': f"今日のコーデは{s_name}を合わせました！あなたならどの靴にする？",
        },
        'ko': {
            'mood': '스트릿 믹스',
            'title': '톤온톤 코디' if same_tone else '컨트라스트 믹스',
            'commentary': f"{t_name}로 중심을 잡고 {b_name}로 {'통일감 있는 톤' if same_tone else '감각적인 대비'}을 더한 뒤 {s_name}로 룩을 마무리했어요.",
            'share': f"오늘 코디에 {s_name}를 매치했어요 — 어떤 신발을 고르시겠어요?",
        },
        'th': {
            'mood': 'สตรีทมิกซ์',
            'title': 'ลุคคุมโทน' if same_tone else 'ลุคคอนทราสต์',
            'commentary': f"เริ่มลุคด้วย {t_name} จับคู่ {b_name} {'ในโทนสีเดียวกัน' if same_tone else 'เพื่อเพิ่มลูกเล่นตัดสี'} และปิดท้ายด้วย {s_name}",
            'share': f"ลุควันนี้จับคู่กับ {s_name} — คุณจะเลือกใส่คู่ไหน?",
        },
        'id': {
            'mood': 'Mix Jalanan',
            'title': 'Gaya Monokrom' if same_tone else 'Kontras Gaya',
            'commentary': f"{t_name} menjadi fokus utama, {b_name} {'menjaga nuansa senada' if same_tone else 'memberi kontras segar'}, dan {s_name} menyempurnakan tampilan.",
            'share': f"Gayaku hari ini memakai {s_name} — sepatu mana pilihanmu?",
        },
        'ms': {
            'mood': 'Gaya Jalanan',
            'title': 'Gaya Monokrom' if same_tone else 'Kontras Gaya',
            'commentary': f"{t_name} membuka gaya, {b_name} {'mengekalkan tona sekata' if same_tone else 'menambah kontras menarik'} dan {s_name} melengkapkan penampilan.",
            'share': f"Gaya saya hari ini dipadankan dengan {s_name} — kasut mana pilihan anda?",
        },
        'vi': {
            'mood': 'Phối Đồ Phố',
            'title': 'Set Đồ Đơn Sắc' if same_tone else 'Phối Màu Tương Phản',
            'commentary': f"{t_name} định hình phong cách, {b_name} {'giữ bảng màu hài hòa' if same_tone else 'tạo điểm nhấn tương phản'} và {s_name} hoàn thiện tổng thể.",
            'share': f"Bộ đồ hôm nay của mình phối cùng {s_name} — bạn sẽ chọn đôi nào?",
        },
        'es': {
            'mood': 'Estilo Urbano',
            'title': 'Look Monocromo' if same_tone else 'Contraste Creativo',
            'commentary': f"{t_name} marca el ritmo, {b_name} {'mantiene la misma gama' if same_tone else 'aporta un contraste equilibrado'} y {s_name} remata el conjunto.",
            'share': f"Mi look con {s_name} — ¿qué calzado combinarías tú?",
        },
        'pt-pt': {
            'mood': 'Mix Urbano',
            'title': 'Conjunto Monocromático' if same_tone else 'Contraste de Estilo',
            'commentary': f"{t_name} marca o tom, {b_name} {'mantém a mesma paleta' if same_tone else 'cria um contraste equilibrado'} e {s_name} remata o conjunto.",
            'share': f"O meu conjunto com {s_name} — que calçado escolherias?",
        },
        'hi': {
            'mood': 'स्ट्रीट मिक्स',
            'title': 'मोनोक्रोम लुक' if same_tone else 'कॉन्ट्रास्ट स्टाइल',
            'commentary': f"{t_name} लुक की शुरुआत करता है, {b_name} {'उसी रंग-पैलेट को आगे बढ़ाता है' if same_tone else 'संतुलित कॉन्ट्रास्ट जोड़ता है'} और {s_name} पूरे लुक को पूरा करता है।",
            'share': f"{s_name} के साथ मेरा आज का लुक — आप कौन-से जूते चुनते?",
        },
        'fil': {
            'mood': 'Street Mix',
            'title': 'Monochrome na Porma' if same_tone else 'Contrast Mix',
            'commentary': f"Nagbibigay-tono ang {t_name}, {'pinananatili ang iisang kulay ng' if same_tone else 'nagdadagdag ng preskong contrast ang'} {b_name}, at kinukumpleto ng {s_name} ang porma.",
            'share': f"Ang porma ko ngayon kasama ang {s_name} — anong sapatos ang pipiliin mo?",
        },
        'pt': {
            'mood': 'Mix Urbano',
            'title': 'Visual Monocromático' if same_tone else 'Contraste de Estilo',
            'commentary': f"{t_name} abre o visual, {b_name} {'segue a mesma paleta' if same_tone else 'traz um contraste equilibrado'} e {s_name} fecha a produção.",
            'share': f"Meu look com {s_name} — qual calçado você escolheria?",
        },
        'ar': {
            'mood': 'تنسيق عصري',
            'title': 'إطلالة متناغمة' if same_tone else 'إطلالة بتباين أنيق',
            'commentary': f"تبدأ الإطلالة مع {t_name} ويكملها {b_name} {'بنفس الدرجة اللونية' if same_tone else 'بتباين لوني متوازن'}، وتضيف {s_name} لمسة ختامية لافتة.",
            'share': f"إطلالتي اليوم مع {s_name} — ما الحذاء الذي ستختاره معها؟",
        },
        'he': {
            'mood': 'מיקס עירוני',
            'title': 'לוק מונוכרומטי' if same_tone else 'ניגודיות מדויקת',
            'commentary': f"{t_name} קובע את הטון, {b_name} {'שומר על פלטה אחידה' if same_tone else 'מוסיף ניגודיות רעננה'} ו-{s_name} סוגר את הלוק.",
            'share': f"הלוק שלי היום עם {s_name} — איזה זוג נעליים הייתם בוחרים?",
        },
        'en': {
            'mood': 'Street Remix',
            'title': 'Monochrome Edit' if same_tone else 'Contrast Remix',
            'commentary': f"{t_name} sets the tone, {b_name} {'keeps the palette cohesive' if same_tone else 'adds an unexpected contrast'}, and {s_name} grounds the look.",
            'share': f"My \"{'Monochrome Edit' if same_tone else 'Contrast Remix'}\" pairs with {s_name} — which shoes would you pick?",
        },
    }
    tpl = templates.get(lang, templates['en'])
    eff_lang = lang if lang in templates else 'en'
    return {
        'outfit_title': tpl['title'],
        'style_tag': tpl['mood'],
        'rarity_label': rarity,
        'commentary': tpl['commentary'],
        'share_caption': tpl['share'],
        'source': 'preset',
        'label': PRESET_LABELS.get(eff_lang, PRESET_LABELS['en']),
        'locale': eff_lang,
        'rarity_affects_rewards': False,
    }
