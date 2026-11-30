# AI 同学接入后端

后端负责执行和持久化；AI 模块负责产生草稿，禁止直接写数据库或调用 `/api/reset`。同一进程中只需提供两个同步函数，接口不绑定模型供应商。

在仓库新建 `ai_engine/adapter.py` 与 `ai_engine/__init__.py`：

```python
def generate(request: dict) -> dict:
    # request: {input_text: str}
    # 实际模型调用、确定性后处理和原始日志记录由你实现
    return engine.generate(request['input_text'])

def modify(request: dict) -> dict:
    # request: {input_text: str, base_config: dict, in_progress: bool}
    return engine.modify(request['input_text'], request['base_config'],
                         in_progress=request.get('in_progress', False))
```

以上是函数契约示意，`engine` 指同学乙自己实现的引擎，不是已完成的模型代码。设置 `STYLE_SLOT_AI_MODULE=ai_engine.adapter` 后重启即可接入。模块导入时不要发网络请求；每次模型调用需设总超时并捕获提供商故障。

输出采用官方 `status/config/assumptions/changes/issues/questions/manual_edits` 结构，可附加 `summary`；成功 config 必须是完整官方字段。后端再次确定性校验；未通过返回 400，永不自动发布。`blocked` 和 `clarification_required` 必须 `config=null`，运营不应显示可发布按钮。没有模块时 HTTP 503 `ai_not_configured`，禁止以静态模板假称模型生成。

AI 模块生成跨站复用时采用新的 activity_id。同 ID 热更新允许调整概率、参与上限、库存等，保留历史；不允许改变 reset_period、时区或站点来绕过限制，也不允许删除旧奖品或改变其 reward。回滚到旧库存若小于已发数量会返回 409，应先修正配置，而不是追回已发奖品。

穿搭点评目前明确使用 `preset`。如接入实时点评，应以 `PlayRecord.outfit_items` 为输入，3 秒超时，失败返回原预设文案；只更新文案，不触发第二次抽奖，不改变原 play_id、奖品与剩余次数。接口扩展前请更新契约。不能让外部模型网络阻塞发奖事务；不得把内部 Key 写进日志。

M02 证据需要先用 G07 配置在开放时间内产生至少 100 次成功参与，读取 `/api/stats` 保存 before；通过 publish（带 expected_version）更新；再读取并保存 after。检查 total_draws、unique_users、issued 严格不变。不要使用 reset 做热更新，也不要用手工构造的统计快照充当运行证据。当前后端测试含同语义的 120 次保留性验证，但并非 G07/M02 正式提交证据。
