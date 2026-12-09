# 02 建立本地评分基线
```powershell
python scripts/rubric/live.py score-baseline
python scripts/rubric/audit_logs.py
python scripts/rubric/score_ai.py
```

全组重新生成，累计请求 28/150。calls=14 failures=0。独立答案见 docs/AI_SLOT_KEY.md 和 tests/rubric/expected_slots.json。SCORE.md 在本次提交保存每个核对结果。

| 项目 | 输出 |
|---|---|
| AI-01 | 122/122 |
| AI-02 | 11/12 |
| AI-03 | 6/8 |
| AI-04 | 0/4；4 份差异均漏掉 source_prompt |
| AI-05 | 1/2；X01 的 questions 为空 |

本地估分 18.17/25。AI-04 对 changes 完整性的扣分按题估算，官方未公布细项锚点。协议 3.4 只要求 clarification_required 必须追问；团队要求 blocked 也有追问，X01 的团队失分不能直接当作官方失分。申请人提供的答案表原文缺失。
