# -*- coding: utf-8 -*-
"""
初赛评测需求集（06_需求评测集/inputs.json）14 条自动化批量运行与日志哈希签发器。
严格按照《执行与评分协议 V1.3》第 3、4 节生成：
  - submission/eval_outputs/<task_id>.json
  - submission/ai_log/<task_id>.json（含与输出文件逐字节一致的 64 位小写 SHA-256）
"""
import argparse
import hashlib
import json
import os
import re
from pathlib import Path
from typing import Any, Dict, List, Optional

from .config_service import AIConfigService
from .llm_client import DeepSeekClient, LLMConfigurationError, LLMProviderError


STATUS_BY_KIND = {"G": ("generated",), "M": ("modified", "reused"), "X": ("blocked", "clarification_required")}
TASK_ID = re.compile(r"(?:G0[1-8]|M0[1-4]|X0[1-2])")


def write_eval_and_log(
    submission_dir: str,
    task_id: str,
    input_text: str,
    result_bundle: Dict[str, Any],
) -> Dict[str, str]:
    """
    将单条评测输出落盘到 eval_outputs/<task_id>.json，计算精确字节级 SHA-256，
    再写出对应的 ai_log/<task_id>.json，确保哈希 100% 匹配。
    """
    if not TASK_ID.fullmatch(task_id):
        raise ValueError("未知评测任务编号")

    eval_rel = f"eval_outputs/{task_id}.json"
    log_rel = f"ai_log/{task_id}.json"
    eval_path = os.path.join(submission_dir, "eval_outputs", f"{task_id}.json")
    log_path = os.path.join(submission_dir, "ai_log", f"{task_id}.json")

    eval_payload = dict(result_bundle["eval_output"])
    eval_payload["task_id"] = task_id
    eval_payload["input_text"] = input_text
    eval_payload["log_ref"] = log_rel
    eval_payload.setdefault("manual_edits", [])

    eval_bytes = (json.dumps(eval_payload, ensure_ascii=False, indent=2, allow_nan=False) + "\n").encode("utf-8")
    sha256_hex = hashlib.sha256(eval_bytes).hexdigest()

    val = result_bundle["validation"]
    log_payload = {
        "task_id": task_id,
        "input_text": input_text,
        "calls": result_bundle.get("calls") or [],
        "validation": {
            "passed": bool(val.get("passed", False)),
            "errors": list(val.get("errors") or []),
        },
        "output_file": eval_rel,
        "output_sha256": sha256_hex,
    }
    log_bytes = (json.dumps(log_payload, ensure_ascii=False, indent=2, allow_nan=False) + "\n").encode("utf-8")
    os.makedirs(os.path.dirname(eval_path), exist_ok=True)
    os.makedirs(os.path.dirname(log_path), exist_ok=True)
    with open(eval_path, "wb") as f:
        f.write(eval_bytes)
    with open(log_path, "wb") as f:
        f.write(log_bytes)

    return {"eval_path": eval_path, "log_path": log_path, "sha256": sha256_hex}


def _read_tasks(path: str) -> Dict[str, Dict[str, Any]]:
    with open(path, "r", encoding="utf-8-sig") as stream:
        rows = json.load(stream)
    if not isinstance(rows, list) or not rows:
        raise ValueError("需求集必须是非空任务数组")
    tasks = {}
    for item in rows:
        if not isinstance(item, dict) or not isinstance(item.get("task_id"), str) or not TASK_ID.fullmatch(item["task_id"]):
            raise ValueError("需求集包含无效的任务编号")
        task_id = item["task_id"]
        if task_id in tasks or not isinstance(item.get("input_text"), str) or not item["input_text"].strip():
            raise ValueError(f"{task_id} 重复或缺少需求原文")
        tasks[task_id] = item
    for task_id, item in tasks.items():
        if task_id.startswith("M"):
            base_task = item.get("base_task")
            if not isinstance(base_task, str) or base_task not in tasks or not base_task.startswith("G"):
                raise ValueError(f"{task_id} 缺少有效的 G 类基准任务")
    return tasks


def _cached_baseline(submission_dir: str, item: Dict[str, Any]) -> Optional[Dict[str, Any]]:
    task_id = item["task_id"]
    root = Path(submission_dir)
    output_file = f"eval_outputs/{task_id}.json"
    log_file = f"ai_log/{task_id}.json"
    try:
        raw = (root / output_file).read_bytes()
        output = json.loads(raw)
        log = json.loads((root / log_file).read_bytes())
    except (OSError, ValueError):
        return None
    if not isinstance(output, dict) or not isinstance(log, dict):
        return None
    validation = log.get("validation")
    if (output.get("task_id") == log.get("task_id") == task_id and
            output.get("input_text") == log.get("input_text") == item["input_text"] and
            output.get("status") == "generated" and output.get("log_ref") == log_file and
            log.get("output_file") == output_file and log.get("output_sha256") == hashlib.sha256(raw).hexdigest() and
            isinstance(log.get("calls"), list) and log["calls"] and
            isinstance(validation, dict) and validation.get("passed") is True and isinstance(output.get("config"), dict)):
        return output["config"]
    return None


def _failed_bundle(item: Dict[str, Any], errors: List[str], calls: List[Dict[str, Any]]) -> Dict[str, Any]:
    output = {"status": "failed", "config": None, "manual_edits": []}
    if "base_task" in item:
        output.update(base_task=item["base_task"], changes=[])
    return {"eval_output": output, "validation": {"passed": False, "errors": errors}, "calls": calls}


def run_evaluation_suite(
    inputs_json_path: str,
    submission_dir: str,
    only_tasks: Optional[List[str]] = None,
    llm_client: Optional[DeepSeekClient] = None,
) -> List[Dict[str, Any]]:
    """按 G -> M -> X 顺序依次执行评测集任务并落盘。"""
    tasks = _read_tasks(inputs_json_path)
    target_set = set(tasks if only_tasks is None else only_tasks)
    if not target_set or not target_set <= tasks.keys():
        raise ValueError("--tasks 必须指定需求集中的任务编号")
    client = llm_client if llm_client is not None else DeepSeekClient()
    if not client.is_configured:
        raise LLMConfigurationError("未配置 DEEPSEEK_API_KEY，尚未运行模型评测")
    service = AIConfigService(llm_client=client)
    generated_configs: Dict[str, Dict[str, Any]] = {}
    summary_rows: List[Dict[str, Any]] = []

    for tid in sorted(target_set):
        item = tasks[tid]
        text = item["input_text"]
        print(f"[Eval] Running {tid}: {text[:42]}...")

        calls: List[Dict[str, Any]] = []
        try:
            if tid.startswith("M"):
                base_tid = item["base_task"]
                base_cfg = generated_configs.get(base_tid)
                if base_tid not in target_set:
                    base_cfg = _cached_baseline(submission_dir, tasks[base_tid])
                if base_cfg is None:
                    bundle = _failed_bundle(item, [f"基准任务 {base_tid} 没有可验证的生成结果"], calls)
                else:
                    bundle = service.modify_or_reuse_from_prompt(
                        base_config=base_cfg, input_text=text, base_task=base_tid, task_id=tid,
                        in_progress=item.get("in_progress") is True, call_logs=calls,
                    )
            else:
                bundle = service.generate_from_prompt(input_text=text, task_id=tid, call_logs=calls)
            status = bundle["eval_output"]["status"]
            if status != "failed" and status not in STATUS_BY_KIND[tid[0]]:
                errors = bundle["validation"].get("errors") or [f"模型输出状态 {status} 不满足该任务要求"]
                bundle = _failed_bundle(item, errors, bundle["calls"])
        except LLMProviderError as exc:
            bundle = _failed_bundle(item, [str(exc)], exc.calls or calls)
        except (AttributeError, KeyError, OverflowError, TypeError, ValueError) as exc:
            bundle = _failed_bundle(item, [f"模型输出无法转换为有效配置（{type(exc).__name__}）"], calls)

        file_info = write_eval_and_log(submission_dir, tid, text, bundle)
        status = bundle["eval_output"]["status"]
        if status == "generated":
            generated_configs[tid] = bundle["eval_output"]["config"]
        print(f"  -> {tid} done | status={status} | sha256={file_info['sha256'][:12]}...")
        summary_rows.append({
            "task_id": tid,
            "status": status,
            "sha256": file_info["sha256"],
            "model_calls": len(bundle["calls"]),
        })

    return summary_rows


def main() -> int:
    parser = argparse.ArgumentParser(description="运行 O4 初赛 14 条公开评测需求集并生成日志")
    parser.add_argument("--inputs", required=True, help="06_需求评测集/inputs.json 路径")
    parser.add_argument("--submission", required=True, help="submission 提交目录路径")
    parser.add_argument("--tasks", nargs="+", help="可选：仅运行指定 task_id，例如 G01 M01 X01")
    args = parser.parse_args()

    try:
        report = run_evaluation_suite(args.inputs, args.submission, only_tasks=args.tasks)
    except (LLMConfigurationError, OSError, ValueError) as exc:
        parser.exit(2, f"评测未能运行：{exc}\n")
    failed = sum(row["status"] == "failed" for row in report)
    print(f"[Eval] 完成 {len(report) - failed}/{len(report)} 项，{failed} 项未完成。")
    return int(failed > 0)


if __name__ == "__main__":
    raise SystemExit(main())
