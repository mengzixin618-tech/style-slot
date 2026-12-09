# 06 最终验签与冻结判定

**配置已定稿，整包未冻结。** 六步分别提交到当前工作分支。未打 tag。保留当前磁盘上的美术版本，其他正在进行的工作树改动没有被还原。提交副本含玩家页和运营台现有品牌及节日展示，G3 风险待处理。

## 最后一轮

```powershell
python scripts/rubric/live.py final
python scripts/rubric/snapshots.py
python scripts/rubric/audit_logs.py
python scripts/rubric/score_ai.py
python official/04_本地工具/submission_check.py submission/ --inputs official/06_需求评测集/inputs.json --out reports/rubric/final_full.json
python official/04_本地工具/submission_check.py submission/ --eval-only --out reports/rubric/final_eval.json
python scripts/rubric/gates.py
python -m unittest discover -s tests
```

最后一次真实生成得到 8 generated、2 modified、2 reused、1 blocked、1 clarification_required。审计 calls=14 failures=0；manual_edits 合计 0。Git 暂存的两类文件与相应磁盘字节完全一致，每个已签发哈希匹配（14/14）。最终 AI-01 116/116；AI-02 12/12；AI-03 12/12；AI-04 4/4；AI-05 2/2。按自推导答案估分 25/25。88 个单元测试全部通过。期望值和估分均由团队侧推导，实际判分由评委决定。

最后一轮 M02 快照中，成功参与 100 → 100、用户 100 → 100，两档 issued 分别保持 9 和 22，库存分别为 200 和 1000。同一用户已用 1 → 1、剩余 0 → 1。快照取自两次 GET /api/stats，中间通过发布接口更新配置。独立从提交包加载服务，官方普通参数和 --audit（seed=7319）都退出 0。命令：python tmp/rubric/package_check.py；输出 packaged server audit False/True exit 0 report.pass True。普通报告在 submission/checker_report.json。

## 真实调用账本

```powershell
python -c "import sqlite3; print(sqlite3.connect('tmp/rubric/calls.db').execute('select phase,count(*) from calls group by phase').fetchall())"
```

| 环节 | 请求数 |
|---|---:|
| baseline / score-baseline / fix / precise / release-candidate 五组 | 70 |
| syn / num / site 各 14 条 | 42 |
| repeat-2 / repeat-3 各 8 条（第一轮复用独立的 release-candidate） | 16 |
| studio，包括现场演练的模型请求 | 5 |
| recheck-site / recheck-syn / recheck-num | 3 |
| final | 14 |
| 合计 | **150** |

账本按网络请求发出前计数，额度已用完。变体原始输出、响应与哈希归档在 regression_logs.zip。对 ai_log 及归档执行密钥原文的内存精确比对，结果分别为 0、0；没有输出密钥。扫描命令见 01_gate.md 和 05_ops.md。官方清单 80 个文件 SHA-256 均匹配。

## 完整提交的剩余项

- 仅评测模式 E=0、W=0。含原文的完整模式 E=3、W=4；其中没有评测输出、日志或统计快照问题。
- E-SUB-FIELD × 3：submission.json 的 team、deliverables.report、deliverables.video 按队员要求留空，有 pending_fields 填写说明。
- W-EVID-MISSING × 4：CX-E03、CX-E09、CX-E10、CR-02。最终视频尚待录制；OPS-01、OPS-05、OPS-06 的辅助截图已提交，仍须将成片时间码加入 evidence.json。
- 18 张真实截图；21 个证据文件引用存在。G3 对文本有 199 行品牌候选、47 行节日候选；这两个数字含重叠的拦截词表和资料引用。可见界面的 SHEIN 标识和运营节点字样另需处置。两处 checker 标识仅在官方生成的 checker_report.json。
- 录制时间安排在 video_script.md；CR-04 记录在 submission/AI协作记录.md。原始资料未附手写“答案表”正文，因此独立推导的 docs/AI_SLOT_KEY.md 替代它，并在 1.4、1.6 对排序和默认语言的处理上保留可复查的依据。

## 最终历史扫描

命令 `gitleaks git --log-opts='--all --full-history -m' --redact=100 --no-banner .`。扫描覆盖本地所有引用、完整历史及合并差异。工具输出 `25 commits scanned`、`scanned ~12509176 bytes`、`no leaks found`。本次候选文件签发后通过 `git diff --exit-code HEAD -- submission/eval_outputs submission/ai_log` 检查，两类目录均无差异。
