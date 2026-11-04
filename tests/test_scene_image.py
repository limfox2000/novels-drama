"""场景空镜 / 人物设定图的提示词组装：纯函数，不触网、不落盘。"""
import unittest

import drama_api as api


class ComposeScenePlateTests(unittest.TestCase):
    def test_wraps_with_plate_framing(self):
        out = api.compose_scene_plate_prompt("ancient courtyard, dusk, red lanterns")
        self.assertTrue(out.startswith(api.SCENE_PLATE_PREFIX))
        self.assertIn("ancient courtyard, dusk, red lanterns", out)
        self.assertTrue(out.endswith(api.SCENE_PLATE_SUFFIX))

    def test_does_not_repeat_style(self):
        """scene.imagePrompt 已并入画风，空镜组装不能再拼一次 style。"""
        style = "2D anime illustration style, clean lineart"
        out = api.compose_scene_plate_prompt(f"{style}. ancient courtyard")
        self.assertEqual(out.count(style), 1)

    def test_truncates_long_prompt(self):
        out = api.compose_scene_plate_prompt("x" * 1500)
        self.assertIn("x" * 1200, out)
        self.assertNotIn("x" * 1201, out)

    def test_blank_prompt_keeps_frame(self):
        out = api.compose_scene_plate_prompt("   ")
        self.assertTrue(out.startswith(api.SCENE_PLATE_PREFIX))
        self.assertTrue(out.endswith(api.SCENE_PLATE_SUFFIX))


class ComposeCharacterPromptTests(unittest.TestCase):
    def test_includes_style_and_sheet_layout(self):
        out = api.compose_character_prompt("silver hair, red robe", "ink wash style")
        self.assertIn("ink wash style", out)
        self.assertIn("silver hair, red robe", out)
        self.assertTrue(out.startswith(api.REFERENCE_SHEET_PREFIX))
        self.assertTrue(out.endswith(api.REFERENCE_SHEET_SUFFIX))

    def test_default_style_when_blank(self):
        out = api.compose_character_prompt("portrait", "")
        self.assertIn(api.DEFAULT_IMAGE_STYLE, out)


class SceneNegativeTests(unittest.TestCase):
    def test_base_terms_added(self):
        merged = api.merge_negative_terms("muddy colors", api.SCENE_NEGATIVE_BASE)
        self.assertIn("muddy colors", merged)
        self.assertIn("watermark", merged)
        self.assertIn("people", merged)

    def test_duplicates_removed(self):
        merged = api.merge_negative_terms("people, blurry", api.SCENE_NEGATIVE_BASE)
        self.assertEqual(merged.count("people"), 1)
        self.assertEqual(merged.count("blurry"), 1)


if __name__ == "__main__":
    unittest.main()
