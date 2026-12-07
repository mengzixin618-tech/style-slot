# Style Slot 前端联调

## 玩家与运营入口

在项目根目录运行 `python frontend/serve.py`。浏览器访问 [玩家首页](http://127.0.0.1:5173/) 或 [正式运营台](http://127.0.0.1:5173/studio.html)。使用启动时的管理令牌连接运营台。运营发布后复制活动链接，可以让同一服务上的玩家打开指定活动。示例活动有固定起止时间，正式抽奖受活动时间、库存和每日次数限制。

双击项目根目录的 `start-demo.cmd` 会打开本机服务上的已发布活动。运营发布链接按活动编号读取配置与库存；只有市场参数的链接打开该市场最近发布的活动。独立参数练习可从 `demo.html?practice=1#studio` 进入，数据只保存在该浏览器。离线 HTML 提供试衣及已发布抽奖入口。

## 活动选品

在运营台展开活动商品池。按品类、市场、价格或可售状态筛选商品，也可选择整套造型加入。选品清单的 `photo` 是商品编号数组，`metadata` 按商品编号保存市场、季节、美元价格和可售状态。点击生成模板可获得当前有效清单。自定义选品至少应覆盖一套完整造型，工作台预览展示其中一套。正式抽取永远以服务器选定的 `photo_look` 为准。

## 前端入口与回归

玩家入口为 `ai-fitting.html`，运营入口为 `studio.html`。旧链接 `demo.html#studio` 会进入服务版。左侧试衣间使用一张 1024 × 1536 的固定素体和同画布的透明单品，前发覆盖在衣服上方。角色选择决定开包搭配池。可运行 `python scripts/export_ai_fitting.py` 将商品图与已生成的试穿图层打包到离线玩家页。

运营助手通过服务端环境变量 `DEEPSEEK_API_KEY` 接入 DeepSeek。未配置时，聊天框会显示市场资料与模板模式。模型调用结果用于文案建议，库存、概率、日期等活动字段由结构化配置控制。

安装 Playwright 并准备 Chromium 后，在项目根目录运行 `node frontend/tests/merchandising.cjs`。可通过 `PYTHON`、`PLAYWRIGHT_BROWSER_EXECUTABLE` 指定解释器和浏览器，`STYLE_SLOT_OFFLINE_HTML` 可指向离线版以一并验证。测试使用自己的临时端口和内存数据库。

## 分页新手引导

在运营工作台的「活动配置 → 语言 → 分页新手引导」勾选首次展示，用「预览语言」检查演示。保存草稿、校验并发布后，玩家按活动语言看到对应的四段操作录屏。既有活动默认关闭。引导可随时关闭或从「？」重看。关闭或完成后，同一浏览器不会再自动弹出该活动的同版引导。

录屏和静态图按引导版本、界面语言和步骤保存在 `assets/onboarding/`。活动配置中的 `gameplay_rules.onboarding` 保存引导版本；切换地区变体时复用相同界面语言的素材。播放器使用当前界面的按钮名称，遇到媒体无法加载时继续显示该步骤的图文。运行 `node frontend/tests/onboarding.cjs` 可在临时数据库上验证运营发布和手机、桌面游玩流程。

## 生成试穿图层

已发布活动的 `ai-fitting.html?activity_id=<活动ID>` 默认支持旋转模特和三档体型。角色、商品池、次数和奖品由该活动决定，翻完第四张吊牌后整套换装。独立多角度练习仍从 `ai-fitting.html?practice=1&turntable=1` 进入。`turntable-hd/index.json` 的 `reviewed` 按体型登记单品通过复查的角度，前端只提供整套搭配共有的角度。缺少侧背素材时，所选搭配仍可在正面试穿。

全部 47 件均支持 0°、90°、180°、270°。整套商品都有已经核对的斜侧素材时，还会提供对应的 45° 间隔视角。打开本地预览后可运行 `node frontend/tests/turntable-wardrobe.cjs` 验证三种体型的 423 个单品侧背画面及代表性叠穿，设置 `STYLE_SLOT_WARDROBE_RECORD_DIR` 可以保存浏览器画面。

侧背素材先按固定素体的 90°、180°、270° 生成单件上身照，来源图保存在 `assets/fit-sources/turntable/`。在上身照核对结构后，提取衣料和配件，按肩、腕、腰、脚踝等位置校准。用 `scripts/register_turntable_review.py` 和 `scripts/register_turntable_footwear.py` 复查裁切及叠穿，确认三种体型下的页面效果后更新 `reviewed`。三种体型目前共用同角度照片的配准图层，合成后按各体型参数投影。

上装和连衣裙用 `scripts/register_turntable_clothing.py` 配准，下装用 `scripts/register_turntable_bottoms.py`。确认透明图层及坐标后，用 `scripts/publish_turntable_layers.py --require-complete <图层描述文件>` 更新清单。

项目包含 47 件可试穿单品。素体穿白色运动背心和包臀运动平角底裤。四件外套各有自己的内搭裁切范围，页面和造型卡共用同一套领口、门襟与下摆边界。粉紫托特包、白色翻盖包和深色拉链包按袖口内侧的轮廓分成前后两层。登记时检查同一片连通像素是否从肩头延伸到包身。手提包的提柄按手指轮廓遮挡。米色开衫的左侧袖口可在 `cardigan-study.html#wrist` 放大对照。

鞋款用商品原图和素体的脚部裁片配准，裁片左上角为 (256, 1232)，右下角为 (768, 1536)。黑色褶面穆勒鞋、黑色搭带包头鞋、奶油色镂空搭扣鞋、咖啡色交叉带平底鞋、姜黄色搭扣便鞋和浅蓝网眼平底鞋的上脚参考保存在 `assets/fit-sources/footwear/<商品键>-views-worn.webp`，从左上到右下依次为正面、左侧、背面和右侧。黑色金属扣乐福鞋和棕色软面乐福鞋复用已核对的正面照与三面照。正面使用 `scripts/register_fitting_layers.py`，侧面和背面使用 `scripts/register_turntable_footwear.py`。`scripts/footwear_mattes.py` 分别提取鞋材和露肤区。每次换鞋时，鞋图和遮挡图一同切换，露跟鞋能显示鞋床以上的袜子，包跟和鞋底能挡住袜色。

新增单品先在商品目录登记来源链接和原图。将商品图与固定素体一起送入生图工具，保存上身照，逐件对照商品款式、朝向、支点及遮挡。通过后才提取单品，并在固定素体上测试单穿、叠穿和脱下。本批 11 件的参考照在 `assets/fit-sources/`，轮廓和对位参数在 `scripts/reviewed_tryons.py`。核对帽子时看帽檐与眉眼的距离。肩包使用酒红色长袖上身参考图 `accessories/<商品键>-sleeved.webp`。在试衣间分别搭配贴身针织衫、开衫和夹克，观察肩带到扣环是否连续、袖子是否压住包的边缘，再核对脱下后前后两层是否清空。

本轮固定姿势的离线校准使用 `scripts/register_fitting_layers.py`，依赖 Pillow、NumPy 和 opencv-python-headless。将对应的透明草稿命名为 `<商品键>-generated.png`，米色开衫参考图命名为 `top15-reference.png`。酒红色插肩针织衫使用 `assets/fit-sources/tops/top6-worn.webp` 的固定模特试穿照，生成时检查两侧肩头与袖口的位置。运行 `python scripts/register_fitting_layers.py 草稿目录 输出目录` 可检查校准衣片，加 `--only top6` 可只处理这件针织衫。核对成品后加 `--publish` 会在整批接缝检查通过后更新清单。下面是独立的在线 API 生成流程。

在项目根目录的 `raw_items/` 中放入 JPG、PNG 或 WebP 原图。文件名使用 `public/assets/items.json` 中的商品键，例如 `top5.jpg` 或 `shoes1.png`，也支持商品 ID 和 SKU。全量运行要求清单内的原图齐全，单件重跑可使用 `--only <商品键>`。

```sh
python -m pip install Pillow
python scripts/generate_assets.py --dry-run
python scripts/generate_assets.py --concurrency 3
# 核对终端列出的上身照后，指定通过审查的单品
python scripts/generate_assets.py --extract-reviewed --only top16
```

全量生成前，在根目录 `.env` 中配置 `FASHN_API_KEY` 和 `FAL_KEY`。脚本将素体和商品图传给 FASHN Try-On Max，并将上身照保存到 `output/try-on-review/`。第二条处理指令使用经过核对的同一张本地图片调用 Fal SAM 3 分割。如果某件商品的分割不准确，可在对应的 `items.json` 条目添加英文 `prompt`，然后用 `--only` 重跑该商品。 [Try-On Max](https://docs.fashn.ai/api-reference/tryon-max) [Fal SAM 3](https://fal.ai/models/fal-ai/sam-3/image/api)

通过画布、透明度和区域检查的 PNG 会保存到 `public/assets/items/`，并逐件更新 `items.json`。生成失败时保留该商品已有的素材，重跑会跳过输入未变且输出仍存在的商品。使用 `--force` 可重新生成。生成后可在试衣间检查服装边缘、头发遮挡与鞋袜贴合。
