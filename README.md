# Style Slot

## AI 写实试衣间

Windows 双击 `start-demo.cmd` 进入 AI 版，页首可切回 3D。直接运行 `start-demo.cmd --3d` 可进入原版。启动完整前后端后，从活动页的「AI 试衣间」进入同一活动。

44 件商品构成 40 套可抽搭配，每套有 8 张 AI 试穿图。分体装含上衣、下装、鞋、袜与配饰，连衣裙占用上下身位置。自由试搭可以反复抽取，也可保留一件商品再搭配。活动抽取使用既有库存、次数和重试机制。活动接口通过 `presentation: "ai-photo"` 选择写实版并返回 `photo_look` 与该造型的 `outfit_items`。

中文与英文界面均可查看对应的 SHEIN 原图、SKU 和商品链接。分类参考 [SHEIN 香港站](https://m.shein.com.hk/)。美国站商品链接及官方图片地址来自 [Cartpie 公开商品索引](https://github.com/votiakov/shein-dataset)，存放在 `frontend/assets/ai-wardrobe/catalog.json`。试穿图提前制作，游戏按已备齐八个视角的搭配抽取。AI 生成的衣褶和未展示的背面细节属于视觉推测。

运行 `python scripts/export_ai_fitting.py` 可生成单文件离线试玩版 `Style-Slot-AI.html`，双击即开。该文件提供自由试搭、商品原图、收藏和造型卡，活动奖品与次数由启动器或线上活动入口提供。


## 组员第一次试玩

在装有 Python 3.11 或更新版本的电脑上，**Windows 双击仓库根目录的 `start-demo.cmd`**，浏览器会打开独立试玩。也可以在项目根目录运行以下命令（macOS/Linux 通常使用 `python3`）。

```sh
python frontend/serve.py --demo
```

打开 [独立试玩](http://127.0.0.1:5174/)，可以切换站点与语言、旋转 360°、从商品卡进入详情、试戴配饰和导出 PNG。此模式用浏览器里的模拟数据，启动只需 Python 标准库。实时 3D 需要支持 WebGL 2 的浏览器。Windows 双击启动后会在后台运行。重启电脑后再次双击即可；默认端口被占用时，启动器会选择备用端口并打开相应网址。手动运行上方命令时，试玩期间保持终端打开。

[全球试衣台与商品图转 3D 工具](docs/GLOBAL_3D_STOREFRONT.md)

## 完整联调（玩家页、运营台和真实游戏 API）

将比赛资料包的 `03_样例数据/catalog.csv` 放到仓库的 `data/catalog.csv`（可自行创建目录），或将 `STYLE_SLOT_CATALOG_PATH` 指向本机商品表。然后在仓库根目录执行：

```powershell
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
.\.venv\Scripts\python.exe -B frontend/serve.py
```

macOS/Linux 创建环境时可用 `python3 -m venv .venv`，后两行的解释器替换为 `.venv/bin/python`。启动后打开 [正式玩家页](http://127.0.0.1:5173/) 或 [运营台](http://127.0.0.1:5173/studio.html)。终端会显示本机运营令牌。基础游戏可以使用预设点评，实时模型功能需由运行服务的组员配置密钥。

### 体验 AI 组员的市场和多语言更新

在运营台输入启动终端显示的令牌，可查看活动站点的币种、默认时区、语言及节日活动。生成或跨站复用活动时，可在草稿中核对推荐活动和本地化文案，再按语言预览并发布。市场资料也可通过 `GET /api/markets` 和 `GET /api/markets/FR/events` 查看。

打开已发布活动的玩家链接，抽取搭配后可查看对应语言的点评。切换语言会显示同一套搭配的本地化版本，次数与奖品沿用原记录。点击「请 AI 点评这套穿搭」会向服务端请求生成。实时生成使用服务端环境变量 `DEEPSEEK_API_KEY`，缺少密钥时玩家仍可看到预设点评。双击 `start-demo.cmd` 默认进入 AI 写实试玩，页首可切换至 3D。联调服务端 AI 点评时请使用上面的完整模式。

如果网页提示“拒绝连接”，请先看启动终端是否还在运行，并核对模式和端口。完整模式的 [API 健康检查](http://127.0.0.1:8000/health) 可用于确认后端已就绪。若只启动了 `start.ps1` 或 `start.sh`，它们提供的是下面的后端开发服务。

[v2.2.0 立体试衣台与手腕修正](docs/RELEASE-v2.2.0.md) · [v2.1.0 发型与配饰](docs/RELEASE-v2.1.0.md) · [v2.0.0 体验与规则优化](docs/RELEASE-v2.0.0.md) · [v1.0.0 首次整合](docs/RELEASE-v1.0.0.md) · [前端联调说明](frontend/README.md)

# style-slot

# 后端模块

对应团队方案 V2.0 中“同学甲”的交付范围：统一发奖、活动版本与热更新、游戏状态与穿搭、图鉴、分享加次、官方压测。Python 3.11+，单进程多线程 HTTP/1.1，SQLite WAL 持久化；运行依赖只有 Windows 时区数据库 tzdata。

## 单独启动后端 API

1. 在[比赛官网](https://careers.shein.cn/AI-Challenge)下载 O4.zip，解压到 `official/`。目录允许保留资料包外层文件夹。官方数据不随 Git 推送；有授权的队友各自下载。
2. Windows 在项目根目录运行：

```powershell
powershell -ExecutionPolicy Bypass -File .\start.ps1
```

macOS/Linux：`sh start.sh`。启动脚本首次安装依赖、复制官方 catalog.csv，随后启动后端。默认地址 `http://127.0.0.1:8000`，健康检查 `GET /health`。首次安装依赖需要联网，之后可直接用 `.venv/Scripts/python.exe -m backend.server` 离线运行。

管理端和 reset 接口分别读取 `STYLE_SLOT_ADMIN_TOKEN`、`O4_RESET_TOKEN`。可以先在终端设置，再执行启动脚本；为空时启动脚本会随机生成。直接运行 Python 时未设置令牌则对应管理/reset 接口返回 401。程序不会自动读取 `.env`；`.env.example` 仅列出配置项。不要将管理令牌放进消费者应用的构建环境或提交 Git。

服务数据在 `data/style_slot.sqlite3`。重启会继续读取已发布活动和历史数据；`--config` 只用于数据库第一次初始化，修改文件后请通过发布接口生效。默认示例活动从纽约时间 2026-11-27 开始至 12-31 结束，这是便于联调的示例时间。压测会自行下发当前有效窗口。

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

游戏先展示规则生成的预设点评。玩家可对已保存的作品请求 AI 点评。前端按 `item_id` 加载已选商品的 3D 几何和材质。一句话生成、修改与复用由 ai_engine 提供。实时模型点评依赖服务端环境变量。

最终提交还需要全队整合前端、AI 模块、真实 14 条生成日志及 M02 快照、报告、视频和证据索引，再运行官方 submission_check。当前后端交付不能代替整份参赛作品的提交验收。

## 数据与部署范围

本版本为方案所需的单机单进程服务，使用启动锁防止同一数据库启动多个进程，不支持多 worker 横向部署。SQLite `synchronous=NORMAL` 保证事务一致性及正常进程重启恢复；机器断电时最后少量事务可能丢失，需要更强持久性时改用 FULL 并重新测性能。消费者按赛题使用 user_id，无真实登录；用户可更换 ID，分享按“生成战报并主动点击分享”计一次，不验证外部社交平台发布。

仅后端接口，不包含 HTTPS/公网入口。统一发奖 `/api/draw` 为官方协议保留，不会强制游戏前置条件。消费者使用 `/api/game/spin` 一次完成游戏和发奖，**同一次操作不要再调用 `/api/draw`**。
