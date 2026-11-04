"""图片评价的输入解码与结果收敛：纯函数，不触网。"""
import base64
import unittest

from aiohttp import web

import drama_api as api

# 1x1 透明 PNG
TINY_PNG = base64.b64decode(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8AAAwAB/wF/6rJnAAAAAElFTkSuQmCC"
)


class DecodeImagePayloadTests(unittest.TestCase):
    def test_data_url(self):
        body = {"image": "data:image/png;base64," + base64.b64encode(TINY_PNG).decode()}
        blob, mime = api.decode_image_payload(body)
        self.assertEqual(blob, TINY_PNG)
        self.assertEqual(mime, "image/png")

    def test_raw_base64(self):
        body = {"image": base64.b64encode(TINY_PNG).decode()}
        blob, mime = api.decode_image_payload(body)
        self.assertEqual(blob, TINY_PNG)
        self.assertEqual(mime, "image/png")

    def test_missing_image(self):
        with self.assertRaises(web.HTTPBadRequest):
            api.decode_image_payload({})

    def test_invalid_base64(self):
        with self.assertRaises(web.HTTPBadRequest):
            api.decode_image_payload({"image": "data:image/png;base64,@@@not-base64@@@"})

    def test_rejects_non_image_mime(self):
        with self.assertRaises(web.HTTPBadRequest):
            api.decode_image_payload(
                {"image": "data:text/plain;base64," + base64.b64encode(b"hello").decode()}
            )


class NormalizeReviewTests(unittest.TestCase):
    def test_full_payload(self):
        review = api.normalize_review(
            {
                "score": "82",
                "verdict": "结构正确，手指仍需修正",
                "positives": ["多视图齐全", "服装一致"],
                "issues": [
                    {"severity": "high", "detail": "左手手指数量异常"},
                    {"severity": "unknown", "detail": "背景出现多余道具"},
                ],
                "suggestions": ["强调五指手部", "清理背景杂物"],
                "promptAdd": "detailed hands, five fingers",
                "negativeAdd": "extra fingers",
            }
        )
        self.assertEqual(review["score"], 82)
        self.assertEqual(review["verdict"], "结构正确，手指仍需修正")
        self.assertEqual(len(review["issues"]), 2)
        # 非法严重度回落为 medium
        self.assertEqual(review["issues"][1]["severity"], "medium")
        self.assertEqual(review["promptAdd"], "detailed hands, five fingers")

    def test_score_clamped(self):
        self.assertEqual(api.normalize_review({"score": 140})["score"], 100)
        self.assertEqual(api.normalize_review({"score": -20})["score"], 0)

    def test_missing_score_is_none(self):
        self.assertIsNone(api.normalize_review({"verdict": "还行"})["score"])
        self.assertIsNone(api.normalize_review({"score": "abc"})["score"])

    def test_string_issues_and_empty_values(self):
        review = api.normalize_review(
            {"issues": ["整体偏暗", ""], "positives": [], "suggestions": None, "promptAdd": None}
        )
        self.assertEqual(len(review["issues"]), 1)
        self.assertEqual(review["issues"][0]["severity"], "medium")
        self.assertEqual(review["positives"], [])
        self.assertEqual(review["suggestions"], [])
        self.assertEqual(review["promptAdd"], "")

    def test_lists_are_capped(self):
        review = api.normalize_review(
            {
                "issues": [{"detail": f"问题 {i}"} for i in range(20)],
                "suggestions": [f"建议 {i}" for i in range(20)],
                "positives": [f"优点 {i}" for i in range(20)],
            }
        )
        self.assertEqual(len(review["issues"]), 8)
        self.assertEqual(len(review["suggestions"]), 6)
        self.assertEqual(len(review["positives"]), 4)


if __name__ == "__main__":
    unittest.main()
