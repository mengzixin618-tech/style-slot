# 03 生成及局部修改修复

移除基线提示词中的题目组合；生成和受控修改分别使用协议字段、站点表、稀疏 patch。M 保留基准，仅执行变更；输出完整差异（含 source_prompt 与联动 assumptions）。范围检测覆盖数字变体和时间保留措辞，站点名和货币中的城市名不再当作明说时区。补全时间缺省使用通用一周窗口；缺奖品使用积分，按补全记录。修复了一次本地自评误报：葡语 R$ 被误识为美元，现按 BRL 比较。

```powershell
python -m unittest discover -s tests -p test_ai_engine.py
python scripts/rubric/live.py release-candidate
python scripts/rubric/snapshots.py
python scripts/rubric/audit_logs.py
python scripts/rubric/score_ai.py
python official/04_本地工具/submission_check.py submission/ --inputs official/06_需求评测集/inputs.json
python official/04_本地工具/submission_check.py submission/ --eval-only
```

14 项原有单测通过。真实候选批次 14/14，累计 70 次。原文、哈希和调用日志 14/14。分项 122/122、12/12、8/8、4/4、2/2，按当前本地口径 25/25。仅评测 E=0 W=0；完整 E-DIR-MISSING × 5（清单、设计卡、证据、截图、源码），W=0。两份快照来自隔离 HTTP 服务，以基准配置参与 100 次，并在运行中发布 M 的修改，完整响应见 stats_snapshots/。没有调用 reset 或重新启动服务。

仓库已有 tests/test_ai_engine.py 的离线 stub 还按固定示例分派返回值（P0 若被误用在参赛生成路径）。它只做单测，不随提交源包发布。实际生成没有加载该 stub。测试断言已更新为要求披露完整 changes。
