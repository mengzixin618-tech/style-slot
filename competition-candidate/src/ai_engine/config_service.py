# -*- coding: utf-8 -*-
"""
AI 活动配置核心编排服务：
- generate_from_prompt：一句话生成完整配置、拦截不合理需求、追问歧义需求
- modify_or_reuse_from_prompt：基于已有配置的一句话精准局部修改与跨站点/跨节点复用
"""
import copy
import json
import re
from uuid import uuid4
from typing import Any, Dict, List, Optional, Set

from .diff_utils import (
    build_assumptions_for_generated,
    compute_config_changes,
    sync_assumptions_after_modify,
)
from .pack_template import apply_pack_template, pack_site, requested as pack_requested
from .llm_client import DeepSeekClient
from .prompts import GENERATE_SYSTEM_PROMPT, MODIFY_SYSTEM_PROMPT, PROMPT_VERSION
from .reference_data import (
    CITY_TIMEZONE_MAP,
    COMMERCIAL_EVENTS,
    STANDARD_SITES,
    GAMEPLAY_NAMES_ZH,
    LANGUAGE_NAME_MAP,
    REWARD_TYPES,
    mentioned_regions,
    STANDARD_GAMEPLAYS,
    format_rfc3339_in_tz,
    get_market_events,
    get_market_profile,
    get_site_info,
    normalize_region,
    resolve_timezone,
)
from .summary import generate_rule_summary
from .validator import export_minimal_config, validate_config

SITE_TABLE = "\n站点、币种、时区与默认语言：\n" + "\n".join(
    f"{code} {site['name_zh']} {site['currency']} {site['default_timezone']} {site['main_locale']}"
    for code, site in STANDARD_SITES.items()
)

DEFAULT_TIER_COLORS = ["#C9A227", "#1F5C4A", "#2E4A62", "#8A7F72", "#6B4E71"]
DEFAULT_TIER_ICONS = ["gift-large", "ticket", "truck", "coin", "star"]

# 默认多语言兜底模板（当模型未生成某语种文案或跨站复用切换新语种时补齐）
DEFAULT_LOCALE_COPY: Dict[str, Dict[str, str]] = {
    "en": {
        "title": "Mega Sale Interactive Challenge",
        "subtitle": "Join now and test your luck!",
        "cta": "Play Now",
        "rules": "Join during the event period for a chance to win limited-stock rewards.",
        "no_prize": "So close! Try again or share your result!",
    },
    "ar": {
        "title": "تحدي العروض الكبرى",
        "subtitle": "شارك الآن وجرّب حظك!",
        "cta": "ابدأ الآن",
        "rules": "شارك خلال فترة الفعالية لفرصة الفوز بجوائز محدودة الكمية.",
        "no_prize": "حظًا أوفر في المرة القادمة!",
    },
    "ja": {
        "title": "ビッグセール限定チャレンジ",
        "subtitle": "参加して限定特典をゲットしよう！",
        "cta": "今すぐ参加",
        "rules": "開催期間中に条件を達成すると抽選に参加できます。",
        "no_prize": "残念！またチャレンジしてね！",
    },
    "pt": {
        "title": "Desafio Especial de Aniversário",
        "subtitle": "Participe e concorra a prêmios!",
        "cta": "Participar agora",
        "rules": "Participe dentro do período do evento para concorrer a cupons limitados.",
        "no_prize": "Não foi desta vez — tente novamente!",
    },
    "es": {
        "title": "Desafío Sorpresa de Temporada",
        "subtitle": "¡Participa y descubre tu premio!",
        "cta": "Jugar ahora",
        "rules": "Participa durante el periodo del evento según el límite de intentos.",
        "no_prize": "¡Casi! Inténtalo de nuevo pronto.",
    },
    "de": {
        "title": "Aktions-Gewinnspiel",
        "subtitle": "Jetzt mitmachen und gewinnen!",
        "cta": "Jetzt starten",
        "rules": "Teilnahme im Aktionszeitraum solange der Vorrat reicht.",
        "no_prize": "Leider kein Treffer — versuch es nochmal!",
    },
    "fr": {
        "title": "Jeu Spécial Grand Promo",
        "subtitle": "Participez et tentez votre chance !",
        "cta": "Jouer maintenant",
        "rules": "Offre valable pendant la période de l'événement dans la limite des stocks.",
        "no_prize": "Pas de chance cette fois — réessayez !",
    },
    "zh": {
        "title": "大促穿搭互动挑战",
        "subtitle": "立即参与抽取限定穿搭好礼！",
        "cta": "立即参与",
        "rules": "活动期间内参与互动即可获得限定库存抽奖机会。",
        "no_prize": "差一点点，再来一局或分享给好友！",
    },
    "zh-hant": {
        "title": "大促穿搭互動挑戰",
        "subtitle": "立即參與抽取限定穿搭好禮！",
        "cta": "立即參與",
        "rules": "活動期間內參與互動即可獲得限定庫存抽獎機會。",
        "no_prize": "差一點點，再來一局或分享給好友！",
    },
    "it": {
        "title": "Sfida Stile Grande Promo",
        "subtitle": "Partecipa ora e scopri il tuo look!",
        "cta": "Gioca ora",
        "rules": "Partecipa durante il periodo dell'evento fino a esaurimento premi.",
        "no_prize": "Quasi! Riprova o condividi il tuo look.",
    },
    "nl": {
        "title": "Mega Sale Stijl-Uitdaging",
        "subtitle": "Doe mee en maak kans op prijzen!",
        "cta": "Speel nu",
        "rules": "Deelname tijdens de actieperiode zolang de voorraad strekt.",
        "no_prize": "Helaas geen prijs — probeer het opnieuw!",
    },
    "pl": {
        "title": "Wyzwanie Stylu Mega Promo",
        "subtitle": "Weź udział i odkryj swoją stylizację!",
        "cta": "Zagraj teraz",
        "rules": "Udział w czasie trwania akcji do wyczerpania puli nagród.",
        "no_prize": "Tym razem bez nagrody — spróbuj ponownie!",
    },
    "sv": {
        "title": "Stilutmaning Stor Kampanj",
        "subtitle": "Delta nu och upptäck din look!",
        "cta": "Spela nu",
        "rules": "Delta under kampanjperioden så långt lagret räcker.",
        "no_prize": "Ingen vinst denna gång — försök igen!",
    },
    "ko": {
        "title": "빅세일 스타일 챌린지",
        "subtitle": "지금 참여하고 한정 혜택을 만나보세요!",
        "cta": "지금 참여",
        "rules": "이벤트 기간 동안 참여 시 한정 수량 추첨 기회가 제공됩니다.",
        "no_prize": "아쉽네요! 다시 도전하거나 코디 카드를 공유해 보세요.",
    },
    "th": {
        "title": "ชาเลนจ์มิกซ์แอนด์แมตช์เมกะเซล",
        "subtitle": "ร่วมสนุกเลยเพื่อลุ้นรับสิทธิพิเศษ!",
        "cta": "เริ่มเล่นเลย",
        "rules": "ร่วมกิจกรรมภายในระยะเวลาที่กำหนด ของรางวัลมีจำนวนจำกัด",
        "no_prize": "เกือบแล้ว! ลองใหม่อีกครั้งหรือแชร์ลุคของคุณ",
    },
    "id": {
        "title": "Tantangan Gaya Promo Besar",
        "subtitle": "Ikutan sekarang dan menangkan hadiah menarik!",
        "cta": "Main Sekarang",
        "rules": "Ikut serta selama periode promo selama persediaan hadiah masih ada.",
        "no_prize": "Belum beruntung kali ini — coba lagi!",
    },
    "ms": {
        "title": "Cabaran Gaya Jualan Mega",
        "subtitle": "Sertai sekarang dan rebut peluang ganjaran!",
        "cta": "Main Sekarang",
        "rules": "Sertai dalam tempoh kempen sementara stok ganjaran masih ada.",
        "no_prize": "Cuba lagi pusingan seterusnya atau kongsi gaya anda!",
    },
    "vi": {
        "title": "Thử Thách Phối Đồ Siêu Sale",
        "subtitle": "Tham gia ngay để nhận ưu đãi giới hạn!",
        "cta": "Chơi ngay",
        "rules": "Tham gia trong thời gian diễn ra sự kiện khi phần thưởng còn số lượng.",
        "no_prize": "Chưa trúng lần này — thử lại hoặc chia sẻ bộ đồ của bạn!",
    },
    "he": {
        "title": "אתגר הסטייל של המבצע הגדול",
        "subtitle": "הצטרפו עכשיו וגלו את הלוק שלכם!",
        "cta": "שחקו עכשיו",
        "rules": "ההשתתפות בתוקף במהלך תקופת המבצע ועד גמר המלאי.",
        "no_prize": "לא זכיתם הפעם — כרטיס הלוק נשמר, נסו שוב!",
    },
    "pt-pt": {
        "title": "Desafio Especial de Grande Promoção",
        "subtitle": "Participa agora e descobre o teu conjunto!",
        "cta": "Jogar agora",
        "rules": "Participa durante o período da campanha até esgotar o stock de prémios.",
        "no_prize": "Não foi desta vez — tenta novamente ou partilha o teu conjunto!",
    },
    "hi": {
        "title": "मेगा सेल स्टाइल चैलेंज",
        "subtitle": "अभी भाग लें और सीमित उपहार जीतें!",
        "cta": "अभी खेलें",
        "rules": "अभियान अवधि के दौरान स्टॉक रहने तक भाग लें।",
        "no_prize": "इस बार इनाम नहीं मिला — फिर से कोशिश करें या अपना लुक शेयर करें!",
    },
    "fil": {
        "title": "Hamon sa Porma ng Mega Sale",
        "subtitle": "Sumali na at tuklasin ang iyong regalo!",
        "cta": "Maglaro na",
        "rules": "Sumali sa loob ng panahon ng kampanya habang may natitirang premyo.",
        "no_prize": "Hindi pinalad ngayon — subukan muli o ibahagi ang iyong porma!",
    },
}

YEAR_END_TITLES = {
    "ar": "فعالية نهاية العام", "de": "Jahresend-Gewinnspiel", "en": "Year-End Style Draw",
    "es": "Sorteo de fin de año", "fil": "Bunutan ng Porma sa Pagtatapos ng Taon", "fr": "Tirage de fin d’année",
    "he": "הגרלת סטייל סוף שנה", "hi": "ईयर-एंड स्टाइल लकी ड्रॉ", "id": "Undian Gaya Akhir Tahun",
    "it": "Estrazione Stile di Fine Anno", "ja": "年末抽選キャンペーン", "ko": "연말 스타일 럭키 드로우",
    "ms": "Cabutan Gaya Akhir Tahun", "nl": "Eindejaars Stijlloting", "pl": "Losowanie Stylu na Koniec Roku",
    "pt": "Sorteio de fim de ano", "pt-pt": "Sorteio de Fim de Ano", "sv": "Årsskiftets Stildragning",
    "th": "ลุ้นโชคสไตล์ส่งท้ายปี", "vi": "Vòng Quay Phong Cách Cuối Năm",
    "zh": "年末穿搭抽奖", "zh-hant": "年末穿搭抽獎",
}


def _locale_bucket(locale: str) -> str:
    low = (locale or "en").strip().lower().replace("_", "-")
    if low in ("zh-tw", "zh-hk", "zh-mo", "zh-hant") or low.startswith("zh-hant-"):
        return "zh-hant"
    if low == "pt-pt" or low.startswith("pt-pt-"):
        return "pt-pt"
    base = low.split("-")[0] or "en"
    return "fil" if base == "tl" else base


def _is_rtl_locale(locale: str) -> bool:
    return _locale_bucket(locale) in ("ar", "he")


def _requested_reuse_event(input_text: str) -> Optional[str]:
    cue = re.search(r"(?:用于|用在|用作|节点(?:改成|改为|换成|设为))\s*([^，,。；;]+)", input_text)
    if not cue:
        return "年末大促" if re.search(r"\bfor (?:the |a )?year[- ]end\b", input_text, re.I) else None
    event = cue[1].strip()
    if event.startswith(("年末", "年底")):
        return "年末大促"
    return next((node for node in COMMERCIAL_EVENTS if event.startswith(node)), None)


def _reuse_event_title(event: str, region: str, bucket: str, gameplay: str) -> str:
    default = DEFAULT_LOCALE_COPY.get(bucket, DEFAULT_LOCALE_COPY["en"])["title"]
    if event == "年末大促":
        if bucket == "en" and gameplay == "wheel":
            return "Year-End Lucky Wheel"
        return YEAR_END_TITLES.get(bucket, default)
    if bucket in ("zh", "zh-hant"):
        return event
    site = get_site_info(region)
    if site and _locale_bucket(site["main_locale"]) == bucket:
        event_key = re.sub(r"\s+", "", event)
        for known in get_market_events(region):
            if event_key in re.sub(r"\s+", "", known["event_name_zh"]):
                return known["event_name"]
    return default


def _quiz_subtitle(input_text: str, bucket: str, subtitle: str) -> str:
    match = re.search(r"答(?:完|对|了)?\s*(\d+)\s*道(?:穿搭)?题", input_text)
    if not match:
        return subtitle
    questions = int(match[1])
    if bucket == "en":
        noun = "question" if questions == 1 else "questions"
        return f"Answer {questions} styling {noun} to unlock the draw."
    if bucket in ("zh", "zh-hant"):
        return f"答完 {questions} 道穿搭题解锁抽奖。" if bucket == "zh" else f"答完 {questions} 道穿搭題解鎖抽獎。"
    return subtitle


def _normalize_locale_tag(tag: str, site_locales: List[str]) -> str:
    raw = tag.strip()
    mapped = LANGUAGE_NAME_MAP.get(raw.lower(), LANGUAGE_NAME_MAP.get(raw, raw))
    # 若站点列表中有带地区的匹配项，直接使用站点标准语言码（主语言一致即可）
    primary = mapped.split("-")[0].lower()
    for sl in site_locales:
        if sl.split("-")[0].lower() == primary:
            return sl
    return primary


def _default_probabilities_for_count(n: int) -> List[float]:
    presets = {
        1: [0.15],
        2: [0.05, 0.25],
        3: [0.02, 0.10, 0.28],
        4: [0.01, 0.05, 0.20, 0.30],
        5: [0.01, 0.03, 0.08, 0.18, 0.25],
    }
    if n in presets:
        return presets[n]
    step = round(0.50 / max(n, 1), 4)
    return [step for _ in range(n)]


def _default_stocks_for_count(n: int) -> List[int]:
    base = [50, 200, 800, 3000, 5000]
    return [base[min(i, len(base) - 1)] for i in range(n)]


def _make_prize_id(idx: int, rtype: str, rval: Any) -> str:
    tag_map = {
        "coupon": f"COUPON_{int(rval) if float(rval).is_integer() else rval}",
        "product": f"PRODUCT_{int(rval) if float(rval).is_integer() else rval}",
        "points": f"POINTS_{int(rval) if float(rval).is_integer() else rval}",
        "free_shipping": "FREESHIP",
        "gift": "GIFT",
    }
    return f"T{idx + 1}_{tag_map.get(rtype, 'REWARD')}"


def _format_i18n_prize_name(rtype: str, rval: Any, currency: Optional[str], locale: str) -> str:
    bucket = _locale_bucket(locale)
    val_disp = int(rval) if isinstance(rval, (int, float)) and float(rval).is_integer() else rval
    if rtype == "coupon":
        table = {
            "ar": f"قسيمة بقيمة {val_disp} {currency}",
            "he": f"קופון {val_disp} {currency}",
            "ja": f"{val_disp} {currency} クーポン",
            "ko": f"{val_disp} {currency} 쿠폰",
            "th": f"คูปอง {val_disp} {currency}",
            "pt": f"Cupom de {currency} {val_disp}",
            "es": f"Cupón de {val_disp} {currency}",
            "fr": f"Bon d'achat de {val_disp} {currency}",
            "de": f"{val_disp} {currency} Gutschein",
            "it": f"Buono da {val_disp} {currency}",
            "nl": f"{val_disp} {currency} kortingsbon",
            "pl": f"Kupon {val_disp} {currency}",
            "sv": f"Kupong {val_disp} {currency}",
            "id": f"Kupon {val_disp} {currency}",
            "ms": f"Baucar {val_disp} {currency}",
            "vi": f"Phiếu giảm {val_disp} {currency}",
            "zh": f"{val_disp} {currency} 优惠券",
            "zh-hant": f"{val_disp} {currency} 優惠券",
        }
        return table.get(bucket, f"{currency} {val_disp} coupon")
    if rtype == "product":
        table = {
            "ja": f"{val_disp} {currency} 指定商品購入権",
            "ko": f"{val_disp} {currency} 특가 상품권",
            "fr": f"Offre article spécial {val_disp} {currency}",
            "de": f"Sonderangebot {val_disp} {currency}",
            "it": f"Offerta speciale {val_disp} {currency}",
            "he": f"הטבת מוצר {val_disp} {currency}",
            "zh": f"{val_disp} {currency} 特价商品券",
            "zh-hant": f"{val_disp} {currency} 特價商品券",
        }
        return table.get(bucket, f"{currency} {val_disp} special item deal")
    if rtype == "points":
        table = {
            "ar": f"{val_disp} نقطة",
            "he": f"{val_disp} נקודות",
            "ja": f"{val_disp} ポイント",
            "ko": f"{val_disp} 포인트",
            "th": f"{val_disp} คะแนน",
            "es": f"{val_disp} puntos",
            "pt": f"{val_disp} pontos",
            "de": f"{val_disp} Punkte",
            "it": f"{val_disp} punti",
            "nl": f"{val_disp} punten",
            "pl": f"{val_disp} pkt",
            "sv": f"{val_disp} poäng",
            "id": f"{val_disp} poin",
            "ms": f"{val_disp} mata",
            "vi": f"{val_disp} điểm",
            "zh": f"{val_disp} 积分",
            "zh-hant": f"{val_disp} 積分",
        }
        return table.get(bucket, f"{val_disp} points")
    if rtype == "free_shipping":
        table = {
            "ar": "شحن مجاني",
            "he": "משלוח חינם",
            "ja": "送料無料クーポン",
            "ko": "무료 배송 쿠폰",
            "th": "คูปองส่งฟรี",
            "fr": "Livraison offerte",
            "de": "Kostenloser Versand",
            "it": "Spedizione gratuita",
            "nl": "Gratis verzending",
            "pl": "Darmowa dostawa",
            "sv": "Fri frakt",
            "es": "Envío gratis",
            "pt": "Frete grátis",
            "id": "Gratis ongkir",
            "ms": "Penghantaran percuma",
            "vi": "Miễn phí vận chuyển",
            "zh": "免邮券",
            "zh-hant": "免運券",
        }
        return table.get(bucket, "Free shipping")
    gift_table = {
        "fr": "Cadeau spécial", "de": "Sondergeschenk", "it": "Regalo speciale",
        "nl": "Speciaal cadeau", "pl": "Prezent specjalny", "sv": "Specialgåva",
        "ja": "限定ギフト", "ko": "한정 기프트", "th": "ของขวัญพิเศษ",
        "ar": "هدية خاصة", "he": "מתנה מיוחדת", "es": "Regalo especial",
        "pt": "Brinde especial", "id": "Hadiah spesial", "ms": "Hadiah istimewa",
        "vi": "Quà tặng đặc biệt", "zh": "限定好礼", "zh-hant": "限定好禮",
    }
    return gift_table.get(bucket, "Special gift")


def _detect_explicit_from_text(input_text: str, llm_explicit: Dict[str, Any]) -> Dict[str, Any]:
    """用确定性文本特征二次校准 LLM 的 explicit 标记，彻底杜绝漏标或多标。"""
    exp = dict(llm_explicit or {})

    # 校准 reset_period：只有原文明确出现“每天/每日/按天”或“整场/活动期间共”才算明说
    if re.search(r"每天|每日|按天|单日|一天可|per day|daily", input_text):
        exp["reset_period"] = True
    elif re.search(r"整场|全场|全期|全活动|活动期间共|整个活动", input_text):
        exp["reset_period"] = True
    else:
        exp["reset_period"] = False

    # 校准 per_user_wins：只有原文明确提到“最多中/限中”或“不限中奖”才算明说
    if re.search(r"最多中|最多赢|至多中|限中|中奖上限|不限中奖|中奖(?:次数)?(?:不限|无限|不设上限)|仅可中奖|max(?:imum)? wins", input_text):
        exp["per_user_wins"] = True
    else:
        exp["per_user_wins"] = False

    # 校准 timezone：只有原文出现具体城市时间或时区词才算明说
    # A city-state can identify a market or a currency without specifying a clock.
    market_names = {site["name_zh"].removesuffix("站") for site in STANDARD_SITES.values()}
    city_hit = any(re.search(re.escape(k) + (r"\s*(?:当地|时间|时区)" if k in market_names else ""), input_text)
                   for k in CITY_TIMEZONE_MAP) or bool(
        re.search(r"UTC|GMT|[A-Za-z]+/[A-Za-z_]+", input_text)
    )
    exp["timezone"] = city_hit or bool(exp.get("timezone") and re.search(r"时间|当地|local time|时区", input_text, re.I))

    # 校准 dates：只有原文出现 X月X日 或 YYYY-MM-DD 才算明说了日期
    date_hit = bool(re.search(r"\d{1,2}\s*月\s*\d{1,2}\s*[日号]?|\d{4}-\d{1,2}-\d{1,2}", input_text))
    exp["dates"] = date_hit or bool(exp.get("dates"))

    # 校准 locales：原文是否点名了语言
    lang_keywords = ("英语", "英文", "阿拉伯语", "阿语", "希伯来语", "日语", "日文", "葡萄牙语", "葡语",
                     "西班牙语", "西语", "德语", "德文", "法语", "法文", "印尼语", "印地语",
                     "马来语", "越南语", "越语", "韩语", "泰语", "意大利语", "荷兰语", "波兰语",
                     "瑞典语", "繁体中文", "香港繁体", "台湾繁体", "粤语", "双语", "三语")
    exp["locales"] = bool(exp.get("locales")) or any(k in input_text for k in lang_keywords)
    if not re.search(r"默认语言|默认用.*语|主语言为", input_text):
        exp["default_locale"] = False

    # 校准 tiers_probability：原文是否给出了百分比或概率数字
    prob_hit = bool(re.search(r"\d+(\.\d+)?\s*%|中奖率\s*0\.\d+|概率\s*0\.\d+", input_text))
    exp["tiers_probability"] = prob_hit

    return exp


def _explicit_tier_rates(input_text: str) -> List[float]:
    if not re.search(r"中奖率|中奖概率|概率", input_text):
        return []
    return [float(percent) / 100 for percent in re.findall(
        r"(?:头奖|[一二三四五六七八九十]等奖|幸运奖|第\s*[一二三四五六七八九十\d]+\s*档|\bT\d+)"
        r"\s*的?\s*(?:中奖率|中奖概率|概率)?\s*[:：=]?\s*(\d+(?:\.\d+)?)\s*[%％]",
        input_text, flags=re.IGNORECASE,
    )]


class AIConfigService:
    """运营侧 AI 一句话配置核心服务。"""

    def __init__(self, llm_client: Optional[DeepSeekClient] = None, market_template=None) -> None:
        self.llm = llm_client or DeepSeekClient()
        self.market_template = market_template

    def _market_pack(self, region):
        return self.market_template(region) if self.market_template else None

    def generate_from_prompt(
        self,
        input_text: str,
        task_id: Optional[str] = None,
        *,
        call_logs: Optional[List[Dict[str, Any]]] = None,
    ) -> Dict[str, Any]:
        """
        处理单条新建或异常/歧义需求，返回完整结果包（可直接用于运营后台响应或写出 eval_outputs/ai_log）。
        """
        call_logs = [] if call_logs is None else call_logs
        model_prompt = f"运营需求原文：\n{input_text}"
        if pack_requested(input_text):
            regions = mentioned_regions(input_text)
            if len(regions) == 1 and pack_site(regions[0]):
                template = dict(region=regions[0], time_window={})
                _, known = apply_pack_template(template, self._market_pack(regions[0]))
                model_prompt += "\n运营选择的本站 V1.1 模板如下。使用模板中已提供的值，追问缺失的当地金额。\n" + json.dumps(
                    dict(limits=template['limits'], tiers=template['tiers'], gameplay='style_slot',
                         gameplay_rules=template['gameplay_rules'], prices_available=known), ensure_ascii=False)
        parsed, call_logs = self.llm.chat_json(
            system_prompt=GENERATE_SYSTEM_PROMPT + SITE_TABLE,
            user_prompt=model_prompt,
            call_logs=call_logs,
            temperature=0.0,
        )

        decision = parsed.get("decision", "generated")
        raw_regions = parsed.get("regions_mentioned") or []
        norm_regions: List[str] = []
        for r in raw_regions:
            nr = normalize_region(str(r))
            if nr and nr not in norm_regions:
                norm_regions.append(nr)
        for nr in mentioned_regions(input_text):
            if nr not in norm_regions:
                norm_regions.append(nr)

        # 硬护栏 1：多站点同时出现 → 强制 clarification_required（config_schema 1.5.1 节）
        if len(norm_regions) > 1:
            issues = parsed.get("issues") or []
            if not any(it.get("path") == "region" for it in issues if isinstance(it, dict)):
                issues.insert(0, {
                    "path": "region",
                    "type": "ambiguous",
                    "message": f"需求同时涉及多个站点（{', '.join(norm_regions)}），而单个活动配置只能对应单一站点且各站法定币种与时区不同",
                })
            # 若同时未给奖品或日期，一并提示
            if not re.search(r"\d{1,2}\s*月\s*\d{1,2}", input_text) and not any(
                "time_window" in str(it.get("path", "")) for it in issues if isinstance(it, dict)
            ):
                issues.append({
                    "path": "time_window",
                    "type": "ambiguous",
                    "message": "需求未给出具体的活动起止日期与各站点时区安排",
                })
            if not parsed.get("tiers") and not any(
                "tiers" in str(it.get("path", "")) for it in issues if isinstance(it, dict)
            ):
                issues.append({
                    "path": "tiers",
                    "type": "ambiguous",
                    "message": "需求未给出具体的奖品档位面额、概率及库存分配",
                })
            questions = [q for q in (parsed.get("questions") or []) if isinstance(q, str) and q.strip()]
            if not questions:
                questions = [
                    f"单个活动只能对应一个站点，是否需要将 {', '.join(norm_regions)} 拆分为多场独立站点活动？当前先为您生成哪一个站点？",
                    "请确认各站点的优惠券面额、各档中奖概率和库存。",
                    "请确认活动的准确起止日期。",
                ]
            return self._pack_non_effective(
                task_id=task_id,
                input_text=input_text,
                status="clarification_required",
                issues=self._sanitize_issues(issues, default_type="ambiguous"),
                questions=questions,
                call_logs=call_logs,
            )

        # 硬护栏 2：完全没有识别出任何站点 → clarification_required
        if len(norm_regions) == 0:
            issues = parsed.get("issues") or [{
                "path": "region",
                "type": "ambiguous",
                "message": "需求未指明活动面向的目标国家或地区站点，无法确定法定币种、时区与语言",
            }]
            questions = [q for q in (parsed.get("questions") or []) if isinstance(q, str) and q.strip()] or [
                "请问该活动投放在哪个国家或地区站点（例如 US 美国站、GB 英国站、MENA 中东站）？"
            ]
            return self._pack_non_effective(
                task_id=task_id,
                input_text=input_text,
                status="clarification_required",
                issues=self._sanitize_issues(issues, default_type="ambiguous"),
                questions=questions,
                call_logs=call_logs,
            )

        # 硬护栏 3：概率之和超 1 或其他由模型识别出的 blocked / clarification_required
        raw_tiers = parsed.get("tiers") or []
        model_probs = [
            float(t["probability"])
            for t in raw_tiers
            if isinstance(t, dict) and type(t.get("probability")) in (int, float)
        ]
        prob_sum = max(sum(_explicit_tier_rates(input_text)), sum(model_probs))
        if prob_sum > 1.0 + 1e-9:
            issues = [{
                "path": "tiers[*].probability",
                "type": "invalid",
                "message": f"各档奖品中奖概率之和为 {prob_sum:.2f}（{prob_sum * 100:.0f}%），超过上限 1（100%），无法执行",
            }]
            return self._pack_non_effective(
                task_id=task_id,
                input_text=input_text,
                status="blocked",
                issues=issues,
                questions=["各档概率合计必须不超过 100%，请确认调整后的各档概率。"],
                call_logs=call_logs,
            )

        if decision == "blocked":
            issues = self._sanitize_issues(parsed.get("issues") or [], default_type="invalid")
            if not issues:
                issues = [{"path": "tiers", "type": "invalid", "message": "需求包含违反平台规则或超出允许范围的参数，已拦截"}]
            return self._pack_non_effective(
                task_id=task_id,
                input_text=input_text,
                status="blocked",
                issues=issues,
                questions=[],
                call_logs=call_logs,
            )

        if decision == "clarification_required":
            issues = self._sanitize_issues(parsed.get("issues") or [], default_type="ambiguous")
            if not issues:
                issues = [{"path": "time_window", "type": "ambiguous", "message": "需求关键参数存在歧义，需运营补充确认"}]
            questions = [q for q in (parsed.get("questions") or []) if isinstance(q, str) and q.strip()]
            if not questions:
                questions = ["请补充确认活动的具体起止日期与奖品档位详情。"]
            return self._pack_non_effective(
                task_id=task_id,
                input_text=input_text,
                status="clarification_required",
                issues=issues,
                questions=questions,
                call_logs=call_logs,
            )

        # 正常生成完整配置
        region = norm_regions[0]
        site = get_site_info(region)
        currency = site["currency"] if site else "USD"
        site_locales = site["locales"] if site else ["en"]
        main_locale = site["main_locale"] if site else "en"

        explicit_flags = _detect_explicit_from_text(input_text, parsed.get("explicit") or {})

        # 1. 玩法
        gameplay = str(parsed.get("gameplay") or "wheel").strip()
        if pack_requested(input_text) or any(name in input_text.lower() for name in ("sheen style", "shein style", "style slot")) or "穿搭拉霸" in input_text or "奇葩穿搭" in input_text:
            gameplay = "style_slot"
        elif gameplay not in STANDARD_GAMEPLAYS and gameplay != "style_slot":
            gameplay = "wheel"

        # 2. 语言与默认语言
        extracted_locs = parsed.get("locales") or []
        if explicit_flags.get("locales") and extracted_locs:
            locales: List[str] = []
            for loc in extracted_locs:
                nl = _normalize_locale_tag(str(loc), site_locales)
                if nl not in locales:
                    locales.append(nl)
        else:
            locales = [main_locale]
            explicit_flags["locales"] = False

        raw_def_loc = parsed.get("default_locale")
        if raw_def_loc and explicit_flags.get("default_locale"):
            def_loc = _normalize_locale_tag(str(raw_def_loc), locales)
            if def_loc not in locales:
                def_loc = main_locale if main_locale in locales else locales[0]
        else:
            def_loc = main_locale if main_locale in locales else locales[0]

        # 3. 时区与时间窗口
        tz_hint = parsed.get("timezone_hint") if explicit_flags.get("timezone") else None
        tz_name, tz_was_explicit = resolve_timezone(region, tz_hint)
        explicit_flags["timezone"] = tz_was_explicit

        start_date = parsed.get("start_date")
        end_date = parsed.get("end_date")
        if not (start_date and end_date and explicit_flags.get("dates")):
            from datetime import date, timedelta
            today = date.today()
            anchor = date(2026, today.month, min(today.day, 28) if today.month == 2 else today.day)
            start_date = start_date if explicit_flags.get("dates") and start_date else anchor.isoformat()
            end_date = end_date if explicit_flags.get("dates") and end_date else (
                date.fromisoformat(start_date[:10]) + timedelta(days=6)).isoformat()
            explicit_flags["dates"] = False

        start_rfc = format_rfc3339_in_tz(str(start_date), tz_name, is_end=False)
        end_rfc = format_rfc3339_in_tz(str(end_date), tz_name, is_end=True)

        # 4. 次数限制 limits
        raw_lim = parsed.get("limits") or {}
        pud = raw_lim.get("per_user_draws")
        if not isinstance(pud, int) or isinstance(pud, bool) or pud < 1:
            pud = 2 if gameplay == "style_slot" else 3
            explicit_flags["per_user_draws"] = False

        if re.search(r"每天|每日|按天|单日|一天可|per day|daily", input_text):
            reset_period = "daily"
        elif re.search(r"整场|全场|全期|全活动|活动期间共|整个活动", input_text):
            reset_period = "none"
        else:
            reset_period = raw_lim.get("reset_period") if raw_lim.get("reset_period") in ("none", "daily") else "none"
            if not explicit_flags.get("reset_period"):
                reset_period = "none"

        raw_puw = raw_lim.get("per_user_wins")
        if isinstance(raw_puw, str) and raw_puw.strip().isdigit():
            raw_puw = int(raw_puw.strip())
        if raw_puw == "unlimited" or re.search(r"不限中奖|中奖不限", input_text):
            puw: Optional[int] = None
        elif isinstance(raw_puw, int) and not isinstance(raw_puw, bool) and raw_puw >= 0:
            puw = min(raw_puw, pud) if not explicit_flags.get("per_user_wins") else raw_puw
        elif explicit_flags.get("per_user_wins"):
            m_win = re.search(r"(?:最多中|限中)\s*(\d+)\s*次", input_text)
            puw = int(m_win.group(1)) if m_win else 1
        else:
            puw = 1
            explicit_flags["per_user_wins"] = False

        # 5. gameplay_rules
        raw_rules = parsed.get("gameplay_rules") if isinstance(parsed.get("gameplay_rules"), dict) else {}
        gameplay_rules: Dict[str, Any] = {}
        for rk in ("group_size", "leader_bonus_draws", "share_bonus_draws", "checkin_days_required", "invite_required"):
            val = raw_rules.get(rk)
            if isinstance(val, int) and not isinstance(val, bool):
                if rk in ("leader_bonus_draws", "share_bonus_draws") and val == 0:
                    continue
                gameplay_rules[rk] = val

        # 补齐特定玩法必有的标准规则键默认值
        if gameplay == "checkin" and "checkin_days_required" not in gameplay_rules:
            gameplay_rules["checkin_days_required"] = 7
            explicit_flags["checkin_days_required"] = False
        elif gameplay == "group_buy" and "group_size" not in gameplay_rules:
            gameplay_rules["group_size"] = 3
            explicit_flags["group_size"] = False
        elif gameplay == "assist" and "invite_required" not in gameplay_rules:
            gameplay_rules["invite_required"] = 3
            explicit_flags["invite_required"] = False
        elif gameplay == "style_slot":
            gameplay_rules.setdefault("reels", ["top", "bottom", "shoes"])
            gameplay_rules.setdefault("ai_commentary", True)
            gameplay_rules.setdefault("ootd_card", True)
            gameplay_rules.setdefault("style_collection", True)

        # 6. 奖品档位 tiers
        if not raw_tiers:
            raw_tiers = [
                {"reward": {"type": "points", "value": 25}, "probability": None, "stock_total": None},
            ]
            explicit_flags["tiers_reward"] = False
            explicit_flags["tiers_probability"] = False
            explicit_flags["tiers_stock"] = False

        n_tiers = len(raw_tiers)
        def_probs = _default_probabilities_for_count(n_tiers)
        def_stocks = _default_stocks_for_count(n_tiers)

        tiers: List[Dict[str, Any]] = []
        any_prob_missing = False
        any_stock_missing = False
        used_pids: Set[str] = set()

        for idx, rt in enumerate(raw_tiers):
            rw_in = rt.get("reward") if isinstance(rt, dict) and isinstance(rt.get("reward"), dict) else {}
            rtype = str(rw_in.get("type") or "coupon").strip()
            if rtype not in REWARD_TYPES:
                rtype = "coupon"

            if rtype in ("free_shipping", "gift"):
                rval: Any = 1
            else:
                rval = rw_in.get("value")
                if not isinstance(rval, (int, float)) or isinstance(rval, bool) or rval <= 0:
                    rval = 100 if rtype == "points" else 20

            reward_obj: Dict[str, Any] = {"type": rtype, "value": rval}
            if rtype in ("coupon", "product"):
                reward_obj["currency"] = currency
                if rtype == "coupon" and isinstance(rw_in.get("min_spend"), (int, float)) and rw_in["min_spend"] > 0:
                    reward_obj["min_spend"] = rw_in["min_spend"]

            p_in = rt.get("probability") if isinstance(rt, dict) else None
            if isinstance(p_in, (int, float)) and not isinstance(p_in, bool) and 0 <= p_in <= 1 and explicit_flags.get("tiers_probability"):
                prob_val = round(float(p_in), 4)
            else:
                prob_val = def_probs[idx]
                any_prob_missing = True

            s_in = rt.get("stock_total") if isinstance(rt, dict) else None
            if isinstance(s_in, int) and not isinstance(s_in, bool) and s_in >= 0:
                stock_val = s_in
            else:
                stock_val = def_stocks[idx]
                any_stock_missing = True

            pid = _make_prize_id(idx, rtype, rval)
            if pid in used_pids:
                pid = f"{pid}_{idx + 1}"
            used_pids.add(pid)

            name_map_in = rt.get("name_by_locale") if isinstance(rt, dict) and isinstance(rt.get("name_by_locale"), dict) else {}
            tier_i18n: Dict[str, Dict[str, str]] = {}
            for loc in locales:
                custom_name = name_map_in.get(loc) or name_map_in.get(loc.split("-")[0])
                if rtype == "gift" and isinstance(custom_name, str) and custom_name.strip():
                    tier_i18n[loc] = {"name": custom_name.strip()}
                else:
                    tier_i18n[loc] = {"name": _format_i18n_prize_name(rtype, rval, reward_obj.get("currency"), loc)}

            tiers.append({
                "prize_id": pid,
                "probability": prob_val,
                "stock_total": stock_val,
                "reward": reward_obj,
                "i18n": tier_i18n,
                "display": {
                    "color": DEFAULT_TIER_COLORS[idx % len(DEFAULT_TIER_COLORS)],
                    "icon": DEFAULT_TIER_ICONS[idx % len(DEFAULT_TIER_ICONS)],
                },
            })

        order_words = r"从高到低|由高到低|高至低|依次|头奖|首奖|二等奖|最高档|最高一档|高档|低档|first prize|descending"
        if len(tiers) > 1 and not re.search(order_words, input_text, re.I):
            explicit_flags["tier_order_assumed"] = True
        if any_prob_missing:
            explicit_flags["tiers_probability"] = False
        if any_stock_missing:
            explicit_flags["tiers_stock"] = False

        # 7. 多语言文案与主题
        copy_in = parsed.get("copy_by_locale") if isinstance(parsed.get("copy_by_locale"), dict) else {}
        copy_obj: Dict[str, Dict[str, str]] = {}
        no_prize_i18n: Dict[str, Dict[str, str]] = {}
        for loc in locales:
            bucket = _locale_bucket(loc)
            fb = DEFAULT_LOCALE_COPY.get(bucket, DEFAULT_LOCALE_COPY["en"])
            lc_in = copy_in.get(loc) or copy_in.get(bucket) or copy_in.get(loc.split("-")[0]) or {}
            subtitle = str(lc_in.get("subtitle") or fb["subtitle"])
            copy_obj[loc] = {
                "title": str(lc_in.get("title") or fb["title"]),
                "subtitle": _quiz_subtitle(input_text, bucket, subtitle) if gameplay == "quiz" else subtitle,
                "cta": str(lc_in.get("cta") or fb["cta"]),
                # Mutable dates, limits, and rewards are rendered from the live configuration.
                "rules": fb["rules"],
            }
            no_prize_i18n[loc] = {
                "text": str(lc_in.get("no_prize_text") or fb["no_prize"]),
            }

        theme_in = parsed.get("theme") if isinstance(parsed.get("theme"), dict) else {}
        is_rtl = _is_rtl_locale(def_loc)
        theme_obj = {
            "style": str(theme_in.get("style") or "festive-modern"),
            "primary": str(theme_in.get("primary") or "#1F4E78"),
            "secondary": str(theme_in.get("secondary") or "#C9A227"),
            "background": str(theme_in.get("background") or "#FFFBF5"),
            "text": str(theme_in.get("text") or "#1B1B1B"),
            "rtl": is_rtl,
            "motifs": ["ribbon", "sparkle"],
            "font_hint": "Naskh-style serif for Arabic, sans-serif for Latin" if is_rtl else "Modern humanist sans-serif",
        }

        act_id = f"{region.lower()}_{gameplay}_2026"
        if task_id:
            act_id = f"{task_id.lower()}_{region.lower()}_{gameplay}_2026"

        cfg: Dict[str, Any] = {
            "schema_version": "1.3",
            "activity_id": act_id,
            "source_prompt": input_text,
            "gameplay": gameplay,
            "region": region,
            "locales": locales,
            "default_locale": def_loc,
            "time_window": {
                "start": start_rfc,
                "end": end_rfc,
                "timezone": tz_name,
            },
            "limits": {
                "per_user_draws": pud,
                "per_user_wins": puw,
                "reset_period": reset_period,
            },
            "tiers": tiers,
        }
        if gameplay_rules:
            cfg["gameplay_rules"] = gameplay_rules

        cfg["no_prize"] = {"i18n": no_prize_i18n}
        cfg["copy"] = copy_obj
        cfg["theme"] = theme_obj
        cfg["ai"] = {
            "generated_by": "style-slot-ai-config-engine",
            "prompt_version": PROMPT_VERSION,
            "editable_fields": ["tiers", "limits", "gameplay_rules", "copy", "theme", "time_window"],
        }
        cfg["compliance"] = {
            "show_probabilities": True,
            "terms_url": "https://example.com/terms/o4-promo",
        }

        if pack_requested(input_text):
            known = pack_site(region) and apply_pack_template(cfg, self._market_pack(region))[1]
            if not known:
                return self._pack_non_effective(task_id=task_id, input_text=input_text, status="clarification_required",
                    issues=[dict(path="tiers", type="ambiguous", message="未提供目标站点的五档价格模板")],
                    questions=[f"请补充 {region} 站主件到手价、金银券面额、各自最低消费和五档库存。"], call_logs=call_logs)
        cfg["assumptions"] = build_assumptions_for_generated(cfg, explicit_flags, {})
        validation = validate_config(cfg)
        if not validation["passed"]:
            return self._pack_non_effective(
                task_id=task_id,
                input_text=input_text,
                status="blocked",
                issues=validation["issues"],
                questions=[],
                call_logs=call_logs,
                validation=validation,
            )

        eval_payload = {
            "task_id": task_id or "DRAFT",
            "input_text": input_text,
            "status": "generated",
            "config": cfg,
            "manual_edits": [],
            "log_ref": f"ai_log/{task_id}.json" if task_id else "",
        }
        return {
            "eval_output": eval_payload,
            "validation": validation,
            "summary": generate_rule_summary(cfg),
            "minimal_config": export_minimal_config(cfg),
            "market_profile": get_market_profile(cfg["region"]),
            "recommended_events": get_market_events(cfg["region"]),
            "calls": call_logs,
        }

    def modify_or_reuse_from_prompt(
        self,
        base_config: Dict[str, Any],
        input_text: str,
        base_task: Optional[str] = None,
        task_id: Optional[str] = None,
        in_progress: bool = False,
        *,
        call_logs: Optional[List[Dict[str, Any]]] = None,
    ) -> Dict[str, Any]:
        """
        基于基准配置执行一句话局部修改（modified）或跨站点/跨节点复用（reused）。
        通过受控 Patch 机制确保未提及字段 100% 零漂移，并用确定性树对比输出精确 changes。
        """
        call_logs = [] if call_logs is None else call_logs
        user_msg = (
            f"【基准活动配置 base_config】：\n{self._compact_json_for_prompt(base_config)}\n\n"
            f"【修改或复用指令 input_text】（活动是否进行中 in_progress={in_progress}）：\n{input_text}"
        )
        pack_region = None
        target_pack = None
        if base_config.get("gameplay_rules", {}).get("prize_system") == "v1.1":
            markets = set(mentioned_regions(input_text))
            markets.discard(base_config.get("region"))
            if len(markets)>1:
                return self._pack_non_effective(task_id=task_id,input_text=input_text,status="clarification_required",
                    issues=[dict(path="region",type="ambiguous",message="多个目标站点")],
                    questions=["每个活动只对应一个站点，请选择一个目标市场。"],call_logs=call_logs,base_task=base_task)
            if len(markets) == 1:
                pack_region = markets.pop()
                target_pack = self._market_pack(pack_region)
                site = pack_site(pack_region)
                if not site or (not target_pack and pack_region!='US'):
                    question=(f"请补充 {pack_region} 站的 {site['currency']} 主件到手价、金银券面额和各自最低消费，并填写当地五档库存。"
                              if site else "请先指定官方 sites.csv 中列出的目标站点。")
                    return self._pack_non_effective(task_id=task_id,input_text=input_text,status="clarification_required",
                        issues=[dict(path="tiers" if site else "region",type="ambiguous",message=question)],
                        questions=[question],call_logs=call_logs,base_task=base_task)
                if site and target_pack:
                    market_data = {"region": pack_region, "currency": site["currency"],
                                   "timezone": site["default_timezone"], "tiers": target_pack["tiers"]}
                    user_msg += ("\n【已发布的目标站五档模板】\n" + self._compact_json_for_prompt(market_data)
                                 + "\n请求采用该模板复制时，返回 reused 和目标站点。程序逐档应用模板，"
                                   "无需在 tier_patches 重写这些数值。请按要求翻译文案。")
        patch, call_logs = self.llm.chat_json(
            system_prompt=MODIFY_SYSTEM_PROMPT + SITE_TABLE,
            user_prompt=user_msg,
            call_logs=call_logs,
            temperature=0.0,
        )

        mode = patch.get("mode", "modified")
        if mode == "blocked":
            issues = self._sanitize_issues(patch.get("issues") or [], default_type="invalid")
            if not issues:
                issues = [{"path": "tiers", "type": "invalid", "message": "修改后的参数违反活动合法性约束，已拦截"}]
            return self._pack_non_effective(
                task_id=task_id,
                input_text=input_text,
                status="blocked",
                issues=issues,
                questions=[],
                call_logs=call_logs,
                base_task=base_task,
            )

        if mode == "clarification_required":
            issues = self._sanitize_issues(patch.get("issues") or [], default_type="ambiguous")
            if not issues:
                issues = [{"path": "tiers", "type": "ambiguous", "message": "修改指令存在多种解释，需运营澄清后再执行"}]
            questions = [q for q in (patch.get("questions") or []) if isinstance(q, str) and q.strip()] or [
                "请明确本次修改的具体目标字段与数值。"
            ]
            return self._pack_non_effective(
                task_id=task_id,
                input_text=input_text,
                status="clarification_required",
                issues=issues,
                questions=questions,
                call_logs=call_logs,
                base_task=base_task,
            )

        new_cfg = copy.deepcopy(base_config)
        new_cfg["source_prompt"] = input_text
        newly_explicit: Set[str] = set()

        # 判断是否跨站点复用
        target_reg_raw = patch.get("target_region")
        target_region = normalize_region(target_reg_raw) if target_reg_raw else None
        if pack_region and mode=='reused' and target_region!=pack_region:
            return self._pack_non_effective(task_id=task_id,input_text=input_text,status="clarification_required",
                issues=[dict(path="region",type="ambiguous",message="复制目标站点不一致")],
                questions=[f"请确认复制到 {pack_region} 站。"],call_logs=call_logs,base_task=base_task)
        is_reuse = (mode == "reused") or (target_region is not None and target_region != base_config.get("region"))
        status_val = "reused" if is_reuse else "modified"
        reuse_event = _requested_reuse_event(input_text) if is_reuse else None

        # 1. 跨站点属性切换（region、currency、activity_id、locales、timezone）与原地语言变更
        base_locales = list(base_config.get("locales") or [])
        explicit_lang_check = _detect_explicit_from_text(input_text, {})
        locs_patch = patch.get("locales_patch")

        def _sync_locale_containers(cfg_obj: Dict[str, Any], new_currency_override: Optional[str] = None) -> None:
            for t in cfg_obj.get("tiers", []):
                rw = t.get("reward") or {}
                old_i18n = t.get("i18n") or {}
                new_i18n: Dict[str, Dict[str, str]] = {}
                currency_changed = (
                    new_currency_override is not None
                    and rw.get("type") in ("coupon", "product")
                    and rw.get("currency") != new_currency_override
                )
                if new_currency_override is not None and rw.get("type") in ("coupon", "product"):
                    rw["currency"] = new_currency_override
                for loc in cfg_obj["locales"]:
                    if not currency_changed and loc in old_i18n:
                        new_i18n[loc] = old_i18n[loc]
                    else:
                        new_i18n[loc] = {
                            "name": _format_i18n_prize_name(rw.get("type", ""), rw.get("value", 1), rw.get("currency"), loc)
                        }
                t["i18n"] = new_i18n

            old_copy = cfg_obj.get("copy") or {}
            new_copy: Dict[str, Dict[str, str]] = {}
            new_no_prize: Dict[str, Dict[str, str]] = {}
            old_np = (cfg_obj.get("no_prize") or {}).get("i18n") or {}
            for loc in cfg_obj["locales"]:
                bucket = _locale_bucket(loc)
                fb = DEFAULT_LOCALE_COPY.get(bucket, DEFAULT_LOCALE_COPY["en"])
                if loc in old_copy:
                    new_copy[loc] = old_copy[loc]
                    new_no_prize[loc] = old_np.get(loc, {"text": fb["no_prize"]})
                else:
                    new_copy[loc] = {
                        "title": fb["title"],
                        "subtitle": fb["subtitle"],
                        "cta": fb["cta"],
                        "rules": fb["rules"],
                    }
                    new_no_prize[loc] = {"text": fb["no_prize"]}
            cfg_obj["copy"] = new_copy
            cfg_obj["no_prize"] = {"i18n": new_no_prize}
            if isinstance(cfg_obj.get("theme"), dict):
                cfg_obj["theme"]["rtl"] = _is_rtl_locale(cfg_obj["default_locale"])

        if is_reuse and target_region:
            new_cfg["region"] = target_region
            site = get_site_info(target_region)
            if base_config.get("gameplay_rules",{}).get("prize_system")=="v1.1":
                official=pack_site(target_region)
                if not official:
                    return self._pack_non_effective(task_id=task_id,input_text=input_text,status="clarification_required",
                        issues=[dict(path="region",type="ambiguous",message="官方站点表无此站点")],
                        questions=["请选用 sites.csv 中列出的目标站点。"],call_logs=call_logs,base_task=base_task)
                new_currency=official["currency"]
                new_cfg["gameplay_rules"].pop("product_pool",None)
            else:
                new_currency = site["currency"] if site else "USD"
            site_locales = site["locales"] if site else ["en"]
            main_locale = site["main_locale"] if site else "en"

            new_act_id = patch.get("new_activity_id")
            if isinstance(new_act_id, str) and new_act_id.strip() and new_act_id != base_config.get("activity_id"):
                new_cfg["activity_id"] = new_act_id.strip()
            else:
                gp = new_cfg.get("gameplay", "wheel")
                prefix = f"{task_id.lower()}_" if task_id else ""
                new_cfg["activity_id"] = f"{prefix}{target_region.lower()}_{gp}_2026"

            # 语言：若指令指定了语言则用指令语言；否则若原语言不兼容新站点主语言，切换到新站点语言
            if explicit_lang_check.get("locales") and isinstance(locs_patch, list) and locs_patch:
                new_locs = []
                for l_item in locs_patch:
                    nl = _normalize_locale_tag(str(l_item), site_locales)
                    if nl not in new_locs:
                        new_locs.append(nl)
                if set(new_locs) == set(base_locales):
                    new_locs = list(base_locales)
                new_cfg["locales"] = new_locs
                new_cfg["default_locale"] = main_locale if main_locale in new_locs else new_locs[0]
            elif base_config.get("gameplay_rules",{}).get("prize_system")=="v1.1":
                new_cfg["locales"]=list(site_locales)
                new_cfg["default_locale"]=main_locale
            elif not explicit_lang_check.get("locales"):
                # 检查原语言主标签是否与新站点一致
                base_primaries = {x.split("-")[0].lower() for x in new_cfg.get("locales", [])}
                site_primaries = {x.split("-")[0].lower() for x in site_locales}
                if not (base_primaries & site_primaries):
                    new_cfg["locales"] = [main_locale]
                    new_cfg["default_locale"] = main_locale

            _sync_locale_containers(new_cfg, new_currency_override=new_currency)
        elif explicit_lang_check.get("locales") and isinstance(locs_patch, list) and locs_patch:
            # 非跨站复用但指令明确要求增删/切换语言
            site = get_site_info(str(new_cfg.get("region") or "US"))
            site_locales = site["locales"] if site else ["en"]
            main_locale = site["main_locale"] if site else "en"
            new_locs = []
            for l_item in locs_patch:
                nl = _normalize_locale_tag(str(l_item), site_locales)
                if nl not in new_locs:
                    new_locs.append(nl)
            if new_locs:
                new_cfg["locales"] = new_locs
                if new_cfg.get("default_locale") not in new_locs:
                    new_cfg["default_locale"] = main_locale if main_locale in new_locs else new_locs[0]
                newly_explicit.add("locales")
                _sync_locale_containers(new_cfg, new_currency_override=None)

        added_locales = [loc for loc in new_cfg.get("locales", []) if loc not in base_locales]

        # 2. 时间窗口与时区 Patch
        t_patch = patch.get("time_patch") if isinstance(patch.get("time_patch"), dict) else {}
        s_date_p = t_patch.get("start_date")
        e_date_p = t_patch.get("end_date")
        tz_hint_p = t_patch.get("timezone_hint")

        keep_time_unchanged = bool(re.search(
            r"(?:时间(?:窗口)?|起止时刻|档期)(?:和次数|与次数)?(?:严格|仍然|保持|原样|全部|照旧|不动|保留|不变)*"
            r"(?:不变|不动|保留|照旧)|(?:沿用|保留)(?:原有|原|全部)?(?:时间|起止时刻|档期)",
            input_text)) and not re.search(r"\d+\s*月\s*\d+", input_text)
        cur_tw = new_cfg["time_window"]
        cur_start_local = cur_tw["start"][:19]
        cur_end_local = cur_tw["end"][:19]

        if not keep_time_unchanged:
            if tz_hint_p or s_date_p or e_date_p or (is_reuse and target_region):
                if tz_hint_p:
                    new_tz, _ = resolve_timezone(new_cfg["region"], str(tz_hint_p))
                    newly_explicit.add("time_window.timezone")
                elif is_reuse and target_region:
                    new_tz, _ = resolve_timezone(new_cfg["region"], None)
                else:
                    new_tz = cur_tw["timezone"]

                if s_date_p:
                    cur_start_local = str(s_date_p)
                    newly_explicit.add("time_window")
                if e_date_p:
                    cur_end_local = str(e_date_p)
                    newly_explicit.add("time_window")

                new_cfg["time_window"] = {
                    "start": format_rfc3339_in_tz(cur_start_local, new_tz, is_end=False),
                    "end": format_rfc3339_in_tz(cur_end_local, new_tz, is_end=True),
                    "timezone": new_tz,
                }
        elif is_reuse and target_region:
            # 即使“时间保持不变”，若新站点默认时区与原时区相同，完全不动；
            # 若原时区在目标单时区国家不适用且明确指定了目标站，保持原值以严格遵守“时间保持不变”
            pass

        # 3. 次数限制 Patch
        l_patch = patch.get("limits_patch") if isinstance(patch.get("limits_patch"), dict) else {}
        if isinstance(l_patch.get("per_user_draws"), int) and not isinstance(l_patch.get("per_user_draws"), bool):
            new_cfg["limits"]["per_user_draws"] = l_patch["per_user_draws"]
            newly_explicit.add("limits.per_user_draws")
        if "per_user_wins" in l_patch and l_patch["per_user_wins"] is not None:
            if l_patch["per_user_wins"] == "unlimited":
                new_cfg["limits"]["per_user_wins"] = None
            elif isinstance(l_patch["per_user_wins"], int) and not isinstance(l_patch["per_user_wins"], bool):
                new_cfg["limits"]["per_user_wins"] = l_patch["per_user_wins"]
            newly_explicit.add("limits.per_user_wins")
        if l_patch.get("reset_period") in ("none", "daily"):
            new_cfg["limits"]["reset_period"] = l_patch["reset_period"]
            newly_explicit.add("limits.reset_period")

        # 4. gameplay_rules Patch
        gr_patch = patch.get("gameplay_rules_patch") if isinstance(patch.get("gameplay_rules_patch"), dict) else {}
        if gr_patch:
            new_cfg.setdefault("gameplay_rules", {})
            for rk, rv in gr_patch.items():
                if rv is not None:
                    new_cfg["gameplay_rules"][rk] = rv

        # 5. 奖品档位 Patch（支持追加 stock_delta 或直接设值 stock_set）
        t_patches = patch.get("tier_patches") if isinstance(patch.get("tier_patches"), list) else []
        for tp in t_patches:
            if not isinstance(tp, dict):
                continue
            t_idx = tp.get("index")
            if not isinstance(t_idx, int) or not (0 <= t_idx < len(new_cfg["tiers"])):
                continue
            target_tier = new_cfg["tiers"][t_idx]
            if isinstance(tp.get("stock_delta"), int) and not isinstance(tp.get("stock_delta"), bool):
                target_tier["stock_total"] = target_tier["stock_total"] + tp["stock_delta"]
            elif isinstance(tp.get("stock_set"), int) and not isinstance(tp.get("stock_set"), bool):
                target_tier["stock_total"] = tp["stock_set"]

            if isinstance(tp.get("probability_set"), (int, float)) and not isinstance(tp.get("probability_set"), bool):
                target_tier["probability"] = round(float(tp["probability_set"]), 4)
            if isinstance(tp.get("reward_value_set"), (int, float)) and not isinstance(tp.get("reward_value_set"), bool):
                target_tier["reward"]["value"] = tp["reward_value_set"]
            if tp.get("reward_type_set") in REWARD_TYPES:
                target_tier["reward"]["type"] = tp["reward_type_set"]

        # 6. 文案与主题 Patch（指令要求改文案/翻译时全语种应用；跨站复用新增语种时仅对新增语种应用译文）
        c_patch = patch.get("copy_patch") if isinstance(patch.get("copy_patch"), dict) else {}
        explicit_copy_edit = bool(re.search(r"文案|语气|口吻|标题|按钮|语言|翻译", input_text))
        if reuse_event:
            reuse_copy = new_cfg.setdefault("copy", {})
            for loc in new_cfg["locales"]:
                bucket = _locale_bucket(loc)
                fallback = DEFAULT_LOCALE_COPY.get(bucket, DEFAULT_LOCALE_COPY["en"])
                reuse_copy.setdefault(loc, {}).update(
                    title=_reuse_event_title(reuse_event, new_cfg["region"], bucket, new_cfg["gameplay"]),
                    subtitle=fallback["subtitle"],
                )
        if c_patch and (explicit_copy_edit or added_locales):
            allowed_copy_locs = set(new_cfg["locales"]) if explicit_copy_edit else set(added_locales)
            new_cfg.setdefault("copy", {})
            new_cfg.setdefault("no_prize", {"i18n": {}})
            new_cfg["no_prize"].setdefault("i18n", {})
            for loc_k, loc_dict in c_patch.items():
                if loc_k in allowed_copy_locs and isinstance(loc_dict, dict):
                    new_cfg["copy"].setdefault(loc_k, {})
                    for ck, cv in loc_dict.items():
                        if isinstance(cv, str) and cv.strip() and ck in ("title", "subtitle", "cta", "rules"):
                            if reuse_event and ck in ("title", "subtitle") and not explicit_copy_edit:
                                continue
                            new_cfg["copy"][loc_k][ck] = cv.strip()
                    np_txt = loc_dict.get("no_prize_text")
                    if isinstance(np_txt, str) and np_txt.strip():
                        new_cfg["no_prize"]["i18n"][loc_k] = {"text": np_txt.strip()}

        if is_reuse and (reuse_event or new_cfg["region"] != base_config.get("region")):
            for locale, copy_fields in new_cfg.get("copy", {}).items():
                copy_fields["rules"] = DEFAULT_LOCALE_COPY.get(_locale_bucket(locale), DEFAULT_LOCALE_COPY["en"])["rules"]

        th_patch = patch.get("theme_patch") if isinstance(patch.get("theme_patch"), dict) else {}
        if th_patch and re.search(r"色调|配色|主题色|颜色|风格", input_text):
            new_cfg.setdefault("theme", {})
            for tk, tv in th_patch.items():
                if tv is not None and tk in ("style", "primary", "secondary", "background", "text"):
                    new_cfg["theme"][tk] = tv

        # 7. 活动进行中热更新安全护栏（对齐 backend/engine.py unsafe_hot_update / unsafe_inventory_update 约束）
        if in_progress and not is_reuse:
            hot_issues: List[Dict[str, str]] = []
            if new_cfg.get("region") != base_config.get("region"):
                hot_issues.append({
                    "path": "region",
                    "type": "invalid",
                    "message": "进行中的活动不允许直接变更站点 region，请改用跨站点复用创建新活动",
                })
            if new_cfg["time_window"].get("timezone") != base_config["time_window"].get("timezone"):
                hot_issues.append({
                    "path": "time_window.timezone",
                    "type": "invalid",
                    "message": "进行中的活动不允许变更时区 timezone，以免破坏当日已计参与周期",
                })
            if new_cfg["limits"].get("reset_period") != base_config["limits"].get("reset_period"):
                hot_issues.append({
                    "path": "limits.reset_period",
                    "type": "invalid",
                    "message": "进行中的活动不允许修改次数重置周期 reset_period",
                })
            new_tier_map = {t["prize_id"]: t for t in new_cfg.get("tiers", [])}
            for idx, bt in enumerate(base_config.get("tiers", [])):
                nt = new_tier_map.get(bt["prize_id"])
                if nt is None or nt.get("reward") != bt.get("reward"):
                    hot_issues.append({
                        "path": f"tiers[{idx}].reward",
                        "type": "invalid",
                        "message": f"进行中的活动不允许删除已有档位 {bt['prize_id']} 或篡改其奖品权益内容",
                    })
            if hot_issues:
                return self._pack_non_effective(
                    task_id=task_id,
                    input_text=input_text,
                    status="blocked",
                    issues=hot_issues,
                    questions=[],
                    call_logs=call_logs,
                    base_task=base_task,
                )

        if base_config.get("gameplay_rules", {}).get("prize_system") == "v1.1":
            from backend.prize_pool import validate_pool
            if new_cfg["region"] != base_config["region"]:
                # Repeating the same copy must start a new inventory ledger.
                new_cfg["activity_id"] = f"{new_cfg['region'].lower()}_style_slot_{uuid4().hex}"
                template = target_pack if new_cfg['region'] == pack_region else self._market_pack(new_cfg['region'])
                known = pack_site(new_cfg['region']) and apply_pack_template(new_cfg, template)[1]
                if not known:
                    return self._pack_non_effective(task_id=task_id, input_text=input_text, status="clarification_required",
                        issues=[dict(path="tiers", type="ambiguous", message="需要目标站点的独立价格模板")],
                        questions=["请补充目标市场的主件到手价、金银券面额、各自最低消费和五档库存。"], call_logs=call_logs, base_task=base_task)
            try:
                validate_pool(new_cfg)
            except (ValueError, KeyError, TypeError) as error:
                return self._pack_non_effective(task_id=task_id, input_text=input_text, status="blocked",
                    issues=[dict(path="tiers", type="invalid", message=str(error))], questions=[], call_logs=call_logs, base_task=base_task)

        # 8. 同步更新 assumptions 与校验
        new_cfg["assumptions"] = sync_assumptions_after_modify(
            base_assumptions=base_config.get("assumptions") or [],
            new_cfg=new_cfg,
            newly_explicit_paths=newly_explicit,
        )

        validation = validate_config(new_cfg)
        if not validation["passed"]:
            return self._pack_non_effective(
                task_id=task_id,
                input_text=input_text,
                status="blocked",
                issues=validation["issues"],
                questions=[],
                call_logs=call_logs,
                validation=validation,
                base_task=base_task,
            )

        changes = compute_config_changes(base_config, new_cfg)
        eval_payload: Dict[str, Any] = {
            "task_id": task_id or "DRAFT_MOD",
            "input_text": input_text,
            "status": status_val,
            "base_task": base_task or "",
            "config": new_cfg,
            "changes": changes,
            "manual_edits": [],
            "log_ref": f"ai_log/{task_id}.json" if task_id else "",
        }
        return {
            "eval_output": eval_payload,
            "validation": validation,
            "summary": generate_rule_summary(new_cfg),
            "minimal_config": export_minimal_config(new_cfg),
            "market_profile": get_market_profile(new_cfg["region"]),
            "recommended_events": get_market_events(new_cfg["region"]),
            "calls": call_logs,
        }

    @staticmethod
    def _sanitize_issues(raw_issues: List[Any], default_type: str) -> List[Dict[str, str]]:
        path_alias = {
            "regions_mentioned": "region",
            "start_date": "time_window.start",
            "end_date": "time_window.end",
        }
        cleaned: List[Dict[str, str]] = []
        seen_paths: Set[str] = set()
        for it in raw_issues:
            if not isinstance(it, dict):
                continue
            p = str(it.get("path") or "config").strip()
            p = path_alias.get(p, p)
            if not re.match(r"^[^.\[\]\s]+(\[(\d+|\*)\])*(\.[^.\[\]\s]+(\[(\d+|\*)\])*)*$", p):
                p = "config"
            if p in seen_paths:
                continue
            seen_paths.add(p)
            t = it.get("type") if it.get("type") in ("invalid", "ambiguous") else default_type
            m = str(it.get("message") or "活动参数不满足规则或存在歧义").strip()
            cleaned.append({"path": p, "type": t, "message": m})
        return cleaned

    @staticmethod
    def _compact_json_for_prompt(cfg: Dict[str, Any]) -> str:
        import json
        return json.dumps(cfg, ensure_ascii=False, indent=2)

    @staticmethod
    def _pack_non_effective(
        task_id: Optional[str],
        input_text: str,
        status: str,
        issues: List[Dict[str, str]],
        questions: List[str],
        call_logs: List[Dict[str, Any]],
        validation: Optional[Dict[str, Any]] = None,
        base_task: Optional[str] = None,
    ) -> Dict[str, Any]:
        val_record = validation or {
            "passed": False,
            "errors": [it["message"] for it in issues],
        }
        payload: Dict[str, Any] = {
            "task_id": task_id or "DRAFT",
            "input_text": input_text,
            "status": status,
            "config": None,
            "issues": issues,
            "questions": questions,
            "manual_edits": [],
            "log_ref": f"ai_log/{task_id}.json" if task_id else "",
        }
        if base_task:
            payload["base_task"] = base_task
            payload["changes"] = []
        return {
            "eval_output": payload,
            "validation": val_record,
            "summary": "",
            "minimal_config": None,
            "calls": call_logs,
        }
