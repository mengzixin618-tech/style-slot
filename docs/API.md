# 后端 API 契约 v1.0

### 活动商品与营销统计

- `GET /api/admin/products` 返回AI 写实衣橱的商品及写实造型到商品编号的映射，使用原管理令牌。
- 可选配置 `gameplay_rules.product_pool` 随已发布活动版本保存。格式和导入方法见[前端联调说明](../frontend/README.md)。草稿校验、发布和回滚共用服务端检查。省略时使用原有商品池。
- `GET /api/game/catalog?activity_id=…&version=…` 返回 `activity_id`、实际读取的 `version`、写实商品 `products` 和造型映射 `looks`。如果运营在该版本录入了 `price_usd`、`season`、`markets` 或 `available`，商品会随该版本返回对应数据。写实客户端可按同一版本筛出完整造型。抽取结果以服务端 `spin` 为准。
- `POST /api/game/product-events` 接受 `activity_id`、`version`、匿名 `session_id` 和最多 50 个 `events`。每条含唯一 `id`、`kind`、`subject`、可选 `look_id`。支持 `impression/detail/outbound/save_product/save_look`。批次按发布版本核对商品或造型，相同活动与事件编号重复提交只记一次。
- `GET /api/admin/activities/products/report?activity_id=…` 返回单品会话数、既曝光又打开详情的会话数和造型收藏次数。已移出商品保留历史统计。原有发奖 `/api/stats` 响应不变。

Base URL：`http://127.0.0.1:8000`。JSON UTF-8，HTTP/1.1。POST 必须发送 JSON 对象及 Content-Length（fetch 自动处理）。请求体最多 256 KiB。所有路径固定；游戏结果字段可扩展，不改官方抽奖字段名。错误统一 `{"error":"机器可读代码","message":"可选说明"}`；次数耗尽额外返回 remaining_chances=0。

草稿校验、手动发布和 AI 草稿返回使用同一套后端配置检查。主题须为字符串，已知站点的金额奖品使用站点币种，使用门槛为非负数。消费者可见文案检查赛题限制用语和法国站的项目内部营销用语。配置校验失败返回 HTTP 400，现有活动版本及统计保持原值。

## 路由总表

| 方法与路径 | 调用方 | 鉴权 | 用途 |
|---|---|---|---|
| GET /health | 所有人 | 无 | 服务与 AI 接入状态 |
| POST /api/draw | 官方 checker | 无 | 一次统一发奖，仅消耗一次参与 |
| GET /api/stats | checker / 运营 | 无 | 当前活动统计 |
| POST /api/reset | checker | X-Reset-Token | 替换当前测试活动并清空其记录 |
| GET /api/game/state | 消费者 | 无 | 活动配置、库存、次数和图鉴 |
| GET /api/game/catalog | 前端 | 无 | 选用单品与槽位映射 |
| POST /api/game/spin | 消费者 | 无 | 穿搭 + 一次发奖，幂等 |
| GET /api/game/play | 消费者 | 无 | 按 request_id 恢复原结果 |
| POST /api/game/share | 消费者 | 无 | 一次分享领取附加次数，重复调用不重复加 |
| GET /api/admin/activities | 运营 | X-Admin-Token | 当前配置、版本和历史版本列表 |
| GET /api/admin/activities/stats | 运营 | X-Admin-Token | 指定活动统计，不切换当前活动 |
| POST /api/admin/activities/validate | 运营 / AI | X-Admin-Token | 确定性校验草稿，不发布 |
| POST /api/admin/activities/publish | 运营 | X-Admin-Token | 确认发布 / 热更新 |
| POST /api/admin/activities/rollback | 运营 | X-Admin-Token | 回滚配置，保留运行数据 |
| POST /api/admin/ai/generate | 运营 | X-Admin-Token | 转交 AI 同学生成草稿 |
| POST /api/admin/ai/modify | 运营 | X-Admin-Token | 转交 AI 同学修改 / 复用草稿 |

只要求 `user_id` 标识，长度 1—128 字符，不进行注册。可附带 activity_id 的接口若省略该字段，则使用最后发布的活动；消费者应始终传活动 ID，避免运营切换时串场。

## 官方三接口

`POST /api/draw` 请求 `{"user_id":"u1"}`，成功 200 返回 `{"prize_id":null,"remaining_chances":1}`。奖品抽中时 prize_id 为配置中某一档 ID。错误 400 非法参数、403 不在窗口内、429 次数耗尽。业务拒绝不消耗次数，中奖上限只影响中奖、不拒绝参与。**同一次游戏不要同时调用 draw 和 spin。**

`GET /api/stats` 返回：

```json
{"activity_id":"us_bf_style_slot_2026","tiers":[{"prize_id":"T1_COUPON_50","stock_total":100,"issued":0}],"total_draws":0,"unique_users":0}
```

此处只列一档说明结构，实际列出全部档位。unique_users 按活动累计去重，daily 不清空统计。issued 与成功返回的实际奖品数一致。

`POST /api/reset` 请求官方最小格式（activity_id、per_user_draws、per_user_wins、time_window、tiers），头 `X-Reset-Token`。成功返回 ok/activity_id/version。所有下发配置按整场 none，无分享加次。401 未授权、400 配置错误。只供测试使用；它会清空同 ID 测试活动的数据，不作为运营更新入口。

## 消费者游戏

`GET /api/game/state?user_id=u1&activity_id=us_bf_style_slot_2026` 返回：

```json
{
  "activity_id":"us_bf_style_slot_2026", "config_version":1,
  "status":"active", "remaining_chances":2,
  "base_chances":2,"bonus_chances":0,"used_chances":0,
  "collection":{"unlocked_badge_ids":[],"play_count":0},
  "config":{}, "tiers":[]
}
```

示例中的 config/tiers 仅省略展示；运行时 config 是完整生效配置，tiers 每档含 probability、stock_total、reward、issued、stock_remaining。status 为 active/not_started/ended。必须将基础和分享机会规则一起公示。库存耗尽时用户仍可玩并得到未中奖反馈。

`POST /api/game/spin` 请求：

```json
{"user_id":"u1","request_id":"由前端生成的UUID","activity_id":"us_bf_style_slot_2026"}
```

穿搭抽取成功的响应包含 `play_id`、`request_id`、`activity_id`、`config_version`、`created_at`、`prize_id`、`remaining_chances`、`reward`、`photo_look` 和该造型的 `outfit_items`、`commentary_data`、`collection`。完整 TypeScript 字段见 contracts/client.ts。未中奖 reward=null；中奖 reward 与当时已生效配置一致，前端必须显示该记录的 reward，不能拿最新配置猜奖品。

请求可兼容传入 `"presentation": "ai-photo"`，可选 `locale` 指定点评语言。返回的 `photo_look` 对应八视角图片，`outfit_items` 含分体装五件或连衣裙搭配四件。每件包括 `item_id`、`sku`、`photo_key`、`slot_type`、中英文名、颜色和风格标签。按商品部位读取，可选值为 `top`、`bottom`、`dress`、`shoes`、`socks`、`acc`。每次正式抽取由活动统一核算库存、次数和分享奖励。客户端可用 `spinPhoto`、`recoverPhoto` 和 `photoCommentary` 对同一笔写实抽取调用相应接口。历史记录按首次请求保存的内容返回。

幂等键作用域为 activity_id + user_id + request_id。同键返回原结果，包括原剩余次数，不再发奖；刷新当前次数请读 state。服务器处理完成但响应丢失时，同键重试仍恢复原结果。非 style_slot 活动调用 spin 返回 409，统一 draw 仍支持所有玩法。前端按服务端返回的造型编号加载图片。

`GET /api/game/play?user_id=u1&request_id=原UUID&activity_id=原活动ID` 返回同一 Play；不存在为 404。恢复失败但确认 404 时可同键重发 spin，切勿直接生成新键；旧键不存在或执行失败时不会消费次数。

`POST /api/game/share` 请求 `{"user_id":"u1","play_id":"已有战报ID","activity_id":"原活动ID"}`，返回 `{"granted":1,"remaining_chances":2}`。每个 reset_period 只加一次配置中的 share_bonus_draws；重复为 granted=0。daily 要求当前站点当日产生的战报。分享按生成战报后主动点击分享计，不核验外部平台，也不做现金奖励。活动窗口外为 403。

图鉴：1 首次穿搭；2 通勤/商务；3 派对/亮片/质感；4 运动/户外/透气；5 配置 theme 包含黑五/年末大促/新年倒计时；6 前五格全亮或完成 5 次 spin。SSR/SR/R 为娱乐徽章，与概率无关。首轮点评返回 source=preset。玩家可主动请求实时点评，生成成功后 source=ai。

## 发布、热更新与回滚

`POST /api/admin/activities/validate`：`{"config":完整配置}`，200 `{"valid":true,"config":校验后配置}`，非法 400；不修改线上活动。

`GET /api/admin/activities?activity_id=可选ID` 返回 activity_id、version、config、versions（version/created 数组）。新活动首次发布 expected_version=0；旧活动必须携带查询到的版本，防止覆盖队友的新改动。

`POST /api/admin/activities/publish`：

```json
{"config":{},"expected_version":1,"in_progress":true}
```

config 替换为完整草稿；200 返回 ok/activity_id/version/changes。changes 使用 path、before、after，数组字段采用 `tiers[0].stock_total` 格式。发布不会调用 reset；对于同 ID 始终保留总抽奖数、已发库存、用户次数、中奖记录、分享记录和穿搭记录，不受 in_progress 标记影响。跨站复用必须使用新 activity_id，首次发布会成为当前活动，旧活动数据保留。

409：版本过期、旧活动未给 expected_version、in_progress 对应活动不存在、降低库存至已发数量以下、删除旧档、改变已有奖品 reward、改变站点/时区/reset_period。减少参与上限可以发布，已用次数保留，剩余最低为 0；减少中奖上限后下一次参与仍是 200 未中奖。

`POST /api/admin/activities/rollback`：`{"activity_id":"目标ID","version":1,"expected_version":2}`。回滚生成新的递增版本号，恢复配置，保留运行态。如果旧库存已低于已发数量，返回 409，不撤销真实中奖。不存在的活动/版本 404。

`GET /api/admin/activities/stats?activity_id=目标ID` 可给 AI 同学保存 M02 前后快照；内容为官方 stats 结构。

## AI 草稿路由

generate 请求 `{"input_text":"一句话需求"}`；modify 请求 `{"input_text":"修改要求","base_config":{},"in_progress":true}`。成功输出由同学乙模块生成，字段遵循官方评测结构，可含 summary。没有接入模块时返回 503 ai_not_configured。草稿必须经校验并由运营显式 publish 才会生效，后端不伪造 AI 调用与生成日志。

## V2 穿搭点评

POST /api/game/commentary 接受 user_id、activity_id 和原 request_id，返回完整 Play。对应活动版本用于确定主题；模型调用发生在抽奖事务之外。成功的 AI 文案保存于原作品，重复查询可直接返回。模型未配置或服务回退时保留预设评语；未知作品返回 404。此接口不扣次数、不抽奖。
