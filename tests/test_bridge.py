"""Test the actual launcher code. No Keychain or outside service calls."""

import base64
import io
import json
import sys
import unittest
from email import policy
from email.parser import BytesParser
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

    def test_incomplete_body_never_submits_a_paid_request(self):
        body = json.dumps(dict(provider="openai", action="generate", confirm=True,
                               model="demo", key="fake-token", prompt="layout")).encode()
        handler = Mock(path="/art", rfile=io.BytesIO(body))
        handler.headers = {
            "Host": bridge["HOST"], "Origin": bridge["ORIGIN"], "X-Room": bridge["SECRET"],
            "Content-Length": str(len(body) + 1),
        }
        bridge["Handler"].do_POST(handler)
        self.network.assert_not_called()
        self.assertEqual(handler.output.call_args.args[1], 400)

    def test_custom_key_lookup_and_removal_still_work_offline(self):
        base = "https://models.example.com/v1"
        conf = dict(scope="text", provider="custom1", base=base + "/")
        self.vault.side_effect = lambda account, action, value: {"saved": action == "status"}
        with patch("socket.getaddrinfo", side_effect=OSError("offline")) as dns:
            for action in ("status", "delete"):
                result = bridge["vault_call"]({**conf, "action": action})
                self.assertEqual(result["saved"], action == "status")
                self.vault.assert_called_with("text / custom1 / " + base, action, "")
            dns.assert_not_called()
            with self.assertRaises(ValueError):
                bridge["text_catalog"]({**conf, "action": "test", "saved": True})
        self.network.assert_not_called()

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

    def test_reference_choice_and_payload_must_agree_before_generating(self):
        request = dict(provider="openai", action="generate", confirm=True,
                       model="fixture", key="fixture", prompt="空间入口")
        for params in [
            {"ref": []}, {"ref": False}, {"ref": None}, {"ref": ""},
            {"ref": "/9j/AAAA"}, {"ref": "/9j/abc"},
            {"refSource": "layout"}, {"refSource": "texture"},
            {"refSource": "none", "ref": "/9j/AAAA"},
            {"refSource": "legacy"}, {"provider": "atlas", "ref": "/9j/AAAA"},
        ]:
            with self.subTest(params=params), self.assertRaisesRegex(ValueError, "参考图"):
                bridge["art_call"]({**request, **params})
        self.network.assert_not_called()

    def test_image_platforms_receive_only_the_confirmed_prompt_and_reference(self):
        # A one-pixel black JPEG drawn on a fresh canvas.
        jpeg = (
            "/9j/4AAQSkZJRgABAQAAAQABAAD/4gHYSUNDX1BST0ZJTEUAAQEAAAHIAAAAAAQwAABtbnRyUkdCIFhZWiAH"
            "4AABAAEAAAAAAABhY3NwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAQAA9tYAAQAAAADTLQAAAAAAAAAA"
            "AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAlkZXNjAAAA8AAAACRyWFlaAAAB"
            "FAAAABRnWFlaAAABKAAAABRiWFlaAAABPAAAABR3dHB0AAABUAAAABRyVFJDAAABZAAAAChnVFJDAAABZAAA"
            "AChiVFJDAAABZAAAAChjcHJ0AAABjAAAADxtbHVjAAAAAAAAAAEAAAAMZW5VUwAAAAgAAAAcAHMAUgBHAEJY"
            "WVogAAAAAAAAb6IAADj1AAADkFhZWiAAAAAAAABimQAAt4UAABjaWFlaIAAAAAAAACSgAAAPhAAAts9YWVog"
            "AAAAAAAA9tYAAQAAAADTLXBhcmEAAAAAAAQAAAACZmYAAPKnAAANWQAAE9AAAApbAAAAAAAAAABtbHVjAAAA"
            "AAAAAAEAAAAMZW5VUwAAACAAAAAcAEcAbwBvAGcAbABlACAASQBuAGMALgAgADIAMAAxADb/2wBDAAYEBQYF"
            "BAYGBQYHBwYIChAKCgkJChQODwwQFxQYGBcUFhYaHSUfGhsjHBYWICwgIyYnKSopGR8tMC0oMCUoKSj/2wBD"
            "AQcHBwoIChMKChMoGhYaKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgo"
            "KCj/wAARCAABAAEDASIAAhEBAxEB/8QAFQABAQAAAAAAAAAAAAAAAAAAAAj/xAAUEAEAAAAAAAAAAAAAAAAA"
            "AAAA/8QAFAEBAAAAAAAAAAAAAAAAAAAAAP/EABQRAQAAAAAAAAAAAAAAAAAAAAD/2gAMAwEAAhEDEQA/AJUA"
            "B//Z"
        )
        prompt = "照明柔和\n\n仅参考附图的光影"
        response = {"data": [{"b64_json": jpeg}], "candidates": [
            {"content": {"parts": [{"inlineData": {"data": jpeg}}]}}
        ]}
        self.network.side_effect = None
        self.network.return_value = response
        for provider in ("openai", "ark", "gemini"):
            for source in ("none", "layout", "texture"):
                with self.subTest(provider=provider, source=source):
                    self.network.reset_mock()
                    args = dict(provider=provider, action="generate", confirm=True,
                                model="fixture", key="fixture", prompt=prompt, refSource=source)
                    if source != "none":
                        args["ref"] = jpeg
                    bridge["art_call"](args)
                    self.network.assert_called_once()
                    url, _, payload = self.network.call_args.args
                    if provider == "gemini":
                        parts = payload["contents"][0]["parts"]
                        expected = [{"text": prompt}]
                        if "ref" in args:
                            expected.insert(0, {"inlineData": {"mimeType": "image/jpeg", "data": jpeg}})
                        self.assertEqual(parts, expected)
                    elif provider == "openai" and "ref" in args:
                        self.assertTrue(url.endswith("/images/edits"))
                        boundary, body = payload
                        header = f"Content-Type: multipart/form-data; boundary={boundary}\r\n\r\n"
                        message = BytesParser(policy=policy.default).parsebytes(header.encode() + body)
                        fields = {part.get_param("name", header="content-disposition"):
                                  part.get_payload(decode=True) for part in message.iter_parts()}
                        self.assertEqual(fields["prompt"], prompt.encode())
                        self.assertEqual(fields["image[]"], base64.b64decode(jpeg))
                    else:
                        self.assertTrue(url.endswith("/images/generations"))
                        self.assertEqual(payload["prompt"], prompt)
                        if "ref" in args:
                            self.assertEqual(payload["image"], "data:image/jpeg;base64," + jpeg)
                        else:
                            self.assertNotIn("image", payload)

    def test_combination_requires_one_change_per_layer(self):
        data = {"ctx": {"品类": "护手霜"}, "layers": [
            {"id": "07D", "action": "可替换单元"},
            {"id": "09E", "action": "随身版"},
        ]}

        def answer(payload, req):
            props = req["response_format"]["json_schema"]["schema"]["properties"]
            return dict.fromkeys(props, "方案") | {"落实07D": "替换滚头", "落实09E": "折叠\r\n握柄"}, "fixture"

        with patch.dict(bridge, structured=answer):
            text = bridge["extra_call"](data, False)["texts"][2]
            self.assertEqual(text.splitlines()[-2:], ["07D · 替换滚头", "09E · 折叠 握柄"])
            data["layers"].append(data["layers"][0])
            with self.assertRaises(ValueError):
                bridge["extra_call"](data, False)

    def test_design_subject_is_consistent_across_idea_selection_and_naming(self):
        cases = [
            ("零食超市", "空间场所", "动线", "门头"),
            ("零食超市配送服务", "服务体验", "交接", "口述"),
            ("零食超市小程序", "数字应用", "界面", "应用名"),
            ("咖啡课程", "内容与课程", "篇章", "作品名"),
            ("咖啡节", "活动与赛事", "入场", "报名页"),
            ("咖啡店数字化解决方案", "综合方案", "验收", "方案名称"),
        ]
        for title, kind, concept, naming in cases:
            ctx = {"品类": title, "设计对象": kind}
            messages = []

            def answer(payload, req):
                messages.append(req["messages"])
                fields = req["response_format"]["json_schema"]["schema"]["properties"]
                return {k: v.get("enum", ["概念方案"])[0] for k, v in fields.items()}, "fixture"

            with patch.dict(bridge, structured=answer):
                bridge["extra_call"]({"ctx": ctx, "layers": [{"id": "06D", "action": "分区"}]}, False)
                bridge["explore_call"]({"ctx": ctx, "pairs": [["A", "B"]] * 6})
                bridge["name_call"](ctx)
            for (system, material), hint in zip(messages, [concept, concept, naming]):
                self.assertEqual(json.loads(material["content"])["设计对象"], kind)
                self.assertIn(hint, system["content"])
                self.assertNotIn("印在包装", system["content"])

    def test_naming_accepts_design_without_innovation_fields(self):
        names = {"结构品牌名": "清露", "结构理由": "瓶口像水滴"}
        with patch.dict(bridge, structured=Mock(return_value=(names, "fixture"))):
            result = bridge["name_call"]({"品类": "香水", "设计": "水滴形瓶口"})
        self.assertEqual(result["names"][0][0], "清露")

    def test_explore_restricts_model_to_supplied_choices(self):
        data = {"ctx": {"品类": "护手霜", "无关": "不发送"}, "pairs": [["A", "B"]] * 6}
        for invalid in [[], [["A", "A"]] * 6, [["A", None]] * 6]:
            with self.assertRaises(ValueError):
                bridge["explore_call"]({**data, "pairs": invalid})
        with patch.dict(bridge, structured=Mock()) as scope:
            reply = {f"选择{i}": "乙" for i in range(1, 7)}
            reply.update({f"理由{i}": "待核实" for i in range(1, 7)})
            scope["structured"].return_value = (reply, "fixture")
            out = bridge["explore_call"](data)
            self.assertEqual([x["index"] for x in out["picks"]], [1] * 6)
            req = scope["structured"].call_args.args[1]
            self.assertNotIn("不发送", req["messages"][1]["content"])
            schema = req["response_format"]["json_schema"]["schema"]
            self.assertEqual(schema["properties"]["选择1"]["enum"], ["甲", "乙"])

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

    def test_market_claims_require_whole_values_and_units(self):
        def model(d, req):
            fields = req["response_format"]["json_schema"]["schema"]["properties"]
            return dict(zip(fields, ["E1", "报价99元", "返还5%", "合计1,199元", "标价199 元"])), "demo"

        with patch.dict(bridge, structured=model):
            output = bridge["extra_call"]({
                "ctx": {"品类": "咖啡"},
                "evidence": [{"id": "E1", "text": "标价199元，返还15%，合计1199元"}],
            }, True)
        for text in output["texts"][:2]:
            self.assertIn("已隐藏", text)
        self.assertEqual(output["texts"][2:], ["合计1,199元", "标价199 元"])

    def test_prices_match_the_cited_excerpt(self):
        def model(d, req):
            fields = req["response_format"]["json_schema"]["schema"]["properties"]
            return dict(zip(fields, ["E1", "E1 售价$20", "挂牌￥88", "E2 售价$20", "报价10 元"])), "demo"

        with patch.dict(bridge, structured=model):
            output = bridge["extra_call"]({
                "ctx": {"品类": "咖啡"},
                "evidence": [{"id": "E1", "text": "售价10.00元"}, {"id": "E2", "text": "售价$20"}],
            }, True)
        for text in output["texts"][:2]:
            self.assertIn("已隐藏", text)
        self.assertEqual(output["texts"][2:], ["E2 售价$20", "报价10 元"])

    def test_analysis_filters_unselected_fields_and_unsolicited_citations(self):
        def remote(url, key, payload):
            system, user = payload["messages"]
            material = json.loads(user["content"])
            self.assertEqual(material["任务背景与现有方案"], {"产品": "咖啡", "价格": "10 元"})
            self.assertEqual(material["外部材料"], [])
            fields = json.loads(system["content"].splitlines()[-1])
            answer = dict.fromkeys(fields, "待核实")
            answer.update({"为什么顾客可能继续用旧办法": "方便性", "先检查哪条材料": "E27"})
            return {"choices": [{"message": {"content": json.dumps(answer)}}]}

        self.network.side_effect = remote
        route = dict(provider="openai", confirm=True, model="test", key="fake-token")
        ctx = {"产品": "咖啡", "价格": "10 元", "未勾选原文": "不发送"}
        out = bridge["ask"]({"ctx": ctx, "route": route})
        self.assertEqual(out["anchor"], "")
        self.assertEqual(out["used"], [])
        self.network.assert_called_once()

    def test_nested_model_fields_are_not_stringified_and_sent(self):
        route = dict(provider="openai", confirm=True, model="test", key="fake-token")
        private = {"附带材料": "不发送"}
        for data in [
            {"ctx": {"品类": "咖啡", "人群": private}},
            {"ctx": {"品类": "咖啡"}, "evidence": [{"id": "E1", "text": "样本", "sample": private}]},
        ]:
            with self.assertRaises(ValueError):
                bridge["extra_call"]({**data, "route": route}, True)
        self.network.assert_not_called()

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
