# 全球试衣台与商品 3D 工作流

## 试玩

从仓库根目录运行 `python frontend/serve.py --demo`，打开 http://127.0.0.1:5174/ 。独立演示可选美国、法国、日本、墨西哥、澳大利亚或阿联酋，同时可单独选择英语、简体中文、法语、西语、日语或阿语。切换站点会更换首屏搭配和活动权益币种。赛题虚构商品价格来自 USD 目录。接入游戏 API 时，站点和活动规则由当前活动配置决定。

点击造型里的单品或下方衣橱卡片，打开商品详情、收藏商品或切换试穿。试穿同类别商品后，其余商品保持原搭配。摇出穿搭继续走既有开奖流程。已保存的造型记录包含模特、配饰及后来试穿的单品。

## Blender 人物与换装

试衣间会按当前选择载入 Mei、Aisha 或 Kenji 的 Blender 导出模型。每个人的脸、头发、颈部、手臂和手来自同一个授权人物，固定在同一个站姿。换上短袖或长袖时，网页会同步更换与袖长配套的露肤网格。每件衣服、每双鞋和每组配饰都按模特分别定位。游戏、商品卡和分享图使用相同的模型及材质。

在试衣间选择「手部与袖口」可以放大看袖缘、手腕和手指。点击耳饰会把镜头移到耳侧，选择「脸部与配饰」可回到人像近景。左右拖动或用方向键旋转，使用加减按钮缩放。也可用地址参数 `view=face` 或 `view=hand` 直接打开对应近景。Mei 保留了样角原有的 2048 × 2048 面部颜色、法线、粗糙度与发片纹理。浏览器播放只需 WebGL 2，组员安装 Blender 后可以继续编辑源模型。

### 重新导出

使用 Blender 4.5 LTS。准备三份完整的授权人物文件 `mei.glb`、`aisha.glb` 和 `kenji.glb`，放入同一个目录。人物来源为 Microsoft Rocketbox 的 Avatar Studio 版本，使用须保留仓库 `frontend/assets/legal/` 下的两份 MIT 许可。运行时使用的 Three.js 许可在 `frontend/assets/vendor/LICENSE`。衣鞋和装饰品依据赛题的虚构商品描述制作。

在仓库根目录运行以下命令。将输入目录替换为本机完整人物所在目录。

```powershell
blender --background --python scripts/blender_atelier.py -- --source "D:/Monash/Shein/建模/Atelier-Sources" --output frontend/assets/atelier --blend Style-Slot-Atelier.blend
```

命令会生成三份可编辑的 Blender 工程。主文件展示 Mei，另外两个文件带 `-aisha`、`-kenji` 后缀。打开后在右上角的大纲视图展开集合，按商品编号切换可见性。长袖衬衫配 `Skin | shirt`，短袖款配 `Skin | tee`。纹理已嵌入工程。

模型位于 `frontend/assets/atelier/`。其中的相机位置以各人物自己的眼、手、脚等位置为依据。网页按 GLB 网格携带的 `slot` 和 `item` 属性选择单品，用上衣的 `skin` 属性匹配手臂。修改 GLB 后，在本地试玩里检查正侧背、袖口、鞋口及配饰落点。启动独立试玩并在 Node 环境中提供 Playwright 后，可运行 `node scripts/render_atelier.cjs` 从新模型重新导出 23 张商品图和人物预览图。

## 从图片生成候选 GLB

适用输入为同一件商品的孤立正面、侧面和可选背面透明 PNG。采集时使用一致的站立方向与底线，侧面图的商品正面朝右。尽量使用长焦或正交图，保留完整轮廓，并测量实际宽、高、厚。当前支持从多个方向的剪影相交重建粗网格，将图中的颜色投到表面并输出尺寸和来源记录。

```powershell
python -m pip install numpy pillow
python scripts/product_image_to_glb.py --sku C028-study --front front.png --side side.png --back back.png --width 11 --height 18 --depth 25 --output draft-assets
```

尺寸单位为厘米。命令会输出 `C028-study.glb` 和状态为 `draft` 的 JSON。用本地服务打开 `/asset-review.html`，选择 GLB 文件，拖动检查正侧背轮廓。也可直接加载页面附带的短靴草稿，查看用来验证流程的合成示例图。GLB 可导入 Blender 修整拓扑、接缝、材质和附件位置。要挂到模特上，还需逐体型核对尺码、定位、遮挡及贴合。

剪影相交比较适合鞋和有稳定轮廓的配饰。服装图的平铺或上身姿势会改变外轮廓。布料厚度、松量、纸样、褶皱和被挡住的部位需要商品资料与人工修整。单张营销图可用于原创版型参考。当前目录只提供样例描述，因此这版的商品属于虚构造型演示。用真实授权素材开展后续还原时，建议把一张未参与生成的斜角照片作为验收对照，并校验腰头、门襟、鞋底等可核实结构。
