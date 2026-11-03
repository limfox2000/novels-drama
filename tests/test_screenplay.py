# -*- coding: utf-8 -*-
"""剧本模块纯函数单元测试：场定位、跨段合并、幕结构校验。

运行：C:/Users/Administrator/AppData/Local/Programs/Python/Python310/python.exe -m unittest tests.test_screenplay -v
"""
import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

import drama_api as api


class LocateQuoteTests(unittest.TestCase):
    def test_basic_hit(self):
        text = "第一章 风雪夜\n李逍遥走进客栈，掌柜抬头看了他一眼。\n夜深了。"
        hit = api.locate_quote(text, 0, len(text), "李逍遥走进客栈，掌柜抬头")
        self.assertIsNotNone(hit)
        start, end = hit
        self.assertEqual(text[start:end], "李逍遥走进客栈，掌柜抬头")

    def test_whitespace_insensitive(self):
        text = "李逍遥  走进客栈，\n掌柜抬头看了他一眼。"
        hit = api.locate_quote(text, 0, len(text), "李逍遥走进客栈，掌柜抬头")
        self.assertIsNotNone(hit)
        start, end = hit
        # 命中终点应落在原文「掌柜抬头」之后
        self.assertIn("掌柜抬头", text[start:end])

    def test_miss_returns_none(self):
        text = " completely unrelated 内容 "
        self.assertIsNone(api.locate_quote(text, 0, len(text), "不存在的句子内容"))

    def test_too_short_quote_ignored(self):
        text = "abc def ghi"
        self.assertIsNone(api.locate_quote(text, 0, len(text), "abc"))


KNOWN = {
    api.norm_key("李逍遥"): "李逍遥",
    api.norm_key("逍遥"): "李逍遥",
    api.norm_key("酒剑仙"): "酒剑仙",
    api.norm_key("掌柜"): "掌柜",
}


def make_unit(text, start, end, part=1):
    return {
        "id": "u-0001",
        "chapterIndex": 1,
        "chapterTitle": "第一章",
        "part": part,
        "start": start,
        "end": end,
    }


class NormalizePlanResultTests(unittest.TestCase):
    def setUp(self):
        self.text = (
            "客栈大堂，人声鼎沸。李逍遥走进客栈，掌柜抬头看了他一眼。"
            "「客官打尖还是住店？」掌柜问。"
            "李逍遥要了一壶酒，独饮到月上中天。"
            "翌日清晨，城外山道。酒剑仙拦住了他的去路。"
        )
        self.unit = make_unit(self.text, 0, len(self.text))

    def test_full_split(self):
        raw = {
            "scenes": [
                {
                    "title": "客栈饮酒",
                    "location": "客栈",
                    "timeOfDay": "夜",
                    "interior": True,
                    "characters": ["李逍遥", "掌柜", "不认识的人"],
                    "synopsis": "李逍遥进客栈饮酒。",
                    "startQuote": "客栈大堂，人声鼎沸",
                    "endQuote": "独饮到月上中天",
                },
                {
                    "title": "山道拦路",
                    "location": "城外山道",
                    "timeOfDay": "晨",
                    "interior": False,
                    "characters": ["逍遥", "酒剑仙"],
                    "synopsis": "酒剑仙拦路。",
                    "startQuote": "翌日清晨，城外山道",
                    "endQuote": "拦住了他的去路",
                },
            ]
        }
        rows, warnings = api.normalize_plan_result(raw, self.unit, self.text, KNOWN)
        self.assertEqual(len(rows), 2)
        # 别名归一：逍遥 → 李逍遥；名单外人物被剔除
        self.assertEqual(rows[0]["characters"], ["李逍遥", "掌柜"])
        self.assertEqual(rows[1]["characters"], ["李逍遥", "酒剑仙"])
        # 边界定位：第二场从「翌日清晨」开始
        self.assertTrue(self.text[rows[1]["start"]:].startswith("翌日清晨"))
        self.assertLess(rows[0]["end"], rows[1]["start"])
        self.assertEqual(rows[0]["timeOfDay"], "夜")
        self.assertTrue(rows[0]["interior"])  # 客栈 = 内景
        self.assertFalse(rows[1]["interior"])  # 山道 = 外景

    def test_missing_quote_falls_back(self):
        raw = {
            "scenes": [
                {
                    "title": "一场",
                    "location": "客栈",
                    "timeOfDay": "未知",
                    "characters": ["李逍遥"],
                    "startQuote": "根本不存在的引文内容啊",
                    "endQuote": "",
                }
            ]
        }
        rows, warnings = api.normalize_plan_result(raw, self.unit, self.text, KNOWN)
        self.assertEqual(len(rows), 1)
        self.assertEqual(rows[0]["start"], 0)
        self.assertEqual(rows[0]["end"], len(self.text))
        self.assertTrue(any("startQuote" in w for w in warnings))

    def test_continues_flags(self):
        raw = {
            "scenes": [
                {
                    "title": "延续场",
                    "location": "客栈",
                    "timeOfDay": "夜",
                    "characters": [],
                    "continuesPrevious": True,
                    "continuesNext": True,
                    "startQuote": "",
                    "endQuote": "",
                }
            ]
        }
        rows, _ = api.normalize_plan_result(raw, self.unit, self.text, KNOWN)
        self.assertEqual(rows[0]["start"], 0)
        self.assertEqual(rows[0]["end"], len(self.text))
        self.assertTrue(rows[0]["continuesPrevious"])

    def test_empty_scenes_raises(self):
        with self.assertRaises(ValueError):
            api.normalize_plan_result({"scenes": []}, self.unit, self.text, KNOWN)


class MergePlannedScenesTests(unittest.TestCase):
    def test_cross_chunk_merge(self):
        rows = [
            {"title": "A", "start": 0, "end": 100, "characters": ["李逍遥"], "continuesPrevious": False},
            {"title": "B", "start": 100, "end": 180, "characters": ["酒剑仙"], "continuesPrevious": True},
            {"title": "C", "start": 180, "end": 260, "characters": [], "continuesPrevious": False},
        ]
        merged = api.merge_planned_scenes(rows)
        self.assertEqual([r["title"] for r in merged], ["A", "C"])
        self.assertEqual(merged[0]["end"], 180)
        self.assertEqual(merged[0]["characters"], ["李逍遥", "酒剑仙"])


class NormalizeWriteResultTests(unittest.TestCase):
    def test_acts_normalization(self):
        raw = {
            "scene": {
                "description": "客栈大堂，油灯昏黄，木桌散落。",
                "imagePrompt": "dimly lit inn hall, wooden beams, warm lantern light",
                "negativePrompt": "text, logo",
            },
            "acts": [
                {
                    "heading": "进门",
                    "characters": ["李逍遥", "路人甲"],
                    "action": ["李逍遥推门而入。", ""],
                    "narration": ["夜色渐深。"],
                    "dialogue": [
                        {"character": "李逍遥", "parenthetical": "低声", "line": "一壶好酒。"},
                        {"character": "不认识", "line": "我是谁？"},
                        {"character": "掌柜", "line": ""},
                    ],
                    "beat": "开场铺垫",
                    "sourceQuote": "李逍遥走进客栈",
                },
                {"nonsense": True},
            ]
        }
        acts, scene_info, warnings = api.normalize_write_result(raw, KNOWN)
        self.assertEqual(len(acts), 1)
        # 场级场景描述与空镜提示词原样解析（画风在落盘前再合成）
        self.assertEqual(scene_info["description"], "客栈大堂，油灯昏黄，木桌散落。")
        self.assertIn("inn hall", scene_info["imagePrompt"])
        self.assertEqual(scene_info["negativePrompt"], "text, logo")
        self.assertFalse(any("场景描述" in w for w in warnings))
        act = acts[0]
        self.assertEqual(act["index"], 1)
        self.assertEqual(act["action"], ["李逍遥推门而入。"])
        self.assertEqual(act["dialogue"][0]["character"], "李逍遥")
        # 名单外人物保留并告警
        self.assertEqual(act["dialogue"][1]["character"], "不认识")
        self.assertTrue(any("名单外人物" in w for w in warnings))
        # 空台词被剔除
        self.assertEqual(len(act["dialogue"]), 2)

    def test_missing_acts_raises(self):
        with self.assertRaises(ValueError):
            api.normalize_write_result({"foo": 1}, KNOWN)

    def test_heading_fallback(self):
        raw = {"acts": [{"action": ["他站着。"], "dialogue": []}]}
        acts, scene_info, warnings = api.normalize_write_result(raw, KNOWN)
        self.assertEqual(acts[0]["heading"], "第 1 幕")
        # 缺少 scene 对象时优雅降级并告警
        self.assertEqual(scene_info, {"description": "", "imagePrompt": "", "negativePrompt": ""})
        self.assertTrue(any("场景描述" in w for w in warnings))


class ComposeSceneSettingTests(unittest.TestCase):
    def test_style_and_negative_base(self):
        info = api.compose_scene_setting(
            {"description": "雨夜长街。", "imagePrompt": "rainy street at night, neon signs", "negativePrompt": "text"},
            "1990s Hong Kong cinema style",
        )
        self.assertTrue(info["imagePrompt"].startswith("1990s Hong Kong cinema style. rainy street"))
        self.assertIn("silhouettes", info["negativePrompt"])
        # 模型自带 negative 与底线重复的 text 只保留一次
        self.assertEqual(info["negativePrompt"].lower().split(", ").count("text"), 1)

    def test_missing_prompt_drops_negative(self):
        info = api.compose_scene_setting({"description": "空场。"}, "style")
        self.assertEqual(info["description"], "空场。")
        self.assertEqual(info["imagePrompt"], "")
        self.assertEqual(info["negativePrompt"], "")


class BuildSceneRecordsTests(unittest.TestCase):
    def test_records_and_chapters(self):
        chapters = [
            {"index": 1, "start": 0, "end": 120},
            {"index": 2, "start": 120, "end": 300},
        ]
        text = "x" * 300
        rows = [
            {
                "title": "客栈",
                "location": "客栈",
                "timeOfDay": "夜",
                "interior": True,
                "characters": ["李逍遥"],
                "synopsis": "饮酒",
                "start": 0,
                "end": 200,
            }
        ]
        scenes = api.build_scene_records(rows, text, chapters)
        self.assertEqual(len(scenes), 1)
        scene = scenes[0]
        self.assertEqual(scene["id"], "scene-001")
        self.assertEqual(scene["sourceChapters"], [1, 2])  # 跨章
        self.assertIn("客栈", scene["slug"])
        self.assertIn("内景", scene["slug"])
        self.assertEqual(scene["status"], "draft")
        self.assertEqual(scene["acts"], [])
        self.assertEqual(scene["description"], "")
        self.assertEqual(scene["imagePrompt"], "")
        self.assertEqual(len(scene["textHash"]), 16)


class SceneCheckpointKeyTests(unittest.TestCase):
    def test_setting_change_invalidates(self):
        scene = {"sourceStart": 0, "sourceEnd": 100, "textHash": "abc"}
        k1 = api.scene_checkpoint_key("h", scene, "cfg", "s1", "c1")
        k2 = api.scene_checkpoint_key("h", scene, "cfg", "s2", "c1")
        self.assertNotEqual(k1, k2)

    def test_force_nonce_invalidates(self):
        scene = {"sourceStart": 0, "sourceEnd": 100, "textHash": "abc"}
        k1 = api.scene_checkpoint_key("h", scene, "cfg", "s1", "c1")
        k2 = api.scene_checkpoint_key("h", scene, "cfg", "s1", "c1", nonce="123")
        self.assertNotEqual(k1, k2)


if __name__ == "__main__":
    unittest.main(verbosity=2)
