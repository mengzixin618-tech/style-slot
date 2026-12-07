# Style Slot · AI 写实穿搭小游戏

玩家可以抽取穿搭，从八个角度查看同一套造型，放大鞋袜和面料，打开商品原图、收藏或导出造型卡。运营在独立工作台选品、发布活动，并查看参与次数、参与玩家数和已发奖品数。

## 打开游戏

| 场景 | 启动方式 | 数据 |
| --- | --- | --- |
| Windows 本机试玩 | 解压完整项目，在资源管理器双击 `start-demo.cmd` | 自动启动本机服务，模拟活动和抽取记录保存在当前浏览器 |
| 联调玩家与运营 | 在项目根目录安装 `python -m pip install -r requirements.txt`，然后执行 `python frontend/serve.py` | [玩家首页](http://127.0.0.1:5173/) · [正式运营工作台](http://127.0.0.1:5173/studio.html)，管理令牌由环境变量或终端提供 |
| 无端口离线试搭 | 执行 `python scripts/export_ai_fitting.py Style-Slot-AI.html`，双击生成文件 | 图片随文件打包，支持随机试搭、切换视角、商品详情与造型卡；正式抽奖和运营需联调服务 |

写实衣橱包含 44 件商品、40 套造型，每套 8 张图片。外部商品页需要联网。首次启动本机服务需要 Python 3.11 或以上版本。

## 五档穿搭奖池

正式试衣间默认载入五档穿搭奖池。每天有两次基础机会，首次分享加一次，每三名好友首次开包再加一次，好友奖励每日最多两次。每天最多中奖两次。运营台「奖品与奖池」里的「新建五档穿搭奖池」可以配置当地金额、门槛、概率和库存，校验后预览并发布。一等奖绑定当次穿搭的上衣或连衣裙，五档权益均保存到模拟奖包。[首期配置](configs/style_slot_v11.json)

## 项目结构

- `frontend/` 玩家试衣间、本机试玩和正式运营台。
- `frontend/assets/ai-wardrobe/` 商品原图、造型多视角图及商品对应关系。
- `backend/` 活动版本、发奖、抽取记录、分享与活动统计。
- `ai_engine/` 活动生成、修改、跨市场复用和穿搭点评。
- `configs/` 示例配置，`contracts/` 公共接口，`tests/` 回归测试。

[前端联调说明](frontend/README.md) · [后端 API](docs/API.md) · [团队进度与待办](docs/项目进度与待办.md)

## 单独启动后端 API

Windows 在项目根目录运行

```powershell
powershell -ExecutionPolicy Bypass -File .\start.ps1
```

macOS/Linux：`sh start.sh`。启动脚本安装依赖后启动后端。默认地址 `http://127.0.0.1:8000`，健康检查 `GET /health`。首次安装依赖需要联网，之后可直接用 `.venv/Scripts/python.exe -m backend.server` 离线运行。

管理端和 reset 接口分别读取启动进程中的 `STYLE_SLOT_ADMIN_TOKEN`、`O4_RESET_TOKEN`，为空时启动脚本会随机生成。直接运行 Python 时未设置令牌则对应接口返回 401。AI 客户端可以从项目根目录的本地 `.env` 读取 DeepSeek 密钥，重新检出仓库后需要重新配置。密钥和管理令牌请保留在本机。[AI 配置及评测说明](docs/AI_ENGINE.md)

服务数据在 `data/style_slot.sqlite3`。重启会继续读取已发布活动和历史数据；首次初始化载入默认配置。仍使用原始 V1 黑五示例的本机数据库会在启动时增加独立的 V1.1 活动，保留旧链接和记录。已有发布活动请通过运营台新建或更新。默认示例活动从纽约时间 2026-11-27 开始至 12-31 结束，这是便于联调的示例时间。压测会自行下发当前有效窗口。

## 团队接入入口

- 前端与后端接口：[docs/API.md](docs/API.md)；可直接复制的 TypeScript 客户端：[contracts/client.ts](contracts/client.ts)。
- Git 目录分工、分支与合并流程：[docs/TEAM_INTEGRATION.md](docs/TEAM_INTEGRATION.md)。
- AI 同学的接入方法、未完成边界：[docs/AI_ADAPTER.md](docs/AI_ADAPTER.md)。
- 已完成的测试与官方压测结果：[docs/VERIFICATION.md](docs/VERIFICATION.md)。
- 并发原子实现：`backend/engine.py` 的 `transaction()` 与 `draw()`。概率库存和次数都在同一事务中更新，抽空不回落，统计同步提交。

## 验证

```powershell
.\.venv\Scripts\python.exe -m unittest discover -s tests -v
.\.venv\Scripts\python.exe scripts/verify_official.py --seed 2026 --strict
.\.venv\Scripts\python.exe scripts/verify_official.py --seed 7319 --audit
.\.venv\Scripts\python.exe scripts/verify_official.py --seed 9187
```

官方 checker 从 `official/` 原样调用，不修改脚本。每次自建隔离的临时数据库及随机令牌，运行结束清理服务，不会重置正在演示的活动。报告保存在 `reports/`，包含真实官方参数、结果、配置哈希和延迟。报告不自动作为最终提交；全队冻结配置和仓库后需再生成正式报告。

## 已有与待整合部分

游戏先展示规则生成的预设点评。玩家可对已保存的作品请求 AI 点评。前端按 `photo_look` 加载已发布造型的多视角图，商品卡对应服务端返回的单品。一句话生成、修改与复用由 ai_engine 提供。实时模型点评依赖服务端环境变量。

最终提交还需要全队整合前端、AI 模块、真实 14 条生成日志及 M02 快照、报告、视频和证据索引，再运行官方 submission_check。当前后端交付不能代替整份参赛作品的提交验收。

## 数据与部署范围

本版本为方案所需的单机单进程服务，使用启动锁防止同一数据库启动多个进程，不支持多 worker 横向部署。SQLite `synchronous=NORMAL` 保证事务一致性及正常进程重启恢复；机器断电时最后少量事务可能丢失，需要更强持久性时改用 FULL 并重新测性能。消费者按赛题使用 user_id，无真实登录；用户可更换 ID，分享按“生成战报并主动点击分享”计一次，不验证外部社交平台发布。

仅后端接口，不包含 HTTPS/公网入口。统一发奖 `/api/draw` 为官方协议保留，不会强制游戏前置条件。消费者使用 `/api/game/spin` 一次完成游戏和发奖，**同一次操作不要再调用 `/api/draw`**。
