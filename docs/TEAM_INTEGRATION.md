# 团队 Git 整合约定（建议全队确认后执行）

团队仓库：[mengzixin618-tech/style-slot](https://github.com/mengzixin618-tech/style-slot)。后端在 `feat/backend-core` 分支提交，通过 Pull Request 合并到 `main`。不要把整个本地工作文件夹不加检查地上传，也不要覆盖队友已有文件。

运行 `python scripts/package_backend.py` 可生成 `output/style-slot-backend.zip`。交接包包含后端、AI Agent 源码、写实商品清单、接口契约和测试。联调网页时使用同一版本仓库中的 `frontend/` 和图片资源。

## 写实版与原版联调

| 负责模块 | 两个版本如何对接 |
|---|---|
| 抽奖后端 | 老客户端沿用原请求。写实客户端使用 `presentation=ai-photo` 并按响应的 `photo_look` 展示。两个入口使用同一玩家 ID 和活动 ID，重试使用首次抽取的请求 ID。 |
| AI Agent | 活动生成、修改、跨站复用和发布沿用原接口。点评接收本次实际抽到的单品，一个连衣裙造型会包含连衣裙、鞋、袜和配饰。文案按活动语言生成，模型离线时使用预设内容。 |
| 前端 | 正式活动可从 3D 页进入写实页，活动标题、抽取按钮、次数和奖励读取服务端数据。启动器提供本地演示，单文件 HTML 用于离线试搭。 |

后端与 Agent 联调运行 `python -m unittest discover -s tests -v`。浏览器回归使用 `frontend/tests/ui.cjs`，其中包括发布法语活动、在两个试衣间之间切换并核对剩余次数。启动依赖见 [前端联调说明](../frontend/README.md)，公共字段见 [API 文档](API.md)。

## 目录及负责人

| 路径 | 负责同学 | 约定 |
|---|---|---|
| backend/ | 后端甲 | HTTP、事务、库存、版本和游戏数据 |
| frontend/ | 前端丙 | 运营页面、消费者页面及素材 |
| ai_engine/ | AI 乙 | 配置生成/修改/复用与点评 |
| contracts/ | 甲维护，乙丙共同确认 | 公共 API；任何字段改动先提 PR |
| configs/ | 甲乙 | 完整活动配置；禁止放 Key |
| docs/ | 全队按主题编辑 | 接口、联调、提交与测试说明 |
| tests/ | 各模块负责人 | 甲的后端测试现已加入 |
| scripts/ | 甲维护基础脚本 | 避免多人同时改启动脚本 |
| official/、data/catalog.csv | 各自本地准备 | 官方资料，Git 忽略 |
| reports/、数据库、.venv/ | 本地生成 | Git 忽略，不参与合并 |
| submission/ | 产品经理汇总 | 冻结后生成，禁止拷贝示例记录冒充成果 |

## 分支流程

推荐 `main` 保持可运行，`feat/backend-core`、`feat/ai-engine`、`feat/frontend` 各自开发。先从远程最新 main 分支创建个人分支；一个模块一组小提交；通过 PR 合并。合并前拉取最新 main，解决冲突后重新运行测试。不要 force push 公共分支，不提交数据库、令牌、依赖目录及官方数据。

```powershell
git clone https://github.com/mengzixin618-tech/style-slot.git
cd style-slot
git switch -c feat/backend-your-task
# 把 backend/ contracts/ configs/ docs/ scripts/ tests/ 和根目录脚本合入；保留队友已有文件
git status --short
git add backend contracts configs docs scripts tests README.md requirements.txt start.ps1 start.sh .gitignore .env.example
git diff --cached --stat
# 检查待提交内容后再 commit / push / 提 PR
```

若仓库已有 `.gitignore`、README、requirements 或启动文件，应合并条目，避免整文件替换。AI 的依赖建议单独 `ai_engine/requirements.txt`，前端保持自己的 package.json 和唯一 lockfile。当前后端不依赖 FastAPI、模型 SDK 或前端包，不会要求同学切换已有框架。

## API 冻结与前端联调

公共字段采用官方 schema V1.3：`activity_id`、`time_window`、`limits`、`tiers`，不另造同义命名。UI 字段可附加，不能重命名官方字段。共享客户端 API 版本为 1.0；破坏性改动应同时更新契约、调用方和测试并在同一个 PR 中说明。

前端开发服务推荐用 Vite 代理，浏览器只访问同源路径：

```ts
// 合并到 frontend/vite.config.ts 的 server 中
proxy: { '/api': 'http://127.0.0.1:8000', '/health': 'http://127.0.0.1:8000' }
```

不用代理时，客户端 baseURL 为 `http://127.0.0.1:8000`；通过 `STYLE_SLOT_CORS_ORIGINS` 设置允许的完整 origin，默认允许 localhost 和 127.0.0.1 的 5173 端口。端口不同请显式添加。管理令牌只在本地运营台由运营输入，保存在页面内存；不要写到仓库或打包进公共消费者页面。

消费者点击一次 SPIN，先生成 `crypto.randomUUID()` 并保存至本地待恢复请求，再调用 `spin(userId, requestId, activityId)`。按钮等待时禁用。若网络失败，先调用 recover 或以相同 requestId 重试 spin；只有完成本轮后用户再次主动点击，才创建新 requestId。恢复时始终传原 activity_id，避免运营切换活动后查错记录。

动画和 SVG 换装都根据后端返回的三个 item_id；不得在前端再次随机一套显示。战报保存 PNG 和原画图层由前端生成，后端提供卡片所需数据。奖励和 SSR 徽章分开显示。

## 每次合并验收

后端测试全部通过；官方 checker 至少一轮通过；前端能获取 state → spin → recover → share；运营可以 publish → 查看 version → 热修改 → 回滚。AI 未接入时显示明确未配置状态；不得把预设点评称为实时 AI。全队最后再测全部消费者和运营验收项。

## 提交前检查

用 `git status --short` 和 `git diff --cached` 查看实际待提交内容。官方资料、虚构商品数据虽为本赛事可用，仍按主办方限制留在本地；队友各自下载。压测报告与 AI 日志需要通过提交材料渠道汇总，不能因为 Git 默认忽略就漏交。不得公开包含官方资料的整个工作目录。
