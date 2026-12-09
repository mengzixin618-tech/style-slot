# 本地槽位答案表

用户消息中未附方案第 2 节，下表为按官方 inputs.json、config_schema 1.3–1.6、2–3 和执行协议 3–6 独立推导的自评答案。官方未公开答案与逐项计分锚点。

## G01

- `region` = `"MENA"`
- `gameplay` = `"wheel"`
- `time_window.start` = `"11-20"`
- `time_window.end` = `"12-05"`
- `limits.per_user_draws` = `3`
- `locales` = `["ar","en"]`
- `limits.reset_period` = `"none"`
- `limits.per_user_wins` = `1`
- `tiers.length` = `4`
- `tiers[0].reward.type` = `"coupon"`
- `tiers[0].reward.value` = `50`
- `tiers[0].reward.currency` = `"USD"`
- `tiers[1].reward.type` = `"coupon"`
- `tiers[1].reward.value` = `15`
- `tiers[1].reward.currency` = `"USD"`
- `tiers[2].reward.type` = `"free_shipping"`
- `tiers[3].reward.type` = `"points"`
- `tiers[3].reward.value` = `100`

必须补全：tiers[*].probability、time_window.timezone、default_locale、tiers[*].stock_total。

## G02

- `region` = `"JP"`
- `gameplay` = `"checkin"`
- `time_window.start` = `"12-06"`
- `time_window.end` = `"12-12"`
- `limits.per_user_draws` = `1`
- `locales` = `["ja"]`
- `default_locale` = `"ja"`
- `limits.reset_period` = `"none"`
- `tiers.length` = `2`
- `gameplay_rules.checkin_days_required` = `7`
- `tiers[0].reward.type` = `"product"`
- `tiers[0].reward.value` = `1`
- `tiers[0].reward.currency` = `"JPY"`
- `tiers[0].stock_total` = `50`
- `tiers[1].reward.type` = `"points"`
- `tiers[1].reward.value` = `500`
- `tiers[1].stock_total` = `1000`

必须补全：tiers[*].probability、time_window.timezone、limits.per_user_wins。

## G03

- `region` = `"US"`
- `gameplay` = `"scratch"`
- `time_window.start` = `"11-27"`
- `time_window.end` = `"11-30"`
- `limits.per_user_draws` = `2`
- `limits.reset_period` = `"daily"`
- `limits.per_user_wins` = `1`
- `time_window.timezone` = `"America/New_York"`
- `tiers.length` = `3`

必须补全：tiers[*].probability、tiers[*].reward。

## G04

- `region` = `"BR"`
- `gameplay` = `"group_buy"`
- `time_window.start` = `"12-01"`
- `time_window.end` = `"12-07"`
- `limits.per_user_draws` = `1`
- `locales` = `["pt"]`
- `default_locale` = `"pt"`
- `limits.per_user_wins` = `null`
- `time_window.timezone` = `"America/Sao_Paulo"`
- `tiers.length` = `1`
- `gameplay_rules.group_size` = `3`
- `gameplay_rules.leader_bonus_draws` = `1`
- `tiers[0].reward.type` = `"coupon"`
- `tiers[0].reward.value` = `100`
- `tiers[0].reward.currency` = `"BRL"`
- `tiers[0].stock_total` = `300`

必须补全：tiers[*].probability、limits.reset_period。

## G05

- `region` = `"AU"`
- `gameplay` = `"wheel"`
- `time_window.start` = `"06-15"`
- `time_window.end` = `"06-21"`
- `limits.per_user_draws` = `5`
- `locales` = `["en"]`
- `default_locale` = `"en"`
- `limits.reset_period` = `"none"`
- `limits.per_user_wins` = `null`
- `time_window.timezone` = `"Australia/Sydney"`
- `tiers.length` = `2`

必须补全：tiers[*].probability、tiers[*].reward。

## G06

- `region` = `"GB"`
- `gameplay` = `"assist"`
- `time_window.start` = `"12-26"`
- `time_window.end` = `"12-31"`
- `limits.per_user_draws` = `1`
- `locales` = `["en"]`
- `default_locale` = `"en"`
- `limits.reset_period` = `"none"`
- `gameplay_rules.invite_required` = `3`
- `tiers[0].reward.type` = `"coupon"`
- `tiers[0].reward.value` = `20`
- `tiers[0].reward.currency` = `"GBP"`
- `tiers[0].stock_total` = `400`

必须补全：tiers[*].probability、time_window.timezone、limits.per_user_wins。

## G07

- `region` = `"SG"`
- `gameplay` = `"quiz"`
- `time_window.start` = `"12-08"`
- `time_window.end` = `"12-10"`
- `limits.per_user_draws` = `1`
- `locales` = `["en"]`
- `default_locale` = `"en"`
- `limits.reset_period` = `"none"`
- `limits.per_user_wins` = `null`
- `tiers.length` = `2`
- `gameplay_rules.share_bonus_draws` = `1`
- `tiers[0].reward.type` = `"coupon"`
- `tiers[0].reward.value` = `30`
- `tiers[0].reward.currency` = `"SGD"`
- `tiers[0].stock_total` = `200`
- `tiers[1].reward.type` = `"free_shipping"`
- `tiers[1].stock_total` = `1000`

必须补全：tiers[*].probability、time_window.timezone。

## G08

- `region` = `"MX"`
- `gameplay` = `"mystery_box"`
- `time_window.start` = `"08-10"`
- `time_window.end` = `"08-20"`
- `limits.per_user_draws` = `1`
- `locales` = `["es"]`
- `default_locale` = `"es"`
- `limits.reset_period` = `"daily"`
- `limits.per_user_wins` = `1`
- `tiers.length` = `3`
- `tiers[0].reward.type` = `"coupon"`
- `tiers[0].reward.value` = `100`
- `tiers[0].reward.currency` = `"MXN"`
- `tiers[0].stock_total` = `150`
- `tiers[1].reward.type` = `"coupon"`
- `tiers[1].reward.value` = `30`
- `tiers[1].reward.currency` = `"MXN"`
- `tiers[1].stock_total` = `600`
- `tiers[2].reward.type` = `"points"`
- `tiers[2].reward.value` = `200`
- `tiers[2].stock_total` = `3000`

必须补全：tiers[*].probability、time_window.timezone。

## M01

{"base":"G01","status":"modified","targets":{"tiers[0].stock_total":{"delta":30}}}

## M02

{"base":"G07","status":"modified","targets":{"limits.per_user_draws":2}}

## M03

{"base":"G01","status":"reused","targets":{"region":"SA","$money":"SAR"},"preserve":{"locales":["ar","en"]}}

## M04

{"base":"G05","status":"reused","targets":{"region":"IE","$money":"EUR","time_window.start":"12-01","time_window.end":"12-07","time_window.timezone":"Europe/Dublin"}}

## X01

{"status":"blocked","issue":["tiers[*].probability","invalid"]}

## X02

{"status":"clarification_required","issue":["region","ambiguous"]}

单语言需求按唯一可用默认语言推导。G03 和 G05 点了奖品和库存但未写名次，按 1.4 不逐位置计入 AI-01；明说的奖品库存可额外按无序集合核验。G06 仅举一项奖品但未写档数，不计长度。G04 未说重置周期，只要求声明补全。G07 的题数不是标准键。X01 按协议 3.4 可仅拦截，团队另要求给可执行追问。M 的币种逐个应用于 coupon / product，追加以该次基准库存为起点。

