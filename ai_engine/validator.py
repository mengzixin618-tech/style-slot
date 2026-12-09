# -*- coding: utf-8 -*-
"""
确定性活动配置校验器与最小配置导出器。
覆盖 config_schema.md 3.1 / 3.2 节全部规则及赛题第 9 节内容中立与安全红线。
"""
import math
import re
from datetime import datetime
from typing import Any, Dict, List, Optional, Tuple
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

from .reference_data import REWARD_TYPES, format_offset, get_site_info

RULE_MIN_VALUES: Dict[str, int] = {
    "group_size": 2,
    "leader_bonus_draws": 0,
    "share_bonus_draws": 0,
    "checkin_days_required": 1,
    "invite_required": 1,
}

CURRENCY_RE = re.compile(r"^[A-Z]{3}$")
WILD_PATH_RE = re.compile(r"^[^.\[\]\s]+(\[(\d+|\*)\])*(\.[^.\[\]\s]+(\[(\d+|\*)\])*)*$")

# 赛题第 9.3 条禁止的宗教/政治敏感节日词与真实品牌词扫描
FORBIDDEN_CONTENT_TERMS = (
    "圣诞", "Christmas", "Xmas", "复活节", "Easter", "斋月", "Ramadan", "开斋节", "感恩节",
    "Nike", "Adidas", "Gucci", "Chanel", "LV", "Louis Vuitton", "Zara", "Uniqlo", "优衣库", "耐克", "阿迪达斯",
)

def contains_content_term(term, text):
    # Match the standalone brand acronym in English and mixed Chinese copy.
    pattern = r"(?<![a-z])LV(?![a-z])" if term == "LV" else re.escape(term)
    return re.search(pattern, text, flags=re.IGNORECASE) is not None


# 赛题第 9.5 条 / CX-E12 禁止在消费者趣味文案中许诺未抽中奖品的话术
PROMISE_FORBIDDEN_PATTERNS = (
    r"必中",
    r"100%\s*中奖",
    r"百分百中奖",
    r"保准中奖",
    r"直接送你.*券",
    r"已为你发放.*券",
    r"恭喜获得免单",
    r"必得.*优惠券",
)


def is_int(v: Any) -> bool:
    return isinstance(v, int) and not isinstance(v, bool)


def is_num(v: Any) -> bool:
    return isinstance(v, (int, float)) and not isinstance(v, bool) and math.isfinite(v)


def nonempty_str(v: Any) -> bool:
    return isinstance(v, str) and v.strip() != ""


def parse_iso(s: Any) -> Optional[datetime]:
    if not isinstance(s, str):
        return None
    try:
        dt = datetime.fromisoformat(s[:-1] + "+00:00" if s.endswith("Z") else s)
    except ValueError:
        return None
    return dt if dt.utcoffset() is not None else None


def validate_config(cfg: Any) -> Dict[str, Any]:
    """
    执行完整程序校验。
    返回:
      {
        "passed": bool,
        "errors": [str, ...],          # 阻断生效的硬性错误（同时用于 ai_log.validation）
        "issues": [{"path", "type", "message"}, ...],
        "warnings": [str, ...]
      }
    """
    issues: List[Dict[str, str]] = []
    warnings: List[str] = []

    def add_err(path: str, msg: str) -> None:
        issues.append({"path": path, "type": "invalid", "message": msg})

    if not isinstance(cfg, dict):
        add_err("config", "活动配置必须是 JSON 对象")
        return {"passed": False, "errors": [x["message"] for x in issues], "issues": issues, "warnings": warnings}

    # 1. 基本字符串字段
    for key in ("activity_id", "gameplay", "region", "default_locale"):
        if not nonempty_str(cfg.get(key)):
            add_err(key, f"{key} 必须是非空字符串")

    region = cfg.get("region") if nonempty_str(cfg.get("region")) else None
    site_info = get_site_info(region) if region else None
    if region and site_info is None and not re.match(r"^[A-Z]{2}$", region):
        add_err("region", f"站点代码 {region} 不符合 sites.csv 或 ISO 3166-1 alpha-2 标准")

    # 2. 语言与本地化一致性
    locales = cfg.get("locales")
    if not isinstance(locales, list) or not locales or not all(nonempty_str(x) for x in locales):
        add_err("locales", "locales 必须是非空的字符串数组")
        locales = []
    else:
        if nonempty_str(cfg.get("default_locale")) and cfg["default_locale"] not in locales:
            add_err("default_locale", f"default_locale ({cfg['default_locale']}) 必须在 locales 列表中")

        used_locales = set()
        if isinstance(cfg.get("copy"), dict):
            used_locales |= set(cfg["copy"].keys())
        for t in cfg.get("tiers") if isinstance(cfg.get("tiers"), list) else []:
            if isinstance(t, dict) and isinstance(t.get("i18n"), dict):
                used_locales |= set(t["i18n"].keys())
        no_prize = cfg.get("no_prize")
        if isinstance(no_prize, dict) and isinstance(no_prize.get("i18n"), dict):
            used_locales |= set(no_prize["i18n"].keys())
        extra_locs = sorted(used_locales - set(locales))
        if extra_locs:
            add_err("locales", f"copy 或 i18n 中出现了 locales 之外的语言键：{', '.join(extra_locs)}")

    # 3. 时间窗口与时区偏移一致性
    tw = cfg.get("time_window")
    if not isinstance(tw, dict):
        add_err("time_window", "缺少 time_window 对象")
    else:
        start_dt = parse_iso(tw.get("start"))
        end_dt = parse_iso(tw.get("end"))
        if start_dt is None:
            add_err("time_window.start", "time_window.start 必须是带时区偏移的 ISO 8601 / RFC 3339 时间")
        if end_dt is None:
            add_err("time_window.end", "time_window.end 必须是带时区偏移的 ISO 8601 / RFC 3339 时间")
        if start_dt and end_dt and start_dt >= end_dt:
            add_err("time_window", "time_window.start 必须早于 time_window.end")

        tz_name = tw.get("timezone")
        if not nonempty_str(tz_name):
            add_err("time_window.timezone", "time_window.timezone 必须是非空的 IANA 时区名")
        else:
            try:
                zone = ZoneInfo(tz_name)
                for sub_k, dt_val in (("start", start_dt), ("end", end_dt)):
                    if dt_val is not None:
                        expected_off = dt_val.astimezone(zone).utcoffset()
                        if dt_val.utcoffset() != expected_off:
                            add_err(
                                f"time_window.{sub_k}",
                                f"time_window.{sub_k} 的偏移量 {format_offset(dt_val.utcoffset())} 与时区 {tz_name} 当期实际偏移 {format_offset(expected_off)} 不一致",
                            )
            except (ZoneInfoNotFoundError, ValueError, OSError):
                add_err("time_window.timezone", f"无效的 IANA 时区名：{tz_name}")

    # 4. 次数限制 limits
    lim = cfg.get("limits")
    if not isinstance(lim, dict):
        add_err("limits", "缺少 limits 对象")
    else:
        pud = lim.get("per_user_draws")
        puw = lim.get("per_user_wins")
        if not is_int(pud) or pud < 1:
            add_err("limits.per_user_draws", "limits.per_user_draws 必须是 >= 1 的整数")
        if "per_user_wins" not in lim:
            add_err("limits.per_user_wins", "limits.per_user_wins 必须显式写出（不限时写 null）")
        elif puw is not None and (not is_int(puw) or puw < 0):
            add_err("limits.per_user_wins", "limits.per_user_wins 必须是 >= 0 的整数或 null")
        elif is_int(pud) and is_int(puw) and puw > pud:
            add_err("limits.per_user_wins", f"单用户最多中奖次数 ({puw}) 不能大于基础参与次数 ({pud})")

        if lim.get("reset_period") not in ("none", "daily"):
            add_err("limits.reset_period", "limits.reset_period 只能是 none 或 daily")

    # 5. 奖品档位 tiers 与权益币种一致性
    tiers = cfg.get("tiers")
    if not isinstance(tiers, list) or not tiers:
        add_err("tiers", "tiers 必须是非空数组（不含未中奖档）")
    else:
        seen_ids = set()
        prob_sum = 0.0
        for idx, t in enumerate(tiers):
            t_path = f"tiers[{idx}]"
            if not isinstance(t, dict):
                add_err(t_path, f"{t_path} 必须是对象")
                continue
            pid = t.get("prize_id")
            if not nonempty_str(pid):
                add_err(f"{t_path}.prize_id", f"{t_path}.prize_id 必须是非空字符串")
            elif pid in seen_ids:
                add_err(f"{t_path}.prize_id", f"奖品档位 ID 重复：{pid}")
            else:
                seen_ids.add(pid)

            prob = t.get("probability")
            if not is_num(prob) or prob < 0 or prob > 1:
                add_err(f"{t_path}.probability", f"{t_path}.probability 必须是 [0, 1] 之间的数值")
            else:
                prob_sum += float(prob)

            stock = t.get("stock_total")
            if not is_int(stock) or stock < 0:
                add_err(f"{t_path}.stock_total", f"{t_path}.stock_total 必须是 >= 0 的整数")

            rw = t.get("reward")
            if not isinstance(rw, dict):
                add_err(f"{t_path}.reward", f"{t_path}.reward 必须是对象")
                continue
            rtype = rw.get("type")
            rval = rw.get("value")
            rcur = rw.get("currency")
            if rtype not in REWARD_TYPES:
                add_err(f"{t_path}.reward.type", f"{t_path}.reward.type 必须是 {' / '.join(REWARD_TYPES)} 之一")
            if not is_num(rval) or rval <= 0:
                add_err(f"{t_path}.reward.value", f"{t_path}.reward.value 必须是大于 0 的数值")
            elif rtype in ("free_shipping", "gift") and rval != 1:
                warnings.append(f"{t_path}.reward.value 在 {rtype} 类型下规范建议固定写 1（当前为 {rval}）")

            if rtype in ("coupon", "product"):
                if not (isinstance(rcur, str) and CURRENCY_RE.match(rcur)):
                    add_err(f"{t_path}.reward.currency", f"{rtype} 类奖品必须填写 3 位大写 ISO 4217 币种代码")
                elif site_info and rcur != site_info["currency"]:
                    add_err(
                        f"{t_path}.reward.currency",
                        f"站点 {site_info['region']} 的法定币种应为 {site_info['currency']}，当前为 {rcur}",
                    )
            else:
                if rcur is not None:
                    add_err(f"{t_path}.reward.currency", f"{rtype} 类奖品不应包含 currency 字段")

        if prob_sum > 1.0 + 1e-9:
            add_err("tiers[*].probability", f"各档中奖概率之和为 {prob_sum:.4f}，超过上限 1.0")
        elif prob_sum == 0:
            warnings.append("所有档位中奖概率之和为 0，用户将永远无法抽中奖品")

    # 6. gameplay_rules 标准键检查
    rules = cfg.get("gameplay_rules")
    if rules is not None:
        if not isinstance(rules, dict):
            add_err("gameplay_rules", "gameplay_rules 必须是对象")
        else:
            if 'onboarding' in rules and rules['onboarding'] != 'v1':
                add_err('gameplay_rules.onboarding', '不支持的新手引导版本')
            if 'show_campaign_title' in rules and type(rules['show_campaign_title']) is not bool:
                add_err('gameplay_rules.show_campaign_title', '必须是布尔值')
            for rk, min_v in RULE_MIN_VALUES.items():
                if rk in rules and (not is_int(rules[rk]) or rules[rk] < min_v):
                    add_err(f"gameplay_rules.{rk}", f"gameplay_rules.{rk} 必须是 >= {min_v} 的整数")

    # 7. assumptions 格式检查
    assump = cfg.get("assumptions")
    if not isinstance(assump, list):
        add_err("assumptions", "assumptions 必须是数组（无补全项时写 []）")
    else:
        for idx, item in enumerate(assump):
            ap = f"assumptions[{idx}]"
            if not isinstance(item, dict):
                add_err(ap, f"{ap} 必须是对象")
                continue
            for k in ("path", "value", "reason"):
                if not nonempty_str(item.get(k)):
                    add_err(f"{ap}.{k}", f"{ap}.{k} 必须是非空字符串")
            if nonempty_str(item.get("path")) and not WILD_PATH_RE.match(item["path"]):
                add_err(f"{ap}.path", f"{ap}.path 路径语法不合法：{item['path']}")

    # 8. 内容合规扫描（宗教节日词与真实品牌词）
    serialized_text = str(cfg.get("copy") or "") + " " + str(cfg.get("tiers") or "")
    for term in FORBIDDEN_CONTENT_TERMS:
        if contains_content_term(term, serialized_text):
            add_err("copy", f"检测到赛题第 9 节禁止的真实品牌或非商业敏感节日词汇：{term}")

    errors = [x["message"] for x in issues]
    return {
        "passed": len(errors) == 0,
        "errors": errors,
        "issues": issues,
        "warnings": warnings,
    }


def export_minimal_config(cfg: Dict[str, Any]) -> Dict[str, Any]:
    """导出供压测工具与 /api/reset 使用的最小配置格式（config_schema.md 第 2 节）。"""
    lim = cfg.get("limits") or {}
    return {
        "activity_id": cfg["activity_id"],
        "per_user_draws": cfg.get("per_user_draws", lim.get("per_user_draws")),
        "per_user_wins": cfg.get("per_user_wins", lim.get("per_user_wins")),
        "time_window": {
            "start": cfg["time_window"]["start"],
            "end": cfg["time_window"]["end"],
        },
        "tiers": [
            {
                "prize_id": t["prize_id"],
                "probability": t["probability"],
                "stock_total": t["stock_total"],
            }
            for t in cfg["tiers"]
        ],
    }


def contains_prize_promise(text: str) -> Tuple[bool, Optional[str]]:
    """检查 AI 生成的消费者侧文案是否违规许诺奖品（CX-E12）。"""
    for pat in PROMISE_FORBIDDEN_PATTERNS:
        m = re.search(pat, text)
        if m:
            return True, m.group(0)
    for term in FORBIDDEN_CONTENT_TERMS:
        if contains_content_term(term, text):
            return True, term
    return False, None
