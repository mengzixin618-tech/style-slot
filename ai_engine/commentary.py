# -*- coding: utf-8 -*-
"""
SHEIN STYLE multi-locale outfit commentary and 6-slot badge evaluator.
Enforces a 3.0s timeout fallback to localized preset commentary and CX-E12 anti-promise guardrails.
"""
import re
from typing import Any, Dict, List, Optional, Sequence, Union

from .llm_client import DeepSeekClient, LLMConfigurationError, LLMProviderError
from .prompts import COMMENTARY_SYSTEM_PROMPT
from .reference_data import find_catalog_item
from .validator import contains_prize_promise

PERSONAL_TRAITS = re.compile(
    r"肤色|膚色|身材|身形|体型|體型|性别|性別|年龄|年齡|民族|种族|種族|宗教|"
    r"\b(?:skin tone|body (?:shape|type)|gender|ethnicity|religion|race|age)\b",
    re.IGNORECASE,
)

LOCALE_LABELS: Dict[str, Dict[str, str]] = {
    "zh": {"ai": "AI 实时趣味评语", "preset": "预设趣味评语", "style": "街头混搭", "title": "今日混搭主理人", "join": "、", "body": "{names}，单品碰出今天的出街灵感。", "share": "我的今日混搭已出炉，来试试你的穿搭灵感！"},
    "zh-hant": {"ai": "AI 即時趣味評語", "preset": "預設趣味評語", "style": "街頭混搭", "title": "今日混搭主理人", "join": "、", "body": "{names}，單品碰出今天的出街靈感。", "share": "我的今日混搭已出爐，來試試你的穿搭靈感！"},
    "en": {"ai": "AI Live Style Note", "preset": "Preset Style Note", "style": "Street Mix", "title": "Daily Style Remix", "join": ", ", "body": "{names} come together for an unexpected street-ready silhouette.", "share": "Just spun my SHEIN STYLE look—try your own outfit remix!"},
    "fr": {"ai": "Note Style IA", "preset": "Note Style Prédéfinie", "style": "Mix Urbain", "title": "Silhouette du Jour", "join": ", ", "body": "{names} s'associent pour créer une allure urbaine pleine de contraste.", "share": "Mon look SHEIN STYLE est prêt—à vous de tenter votre mix !"},
    "de": {"ai": "KI-Styling-Notiz", "preset": "Voreingestellte Notiz", "style": "Street-Mix", "title": "Tages-Styling", "join": ", ", "body": "{names} bilden zusammen einen überraschenden Street-Style-Kontrast.", "share": "Mein Style-Slot-Look steht—probier deinen eigenen Mix!"},
    "it": {"ai": "Nota di Stile IA", "preset": "Nota Predefinita", "style": "Mix Urbano", "title": "Look del Giorno", "join": ", ", "body": "{names} si incontrano per creare una silhouette urbana ricca di carattere.", "share": "Il mio look SHEIN STYLE è pronto—prova anche tu!"},
    "nl": {"ai": "AI Stijlnotitie", "preset": "Standaard Stijlnotitie", "style": "Street Mix", "title": "Look van de Dag", "join": ", ", "body": "{names} vormen samen een verrassende en draagbare streetstyle.", "share": "Mijn SHEIN STYLE-look is klaar—probeer jouw eigen mix!"},
    "pl": {"ai": "Notatka Stylu AI", "preset": "Domyślna Notatka", "style": "Miejski Mix", "title": "Stylizacja Dnia", "join": ", ", "body": "{names} tworzą razem wyrazisty miejski zestaw pełen kontrastu.", "share": "Moja stylizacja SHEIN STYLE gotowa—sprawdź swój mix!"},
    "sv": {"ai": "AI-stilkommentar", "preset": "Förvald stilkommentar", "style": "Street Mix", "title": "Dagens Look", "join": ", ", "body": "{names} möts i en oväntad och stilsäker stadssiluett.", "share": "Min SHEIN STYLE-look är klar—testa din egen kombination!"},
    "ja": {"ai": "AI リアルタイム講評", "preset": "プリセット講評", "style": "ストリートミックス", "title": "本日のミックスコーデ", "join": "・", "body": "{names}が意外なバランスで街映えコーデに仕上がりました。", "share": "今日のSHEIN STYLEコーデが完成！あなたも試してみて。"},
    "ko": {"ai": "AI 실시간 스타일 노트", "preset": "기본 스타일 노트", "style": "스트릿 믹스", "title": "오늘의 믹스 코디", "join": ", ", "body": "{names} 아이템이 감각적인 대비로 데일리 룩을 완성합니다.", "share": "오늘의 SHEIN STYLE 코디 완성! 나만의 조합도 뽑아보세요."},
    "th": {"ai": "คำแนะนำสไตล์ AI", "preset": "คำแนะนำสไตล์พื้นฐาน", "style": "สตรีทมิกซ์", "title": "ลุคประจำวัน", "join": ", ", "body": "{names} มิกซ์เข้ากันอย่างลงตัวในสไตล์สตรีทพร้อมออกนอกบ้าน", "share": "ลุค SHEIN STYLE ของฉันพร้อมแล้ว ลองสุ่มสไตล์ของคุณเลย!"},
    "id": {"ai": "Catatan Gaya AI", "preset": "Catatan Gaya Bawaan", "style": "Mix Jalanan", "title": "Gaya Hari Ini", "join": ", ", "body": "{names} berpadu menciptakan siluet kasual yang kontras dan segar.", "share": "Look SHEIN STYLE milikku sudah jadi—coba kombinasi gayamu!"},
    "ms": {"ai": "Nota Gaya AI", "preset": "Nota Gaya Pratetap", "style": "Gaya Jalanan", "title": "Gaya Harian", "join": ", ", "body": "{names} digabungkan untuk mencipta siluet santai yang menyerlah.", "share": "Gaya SHEIN STYLE saya sudah siap—cuba padanan anda pula!"},
    "vi": {"ai": "Nhận Xét Phong Cách AI", "preset": "Nhận Xét Mặc Định", "style": "Phối Đồ Phố", "title": "Bộ Đồ Hôm Nay", "join": ", ", "body": "{names} kết hợp tạo nên tổng thể năng động và đầy điểm nhấn.", "share": "Bộ đồ SHEIN STYLE của mình đã xong—thử ngay cách phối của bạn!"},
    "es": {"ai": "Nota de Estilo IA", "preset": "Nota Preestablecida", "style": "Mezcla Urbana", "title": "Look del Día", "join": ", ", "body": "{names} se combinan en un contraste urbano listo para salir.", "share": "¡Mi look de SHEIN STYLE ya está listo—prueba tu combinación!"},
    "pt": {"ai": "Nota de Estilo IA", "preset": "Nota Padrão", "style": "Mix Urbano", "title": "Look do Dia", "join": ", ", "body": "{names} se unem em um contraste criativo pronto para as ruas.", "share": "Meu look no SHEIN STYLE saiu—tente sua combinação também!"},
    "ar": {"ai": "تعليق الأناقة بالذكاء الاصطناعي", "preset": "تعليق أزياء افتراضي", "style": "مزيج عصري", "title": "إطلالة اليوم المبتكرة", "join": " و", "body": "تجمع هذه الإطلالة بين {names} لتصنع تنسيقًا عصريًا لافتًا.", "share": "اكتملت إطلالتي في SHEIN STYLE—جرّب تنسيقك الآن!"},
    "he": {"ai": "הערת סטייל AI", "preset": "הערת סטייל מובנית", "style": "מיקס עירוני", "title": "הלוק של היום", "join": ", ", "body": "{names} מתחברים יחד ללוק עירוני מפתיע ומאוזן.", "share": "הלוק שלי ב-SHEIN STYLE מוכן—נסו להרכיב את שלכם!"},
}


def _primary_lang(locale: Optional[str]) -> str:
    if not locale or not isinstance(locale, str):
        return "zh"
    low = locale.strip().lower().replace("_", "-")
    if low in ("zh-tw", "zh-hk", "zh-mo", "zh-hant"):
        return "zh-hant"
    return low.split("-")[0] or "zh"


def _resolve_item(item_or_id: Union[str, Dict[str, Any]], fallback_name: str) -> Dict[str, Any]:
    if isinstance(item_or_id, dict) and (item_or_id.get("name_zh") or item_or_id.get("name_en")):
        return item_or_id
    if isinstance(item_or_id, str):
        found = find_catalog_item(item_or_id)
        if found:
            return found
    return {
        "item_id": str(item_or_id) if isinstance(item_or_id, str) else "C001",
        "name_zh": fallback_name,
        "name_en": "Fashion Piece",
        "color": "Classic",
        "price_usd": 19.99,
        "currency": "USD",
        "tags": ["百搭"],
    }


def evaluate_style_badges(
    top: Dict[str, Any],
    bottom: Dict[str, Any],
    shoes: Dict[str, Any],
    event_theme: str = "",
    previous_unlocked: Optional[List[int]] = None,
    total_plays_after_this: int = 1,
) -> List[int]:
    unlocked = set(previous_unlocked or [])
    unlocked.add(1)
    tags = "|".join(tag for item in (top, bottom, shoes) for tag in (item.get("tags") or []))
    for badge_id, words in [
        (2, ("通勤", "商务休闲")),
        (3, ("派对", "亮片", "质感")),
        (4, ("运动", "户外", "透气")),
    ]:
        if any(w in tags for w in words):
            unlocked.add(badge_id)
    if any(w in (event_theme or "") for w in ("黑五", "年末大促", "新年倒计时", "Black Friday", "Year-End", "Countdown", "Fin d'Année")):
        unlocked.add(5)
    if len(unlocked & {1, 2, 3, 4, 5}) == 5 or total_plays_after_this >= 5:
        unlocked.add(6)
    return sorted(unlocked)


def _compute_rarity(items: Sequence[Dict[str, Any]]) -> str:
    colors = {it.get("color") for it in items}
    if len(colors) == 1:
        return "SSR"
    if len(colors) == 2:
        return "SR"
    return "R"


def preset_commentary(
    items: Sequence[Dict[str, Any]],
    event_theme: str = "",
    locale: str = "zh",
) -> Dict[str, Any]:
    lang = _primary_lang(locale)
    pack = LOCALE_LABELS.get(lang, LOCALE_LABELS["en"])
    use_zh = lang in ("zh", "zh-hant")
    names = pack["join"].join(
        (x.get("name_zh") if use_zh else (x.get("name_en") or x.get("name_zh"))) or "Fashion Piece"
        for x in items
    )
    rarity = _compute_rarity(items)
    title = f"{event_theme}混搭主理人" if (use_zh and event_theme) else pack["title"]
    return {
        "outfit_title": title,
        "style_tag": pack["style"],
        "rarity_label": rarity,
        "commentary": pack["body"].format(names=names),
        "share_caption": pack["share"],
        "source": "preset",
        "label": pack["preset"],
        "locale": locale,
        "rarity_affects_rewards": False,
    }


class OutfitCommentaryService:
    def __init__(self, llm_client: Optional[DeepSeekClient] = None) -> None:
        self.llm = llm_client or DeepSeekClient()

    def generate_from_items(
        self,
        outfit_items: Sequence[Dict[str, Any]],
        event_theme: str = "黑五狂欢",
        timeout_s: float = 3.0,
        locale: str = "zh",
    ) -> Dict[str, Any]:
        if outfit_items and isinstance(outfit_items[0], dict) and outfit_items[0].get('photo_key'):
            return self._describe(outfit_items, event_theme, timeout_s, locale)
        if len(outfit_items) < 3:
            return preset_commentary(outfit_items, event_theme, locale=locale)
        return self.generate_commentary(
            outfit_items[0],
            outfit_items[1],
            outfit_items[2],
            event_theme=event_theme,
            timeout_s=timeout_s,
            locale=locale,
        )

    def generate_commentary(
        self,
        top_item: Union[str, Dict[str, Any]],
        bottom_item: Union[str, Dict[str, Any]],
        shoes_item: Union[str, Dict[str, Any]],
        event_theme: str = "黑五狂欢",
        timeout_s: float = 3.0,
        locale: str = "zh",
    ) -> Dict[str, Any]:
        top = _resolve_item(top_item, "潮酷上装")
        bottom = _resolve_item(bottom_item, "百搭下装")
        shoes = _resolve_item(shoes_item, "休闲鞋履")
        return self._describe([top, bottom, shoes], event_theme, timeout_s, locale)

    def _describe(self, items, event_theme, timeout_s, locale):
        lang = _primary_lang(locale)
        pack = LOCALE_LABELS.get(lang, LOCALE_LABELS["en"])

        if not self.llm.is_configured:
            return preset_commentary(items, event_theme, locale=locale)

        use_zh = lang in ("zh", "zh-hant")
        slot_labels = {'top': '上衣', 'bottom': '下装', 'shoes': '鞋履', 'socks': '袜子',
                       'dress': '连衣裙', 'acc': '配饰'}
        descriptions = []
        for index, item in enumerate(items):
            slot = item.get('slot_type') or ('top', 'bottom', 'shoes')[min(index, 2)]
            name = item.get('name_zh') if use_zh else (item.get('name_en') or item.get('name_zh'))
            descriptions.append(f"{slot_labels.get(slot, slot)}：{name}（颜色：{item.get('color', '')}，标签：{','.join(item.get('tags', []))}）")
        user_prompt = '\n'.join([f"目标输出语言 locale：{locale}", f"商业大促主题：{event_theme}", *descriptions])
        try:
            res, _ = self.llm.chat_json(
                system_prompt=COMMENTARY_SYSTEM_PROMPT,
                user_prompt=user_prompt,
                temperature=0.6,
                max_tokens=260,
                timeout_s=timeout_s,
            )
            title = str(res.get("outfit_title") or "").strip()[:48]
            style_tag = str(res.get("style_tag") or pack["style"]).strip()[:32]
            rarity = str(res.get("rarity_label") or _compute_rarity(items)).strip().upper()
            if rarity not in ("SSR", "SR", "R"):
                rarity = _compute_rarity(items)
            commentary = str(res.get("commentary") or "").strip()[:220]
            roast = str(res.get("roast") or "").strip()[:160]
            styling_tip = str(res.get("styling_tip") or "").strip()[:160]
            share_caption = str(res.get("share_caption") or "").strip()[:140]

            if not title or not commentary:
                return preset_commentary(items, event_theme, locale=locale)

            player_text = " ".join((title, style_tag, commentary, roast, styling_tip, share_caption))
            violated, _ = contains_prize_promise(player_text)
            if violated or PERSONAL_TRAITS.search(player_text):
                return preset_commentary(items, event_theme, locale=locale)

            return {
                "outfit_title": title,
                "style_tag": style_tag,
                "rarity_label": rarity,
                "commentary": commentary,
                "roast": roast,
                "styling_tip": styling_tip,
                "share_caption": share_caption or pack["share"],
                "source": "ai",
                "label": pack["ai"],
                "locale": locale,
                "rarity_affects_rewards": False,
            }
        except (LLMConfigurationError, LLMProviderError, Exception):
            return preset_commentary(items, event_theme, locale=locale)
