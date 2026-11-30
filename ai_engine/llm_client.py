# -*- coding: utf-8 -*-
"""
Zero-dependency DeepSeek HTTP client using Python standard library (urllib.request).
No network call is made at import time; every request enforces an explicit timeout.
"""
import json
import os
import re
import urllib.error
import urllib.request
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple

from .reference_data import REPO_ROOT, current_iso_now


class LLMConfigurationError(RuntimeError):
    """Raised when DEEPSEEK_API_KEY is missing."""


class LLMProviderError(RuntimeError):
    """Raised when the upstream model API times out or returns an error."""


def _load_local_dotenv() -> None:
    """Lightweight stdlib .env loader (does not overwrite existing environment variables)."""
    for cand in (REPO_ROOT / ".env", Path.cwd() / ".env"):
        if cand.is_file():
            try:
                for raw_line in cand.read_text(encoding="utf-8").splitlines():
                    line = raw_line.strip()
                    if not line or line.startswith("#") or "=" not in line:
                        continue
                    k, v = line.split("=", 1)
                    key = k.strip()
                    val = v.strip().strip('"').strip("'")
                    if key and key not in os.environ:
                        os.environ[key] = val
            except OSError:
                pass
            break


def strip_json_fence(raw_text: str) -> str:
    text = raw_text.strip()
    if text.startswith("```"):
        text = re.sub(r"^```(?:json)?\s*", "", text, flags=re.IGNORECASE)
        text = re.sub(r"\s*```$", "", text)
    return text.strip()


class DeepSeekClient:
    """OpenAI-compatible JSON client implemented purely with stdlib urllib.request."""

    def __init__(
        self,
        api_key: Optional[str] = None,
        base_url: Optional[str] = None,
        model: Optional[str] = None,
    ) -> None:
        _load_local_dotenv()
        self._explicit_key = api_key
        self._explicit_url = base_url
        self._explicit_model = model

    @property
    def api_key(self) -> str:
        if self._explicit_key is not None:
            return self._explicit_key.strip()
        return (os.environ.get("DEEPSEEK_API_KEY") or "").strip()

    @property
    def base_url(self) -> str:
        raw = self._explicit_url or os.environ.get("DEEPSEEK_BASE_URL") or "https://api.deepseek.com"
        return raw.strip().rstrip("/")

    @property
    def model(self) -> str:
        raw = self._explicit_model or os.environ.get("DEEPSEEK_MODEL") or "deepseek-chat"
        return raw.strip()

    @property
    def is_configured(self) -> bool:
        return bool(self.api_key)

    def _post_completions(self, payload: Dict[str, Any], timeout_s: float) -> Dict[str, Any]:
        if not self.api_key:
            raise LLMConfigurationError("未配置环境变量 DEEPSEEK_API_KEY")

        endpoint = self.base_url
        if not endpoint.endswith("/chat/completions"):
            endpoint = f"{endpoint}/chat/completions"

        data = json.dumps(payload, ensure_ascii=False).encode("utf-8")
        req = urllib.request.Request(
            endpoint,
            data=data,
            method="POST",
            headers={
                "Content-Type": "application/json; charset=utf-8",
                "Authorization": f"Bearer {self.api_key}",
                "Accept": "application/json",
            },
        )
        try:
            with urllib.request.urlopen(req, timeout=timeout_s) as resp:
                raw_bytes = resp.read()
            return json.loads(raw_bytes.decode("utf-8"))
        except urllib.error.HTTPError as exc:
            err_body = ""
            try:
                err_body = exc.read().decode("utf-8", errors="replace")[:300]
            except Exception:
                pass
            raise LLMProviderError(f"模型接口返回 HTTP {exc.code}: {err_body}") from exc
        except (urllib.error.URLError, TimeoutError, OSError, ValueError) as exc:
            raise LLMProviderError(f"模型接口请求失败或超时: {exc}") from exc

    def chat_json(
        self,
        system_prompt: str,
        user_prompt: str,
        call_logs: Optional[List[Dict[str, Any]]] = None,
        temperature: float = 0.0,
        max_tokens: int = 2600,
        timeout_s: float = 35.0,
    ) -> Tuple[Dict[str, Any], List[Dict[str, Any]]]:
        logs = call_logs if call_logs is not None else []
        messages = [
            {"role": "system", "content": system_prompt},
            {"role": "user", "content": user_prompt},
        ]

        for attempt in range(2):
            called_at = current_iso_now()
            body = {
                "model": self.model,
                "messages": messages,
                "temperature": temperature,
                "max_tokens": max_tokens,
                "response_format": {"type": "json_object"},
            }
            resp = self._post_completions(body, timeout_s=timeout_s)
            choices = resp.get("choices") or []
            raw_content = ((choices[0].get("message") or {}).get("content") or "") if choices else ""
            actual_model = str(resp.get("model") or self.model)

            logs.append({
                "called_at": called_at,
                "model": actual_model,
                "raw_output": raw_content,
            })

            try:
                parsed = json.loads(strip_json_fence(raw_content))
                if isinstance(parsed, dict):
                    return parsed, logs
            except json.JSONDecodeError as err:
                if attempt == 0:
                    messages.append({"role": "assistant", "content": raw_content})
                    messages.append({
                        "role": "user",
                        "content": f"上一次输出不是合法的 JSON 对象（{err}）。请仅输出合法的 JSON 对象。",
                    })
                    continue
                raise LLMProviderError(f"模型连续两次返回非法 JSON: {err}") from err

        raise LLMProviderError("模型未返回合法的 JSON 对象")
