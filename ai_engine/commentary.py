# -*- coding: utf-8 -*-
"""
Style Slot outfit commentary and 6-slot badge evaluator.
Enforces a 3.0s timeout fallback to preset commentary and CX-E12 anti-promise guardrails.
"""
from typing import Any, Dict, List, Optional, Sequence, Union

from .llm_client import DeepSeekClient, LLMConfigurationError, LLMProviderError
from .prompts import COMMENTARY_SYSTEM_PROMPT
from .reference_data import find_catalog_item
from .validator import contains_prize_promise


def _resolve_item(item_or_id: Union[str, Dict[str, Any]], fallback_name: str) -> Dict[str, Any]:
    if isinstance(item_or_id, dict) and item_or_id.get("name_zh"):
        return item_or_id
    if isinstance(item_or_id, str):
        found = find_catalog_item(item_or_id)
        if found:
            return found
    return {
        "item_id": str(item_or_id) if isinstance(item_or_id, str) else "C001",
        "name_zh": fallback_name,
        "name_en": "Fashion Item",
        "color": "百搭色",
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
    if any(w in (event_theme or "") for w in ("黑五", "年末大促", "新年倒计时")):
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


def preset_commentary(items: Sequence[Dict[str, Any]], event_theme: str = "") -> Dict[str, Any]:
    names = "、".join(x.get("name_zh", "时尚单品") for x in items)
    rarity = _compute_rarity(items)
    prefix = event_theme if event_theme else "今日"
    return {
        "outfit_title": f"{prefix}混搭主理人",
        "style_tag": "街头混搭",
        "rarity_label": rarity,
        "commentary": f"{names}，三件单品碰出今天的出街灵感。",
        "share_caption": "我的今日混搭已出炉，来试试你的穿搭灵感！",
        "source": "preset",
        "label": "预设趣味评语",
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
    ) -> Dict[str, Any]:
        if len(outfit_items) < 3:
            return preset_commentary(outfit_items, event_theme)
        return self.generate_commentary(
            outfit_items[0], outfit_items[1], outfit_items[2], event_theme=event_theme, timeout_s=timeout_s
        )

    def generate_commentary(
        self,
        top_item: Union[str, Dict[str, Any]],
        bottom_item: Union[str, Dict[str, Any]],
        shoes_item: Union[str, Dict[str, Any]],
        event_theme: str = "黑五狂欢",
        timeout_s: float = 3.0,
    ) -> Dict[str, Any]:
        top = _resolve_item(top_item, "潮酷上装")
        bottom = _resolve_item(bottom_item, "百搭下装")
        shoes = _resolve_item(shoes_item, "休闲鞋履")
        items = [top, bottom, shoes]

        if not self.llm.is_configured:
            return preset_commentary(items, event_theme)

        user_prompt = (
            f"商业大促主题：{event_theme}\n"
            f"上衣：{top['name_zh']}（颜色：{top.get('color', '')}，标签：{','.join(top.get('tags', []))}）\n"
            f"下装：{bottom['name_zh']}（颜色：{bottom.get('color', '')}，标签：{','.join(bottom.get('tags', []))}）\n"
            f"鞋履：{shoes['name_zh']}（颜色：{shoes.get('color', '')}，标签：{','.join(shoes.get('tags', []))}）"
        )
        try:
            res, _ = self.llm.chat_json(
                system_prompt=COMMENTARY_SYSTEM_PROMPT,
                user_prompt=user_prompt,
                temperature=0.6,
                max_tokens=240,
                timeout_s=timeout_s,
            )
            title = str(res.get("outfit_title") or "").strip()[:16]
            style_tag = str(res.get("style_tag") or "街头混搭").strip()
            rarity = str(res.get("rarity_label") or _compute_rarity(items)).strip().upper()
            if rarity not in ("SSR", "SR", "R"):
                rarity = _compute_rarity(items)
            commentary = str(res.get("commentary") or "").strip()[:120]
            share_caption = str(res.get("share_caption") or "").strip()[:80]

            if not title or not commentary:
                return preset_commentary(items, event_theme)

            violated, _ = contains_prize_promise(f"{title} {commentary} {share_caption}")
            if violated:
                return preset_commentary(items, event_theme)

            return {
                "outfit_title": title,
                "style_tag": style_tag,
                "rarity_label": rarity,
                "commentary": commentary,
                "share_caption": share_caption or f"晒出我的 {title} OOTD 战报！",
                "source": "ai",
                "label": "AI 实时趣味评语",
                "rarity_affects_rewards": False,
            }
        except (LLMConfigurationError, LLMProviderError, Exception):
            return preset_commentary(items, event_theme)
