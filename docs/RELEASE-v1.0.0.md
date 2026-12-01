# v1.0.0 · 游戏、运营与 AI 首次整合

## 这次交付了什么

这份源码把团队的 feat/backend-core、feat/ai-engine 两个分支快照与已完成的 frontend 放在同一目录。相对于早期使用浏览器模拟数据的前端，正式游戏改为调用后端并显示本轮实际结果。团队可以从同一个仓库试玩、修改活动规则和联调 AI。

| 范围 | 变化 |
|---|---|
| 游戏与作品 | frontend/player.js 接入 state、spin、play、share。页面按返回的 21 件商品绘制造型，展示奖品库存、概率、次数和六格图鉴。可以保存 PNG、主动分享及找回丢失响应的作品。 |
| 运营工作台 | frontend/studio.js 接入鉴权、AI 生成／修改／跨站复用、校验、差异预览、发布与回滚，显示活动统计。 |
| 服务端 | backend/、configs/、contracts/ 来自后端组员。发奖、并发扣减、库存、版本和玩家数据由 SQLite 管理。 |
| AI | ai_engine/ 来自 AI 组员，提供配置草稿、点评函数和正式评测执行器。运营草稿需人工确认发布。游戏实际展示服务端预设评语。 |
| 联调与测试 | frontend/serve.py 同时启动网页和 API。frontend/tests/ui.cjs 验证手机布局、响应恢复、分享、版本变更等，demo.html 保留独立模拟试玩。 |

## 在队友电脑上运行

在仓库根目录使用 Python 3.9+（建议 3.11+），执行：

```powershell
python -m pip install -r requirements.txt
$env:STYLE_SLOT_CATALOG_PATH = 'D:\你的资料包\03_样例数据\catalog.csv'
python -B frontend/serve.py
```

打开 http://127.0.0.1:5173/ 。运营台位于 /studio.html，本地管理令牌显示在启动终端。线上 AI 需要服务端配置 DEEPSEEK_API_KEY。纯游戏和手动发布可独立运行。官方商品表请各自从比赛资料包取用。

## 验收示例

玩家先参与一次，确认每日剩余 1 次；运营把基础次数从 2 改为 3，查看差异并发布；同一玩家刷新后剩余 2 次，原作品还能查回。抽奖结果未知时可以带原请求编号恢复。

## 版本边界

这个版本保存的是优化前基线。联调入口尚未传递 checker 重置令牌，官方压测需使用 backend.server 入口并配置 O4_RESET_TOKEN。每日模式的中奖计数按周期记录。实时 AI 点评还没有接到玩家结果。完整参赛提交仍需团队汇总真实模型日志、正式评测输出、统计快照和演示材料。