# -*- coding: utf-8 -*-
"""
人话规则摘要生成器（对应运营可用性评分项 OPS-08：规则摘要可读且与配置严格一致）。
"""
from typing import Any, Dict, List

from .reference_data import GAMEPLAY_NAMES_ZH, REWARD_NAMES_ZH, get_site_info


def generate_rule_summary(cfg: Dict[str, Any]) -> str:
    """
    根据校验通过的活动配置 JSON 直接生成一段数值 100% 同步一致的人话规则摘要，供运营后台预览与核对。
    """
    region = cfg.get("region", "")
    site = get_site_info(region)
    site_label = f"{site['name_zh']}（{region}）" if site else region

    gp = cfg.get("gameplay", "")
    gp_label = GAMEPLAY_NAMES_ZH.get(gp, gp)

    locs = cfg.get("locales") or []
    def_loc = cfg.get("default_locale", "")

    tw = cfg.get("time_window") or {}
    start_s = tw.get("start", "")
    end_s = tw.get("end", "")
    tz_s = tw.get("timezone", "")

    lim = cfg.get("limits") or {}
    pud = lim.get("per_user_draws", 1)
    puw = lim.get("per_user_wins")
    reset_p = lim.get("reset_period", "none")
    period_zh = "每天零点重置" if reset_p == "daily" else "整场活动累计"
    pack = cfg.get('gameplay_rules', {}).get('prize_system') == 'v1.1'
    scope = '每日' if pack else '整场'
    win_zh = "不限中奖次数" if puw is None else f"{scope}最多中奖 {puw} 次"

    rules = cfg.get("gameplay_rules") or {}
    extra_clauses: List[str] = []
    if "checkin_days_required" in rules:
        extra_clauses.append(f"连续签到满 {rules['checkin_days_required']} 天可获抽奖资格")
    if "group_size" in rules:
        extra_clauses.append(f"{rules['group_size']} 人成团开奖")
    if rules.get("leader_bonus_draws", 0) > 0:
        extra_clauses.append(f"团长额外增加 {rules['leader_bonus_draws']} 次参与机会")
    if not pack and "invite_required" in rules:
        extra_clauses.append(f"邀请满 {rules['invite_required']} 位好友助力解锁抽奖")
    if pack:
        extra_clauses.append("每日首次成功分享加1次，每3名好友首次开包加1次，每天最多2次助力，多余助力结转")
    elif rules.get("share_bonus_draws", 0) > 0:
        extra_clauses.append(f"分享活动结果可额外获得 {rules['share_bonus_draws']} 次机会")

    tiers = cfg.get("tiers") or []
    tier_descs: List[str] = []
    total_prob = 0.0
    for idx, t in enumerate(tiers):
        rw = t.get("reward") or {}
        rtype = rw.get("type", "")
        rval = rw.get("value", "")
        rcur = rw.get("currency", "")
        prob = float(t.get("probability", 0))
        total_prob += prob
        stock = t.get("stock_total", 0)

        if rtype == "coupon":
            r_text = f"{rval} {rcur} 优惠券"
            if rw.get("min_spend"):
                r_text += f"（满 {rw['min_spend']} {rcur} 可用）"
        elif rtype == "product":
            r_text = f"{rval} {rcur} 换购指定商品"
        elif rtype == "points":
            r_text = f"{rval} 积分"
        else:
            r_text = REWARD_NAMES_ZH.get(rtype, rtype)

        tier_descs.append(f"第 {idx + 1} 档【{r_text}】（中奖率 {prob * 100:.2f}%，总库存 {stock} 份）")

    no_win_pct = max(0.0, (1.0 - total_prob) * 100.0)
    extra_str = f"附加玩法条件：{'；'.join(extra_clauses)}。" if extra_clauses else ""

    return (
        f"本活动面向 {site_label}，采用「{gp_label}」玩法，支持语言 {', '.join(locs)}（默认 {def_loc}）。"
        f"活动开放时间为 {start_s} 至 {end_s}（时区 {tz_s}）。"
        f"参与规则：单用户基础可参与 {pud} 次（{period_zh}），{win_zh}。{extra_str}"
        f"奖池共设 {len(tiers)} 个档位：{'；'.join(tier_descs)}；综合中奖率 {total_prob * 100:.2f}%（未中奖概率 {no_win_pct:.2f}%），库存发完不顺延回落。"
    )
