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
from typing import Any, Dict, List, Optional

from .config_service import AIConfigService
from .llm_client import DeepSeekClient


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
    eval_dir = os.path.join(submission_dir, "eval_outputs")
    log_dir = os.path.join(submission_dir, "ai_log")
    os.makedirs(eval_dir, exist_ok=True)
    os.makedirs(log_dir, exist_ok=True)

    eval_rel = f"eval_outputs/{task_id}.json"
    log_rel = f"ai_log/{task_id}.json"
    eval_path = os.path.join(submission_dir, "eval_outputs", f"{task_id}.json")
    log_path = os.path.join(submission_dir, "ai_log", f"{task_id}.json")

    eval_payload = dict(result_bundle["eval_output"])
    eval_payload["task_id"] = task_id
    eval_payload["input_text"] = input_text
    eval_payload["log_ref"] = log_rel
    eval_payload.setdefault("manual_edits", [])

    eval_bytes = (json.dumps(eval_payload, ensure_ascii=False, indent=2) + "\n").encode("utf-8")
    with open(eval_path, "wb") as f:
        f.write(eval_bytes)

    sha256_hex = hashlib.sha256(eval_bytes).hexdigest()

    val = result_bundle.get("validation") or {"passed": True, "errors": []}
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
    log_bytes = (json.dumps(log_payload, ensure_ascii=False, indent=2) + "\n").encode("utf-8")
    with open(log_path, "wb") as f:
        f.write(log_bytes)

    return {"eval_path": eval_path, "log_path": log_path, "sha256": sha256_hex}


def run_evaluation_suite(
    inputs_json_path: str,
    submission_dir: str,
    only_tasks: Optional[List[str]] = None,
    llm_client: Optional[DeepSeekClient] = None,
) -> List[Dict[str, Any]]:
    """按 G -> M -> X 顺序依次执行评测集任务并落盘。"""
    with open(inputs_json_path, "r", encoding="utf-8") as f:
        tasks: List[Dict[str, Any]] = json.load(f)

    service = AIConfigService(llm_client=llm_client)
    generated_configs: Dict[str, Dict[str, Any]] = {}

    # 预加载已落盘的 G 类结果（便于单独重跑某条 M 类任务）
    eval_dir = os.path.join(submission_dir, "eval_outputs")
    if os.path.isdir(eval_dir):
        for fn in os.listdir(eval_dir):
            if fn.startswith("G") and fn.endswith(".json"):
                tid = fn[:-5]
                try:
                    with open(os.path.join(eval_dir, fn), "r", encoding="utf-8") as gf:
                        g_obj = json.load(gf)
                    if isinstance(g_obj.get("config"), dict):
                        generated_configs[tid] = g_obj["config"]
                except Exception:
                    pass

    summary_rows: List[Dict[str, Any]] = []
    target_set = set(only_tasks) if only_tasks else None

    for item in tasks:
        tid = item["task_id"]
        if target_set and tid not in target_set:
            continue

        text = item["input_text"]
        print(f"[Eval] Running {tid}: {text[:42]}...")

        if tid.startswith("M"):
            base_tid = item["base_task"]
            in_prog = bool(item.get("in_progress", False))
            base_cfg = generated_configs.get(base_tid)
            if not base_cfg:
                raise RuntimeError(f"执行 {tid} 需要先具备基准任务 {base_tid} 的配置结果")
            bundle = service.modify_or_reuse_from_prompt(
                base_config=base_cfg,
                input_text=text,
                base_task=base_tid,
                task_id=tid,
                in_progress=in_prog,
            )
        else:
            bundle = service.generate_from_prompt(input_text=text, task_id=tid)
            if bundle["eval_output"].get("status") == "generated" and isinstance(bundle["eval_output"].get("config"), dict):
                generated_configs[tid] = bundle["eval_output"]["config"]

        file_info = write_eval_and_log(submission_dir, tid, text, bundle)
        status = bundle["eval_output"]["status"]
        print(f"  -> {tid} done | status={status} | sha256={file_info['sha256'][:12]}...")
        summary_rows.append({
            "task_id": tid,
            "status": status,
            "sha256": file_info["sha256"],
        })

    return summary_rows


def main() -> None:
    parser = argparse.ArgumentParser(description="运行 O4 初赛 14 条公开评测需求集并生成日志")
    parser.add_argument("--inputs", required=True, help="06_需求评测集/inputs.json 路径")
    parser.add_argument("--submission", required=True, help="submission 提交目录路径")
    parser.add_argument("--tasks", nargs="*", help="可选：仅运行指定 task_id，例如 G01 M01 X01")
    args = parser.parse_args()

    run_evaluation_suite(
        inputs_json_path=args.inputs,
        submission_dir=args.submission,
        only_tasks=args.tasks,
    )


if __name__ == "__main__":
    main()
