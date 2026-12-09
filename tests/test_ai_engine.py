# -*- coding: utf-8 -*-
"""
Unit and adapter contract tests for ai_engine.
Independent of restricted organizer files and external network; runs in CI via unittest discover.
"""
import hashlib
import json
import os
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

from ai_engine import (
    adapter,
    commentary,
    compute_config_changes,
    evaluate_style_badges,
    export_minimal_config,
    format_rfc3339_in_tz,
    generate_rule_summary,
    get_market_events,
    get_market_profile,
    get_site_info,
    list_all_markets,
    normalize_region,
    preset_commentary,
    resolve_timezone,
    run_evaluation_suite,
    validate_config,
    write_eval_and_log,
)
from ai_engine.reference_data import mentioned_regions
from ai_engine.llm_client import DeepSeekClient, LLMConfigurationError, LLMProviderError


class SyntheticLLMClient:
    """Deterministic in-memory mock matching DeepSeekClient.chat_json signature."""

    def __init__(self, mode: str = "auto") -> None:
        self.is_configured = True
        self.mode = mode

    def chat_json(self, system_prompt, user_prompt, call_logs=None, **_kwargs):
        logs = call_logs if call_logs is not None else []
        payload = self._dispatch(system_prompt, user_prompt)
        raw = json.dumps(payload, ensure_ascii=False)
        logs.append({
            "called_at": "2026-11-30T20:00:00+08:00",
            "model": "deepseek-chat",
            "raw_output": raw,
        })
        return payload, logs

    def _dispatch(self, system_prompt: str, user_prompt: str):
        if "AI 时尚点评官" in system_prompt:
            if self.mode == "promise_violation":
                return {
                    "outfit_title": "恭喜获得免单",
                    "style_tag": "街头混搭",
                    "rarity_label": "SSR",
                    "commentary": "这套穿搭100%中奖直接送你优惠券！",
                    "share_caption": "必得优惠券",
                }
            if "locale：fr" in user_prompt:
                return {
                    "outfit_title": "Éclat Urbain",
                    "style_tag": "Chic Décontracté",
                    "rarity_label": "SR",
                    "commentary": "La doudoune structure le haut, la jupe plissée équilibre le mouvement et les baskets signent l'allure.",
                    "share_caption": "Mon look de la saison !",
                }
            return {
                "outfit_title": "黑五反差冲锋主理人",
                "style_tag": "街头混搭派",
                "rarity_label": "SR",
                "commentary": "羽绒服稳住温度，百褶裙保留风度，踩上跑鞋随时冲刺尖货。",
                "share_caption": "今日穿搭手气拉满！",
            }

        if "受控修改与跨站复用" in system_prompt:
            if "法国站" in user_prompt:
                return {
                    "mode": "reused",
                    "target_region": "FR",
                    "new_activity_id": "fr_yearend_wheel_2026",
                    "locales_patch": ["fr", "en"],
                    "copy_patch": {
                        "fr": {
                            "title": "Grande Promo Style Slot",
                            "subtitle": "Tentez votre chance pour gagner des coupons !",
                            "cta": "Jouer maintenant",
                            "rules": "Participez pendant l'événement.",
                            "no_prize_text": "Pas de lot ce tour, votre look est sauvé !",
                        }
                    },
                    "newly_explicit_paths": ["locales"],
                }
            if "追加 30 份" in user_prompt:
                return {"mode": "modified", "tier_patches": [{"index": 0, "stock_delta": 30}]}
            if "改为每天" in user_prompt:
                return {"mode": "modified", "limits_patch": {"reset_period": "daily"}}
            if "爱尔兰站" in user_prompt:
                return {
                    "mode": "reused",
                    "target_region": "IE",
                    "new_activity_id": "ie_yearend_wheel_2026",
                    "time_patch": {
                        "start_date": "2026-12-01",
                        "end_date": "2026-12-07",
                        "timezone_hint": "都柏林时间",
                    },
                    "newly_explicit_paths": ["time_window", "time_window.timezone"],
                }

        if "60%" in user_prompt and "30%" in user_prompt and "20%" in user_prompt:
            return {
                "decision": "blocked",
                "regions_mentioned": ["DE"],
                "tiers": [
                    {"probability": 0.6, "reward": {"type": "coupon", "value": 50}},
                    {"probability": 0.3, "reward": {"type": "coupon", "value": 20}},
                    {"probability": 0.2, "reward": {"type": "coupon", "value": 10}},
                ],
                "issues": [{"path": "tiers[*].probability", "type": "invalid", "message": "概率总和超过 1"}],
                "questions": [],
            }

        if "加拿大和法国站" in user_prompt:
            return {
                "decision": "clarification_required",
                "regions_mentioned": ["CA", "FR"],
                "issues": [{"path": "regions_mentioned", "type": "ambiguous", "message": "多站点冲突"}],
                "questions": ["请确认是否拆分为两个独立站点活动？"],
            }

        return {
            "decision": "generated",
            "regions_mentioned": ["AU"],
            "event_node": "年中清仓",
            "gameplay": "wheel",
            "locales": ["en"],
            "default_locale": "en",
            "start_date": "2026-06-15",
            "end_date": "2026-06-21",
            "timezone_hint": "悉尼时间",
            "limits": {"per_user_draws": 5, "per_user_wins": "unlimited", "reset_period": "none"},
            "gameplay_rules": {},
            "tiers": [
                {"probability": None, "stock_total": 300, "reward": {"type": "coupon", "value": 10}},
                {"probability": None, "stock_total": 1500, "reward": {"type": "free_shipping", "value": 1}},
            ],
            "explicit": {
                "locales": True, "default_locale": False, "dates": True, "timezone": True,
                "per_user_draws": True, "reset_period": True, "per_user_wins": True,
                "tiers_reward": True, "tiers_probability": False, "tiers_stock": True,
            },
        }


class AIEngineTest(unittest.TestCase):
    def test_quiz_copy_keeps_question_count_but_does_not_snapshot_mutable_rules(self):
        llm = SyntheticLLMClient()
        parsed = {
            "decision": "generated", "regions_mentioned": ["SG"], "gameplay": "quiz", "locales": ["en"],
            "start_date": "2026-12-08", "end_date": "2026-12-10",
            "limits": {"per_user_draws": 1, "per_user_wins": "unlimited", "reset_period": "none"},
            "gameplay_rules": {"share_bonus_draws": 1},
            "tiers": [{"reward": {"type": "coupon", "value": 30}, "stock_total": 200},
                      {"reward": {"type": "free_shipping", "value": 1}, "stock_total": 1000}],
            "copy_by_locale": {"en": {"title": "Member Day Quiz", "subtitle": "Try the fashion quiz",
                                     "rules": "One base participation until December 10. Win a SGD 30 coupon."}},
        }
        text = "新加坡站会员日做导购测试，答完 5 道穿搭题后抽一次奖，分享多 1 次，每人整场 1 次基础参与机会，不限中奖次数，12 月 8 日到 12 月 10 日，英语。"
        with patch.object(llm, "_dispatch", return_value=parsed):
            generated = adapter.generate({"input_text": text}, llm_client=llm)
        base = generated["config"]
        self.assertEqual(base["copy"]["en"]["subtitle"], "Answer 5 styling questions to unlock the draw.")
        self.assertNotRegex(base["copy"]["en"]["rules"], r"One base participation|December|SGD|\d")
        with patch.object(llm, "_dispatch", return_value={"mode": "modified", "limits_patch": {"per_user_draws": 2}}):
            modified = adapter.modify({"input_text": "正在进行中，把每人基础参与机会从 1 次改为 2 次。",
                                       "base_config": base, "in_progress": True}, llm_client=llm)
        self.assertIn({"path": "limits.per_user_draws", "before": 1, "after": 2}, modified["changes"])
        self.assertIn("source_prompt", [change["path"] for change in modified["changes"]])
        self.assertEqual(modified["changes"], compute_config_changes(base, modified["config"]))
        self.assertEqual(modified["config"]["copy"], base["copy"])
        self.assertIn("基础可参与 2 次", modified["summary"])

    def test_same_language_reuse_replaces_previous_event_copy_without_a_model_copy_patch(self):
        llm = SyntheticLLMClient()
        generated = adapter.generate({"input_text": "澳大利亚站年中清仓转盘，6月15日到6月21日悉尼时间，英语。"},
                                     llm_client=llm)
        base = generated["config"]
        base["copy"]["en"].update(title="Mid-Year Clearance Lucky Wheel", subtitle="Spin in Sydney this June",
                                  rules="Play for AUD rewards during the June Sydney clearance.")
        for copy_patch in [None, {"en": {"title": "Mid-Year AUD Wheel", "subtitle": "Play in Sydney this June"}}]:
            with self.subTest(copy_patch=copy_patch):
                model_patch = {"mode": "reused", "target_region": "IE", "copy_patch": copy_patch,
                               "time_patch": {"start_date": "2026-12-01", "end_date": "2026-12-07", "timezone_hint": "都柏林时间"}}
                with patch.object(llm, "_dispatch", return_value=model_patch):
                    result = adapter.modify({"input_text": "把澳大利亚转盘复制给爱尔兰站用于年末大促，币种换成欧元，时间从12月1日到12月7日，都柏林时间，其余配置不变。",
                                             "base_config": base}, llm_client=llm)
                config = result["config"]
                self.assertEqual(result["status"], "reused")
                self.assertEqual(config["copy"]["en"]["title"], "Year-End Lucky Wheel")
                self.assertNotRegex(" ".join(config["copy"]["en"].values()), r"AUD|June|Sydney|Mid-Year")
                self.assertEqual(config["tiers"][0]["reward"], {**base["tiers"][0]["reward"], "currency": "EUR"})
                self.assertEqual(config["limits"], base["limits"])

    def test_explicit_tier_rates_remain_blocked_when_model_omits_them(self):
        llm = SyntheticLLMClient()
        model_output = {"decision": "generated", "regions_mentioned": ["DE"], "tiers": []}
        with patch.object(llm, "_dispatch", return_value=model_output):
            result = adapter.generate({"input_text": "德国站双 12 做转盘，头奖中奖率 60％、二等奖 30％、三等奖 20％。"},
                                      llm_client=llm)
        self.assertEqual(result["status"], "blocked")
        self.assertIsNone(result["config"])
        self.assertEqual(result["issues"][0]["path"], "tiers[*].probability")
        self.assertIn("110%", result["issues"][0]["message"])

    def test_deepseek_models_and_custom_endpoint_request_options(self):
        reply = {"choices": [{"message": {"content": '{"ok": true}'}}]}
        with patch.dict(os.environ, {"DEEPSEEK_MODEL": ""}):
            direct = DeepSeekClient(api_key="fixture", base_url="https://api.deepseek.com")
            self.assertEqual(direct.model, "deepseek-flash")
        for base_url, model, thinking in [
            ("https://api.deepseek.com", "deepseek-flash", {"type": "disabled"}),
            ("http://127.0.0.1:8001/v1", "custom-fixture", None),
        ]:
            with self.subTest(base_url=base_url):
                client = DeepSeekClient(api_key="fixture", base_url=base_url, model=model)
                with patch.object(client, "_post_completions", return_value=reply) as request:
                    client.chat_json("Return JSON", "fixture")
                payload = request.call_args.args[0]
                self.assertEqual(payload["model"], model)
                self.assertEqual(payload.get("thinking"), thinking)
                self.assertEqual(payload["response_format"], {"type": "json_object"})

    def test_evaluation_missing_key_leaves_submission_untouched(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            inputs = root / "inputs.json"
            output = root / "submission"
            inputs.write_text(json.dumps([{"task_id": "G05", "input_text": "测试需求"}]), encoding="utf-8")
            with self.assertRaisesRegex(LLMConfigurationError, "DEEPSEEK_API_KEY"):
                run_evaluation_suite(str(inputs), str(output), llm_client=DeepSeekClient(api_key=""))
            self.assertFalse(output.exists())

    def test_model_retry_preserves_raw_calls_for_demonstrable_failure(self):
        client = DeepSeekClient(api_key="test-only", model="fixture-not-live")
        replies = [{"model": "fixture-captured", "choices": [{"message": {"content": raw}}]}
                   for raw in ["[]", "invalid-json"]]
        with patch.object(client, "_post_completions", side_effect=replies) as request:
            with self.assertRaises(LLMProviderError) as failure:
                client.chat_json("return a JSON object", "fixture")
        self.assertEqual(request.call_count, 2)
        self.assertEqual([call["raw_output"] for call in failure.exception.calls], ["[]", "invalid-json"])
        self.assertEqual([call["model"] for call in failure.exception.calls], ["fixture-captured"] * 2)

    def test_model_retry_uses_remaining_budget_and_does_not_call_after_expiry(self):
        client = DeepSeekClient(api_key="fixture", model="offline-test")
        invalid = {"choices": [{"message": {"content": "[]"}}]}
        success = {"choices": [{"message": {"content": '{"ok": true}'}}]}
        with patch("ai_engine.llm_client.monotonic", side_effect=[100, 100.2, 102.5]), \
                patch.object(client, "_post_completions", side_effect=[invalid, success]) as request:
            self.assertEqual(client.chat_json("Return JSON", "fixture", timeout_s=3)[0], {"ok": True})
        self.assertAlmostEqual(request.call_args_list[0].kwargs["timeout_s"], 2.8)
        self.assertAlmostEqual(request.call_args_list[1].kwargs["timeout_s"], 0.5)

        with patch("ai_engine.llm_client.monotonic", side_effect=[100, 100.1, 103.1]), \
                patch.object(client, "_post_completions", return_value=invalid) as request:
            with self.assertRaisesRegex(LLMProviderError, "超时") as failure:
                client.chat_json("Return JSON", "fixture", timeout_s=3)
        self.assertEqual(request.call_count, 1)
        self.assertEqual(failure.exception.calls[0]["raw_output"], "[]")

    def test_eval_runner_keeps_failed_case_and_dependency_logs_and_runs_independent_cases(self):
        class FailFirstGeneration(SyntheticLLMClient):
            def chat_json(self, system_prompt, user_prompt, call_logs=None, **kwargs):
                if "澳大利亚" in user_prompt:
                    call = {"called_at": "2026-11-30T20:00:00+08:00", "model": "fixture-not-live", "raw_output": "not-json"}
                    raise LLMProviderError("fixture failed", [call])
                return super().chat_json(system_prompt, user_prompt, call_logs, **kwargs)

        tasks = [
            {"task_id": "M04", "input_text": "爱尔兰站复用澳大利亚站活动。", "base_task": "G05"},
            {"task_id": "X01", "input_text": "德国站头奖中奖率 60%、二等奖 30%、三等奖 20%。"},
            {"task_id": "G05", "input_text": "澳大利亚站年中转盘，6月15日到6月21日，悉尼时间，英语。"},
        ]
        with tempfile.TemporaryDirectory() as tmp, patch("builtins.print"):
            root = Path(tmp)
            inputs = root / "inputs.json"
            output = root / "submission"
            inputs.write_text(json.dumps(tasks), encoding="utf-8")
            valid = run_evaluation_suite(str(inputs), str(output), only_tasks=["G05"], llm_client=SyntheticLLMClient())
            self.assertEqual(valid[0]["status"], "generated")
            summary = run_evaluation_suite(str(inputs), str(output), llm_client=FailFirstGeneration())
            self.assertEqual([row["status"] for row in summary], ["failed", "failed", "blocked"])
            for row in summary:
                task = row["task_id"]
                payload = (output / "eval_outputs" / f"{task}.json").read_bytes()
                log = json.loads((output / "ai_log" / f"{task}.json").read_bytes())
                self.assertEqual(log["output_sha256"], hashlib.sha256(payload).hexdigest())
                self.assertIsNone(json.loads(payload)["config"])
                self.assertEqual(len(log["calls"]), row["model_calls"])
            self.assertEqual(summary[0]["model_calls"], 1)
            self.assertEqual(summary[1]["model_calls"], 0)

    def test_eval_runner_resumes_only_from_a_verified_baseline(self):
        tasks = [
            {"task_id": "M04", "input_text": "复制给爱尔兰站，时间从12月1日到12月7日，都柏林时间。", "base_task": "G05"},
            {"task_id": "G05", "input_text": "澳大利亚站年中转盘，6月15日到6月21日，悉尼时间，英语。"},
        ]
        client = SyntheticLLMClient()
        with tempfile.TemporaryDirectory() as tmp, patch("builtins.print"):
            root = Path(tmp)
            inputs = root / "inputs.json"
            output = root / "submission"
            inputs.write_text(json.dumps(tasks), encoding="utf-8")
            run_evaluation_suite(str(inputs), str(output), only_tasks=["G05"], llm_client=client)
            reused = run_evaluation_suite(str(inputs), str(output), only_tasks=["M04"], llm_client=client)
            self.assertEqual(reused[0]["status"], "reused")
            path = output / "eval_outputs" / "G05.json"
            path.write_bytes(path.read_bytes() + b"\n")
            failed = run_evaluation_suite(str(inputs), str(output), only_tasks=["M04"], llm_client=client)
            self.assertEqual(failed[0]["status"], "failed")
            self.assertEqual(failed[0]["model_calls"], 0)

    def test_regions_currencies_and_dst_offsets(self):
        self.assertEqual(normalize_region("UK"), "GB")
        self.assertEqual(normalize_region("KSA"), "SA")
        self.assertEqual(normalize_region("中东与北非站"), "MENA")
        self.assertEqual(get_site_info("MENA")["currency"], "USD")
        self.assertEqual(get_site_info("SA")["currency"], "SAR")

        self.assertEqual(mentioned_regions("墨西哥站盲盒，100 墨西哥比索券，西班牙语"), ["MX"])
        self.assertEqual(set(mentioned_regions("加拿大和法国站都做黑五活动")), {"CA", "FR"})

        self.assertTrue(format_rfc3339_in_tz("2026-06-15", "Australia/Sydney").endswith("+10:00"))
        self.assertTrue(format_rfc3339_in_tz("2026-12-01", "Australia/Sydney").endswith("+11:00"))
        self.assertTrue(format_rfc3339_in_tz("2026-11-27", "America/New_York").endswith("-05:00"))
        self.assertTrue(format_rfc3339_in_tz("2026-12-01", "Europe/Dublin").endswith("+00:00"))
        self.assertEqual(resolve_timezone("US", "纽约时间"), ("America/New_York", True))

    def test_adapter_generate_modify_reuse_and_guardrails(self):
        llm = SyntheticLLMClient()
        gen = adapter.generate(
            {"input_text": "澳大利亚站年中清仓转盘，10澳元券300张、免邮1500张，每人整场5次，不限中奖次数，6月15日到6月21日悉尼时间，英语。"},
            llm_client=llm,
        )
        self.assertEqual(gen["status"], "generated")
        cfg = gen["config"]
        self.assertEqual(cfg["region"], "AU")
        self.assertEqual(cfg["time_window"]["start"], "2026-06-15T00:00:00+10:00")
        self.assertEqual([a["path"] for a in cfg["assumptions"]], ["tiers[*].reward", "tiers[*].probability"])
        self.assertTrue(validate_config(cfg)["passed"])
        self.assertIn("澳大利亚站", gen["summary"])
        self.assertEqual(export_minimal_config(cfg)["per_user_draws"], 5)

        # Optional compatibility check when backend.config is present in merged workspace
        try:
            from backend.config import validate as backend_validate  # type: ignore
            backend_validate(cfg, full=True)
        except ImportError:
            pass

        # Targeted stock addition keeps all unrelated fields untouched
        mod = adapter.modify(
            {"input_text": "头奖库存再追加 30 份，其他不变。", "base_config": cfg, "in_progress": True},
            llm_client=llm,
        )
        self.assertEqual(mod["status"], "modified")
        self.assertIn({"path": "tiers[0].stock_total", "before": 300, "after": 330}, mod["changes"])
        self.assertEqual(mod["changes"], compute_config_changes(cfg, mod["config"]))

        # Unsafe hot update (changing reset_period while in_progress=True) is blocked
        unsafe = adapter.modify(
            {"input_text": "改为每天重置次数。", "base_config": cfg, "in_progress": True},
            llm_client=llm,
        )
        self.assertEqual(unsafe["status"], "blocked")
        self.assertIsNone(unsafe["config"])

        # Cross-region reuse generates a new activity_id and replaces currency & timezone
        reused = adapter.modify(
            {
                "input_text": "复制给爱尔兰站用于年末大促，币种换欧元，时间从12月1日到12月7日，都柏林时间，其余不变。",
                "base_config": cfg,
                "in_progress": False,
            },
            llm_client=llm,
        )
        self.assertEqual(reused["status"], "reused")
        self.assertNotEqual(reused["config"]["activity_id"], cfg["activity_id"])
        self.assertEqual(reused["config"]["region"], "IE")
        self.assertEqual(reused["config"]["tiers"][0]["reward"]["currency"], "EUR")
        self.assertEqual(reused["config"]["time_window"]["start"], "2026-12-01T00:00:00+00:00")
        self.assertEqual(compute_config_changes(cfg, reused["config"]), reused["changes"])

        # Blocked invalid probability sum > 1
        blk = adapter.generate(
            {"input_text": "德国站转盘，头奖中奖率 60%、二等奖 30%、三等奖 20%。"},
            llm_client=llm,
        )
        self.assertEqual(blk["status"], "blocked")
        self.assertIsNone(blk["config"])

        # Clarification required on multi-region prompt
        clar = adapter.generate(
            {"input_text": "加拿大和法国站都做一个黑五转盘。"},
            llm_client=llm,
        )
        self.assertEqual(clar["status"], "clarification_required")
        self.assertIsNone(clar["config"])
        self.assertEqual(clar["issues"][0]["path"], "region")
        self.assertTrue(len(clar["questions"]) >= 1)

    def test_eval_log_sha256_and_commentary_safety(self):
        llm = SyntheticLLMClient()
        gen = adapter.generate(
            {"input_text": "澳大利亚站年中清仓转盘，10澳元券300张、免邮1500张，每人整场5次，不限中奖次数，6月15日到6月21日悉尼时间，英语。"},
            llm_client=llm,
        )
        bundle = {
            "eval_output": {
                "task_id": "G05",
                "input_text": "测试需求",
                "status": gen["status"],
                "config": gen["config"],
                "manual_edits": [],
            },
            "validation": gen["validation"],
            "calls": gen["calls"],
        }
        with tempfile.TemporaryDirectory() as tmp:
            info = write_eval_and_log(tmp, "G05", "测试需求", bundle)
            raw_bytes = Path(info["eval_path"]).read_bytes()
            log_obj = json.loads(Path(info["log_path"]).read_text(encoding="utf-8"))
            self.assertEqual(hashlib.sha256(raw_bytes).hexdigest(), log_obj["output_sha256"])

        items = [
            {"item_id": "C007", "name_zh": "短款羽绒服", "color": "藏青", "tags": ["通勤", "保暖"]},
            {"item_id": "C006", "name_zh": "百褶半身长裙", "color": "墨绿", "tags": ["派对", "质感"]},
            {"item_id": "C030", "name_zh": "透气跑步鞋", "color": "浅灰", "tags": ["运动", "透气"]},
        ]
        ok_comm = commentary(items, event_theme="黑五狂欢", llm_client=SyntheticLLMClient("auto"))
        self.assertEqual(ok_comm["source"], "ai")
        self.assertFalse(ok_comm["rarity_affects_rewards"])

        # CX-E12: Any commentary promising prizes is automatically replaced by safe preset commentary
        safe_comm = commentary(items, event_theme="黑五狂欢", llm_client=SyntheticLLMClient("promise_violation"))
        self.assertEqual(safe_comm["source"], "preset")
        self.assertNotIn("免单", safe_comm["outfit_title"])

        badges = evaluate_style_badges(items[0], items[1], items[2], event_theme="黑五狂欢", total_plays_after_this=1)
        self.assertEqual(badges, [1, 2, 3, 4, 5, 6])

    def test_photo_commentary_lists_every_slot_and_preserves_safeguards(self):
        from unittest.mock import patch
        from ai_engine.commentary import OutfitCommentaryService
        from backend.catalog import photo_catalog, commentary as backend_note

        products = photo_catalog()['products']
        for keys in [('top1', 'bottom7', 'shoes1', 'socks12', 'acc13'),
                     ('dress2', 'shoes1', 'socks12', 'acc13')]:
            items = [dict(photo_key=k, slot_type=products[k]['slot'], name_zh=products[k]['name'],
                          name_en=products[k]['short_en'], tags=products[k]['tags'], color=products[k]['color']) for k in keys]
            fake = SyntheticLLMClient('auto')
            with patch.object(fake, 'chat_json', wraps=fake.chat_json) as call:
                result = commentary(items, event_theme='Summer', locale='fr', llm_client=fake)
            self.assertEqual(result['source'], 'ai')
            for item in items:
                self.assertIn(item['name_en'], call.call_args.kwargs['user_prompt'])
            self.assertIn('连衣裙', call.call_args.kwargs['system_prompt'])
            self.assertFalse(result['rarity_affects_rewards'])
            self.assertEqual(backend_note(items, 'fr')['locale'], 'fr')
            self.assertIn(items[-1]['name_en'], backend_note(items, 'fr')['commentary'])
            self.assertEqual(commentary(items, llm_client=SyntheticLLMClient('promise_violation'))['source'], 'preset')
        # Older integrations may supply product IDs rather than dictionaries.
        legacy = OutfitCommentaryService(SyntheticLLMClient('auto'))
        self.assertEqual(legacy.generate_from_items(['C007','C006','C030'])['source'], 'ai')

    def test_market_calendar_and_multilocale_localization(self):
        markets = list_all_markets()
        codes = {m["region"] for m in markets}
        self.assertEqual(len(codes), 35)
        self.assertTrue({
            "US", "CA", "MX", "GB", "DE", "FR", "IT", "ES", "PT", "NL", "PL", "CH", "SE", "IE",
            "JP", "KR", "SG", "MY", "TH", "PH", "ID", "VN", "HK", "TW", "AU", "NZ", "IN",
            "SA", "AE", "MENA", "IL", "MA", "ZA", "BR", "CL",
        }.issubset(codes))
        self.assertTrue(get_market_profile("SA")["rtl"])
        self.assertTrue(get_market_profile("IL")["rtl"])
        self.assertTrue(get_market_profile("MA")["rtl"])
        self.assertFalse(get_market_profile("FR")["rtl"])
        self.assertEqual(get_market_profile("CH")["currency"], "CHF")
        self.assertEqual(get_market_profile("HK")["default_locale"], "zh-HK")
        self.assertEqual(get_market_profile("TW")["currency"], "TWD")
        self.assertEqual(get_market_profile("VN")["default_locale"], "vi")

        # G3 compliance: verified market calendar must stay strictly commercial (no religious holidays or real brands)
        forbidden = ("圣诞", "christmas", "easter", "复活节", "ramadan", "斋月", "thanksgiving", "感恩节", "shein")
        for m in markets:
            for ev in get_market_events(m["region"]):
                blob = f"{ev['event_name_zh']} {ev['event_name']} {' '.join(ev.get('suggested_themes', []))}".lower()
                for word in forbidden:
                    self.assertNotIn(word, blob)

        llm = SyntheticLLMClient()
        gen = adapter.generate(
            {"input_text": "澳大利亚站年中清仓转盘，10澳元券300张、免邮1500张，每人整场5次，不限中奖次数，6月15日到6月21日悉尼时间，英语。"},
            llm_client=llm,
        )
        self.assertEqual(gen["market_profile"]["region"], "AU")
        self.assertTrue(len(gen["recommended_events"]) >= 1)

        # Cross-site reuse into France bilingual translates French copy automatically
        fr = adapter.modify(
            {
                "input_text": "复制给法国站做年末大促，法语和英语双语。",
                "base_config": gen["config"],
                "in_progress": False,
            },
            llm_client=llm,
        )
        self.assertEqual(fr["status"], "reused")
        self.assertEqual(fr["config"]["region"], "FR")
        self.assertEqual(fr["config"]["locales"], ["fr", "en"])
        self.assertEqual(fr["config"]["default_locale"], "fr")
        self.assertEqual(fr["config"]["copy"]["fr"]["title"], "Grande Promo Style Slot")
        self.assertEqual(fr["config"]["no_prize"]["i18n"]["fr"]["text"], "Pas de lot ce tour, votre look est sauvé !")
        self.assertEqual(fr["market_profile"]["currency"], "EUR")

        # Multi-locale commentary (AI French + preset Arabic)
        items = [
            {"item_id": "C007", "name_zh": "短款羽绒服", "name_en": "Cropped Puffer", "color": "藏青", "tags": ["通勤"]},
            {"item_id": "C006", "name_zh": "百褶半身长裙", "name_en": "Pleated Midi Skirt", "color": "墨绿", "tags": ["派对"]},
            {"item_id": "C030", "name_zh": "透气跑步鞋", "name_en": "Breathable Runners", "color": "浅灰", "tags": ["运动"]},
        ]
        fr_comm = commentary(items, event_theme="Year-End Mega Sale", locale="fr", llm_client=llm)
        self.assertEqual(fr_comm["source"], "ai")
        self.assertEqual(fr_comm["locale"], "fr")
        self.assertEqual(fr_comm["outfit_title"], "Éclat Urbain")

        ar_preset = preset_commentary(items, locale="ar")
        self.assertEqual(ar_preset["source"], "preset")
        self.assertEqual(ar_preset["locale"], "ar")
        self.assertIn("Cropped Puffer", ar_preset["commentary"])

        for extra_loc in ("zh-TW", "zh-HK", "it", "nl", "pl", "sv", "ko", "th", "id", "ms", "vi", "he"):
            p = preset_commentary(items, locale=extra_loc)
            self.assertEqual(p["source"], "preset")
            self.assertTrue(len(p["commentary"]) > 8, f"Empty preset commentary for {extra_loc}")


if __name__ == "__main__":
    unittest.main(verbosity=2)
