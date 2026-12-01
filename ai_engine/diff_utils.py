# -*- coding: utf-8 -*-
"""
确定性配置树对比（Diff）与补全声明（assumptions）构建、清洗与联动更新模块。
确保：
1. M 类任务的 changes 数组 100% 与基准配置、当前配置逐字段精确匹配（不含通配符 [*]）。
2. G/M 类任务的 assumptions 只包含需求未明说的 ★ 必填字段，绝不误写已明说槽位导致 AI-03 抵扣失分。
"""
import copy
import re
from typing import Any, Dict, List, Set

from .reference_data import REWARD_NAMES_ZH

TOKEN_RE = re.compile(r"([^.\[\]]+)|\[(\d+)\]")

# 不参与业务差异对比（changes）的元信息字段
DIFF_IGNORED_TOP_KEYS: Set[str] = {
    "schema_version",
    "source_prompt",
    "assumptions",
    "ai",
}


def get_by_path(obj: Any, path: str):
    cur = obj
    for key, idx in TOKEN_RE.findall(path):
        if key:
            if not isinstance(cur, dict) or key not in cur:
                return False, None
            cur = cur[key]
        else:
            i = int(idx)
            if not isinstance(cur, list) or i >= len(cur):
                return False, None
            cur = cur[i]
    return True, cur


def compute_config_changes(base_cfg: Dict[str, Any], new_cfg: Dict[str, Any]) -> List[Dict[str, Any]]:
    """
    递归对比两份活动配置，输出精确到具体键名与数组下标的 changes 列表：
      [{"path": "tiers[0].stock_total", "before": 20, "after": 50}, ...]
    完全对齐 submission_check.py 的 check_changes 核验逻辑。
    """
    changes: List[Dict[str, Any]] = []

    def _walk(a: Any, b: Any, prefix: str) -> None:
        if a == b:
            return
        if isinstance(a, dict) and isinstance(b, dict):
            all_keys = list(dict.fromkeys(list(a.keys()) + list(b.keys())))
            for k in all_keys:
                if not prefix and k in DIFF_IGNORED_TOP_KEYS:
                    continue
                sub_path = f"{prefix}.{k}" if prefix else k
                in_a, in_b = k in a, k in b
                if in_a and in_b:
                    _walk(a[k], b[k], sub_path)
                elif in_a and not in_b:
                    changes.append({"path": sub_path, "before": copy.deepcopy(a[k]), "after": None})
                else:
                    changes.append({"path": sub_path, "before": None, "after": copy.deepcopy(b[k])})
            return

        if isinstance(a, list) and isinstance(b, list):
            # 若为纯标量数组（如 locales: ["ar", "en"] -> ["en"]），直接在数组路径记录整体变更，满足 PATH_RE
            if all(not isinstance(x, (dict, list)) for x in a + b):
                changes.append({"path": prefix, "before": copy.deepcopy(a), "after": copy.deepcopy(b)})
                return
            max_len = max(len(a), len(b))
            for i in range(max_len):
                sub_path = f"{prefix}[{i}]"
                if i < len(a) and i < len(b):
                    _walk(a[i], b[i], sub_path)
                elif i < len(a):
                    changes.append({"path": sub_path, "before": copy.deepcopy(a[i]), "after": None})
                else:
                    changes.append({"path": sub_path, "before": None, "after": copy.deepcopy(b[i])})
            return

        changes.append({"path": prefix, "before": copy.deepcopy(a), "after": copy.deepcopy(b)})

    _walk(base_cfg, new_cfg, "")
    return changes


def format_tier_rewards_summary(tiers: List[Dict[str, Any]]) -> str:
    parts: List[str] = []
    for t in tiers:
        rw = t.get("reward") or {}
        rtype = rw.get("type", "")
        rval = rw.get("value", "")
        rcur = rw.get("currency", "")
        if rtype == "coupon":
            parts.append(f"{rval} {rcur} 优惠券".strip())
        elif rtype == "product":
            parts.append(f"{rval} {rcur} 指定商品优惠购".strip())
        elif rtype == "points":
            parts.append(f"{rval} 积分")
        else:
            parts.append(REWARD_NAMES_ZH.get(rtype, rtype))
    return " / ".join(parts)


def format_prob_val(p: float) -> str:
    s = f"{p:.4f}".rstrip("0").rstrip(".")
    return s if s else "0"


def build_assumptions_for_generated(
    cfg: Dict[str, Any],
    explicit_flags: Dict[str, Any],
    custom_reasons: Dict[str, str],
) -> List[Dict[str, str]]:
    """
    根据 explicit_flags（标识哪些 ★ 槽位在用户原文中已明确给出）自动构建精准的 assumptions 列表。
    严格遵守 config_schema.md 1.3 节：
    - 只写 ★ 考查范围内需求未明说的必填字段；
    - 需求已明说的字段绝不写入，避免抵扣失分；
    - value 直接取自最终 cfg，确保 100% 一致。
    """
    assumptions: List[Dict[str, str]] = []
    tw = cfg["time_window"]
    lim = cfg["limits"]
    tiers = cfg["tiers"]
    locales = cfg["locales"]

    # 1. 语言与默认语言
    if not explicit_flags.get("locales", False):
        assumptions.append({
            "path": "default_locale",
            "value": str(cfg["default_locale"]),
            "reason": custom_reasons.get("default_locale", "需求未指定活动语言，按站点主语言默认补全"),
        })
    elif len(locales) > 1 and not explicit_flags.get("default_locale", False):
        assumptions.append({
            "path": "default_locale",
            "value": str(cfg["default_locale"]),
            "reason": custom_reasons.get("default_locale", "需求列出多种语言但未指定默认语言，按站点主语言补全"),
        })

    # 2. 时间窗口与时区
    has_dates = bool(explicit_flags.get("dates", False))
    has_tz = bool(explicit_flags.get("timezone", False))
    if not has_dates:
        start_d = tw["start"][:10]
        end_d = tw["end"][:10]
        assumptions.append({
            "path": "time_window",
            "value": f"{start_d} 至 {end_d}（{tw['timezone']}）",
            "reason": custom_reasons.get("time_window", "需求未给出具体起止日期，按商业节点常规档期与站点默认时区补全"),
        })
    elif not has_tz:
        assumptions.append({
            "path": "time_window.timezone",
            "value": str(tw["timezone"]),
            "reason": custom_reasons.get("time_window.timezone", "需求给出起止日期但未指定具体城市或时区，采用站点默认时区"),
        })

    # 3. 参与次数、中奖上限与重置周期
    if not explicit_flags.get("per_user_draws", False):
        assumptions.append({
            "path": "limits.per_user_draws",
            "value": str(lim["per_user_draws"]),
            "reason": custom_reasons.get("limits.per_user_draws", "需求未指明单用户参与次数上限，默认设为合理基础次数"),
        })

    if not explicit_flags.get("reset_period", False):
        assumptions.append({
            "path": "limits.reset_period",
            "value": str(lim["reset_period"]),
            "reason": custom_reasons.get("limits.reset_period", "需求未说明“每天重置”或“整场累计”，默认按整场累计（none）处理"),
        })

    if not explicit_flags.get("per_user_wins", False):
        w_val = "null（不限）" if lim["per_user_wins"] is None else str(lim["per_user_wins"])
        assumptions.append({
            "path": "limits.per_user_wins",
            "value": w_val,
            "reason": custom_reasons.get("limits.per_user_wins", "需求未说明单用户最多中奖次数，按常规防刷策略默认补全"),
        })

    # 4. 档位内容、概率与库存（分开写到 tiers[*].probability / tiers[*].stock_total / tiers[*].reward 粒度）
    if not explicit_flags.get("tiers_reward", False):
        assumptions.append({
            "path": "tiers[*].reward",
            "value": format_tier_rewards_summary(tiers),
            "reason": custom_reasons.get("tiers[*].reward", "需求未完整指定各档具体奖品内容，按站点币种与档位梯度补全"),
        })
    else:
        # 检查是否有部分补全的档位（例如需求只点名了头奖 tiers[0]，其余档位由系统补全）
        explicit_tier_count = explicit_flags.get("explicit_tier_count")
        if isinstance(explicit_tier_count, int) and 0 < explicit_tier_count < len(tiers):
            for idx in range(explicit_tier_count, len(tiers)):
                assumptions.append({
                    "path": f"tiers[{idx}]",
                    "value": format_tier_rewards_summary([tiers[idx]]),
                    "reason": f"需求仅明确前 {explicit_tier_count} 档奖品，第 {idx + 1} 档由系统补全",
                })
        elif explicit_flags.get("tier_order_assumed", False) and len(tiers) > 1:
            assumptions.append({
                "path": "tiers[*].reward",
                "value": format_tier_rewards_summary(tiers),
                "reason": "需求列出了奖品但未指明全部先后顺序，按同类型面值从高到低排列",
            })

    if not explicit_flags.get("tiers_probability", False):
        prob_str = " / ".join(format_prob_val(float(t["probability"])) for t in tiers)
        prob_sum = sum(float(t["probability"]) for t in tiers)
        assumptions.append({
            "path": "tiers[*].probability",
            "value": prob_str,
            "reason": custom_reasons.get(
                "tiers[*].probability",
                f"需求未指定各档中奖概率，按档位稀缺度与库存比例合理分配，合计 {format_prob_val(prob_sum)}",
            ),
        })

    if not explicit_flags.get("tiers_stock", False):
        stock_str = " / ".join(str(t["stock_total"]) for t in tiers)
        assumptions.append({
            "path": "tiers[*].stock_total",
            "value": stock_str,
            "reason": custom_reasons.get("tiers[*].stock_total", "需求未指定各档奖品库存，按活动规模与档位梯度补全"),
        })

    # 5. 玩法标准规则键补全检查
    gp = cfg.get("gameplay")
    rules = cfg.get("gameplay_rules") or {}
    gp_rule_defaults = {
        "checkin": "checkin_days_required",
        "group_buy": "group_size",
        "assist": "invite_required",
    }
    if gp in gp_rule_defaults:
        rk = gp_rule_defaults[gp]
        if rk in rules and explicit_flags.get(rk, True) is False:
            assumptions.append({
                "path": f"gameplay_rules.{rk}",
                "value": str(rules[rk]),
                "reason": f"需求未明确给出 {rk} 数值，按该玩法常规门槛默认补全",
            })

    return assumptions


def sync_assumptions_after_modify(
    base_assumptions: List[Dict[str, str]],
    new_cfg: Dict[str, Any],
    newly_explicit_paths: Set[str],
) -> List[Dict[str, str]]:
    """
    M 类修改/跨站复用后，同步更新沿用的 assumptions（config_schema.md 1.3 节最后一条）：
    - 若本次修改指令已明确指定了某个原本由系统补全的字段（如 M04 明确给出了新日期和都柏林时区），移除旧补全声明；
    - 若仍属补全字段但受本次修改联动影响（如库存追加、币种切换、时区切换），将 value 更新为当前配置的最新实际值。
    """
    synced: List[Dict[str, str]] = []
    tw = new_cfg["time_window"]
    lim = new_cfg["limits"]
    tiers = new_cfg["tiers"]

    for item in base_assumptions:
        p = item.get("path", "")
        if p in newly_explicit_paths:
            continue
        if p in ("time_window", "time_window.timezone") and (
            "time_window" in newly_explicit_paths or p in newly_explicit_paths
        ):
            continue

        new_item = copy.deepcopy(item)
        if p == "time_window":
            new_item["value"] = f"{tw['start'][:10]} 至 {tw['end'][:10]}（{tw['timezone']}）"
        elif p == "time_window.timezone":
            new_item["value"] = str(tw["timezone"])
        elif p == "default_locale":
            new_item["value"] = str(new_cfg["default_locale"])
        elif p == "limits.per_user_draws":
            new_item["value"] = str(lim["per_user_draws"])
        elif p == "limits.reset_period":
            new_item["value"] = str(lim["reset_period"])
        elif p == "limits.per_user_wins":
            new_item["value"] = "null（不限）" if lim["per_user_wins"] is None else str(lim["per_user_wins"])
        elif p == "tiers[*].probability":
            new_item["value"] = " / ".join(format_prob_val(float(t["probability"])) for t in tiers)
        elif p == "tiers[*].stock_total":
            new_item["value"] = " / ".join(str(t["stock_total"]) for t in tiers)
        elif p == "tiers[*].reward":
            new_item["value"] = format_tier_rewards_summary(tiers)
        else:
            found, val = get_by_path(new_cfg, p)
            if found and not isinstance(val, (dict, list)):
                new_item["value"] = "null" if val is None else str(val)

        synced.append(new_item)

    return synced
