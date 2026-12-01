# v2.0.0 · 个性穿搭战报、玩家预览与跨天发奖修正

本次更新基于 v1.0.0 前后端整合版。玩家可以先拿到穿搭和抽奖结果，再对这张作品请求 AI 点评。运营可在发布前检查手机首屏里的标题、主色、按钮和新玩家基础机会。发奖服务修正了每日活动跨天后重复中奖的问题。

## 从 V1 到 V2

| 功能 | v1.0.0 的行为 | v2.0.0 的改动 | 主要文件 |
|---|---|---|---|
| 穿搭战报 | 每套造型使用相同标题和风格标签 | 按实际单品、上下装配色和鞋型生成标题、穿搭评语与分享文案。未配置模型也能看到组合的区别 | backend/catalog.py |
| AI 点评 | 游戏只调用预设评语，AI 组员的点评函数独立存在 | 新增 POST /api/game/commentary。玩家主动点击后按原作品及其活动版本请求点评；成功后保存至该作品，导出、分享和恢复都读取同一条点评。不可用时保留本轮预设内容 | backend/server.py、backend/engine.py、contracts/client.ts、frontend/index.html、frontend/player.js |
| 运营发布预览 | 规则摘要配固定示意造型 | 草稿与玩家页共用标题、副标题、按钮文案、舞台主色与次数字段的展示逻辑。预览使用真实衣橱示例，展示新玩家的基础机会；正式页面显示该玩家实际剩余机会 | frontend/campaign-view.js、frontend/player.js、frontend/studio.js、frontend/style.css |
| 跨天中奖上限 | 每日模式按当天的 wins 判定，次日可能再次中奖 | 每日参与次数继续按站点零点重置；中奖上限按同一活动与玩家的全部周期累计，直接使用既有 SQLite 计数，兼容 V1 数据 | backend/engine.py、tests/test_backend.py |
| 统一启动与 checker | 试玩启动器只传管理令牌 | 启动器也读取 O4_RESET_TOKEN。设置后可对独立测试库使用官方 reset、标准 checker 和审查模式 | frontend/serve.py |
| 测试及接口契约 | 主要覆盖既有游戏与运营流程 | 增加跨天重启后的上限、AI 文案写回与复用、无密钥回退以及预览一致性断言。同步更新团队接口文档 | tests/test_backend.py、frontend/tests/ui.cjs、docs/API.md、docs/AI_ADAPTER.md |

## 启动与配置

在仓库根目录打开 PowerShell，准备 Python 及本地官方商品表。

```powershell
python -m pip install -r requirements.txt
$env:STYLE_SLOT_CATALOG_PATH = 'D:\你的资料包\03_样例数据\catalog.csv'
python -B frontend/serve.py
```

玩家页为 http://127.0.0.1:5173/ ，运营台为 http://127.0.0.1:5173/studio.html 。终端会显示本机运营令牌。需要真实模型时，由服务端配置 DEEPSEEK_API_KEY。只在进行压测的独立服务中设置 O4_RESET_TOKEN，另设 STYLE_SLOT_PREVIEW_DB 指向测试库，或用 :memory: 进行一次性试验。checker 结束时活动会停留在测试配置，勿用比赛演示数据库运行压测。

## 给组员的验收动作

1. **产品与前端**连续看两套不同组合，比较标题、点评和分享文案；查看分享卡上的造型是否与三格单品相符。
2. **AI 与后端**在已有作品上点“请 AI 点评这套穿搭”。成功时标签和卡片更新；无密钥时保留预设。前后核对 play_id、奖品及使用次数。
3. **运营与前端**将每日次数从 2 调到 3，在完整配置中修改默认语言的 copy.cta 和 theme.primary。校验后先核对手机预览，再发布。同一玩家已用 1 次时，正式页应剩余 2 次。
4. **后端**运行 python -B -m unittest discover -s tests 。跨天用例固定站点午夜并重启数据库，检查同一玩家能再次参与、整场第 2 次中奖被拦下，另一玩家仍可正常中奖。

## 本次验证

- 合并目录的 15 项 Python 测试通过。AI 成功回写用可控的测试函数验证；浏览器实际走过无密钥回退。
- 375px 浏览器回归通过，覆盖真实 HTTP、断线恢复、分享、PNG、发布、回滚、冲突和预览一致性。对官方商品表取 12 个不同组合，得到 12 个不同标题和 12 条不同评语。
- 使用本版本的 frontend/serve.py、独立内存库和资料包原版 checker.py，标准模式与 --audit 均退出 0，两份报告均为 official_params=true、pass=true。
- 本次没有付费调用线上模型，也没有重新执行 --strict 或生成正式 14 题输出。正式评测 JSON、AI 日志、M02 统计快照和参赛视频由团队按提交清单汇总。