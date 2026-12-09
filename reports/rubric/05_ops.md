# 05 运营功能与证据

使用 Playwright MCP 对隔离的当前工作台执行真实 UI 操作。端口 5197/8097 连接隔离内存库。没有复用或重置日常演示进程。录制中的最终视频留给队员填写。

| 项目 | 操作与观测 | 证据 / 缺口 |
|---|---|---|
| OPS-01 | studio/compose 返回法国活动草稿；预览标明尚未校验。校验后点击确认发布，接口返回 V1。 | OPS-01_draft.png；官方还需视频 |
| OPS-02 | 概率 88 + 15 = 103%，校验被拦，工作台提示“所有奖档的中奖概率合计不能超过 100%”。 | OPS-02_blocked.png |
| OPS-03 | 展开建议理由与待确认项，能看到模板默认、明确指定的语言及缺少的排期、概率和库存。 | OPS-03_defaults.png |
| OPS-04 | “改为每人每天3次，其他不变”产生字段变化 2 → 3。较长表述“把每人每天基础参与次数上限改为3次”在当前工作台要求澄清。 | OPS-04_limits.png；工作台 compose 与评测引擎入口不同 |
| OPS-05 | 真实用户 rubric_demo_1 的已用次数 1 → 1、剩余 1 → 2、COUPON_2 和 play_id 保持；工作台统计 1 人 / 1 次 / 1 奖。 | OPS-05_published_stats.png、M02 快照；视频需同屏显示同一用户 |
| OPS-06 | 从 V2 选择回滚至 V1，得到 V3；历史标出回滚目标。 | OPS-06_rollback.png；官方还需视频 |
| OPS-07 | 法国活动复用到英国，fr-FR→en-GB、EUR→GBP、Europe/Paris→Europe/London；本地金额和有效期有待运营确认。 | OPS-07_GB.png、OPS-07_GBP_currency.png |
| OPS-08 | 人话规则展示 2 次/日、最多 1 次中奖、好友助力与巴黎零点恢复。 | OPS-08_rules.png |
| CX-E12 | 法语草稿展示候选券；真实未中奖一轮显示“Aucun bon cette fois.”并生成搭配建议。 | CX-E12_copy.png、CX-E05_no_coupon.png |

操作复现与拟定时间段见 video_script.md。脚本截屏经核对后写入 evidence.json。协议 6.2 规定 screenshot/code 使用 path，video 使用成片 ref。待录内容尚无真实时间码。

```powershell
python scripts/rubric/gates.py
python official/04_本地工具/submission_check.py submission/ --inputs official/06_需求评测集/inputs.json
gitleaks dir --redact=100 submission/
```

路径核对输出 21 个文件引用、0 个无效路径。官方资料哈希核对 80 个文件、0 个变化。gitleaks 对提交目录扫描 128.12 MB，no leaks found。正则曾在 glTF 的 base64 几何缓冲区中不区分大小写地匹配了 AKIA；人工核实了 buffers[0].uri 的数据格式。扫描清单见 G3.md。

当前完整自检 3 × E-SUB-FIELD：team、deliverables.report、deliverables.video 留空并在 pending_fields 中注明负责人。4 × W-EVID-MISSING：CX-E03 剩余次数与接口同屏、CX-E09 服务错误及恢复、CX-E10 等待时禁止重复参与、CR-02 原创玩法，均需真实视频。OPS-01/05/06 已填辅助截图，官方视频仍缺，工具不会替评委审查证据类型。
