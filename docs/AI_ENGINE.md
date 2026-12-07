# AI 配置引擎与穿搭点评模块（ai_engine）

本模块实现 `docs/AI_ADAPTER.md` 规定的接入契约，基于 **Python 标准库（`urllib.request`、`json`、`zoneinfo`）** 构建，无额外重型第三方框架依赖。

## 1. 接入主后端启动方式

在项目根目录的本地 `.env` 或启动进程的环境变量中配置 DeepSeek。Git 会忽略 `.env`，新检出仓库时需要在本机重新配置。

```env
DEEPSEEK_API_KEY=你的密钥
DEEPSEEK_BASE_URL=https://api.deepseek.com
DEEPSEEK_MODEL=deepseek-flash
```

接口地址和模型已有默认值，本地一般只需填写密钥。[DeepSeek API 文档](https://api-docs.deepseek.com/)

`python frontend/serve.py` 会挂载 AI 模块。单独启动 `backend.server` 时，在启动进程的环境变量中设置 `STYLE_SLOT_AI_MODULE=ai_engine.adapter`。挂载后可调用以下接口。
* `POST /api/admin/ai/generate` → 调用 `ai_engine.adapter.generate(request)`
* `POST /api/admin/ai/modify` → 调用 `ai_engine.adapter.modify(request)`

## 2. 核心设计要点

* **8 种官方标准玩法 + `style_slot` 全兼容**：支持 `wheel`、`scratch`、`checkin`、`group_buy`、`quiz`、`mystery_box`、`calendar`、`assist` 与 `style_slot`。
* **确定性校准与双层把关**：
  * 站点代码与法定币种严格按 ISO 3166 / ISO 4217 标准校准（含 `UK -> GB`、`KSA -> SA`、`MENA -> USD`）。
  * 时间窗口由 `zoneinfo` 自动计算当期准确的夏/冬令时 RFC 3339 偏移量。
  * `assumptions` 仅声明原文未明说的必填字段，自动排除已明说槽位。
  * 进行中热修改（`in_progress=True`）自动拦截变更 `region`、`timezone`、`reset_period` 或删改既有奖品权益的危险操作。
  * 跨站点复用（`reused`）自动生成新 `activity_id` 并输出精确下标的 `changes`。
* **本地运行 14 条公开评测集**：
  准备好本地 `official/` 资料包后，运行：
  ```bash
  python -m ai_engine.eval_runner --inputs official/06_需求评测集/inputs.json --submission submission/
  ```
  运行需要有效的模型密钥，并生成 `eval_outputs/G01..X02.json` 与字节级 `output_sha256` 一致的 `ai_log/G01..X02.json`。
