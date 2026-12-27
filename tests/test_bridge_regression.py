"""Run the market check in the built launcher with deterministic model replies."""

import unittest
from unittest.mock import patch

from test_bridge import bridge


class MarketRegressionTests(unittest.TestCase):
    def check_market(self, evidence, invalid, valid):
        def model(_, req):
            fields = req["response_format"]["json_schema"]["schema"]["properties"]
            return dict(zip(fields, ["E1", *invalid, *valid])), "fixture"

        payload = {
            "ctx": {"品类": "茶"},
            "evidence": [{"id": f"E{i}", "text": t} for i, t in enumerate(evidence, 1)],
        }
        with patch.dict(bridge, structured=model):
            texts = bridge["extra_call"](payload, True)["texts"]
        for item in texts[:len(invalid)]:
            self.assertIn("已隐藏", item)
        self.assertEqual(texts[len(invalid):], valid)

    def test_market_keeps_amounts_with_their_cited_excerpts(self):
        self.check_market(
            ["标价10元", "标价20元"],
            ["E1 标价20元，E2 标价10元", "20元（Ｅ１）；10元（Ｅ２）"],
            ["E1 标价10元，E2 标价20元", "10元（E1）；20元（E2）"],
        )
        self.check_market(
            ["标价10元", "标价20元"],
            ["E1 显示，标价20元。E2 显示，标价10元", "E1 标价20元而 E2 标价10元"],
            ["E1 显示，标价10元。E2 显示，标价20元", "E1 标价10元而 E2 标价20元"],
        )

    def test_market_keeps_scaled_currencies_and_decimal_fractions(self):
        self.check_market(
            ["标价5万美元，折扣5%"],
            ["标价5万日元", "折扣.5%"],
            ["标价5.00万美元", "折扣５％"],
        )

    def test_market_recognizes_currency_prefixes(self):
        self.check_market(
            ["原价20 USD，现价￥88"],
            ["原价USD 21", "现价¥89"],
            ["原价USD 20", "现价¥88"],
        )
        self.check_market(
            ["iPhone15 待核"],
            ["依据Ｅ９", "参见e2"],
            ["iPhone15 价格待核", "参见E1"],
        )
