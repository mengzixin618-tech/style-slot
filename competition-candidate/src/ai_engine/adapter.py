# -*- coding: utf-8 -*-
"""
Backend plugin adapter implementing the exact docs/AI_ADAPTER.md contract:
  STYLE_SLOT_AI_MODULE=ai_engine.adapter
  - generate(request: dict) -> dict
  - modify(request: dict) -> dict
  - commentary(outfit_items: list, event_theme: str = "黑五狂欢") -> dict

No network call is made on module import; provider/config failures raise HTTP 503 APIError when backend is present.
"""
from typing import Any, Dict, List, Optional

from .commentary import OutfitCommentaryService
from .config_service import AIConfigService
from .llm_client import DeepSeekClient, LLMConfigurationError, LLMProviderError


def _raise_service_unavailable(code: str, message: str) -> None:
    try:
        from backend.engine import APIError  # type: ignore
        raise APIError(503, code, message=message)
    except ImportError:
        pass
    raise LLMProviderError(f"[{code}] {message}")


def _get_service(client: Optional[DeepSeekClient] = None, market_template=None) -> AIConfigService:
    return AIConfigService(llm_client=client or DeepSeekClient(), market_template=market_template)


def generate(request: Dict[str, Any], *, llm_client: Optional[DeepSeekClient] = None, market_template=None) -> Dict[str, Any]:
    """
    Contract:
      request: {"input_text": str, "task_id"?: str}
      returns: {
        "status": "generated" | "blocked" | "clarification_required",
        "config": dict | None,
        "assumptions": list,
        "issues": list,
        "questions": list,
        "manual_edits": [],
        "summary": str,
        "validation": dict,
        "calls": list
      }
    """
    if not isinstance(request, dict):
        raise ValueError("request 必须是对象")
    input_text = request.get("input_text") or request.get("prompt") or ""
    if not isinstance(input_text, str) or not input_text.strip():
        raise ValueError("input_text 必须是非空字符串")

    svc = _get_service(llm_client, market_template)
    try:
        bundle = svc.generate_from_prompt(input_text=input_text.strip(), task_id=request.get("task_id"))
    except LLMConfigurationError as exc:
        _raise_service_unavailable("ai_not_configured", str(exc))
    except LLMProviderError as exc:
        _raise_service_unavailable("ai_provider_error", str(exc))

    eo = bundle["eval_output"]
    cfg = eo.get("config")
    return {
        "status": eo["status"],
        "config": cfg,
        "assumptions": cfg.get("assumptions", []) if isinstance(cfg, dict) else [],
        "issues": eo.get("issues", []),
        "questions": eo.get("questions", []),
        "manual_edits": eo.get("manual_edits", []),
        "summary": bundle.get("summary", ""),
        "validation": bundle["validation"],
        "market_profile": bundle.get("market_profile"),
        "recommended_events": bundle.get("recommended_events", []),
        "calls": bundle.get("calls", []),
    }


def modify(request: Dict[str, Any], *, llm_client: Optional[DeepSeekClient] = None, market_template=None) -> Dict[str, Any]:
    """
    Contract:
      request: {"input_text": str, "base_config": dict, "in_progress"?: bool, "base_task"?: str, "task_id"?: str}
      returns: {
        "status": "modified" | "reused" | "blocked" | "clarification_required",
        "config": dict | None,
        "assumptions": list,
        "changes": list,
        "issues": list,
        "questions": list,
        "manual_edits": [],
        "summary": str,
        "validation": dict,
        "calls": list
      }
    """
    if not isinstance(request, dict):
        raise ValueError("request 必须是对象")
    input_text = request.get("input_text") or request.get("prompt") or ""
    if not isinstance(input_text, str) or not input_text.strip():
        raise ValueError("input_text 必须是非空字符串")
    base_config = request.get("base_config")
    if not isinstance(base_config, dict):
        raise ValueError("base_config 必须是完整的活动配置对象")
    in_progress = request.get("in_progress", False)
    if type(in_progress) is not bool:
        raise ValueError("in_progress 必须是布尔值")

    svc = _get_service(llm_client, market_template)
    try:
        bundle = svc.modify_or_reuse_from_prompt(
            base_config=base_config,
            input_text=input_text.strip(),
            base_task=request.get("base_task"),
            task_id=request.get("task_id"),
            in_progress=in_progress,
        )
    except LLMConfigurationError as exc:
        _raise_service_unavailable("ai_not_configured", str(exc))
    except LLMProviderError as exc:
        _raise_service_unavailable("ai_provider_error", str(exc))

    eo = bundle["eval_output"]
    cfg = eo.get("config")
    return {
        "status": eo["status"],
        "config": cfg,
        "assumptions": cfg.get("assumptions", []) if isinstance(cfg, dict) else [],
        "changes": eo.get("changes", []),
        "issues": eo.get("issues", []),
        "questions": eo.get("questions", []),
        "manual_edits": eo.get("manual_edits", []),
        "summary": bundle.get("summary", ""),
        "validation": bundle["validation"],
        "market_profile": bundle.get("market_profile"),
        "recommended_events": bundle.get("recommended_events", []),
        "calls": bundle.get("calls", []),
    }


def commentary(
    outfit_items: List[Dict[str, Any]],
    event_theme: str = "黑五狂欢",
    timeout_s: float = 3.0,
    locale: str = "zh",
    *,
    llm_client: Optional[DeepSeekClient] = None,
) -> Dict[str, Any]:
    """Generate 3-second bounded outfit commentary in the target locale with automatic preset fallback."""
    svc = OutfitCommentaryService(llm_client=llm_client or DeepSeekClient())
    return svc.generate_from_items(outfit_items, event_theme=event_theme, timeout_s=timeout_s, locale=locale)
