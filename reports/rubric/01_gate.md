# 01 提交门槛与基线
2026-12-09，在当前工作树执行。首次直接执行下列命令均退出 2：目录 submission/ 不存在。新建空目录后重新执行。

```powershell
python official/04_本地工具/submission_check.py submission/ --inputs official/06_需求评测集/inputs.json
python official/04_本地工具/submission_check.py submission/ --eval-only
```

完整检查 9 × E-DIR-MISSING，分别缺 submission.json、eval_outputs/、ai_log/、stats_snapshots/、design_card.md、evidence.json、screenshots/、src/、checker_report.json。仅评测模式缺 eval_outputs/ 和 ai_log/，共 2 × E-DIR-MISSING。两种模式均 0 W，工具此时尚未检查缺失目录的内容。

```powershell
python scripts/rubric/live.py baseline
python scripts/rubric/audit_logs.py
python scripts/verify_official.py --seed 2026
git check-attr text -- submission/ai_log/G01.json submission/eval_outputs/M04.json
```

基线 14 次真实请求，8 generated、2 modified、2 reused、1 blocked、1 clarification_required。审计输出 calls=14 failures=0。逐对检查 raw_output、调用时间偏移、模型、原文、实际校验与 SHA-256。评测输出及日志使用 wb 写入，git 属性两项均 unset。原版 checker 官方参数 25000 次概率场景有效参与，结论通过。生成后两种提交检查分别为 E-DIR-MISSING × 6（清单、快照、设计卡、证据、截图、源码），以及 E=0 W=0。此轮没有 AI-02 / OPS / evidence 警告。

## G3
```powershell
gitleaks git --log-opts='--all --full-history' --redact=100 .
rg -il 'sk-[A-Za-z0-9_-]{16,}|__chk_|\bchk\b|Christmas|Ramadan|\bEid\b|Easter|Thanksgiving|Diwali|Hanukkah|圣诞|斋月|感恩节|SHEIN|Nike|Adidas|Zara' submission
rg -n -i '__chk_|\bchk\b' ai_engine backend frontend -g '!**/tests/**' -g '!**/pack-vendor/**' -g '*.py' -g '*.js'
rg -n '60%.*30%|加拿大和法国站|头奖库存再追加|复制一份给沙特|都柏林时间' ai_engine/prompts.py
```
gitleaks 8.30.1 输出 16 commits scanned, no leaks found。提交文件命中 checker 自身生成的活动编号。实际服务源码的 checker 特判检索为空。初始仓库没有 src/。真实品牌在当前玩家页、运营台、市场资料、多语文案等源文件出现；validator 中节日与品牌名为拦截词，须和面向用户的展示分别审阅。未修改本地美术。

**P0** 基线 prompts.py 的生成示例出现同一组三个概率和双站点组合；修改示例出现追加的档位及数量、两个指定站点组合以及带城市的具体日期。reference_data.py 的商业节点缺省窗口及 config_service.py 的缺省奖池也与多条公开需求值重合。这些提示会污染现场复核，需移除或用与题目无关的通用补全策略替代。未发现按评测编号分派某个答案；eval_runner 的编号约束用于文件协议。
