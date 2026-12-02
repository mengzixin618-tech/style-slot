# -*- coding: utf-8 -*-
"""
Style Slot AI Configuration & Outfit Commentary Engine (Zero External Dependencies).
Plug into backend.server via STYLE_SLOT_AI_MODULE=ai_engine.adapter.
"""
from .adapter import commentary, generate, modify
from .commentary import OutfitCommentaryService, evaluate_style_badges, preset_commentary
from .config_service import AIConfigService
from .diff_utils import compute_config_changes
from .eval_runner import run_evaluation_suite, write_eval_and_log
from .llm_client import DeepSeekClient, LLMConfigurationError, LLMProviderError
from .reference_data import (
    format_rfc3339_in_tz,
    get_market_events,
    get_market_profile,
    get_site_info,
    get_style_slot_pools,
    list_all_markets,
    load_catalog,
    load_sites,
    normalize_region,
    resolve_timezone,
)
from .summary import generate_rule_summary
from .validator import export_minimal_config, validate_config

__all__ = [
    "generate",
    "modify",
    "commentary",
    "AIConfigService",
    "OutfitCommentaryService",
    "preset_commentary",
    "DeepSeekClient",
    "LLMConfigurationError",
    "LLMProviderError",
    "validate_config",
    "export_minimal_config",
    "compute_config_changes",
    "generate_rule_summary",
    "evaluate_style_badges",
    "run_evaluation_suite",
    "write_eval_and_log",
    "load_sites",
    "load_catalog",
    "get_style_slot_pools",
    "get_site_info",
    "get_market_profile",
    "get_market_events",
    "list_all_markets",
    "normalize_region",
    "resolve_timezone",
    "format_rfc3339_in_tz",
]
