"""Test the actual launcher code. No Keychain or outside service calls."""

import json
import sys
import unittest
from pathlib import Path
from unittest.mock import Mock, patch

ROOT = Path(__file__).resolve().parents[1]
LAUNCH = ROOT / "dist/启动新芽.command"
code = (
    LAUNCH.read_text().split("<<'XINYA_PY_EOF'\n", 1)[1].rsplit("\nXINYA_PY_EOF", 1)[0]
)
bridge = {"__name__": "test_fixture"}
with patch.object(sys, "argv", ["python", str(LAUNCH), "--quiet"]):
    exec(compile(code, "bridge.py", "exec"), bridge)


class BridgeTests(unittest.TestCase):
    def setUp(self):
        self.network = Mock(side_effect=AssertionError("unexpected request"))
        self.vault = Mock(side_effect=AssertionError("unexpected Keychain access"))
        patcher = patch.dict(
            bridge,
            remote=self.network,
            vault=self.vault,
            start_llm=Mock(side_effect=AssertionError("unexpected local model")),
        )
        patcher.start()
        self.addCleanup(patcher.stop)

    def test_authorization_is_explicit(self):
        for v in [False, "true", 1, None]:
            route = {
                "provider": "openai",
                "model": "fixture",
                "key": "test-temp",
                "confirm": v,
            }
            with self.assertRaises(ValueError):
                bridge["extra_call"]({"ctx": {"品类": "咖啡"}, "route": route}, False)
            with self.assertRaises(ValueError):
                bridge["art_call"](
                    {**route, "prompt": "test only", "action": "generate"}
                )
        self.network.assert_not_called()
        self.vault.assert_not_called()

    def test_keychain_scope_and_provider_binding(self):
        d = {"provider": "openai", "saved": True, "base": "https://example.com/"}
        self.vault.side_effect = lambda account, action: "fake-value"
        for scope in ("text", "art"):
            base = bridge["service"](scope, d)
            self.assertEqual(base, "https://api.openai.com/v1")
            self.assertEqual(bridge["credential"](scope, d, base), "fake-value")
            self.vault.assert_called_with(scope + " / openai / " + base, "read")
        with self.assertRaises(ValueError):
            bridge["vault_call"]({**d, "action": "read", "scope": "art"})

    def test_catalogs_do_not_charge_or_mix_tasks(self):
        self.network.side_effect = lambda *args, **kwargs: {
            "data": [
                {"id": i}
                for i in (
                    "gpt-image-fixture",
                    "chat-fixture",
                    "chat-fixture",
                    "test-temp",
                    "../bad",
                )
            ]
        }
        config = {"provider": "openai", "key": "test-temp", "action": "sync"}
        self.assertEqual(bridge["text_catalog"](config)["models"], ["chat-fixture"])
        self.assertEqual(bridge["art_call"](config)["models"], ["gpt-image-fixture"])
        for call in self.network.call_args_list:
            self.assertTrue(call.args[0].endswith("/models"))

    def test_innovation_uses_evidence_and_selected_model(self):
        ctx = {
            "品类": "香水",
            "市场参照": "E1 110 日元",
            "反证": "E2 不便携带",
            "待验证问题": "会换成随身装吗",
            "市场假设": "拆分报价",
            "需求假设": "偏好轻便",
            "无关字段": "忽略",
        }

        def remote(url, key, payload):
            self.assertEqual(url, "https://api.openai.com/v1/chat/completions")
            self.assertEqual(payload["model"], "chosen-test")
            msg = json.loads(payload["messages"][1]["content"])
            for k in list(ctx)[:-1]:
                self.assertEqual(msg[k], ctx[k])
            self.assertNotIn("无关字段", msg)
            self.assertNotIn(key, json.dumps(payload))
            fields = json.loads(payload["messages"][0]["content"].splitlines()[-1])
            return {
                "choices": [
                    {
                        "message": {
                            "content": json.dumps(dict.fromkeys(fields, "随身装样本"))
                        }
                    }
                ]
            }

        self.network.side_effect = remote
        d = {
            "ctx": ctx,
            "route": {
                "provider": "openai",
                "model": "chosen-test",
                "confirm": True,
                "key": "test-temp",
            },
        }
        out = bridge["extra_call"](d, False)
        self.assertEqual(out["texts"][0], "随身装样本")
        self.assertIn("chosen-test", out["model"])
        self.network.side_effect = lambda *args: {
            "choices": [{"finish_reason": "length", "message": {"content": "{}"}}]
        }
        with self.assertRaises(ValueError):
            bridge["extra_call"](d, False)

    def test_unsupported_conclusions_are_hidden(self):
        def model(d, req):
            fields = req["response_format"]["json_schema"]["schema"]["properties"]
            return dict(
                zip(fields, ["E1", "E2", "价格 9800 元", "退货率很低", "核查原价"])
            ), "fixture"

        bridge["structured"] = model
        output = bridge["extra_call"](
            {
                "ctx": {"品类": "猫粮"},
                "evidence": [{"id": "E1", "text": "价格 100 元"}],
            },
            True,
        )
        for s in output["texts"][:3]:
            self.assertIn("已隐藏", s)
        self.assertEqual(output["texts"][3], "核查原价")

    def test_invalid_evidence_never_reaches_model(self):
        for evidence in [
            None,
            {},
            [{"id": "E1"}, {"id": "E1"}],
            [False],
            [{"id": "E1", "text": ""}],
        ]:
            for route in [bridge["ask"], lambda d: bridge["extra_call"](d, True)]:
                with self.assertRaises(ValueError):
                    route({"ctx": {"品类": "猫粮"}, "evidence": evidence})

    def test_only_local_incomplete_reply_can_retry_once(self):
        truncated = {
            "choices": [{"finish_reason": "length", "message": {"content": "{}"}}]
        }

        def complete(path, req):
            props = req["response_format"]["json_schema"]["schema"]["properties"]
            return {
                "choices": [
                    {
                        "message": {
                            "content": json.dumps(dict.fromkeys(props, "本地设计方案"))
                        }
                    }
                ]
            }

        bridge["start_llm"] = Mock()
        bridge["local"] = Mock(
            side_effect=lambda *args: (
                truncated if bridge["local"].call_count == 1 else complete(*args)
            )
        )
        opts = {"ctx": {"品类": "茶"}}
        self.assertEqual(bridge["extra_call"](opts, False)["texts"][0], "本地设计方案")
        self.assertEqual(bridge["local"].call_count, 2)
        self.network.side_effect = lambda *args: truncated
        with self.assertRaises(ValueError):
            bridge["extra_call"](
                {
                    **opts,
                    "route": {
                        "provider": "openai",
                        "model": "fixture",
                        "key": "test-temp",
                        "confirm": True,
                    },
                },
                False,
            )
        self.network.assert_called_once()


@unittest.skipUnless(sys.platform == "darwin", "macOS launcher")
class LauncherTest(unittest.TestCase):
    def test_relative_path_serves_current_app(self):
        import os
        import socket
        import subprocess
        import time
        from urllib import error, request

        with socket.socket() as sock:
            sock.bind(("127.0.0.1", 0))
            port = sock.getsockname()[1]
        url = f"http://127.0.0.1:{port}/"
        get = request.build_opener(request.ProxyHandler({})).open
        server = subprocess.Popen(
            [str(LAUNCH.relative_to(ROOT)), "--quiet"],
            cwd=ROOT,
            env={**os.environ, "ROOM_PORT": str(port)},
            stdout=subprocess.DEVNULL,
        )
        try:
            deadline = time.monotonic() + 8
            while time.monotonic() < deadline:
                self.assertIsNone(server.poll())
                try:
                    with get(url, timeout=2) as r:
                        page = r.read().decode()
                    break
                except error.URLError:
                    time.sleep(0.08)
            else:
                self.fail("启动器超时")
            self.assertIn('<meta name="room-session"', page)
            self.assertIn("新芽 xinya", page)
            with self.assertRaises(error.HTTPError) as result:
                get(request.Request(url + "innovate", data=b"{}"), timeout=2)
            self.assertEqual(result.exception.code, 403)
            result.exception.close()
        finally:
            server.terminate()
            server.wait(timeout=5)
