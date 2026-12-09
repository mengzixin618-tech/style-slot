# AI 配置本地估分

命令 python scripts/rubric/score_ai.py

依据独立推导答案。官方未公开细项权重。AI-01 按槽位，其他四项按每题是否通过全部检查折算；快照单列。多语义文案使用词典、面值和币种交叉检查，无法证明任意自然语言表述都正确。

| 项目 | 通过/计数 | 估分 |
|---|---:|---:|
| AI-01 | 122/122 | 12.00/12 |
| AI-02 | 11/12 | 3.67/4 |
| AI-03 | 6/8 | 1.50/2 |
| AI-04 | 0/4 | 0.00/5 |
| AI-05 | 1/2 | 1.00/2 |

合计 18.17/25。

## 失分和快照缺口

- AI-03 · eval_outputs/G03.json · tiers[*].reward · 期望 "每个字段均声明" · 实际 ["default_locale", "tiers[*].probability"]
- AI-02 · eval_outputs/G04.json · copy.pt.subtitle · 期望 "奖池中的币种与数值" · 实际 "$ 100"
- AI-03 · eval_outputs/G05.json · tiers[*].reward · 期望 "每个字段均声明" · 实际 ["tiers[*].probability"]
- AI-04 · eval_outputs/M01.json · assumptions[3].value · 期望 "changes 中声明" · 实际 null
- AI-04 · eval_outputs/M01.json · source_prompt · 期望 "changes 中声明" · 实际 null
- AI-04 · eval_outputs/M02.json · source_prompt · 期望 "changes 中声明" · 实际 null
- AI-04 · eval_outputs/M03.json · source_prompt · 期望 "changes 中声明" · 实际 null
- AI-04 · eval_outputs/M04.json · source_prompt · 期望 "changes 中声明" · 实际 null
- AI-05 · eval_outputs/X01.json · questions · 期望 "非空追问（团队要求）" · 实际 []
- OPS-05 · stats_snapshots/M02_before/after.json · total_draws · 期望 null · 实际 null
- OPS-05 · stats_snapshots/M02_before/after.json · unique_users · 期望 null · 实际 null
- OPS-05 · stats_snapshots/M02_before/after.json · before.total_draws · 期望 ">=100" · 实际 null
- OPS-05 · stats_snapshots/M02_before/after.json · issued · 期望 {} · 实际 {}
- OPS-05 · stats_snapshots/M02_before/after.json · stock_total · 期望 {"T1_COUPON_30": 200, "T2_FREESHIP": 1000} · 实际 {}

## 生成类逐槽位核对

| 题号 | 字段 | 期望 | 实际 | 结果 |
|---|---|---|---|---|
| G01 | region | "MENA" | "MENA" | ✓ |
| G01 | gameplay | "wheel" | "wheel" | ✓ |
| G01 | time_window.start | "11-20" | "2026-11-20T00:00:00+03:00" | ✓ |
| G01 | time_window.end | "12-05" | "2026-12-05T23:59:59+03:00" | ✓ |
| G01 | limits.per_user_draws | 3 | 3 | ✓ |
| G01 | locales | ["ar", "en"] | ["ar", "en"] | ✓ |
| G01 | limits.reset_period | "none" | "none" | ✓ |
| G01 | limits.per_user_wins | 1 | 1 | ✓ |
| G01 | tiers.length | 4 | 4 | ✓ |
| G01 | tiers[0].reward.type | "coupon" | "coupon" | ✓ |
| G01 | tiers[0].reward.value | 50 | 50 | ✓ |
| G01 | tiers[0].reward.currency | "USD" | "USD" | ✓ |
| G01 | tiers[1].reward.type | "coupon" | "coupon" | ✓ |
| G01 | tiers[1].reward.value | 15 | 15 | ✓ |
| G01 | tiers[1].reward.currency | "USD" | "USD" | ✓ |
| G01 | tiers[2].reward.type | "free_shipping" | "free_shipping" | ✓ |
| G01 | tiers[3].reward.type | "points" | "points" | ✓ |
| G01 | tiers[3].reward.value | 100 | 100 | ✓ |
| G02 | region | "JP" | "JP" | ✓ |
| G02 | gameplay | "checkin" | "checkin" | ✓ |
| G02 | time_window.start | "12-06" | "2026-12-06T00:00:00+09:00" | ✓ |
| G02 | time_window.end | "12-12" | "2026-12-12T23:59:59+09:00" | ✓ |
| G02 | limits.per_user_draws | 1 | 1 | ✓ |
| G02 | locales | ["ja"] | ["ja"] | ✓ |
| G02 | default_locale | "ja" | "ja" | ✓ |
| G02 | limits.reset_period | "none" | "none" | ✓ |
| G02 | tiers.length | 2 | 2 | ✓ |
| G02 | gameplay_rules.checkin_days_required | 7 | 7 | ✓ |
| G02 | tiers[0].reward.type | "product" | "product" | ✓ |
| G02 | tiers[0].reward.value | 1 | 1 | ✓ |
| G02 | tiers[0].reward.currency | "JPY" | "JPY" | ✓ |
| G02 | tiers[0].stock_total | 50 | 50 | ✓ |
| G02 | tiers[1].reward.type | "points" | "points" | ✓ |
| G02 | tiers[1].reward.value | 500 | 500 | ✓ |
| G02 | tiers[1].stock_total | 1000 | 1000 | ✓ |
| G03 | region | "US" | "US" | ✓ |
| G03 | gameplay | "scratch" | "scratch" | ✓ |
| G03 | time_window.start | "11-27" | "2026-11-27T00:00:00-05:00" | ✓ |
| G03 | time_window.end | "11-30" | "2026-11-30T23:59:59-05:00" | ✓ |
| G03 | limits.per_user_draws | 2 | 2 | ✓ |
| G03 | limits.reset_period | "daily" | "daily" | ✓ |
| G03 | limits.per_user_wins | 1 | 1 | ✓ |
| G03 | time_window.timezone | "America/New_York" | "America/New_York" | ✓ |
| G03 | tiers.length | 3 | 3 | ✓ |
| G04 | region | "BR" | "BR" | ✓ |
| G04 | gameplay | "group_buy" | "group_buy" | ✓ |
| G04 | time_window.start | "12-01" | "2026-12-01T00:00:00-03:00" | ✓ |
| G04 | time_window.end | "12-07" | "2026-12-07T23:59:59-03:00" | ✓ |
| G04 | limits.per_user_draws | 1 | 1 | ✓ |
| G04 | locales | ["pt"] | ["pt"] | ✓ |
| G04 | default_locale | "pt" | "pt" | ✓ |
| G04 | limits.per_user_wins | null | null | ✓ |
| G04 | time_window.timezone | "America/Sao_Paulo" | "America/Sao_Paulo" | ✓ |
| G04 | tiers.length | 1 | 1 | ✓ |
| G04 | gameplay_rules.group_size | 3 | 3 | ✓ |
| G04 | gameplay_rules.leader_bonus_draws | 1 | 1 | ✓ |
| G04 | tiers[0].reward.type | "coupon" | "coupon" | ✓ |
| G04 | tiers[0].reward.value | 100 | 100 | ✓ |
| G04 | tiers[0].reward.currency | "BRL" | "BRL" | ✓ |
| G04 | tiers[0].stock_total | 300 | 300 | ✓ |
| G05 | region | "AU" | "AU" | ✓ |
| G05 | gameplay | "wheel" | "wheel" | ✓ |
| G05 | time_window.start | "06-15" | "2026-06-15T00:00:00+10:00" | ✓ |
| G05 | time_window.end | "06-21" | "2026-06-21T23:59:59+10:00" | ✓ |
| G05 | limits.per_user_draws | 5 | 5 | ✓ |
| G05 | locales | ["en"] | ["en"] | ✓ |
| G05 | default_locale | "en" | "en" | ✓ |
| G05 | limits.reset_period | "none" | "none" | ✓ |
| G05 | limits.per_user_wins | null | null | ✓ |
| G05 | time_window.timezone | "Australia/Sydney" | "Australia/Sydney" | ✓ |
| G05 | tiers.length | 2 | 2 | ✓ |
| G06 | region | "GB" | "GB" | ✓ |
| G06 | gameplay | "assist" | "assist" | ✓ |
| G06 | time_window.start | "12-26" | "2026-12-26T00:00:00+00:00" | ✓ |
| G06 | time_window.end | "12-31" | "2026-12-31T23:59:59+00:00" | ✓ |
| G06 | limits.per_user_draws | 1 | 1 | ✓ |
| G06 | locales | ["en"] | ["en"] | ✓ |
| G06 | default_locale | "en" | "en" | ✓ |
| G06 | limits.reset_period | "none" | "none" | ✓ |
| G06 | gameplay_rules.invite_required | 3 | 3 | ✓ |
| G06 | tiers[0].reward.type | "coupon" | "coupon" | ✓ |
| G06 | tiers[0].reward.value | 20 | 20 | ✓ |
| G06 | tiers[0].reward.currency | "GBP" | "GBP" | ✓ |
| G06 | tiers[0].stock_total | 400 | 400 | ✓ |
| G07 | region | "SG" | "SG" | ✓ |
| G07 | gameplay | "quiz" | "quiz" | ✓ |
| G07 | time_window.start | "12-08" | "2026-12-08T00:00:00+08:00" | ✓ |
| G07 | time_window.end | "12-10" | "2026-12-10T23:59:59+08:00" | ✓ |
| G07 | limits.per_user_draws | 1 | 1 | ✓ |
| G07 | locales | ["en"] | ["en"] | ✓ |
| G07 | default_locale | "en" | "en" | ✓ |
| G07 | limits.reset_period | "none" | "none" | ✓ |
| G07 | limits.per_user_wins | null | null | ✓ |
| G07 | tiers.length | 2 | 2 | ✓ |
| G07 | gameplay_rules.share_bonus_draws | 1 | 1 | ✓ |
| G07 | tiers[0].reward.type | "coupon" | "coupon" | ✓ |
| G07 | tiers[0].reward.value | 30 | 30 | ✓ |
| G07 | tiers[0].reward.currency | "SGD" | "SGD" | ✓ |
| G07 | tiers[0].stock_total | 200 | 200 | ✓ |
| G07 | tiers[1].reward.type | "free_shipping" | "free_shipping" | ✓ |
| G07 | tiers[1].stock_total | 1000 | 1000 | ✓ |
| G08 | region | "MX" | "MX" | ✓ |
| G08 | gameplay | "mystery_box" | "mystery_box" | ✓ |
| G08 | time_window.start | "08-10" | "2026-08-10T00:00:00-06:00" | ✓ |
| G08 | time_window.end | "08-20" | "2026-08-20T23:59:59-06:00" | ✓ |
| G08 | limits.per_user_draws | 1 | 1 | ✓ |
| G08 | locales | ["es"] | ["es"] | ✓ |
| G08 | default_locale | "es" | "es" | ✓ |
| G08 | limits.reset_period | "daily" | "daily" | ✓ |
| G08 | limits.per_user_wins | 1 | 1 | ✓ |
| G08 | tiers.length | 3 | 3 | ✓ |
| G08 | tiers[0].reward.type | "coupon" | "coupon" | ✓ |
| G08 | tiers[0].reward.value | 100 | 100 | ✓ |
| G08 | tiers[0].reward.currency | "MXN" | "MXN" | ✓ |
| G08 | tiers[0].stock_total | 150 | 150 | ✓ |
| G08 | tiers[1].reward.type | "coupon" | "coupon" | ✓ |
| G08 | tiers[1].reward.value | 30 | 30 | ✓ |
| G08 | tiers[1].reward.currency | "MXN" | "MXN" | ✓ |
| G08 | tiers[1].stock_total | 600 | 600 | ✓ |
| G08 | tiers[2].reward.type | "points" | "points" | ✓ |
| G08 | tiers[2].reward.value | 200 | 200 | ✓ |
| G08 | tiers[2].stock_total | 3000 | 3000 | ✓ |
