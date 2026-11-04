# -*- coding: utf-8 -*-
"""分镜（幕 → ≤15 秒镜头）：技能加载、时长夹取、幕覆盖、parts 编号、提示词截断。

核心约束来自 MiniMax H3：单段 4–15 秒、提示词 ≤7000 字符。
运行：python -m unittest tests.test_storyboard -v
"""
import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

import drama_api as api

SCENE = {
    "id": "scene-001",
    "index": 3,
    "title": "破庙夜话",
    "slug": "内景 · 破庙 · 夜",
    "location": "破庙",
    "timeOfDay": "夜",
    "interior": True,
    "synopsis": "沈砚在破庙避雨，遇到等候多时的说书人。",
    "description": "梁柱倾颓，火堆将熄，雨水从破洞滴落。",
    "acts": [
        {
            "id": "act-01",
            "index": 1,
            "heading": "推门",
            "beat": "紧张与试探",
            "characters": ["沈砚"],
            "action": ["沈砚推门而入，雨水顺着衣角滴落。"],
            "narration": [],
            "dialogue": [{"character": "沈砚", "line": "有人吗？"}],
            "sourceQuote": "他推门而入。",
        },
        {
            "id": "act-02",
            "index": 2,
            "heading": "说书人抬头",
            "beat": "危险逼近",
            "characters": ["沈砚", "说书人"],
            "action": ["说书人从阴影里抬起头，火光照亮半张脸。"],
            "narration": ["雨声忽然大了。"],
            "dialogue": [{"character": "说书人", "line": "等了你好久。"}],
            "sourceQuote": "他抬起头。",
        },
    ],
}


def shot(**overrides):
    base = {
        "actIndex": 1,
        "durationSec": 6,
        "shotSize": "MS",
        "cameraAngle": "平视",
        "cameraMove": "缓慢推近",
        "description": "沈砚推门进入破庙，雨水顺着衣角落下。",
        "action": "推门而入",
        "characters": ["沈砚"],
        "dialogue": [{"character": "沈砚", "line": "有人吗？"}],
        "narration": "",
        "videoPrompt": "Slow push in on a rain-soaked traveler as he pushes the ruined temple door open.",
        "continuity": "承接上一场雨中赶路",
    }
    base.update(overrides)
    return base


class SkillLoadingTests(unittest.TestCase):
    def test_skill_body_loaded_without_frontmatter(self):
        body, version = api.load_skill_body(api.STORYBOARD_SKILL_NAME)
        self.assertTrue(body)
        # 版本号随技能内容走；这里只校验格式与「不是兜底」，不钉死具体数字。
        self.assertRegex(version, r"^\d+\.\d+\.\d+$")
        self.assertNotIn("---", body.splitlines()[0])
        self.assertIn("15", body)
        # 关键帧不是固定三帧：技能里必须给出 1 / 2 / 3 的判断口径。
        self.assertIn("keyframeCount", body)

    def test_missing_skill_returns_empty(self):
        body, version = api.load_skill_body("does-not-exist")
        self.assertEqual(body, "")
        self.assertEqual(version, "")

    def test_path_traversal_rejected(self):
        body, _ = api.load_skill_body("../skills/minimax-h3-storyboard")
        self.assertEqual(body, "")

    def test_system_prompt_reports_loaded(self):
        skill = api.storyboard_system_prompt()
        self.assertTrue(skill["loaded"])
        self.assertEqual(skill["name"], "minimax-h3-storyboard")
        self.assertGreater(len(skill["fingerprint"]), 8)
        self.assertIn("JSON", skill["system"])

    def test_strip_frontmatter_handles_plain_text(self):
        self.assertEqual(api.strip_skill_frontmatter("# 标题\n正文"), "# 标题\n正文")

    def test_frontmatter_value_reads_version(self):
        text = "---\nname: x\nversion: 2.3.4\n---\n正文"
        self.assertEqual(api.frontmatter_value(text, "version"), "2.3.4")


class ShotDurationTests(unittest.TestCase):
    def test_clamps_to_h3_range(self):
        self.assertEqual(api.shot_seconds(1), api.MIN_SHOT_SEC)
        self.assertEqual(api.shot_seconds(0), api.MIN_SHOT_SEC)
        self.assertEqual(api.shot_seconds(60), api.MAX_SHOT_SEC)
        self.assertEqual(api.shot_seconds(15), 15)
        self.assertEqual(api.shot_seconds(4), 4)

    def test_rounds_and_falls_back(self):
        self.assertEqual(api.shot_seconds(7.6), 8)
        self.assertEqual(api.shot_seconds("9"), 9)
        self.assertEqual(api.shot_seconds("abc"), 6)
        self.assertEqual(api.shot_seconds(None), 6)


class NormalizeStoryboardTests(unittest.TestCase):
    def test_splits_act_into_two_shots_and_numbers_parts(self):
        raw = {
            "shots": [
                shot(actIndex=1, durationSec=6),
                shot(actIndex=1, durationSec=8, description="沈砚抬头。"),
                shot(actIndex=2, durationSec=5),
            ]
        }
        shots, warnings = api.normalize_storyboard(raw, SCENE)
        self.assertEqual(len(shots), 3)
        self.assertEqual([row["part"] for row in shots], [1, 2, 1])
        self.assertEqual([row["parts"] for row in shots], [2, 2, 1])
        self.assertEqual(warnings, [])
        self.assertEqual(shots[0]["id"], "shot-003-01")
        self.assertEqual(shots[0]["actHeading"], "推门")

    def test_duration_over_limit_is_clamped_and_warned(self):
        shots, warnings = api.normalize_storyboard(
            {"shots": [shot(durationSec=20), shot(actIndex=2, durationSec=2)]}, SCENE
        )
        self.assertEqual([row["durationSec"] for row in shots], [15, 4])
        self.assertTrue(any("超过 15s" in row for row in warnings))
        self.assertTrue(any("短于 4s" in row for row in warnings))

    def test_missing_act_is_reported(self):
        shots, warnings = api.normalize_storyboard({"shots": [shot(actIndex=1)]}, SCENE)
        self.assertEqual(len(shots), 1)
        self.assertTrue(any("第 2 幕" in row and "没有" in row for row in warnings))

    def test_invalid_act_index_falls_back_to_first_act(self):
        shots, warnings = api.normalize_storyboard({"shots": [shot(actIndex=99)]}, SCENE)
        self.assertEqual(shots[0]["actIndex"], 1)
        self.assertTrue(any("幕号无效" in row for row in warnings))

    def test_long_prompt_is_truncated(self):
        shots, warnings = api.normalize_storyboard(
            {"shots": [shot(videoPrompt="x" * 9000), shot(actIndex=2)]}, SCENE
        )
        self.assertEqual(len(shots[0]["videoPrompt"]), api.SHOT_PROMPT_LIMIT)
        self.assertTrue(any("截断" in row for row in warnings))

    def test_unknown_shot_size_falls_back_to_ms(self):
        shots, _ = api.normalize_storyboard({"shots": [shot(shotSize="wide"), shot(actIndex=2)]}, SCENE)
        self.assertEqual(shots[0]["shotSize"], "MS")

    def test_dialogue_accepts_dict_and_string(self):
        shots, _ = api.normalize_storyboard(
            {"shots": [shot(dialogue=[{"character": "沈砚", "line": "有人吗？"}, "雨更大了", {"line": ""}]),
                       shot(actIndex=2)]},
            SCENE,
        )
        self.assertEqual(len(shots[0]["dialogue"]), 2)
        self.assertEqual(shots[0]["dialogue"][0]["character"], "沈砚")
        self.assertEqual(shots[0]["dialogue"][1]["line"], "雨更大了")

    def test_empty_prompt_is_warned(self):
        _, warnings = api.normalize_storyboard(
            {"shots": [shot(videoPrompt="   "), shot(actIndex=2)]}, SCENE
        )
        self.assertTrue(any("缺少 videoPrompt" in row for row in warnings))

    def test_missing_shots_raises(self):
        with self.assertRaises(ValueError):
            api.normalize_storyboard({}, SCENE)
        with self.assertRaises(ValueError):
            api.normalize_storyboard({"shots": []}, SCENE)

    def test_scene_without_acts_raises(self):
        with self.assertRaises(ValueError):
            api.normalize_storyboard({"shots": [shot()]}, {"id": "s", "index": 1, "acts": []})


class StoryboardUserPromptTests(unittest.TestCase):
    def test_prompt_includes_scene_acts_and_limits(self):
        acts = SCENE["acts"]
        text = api.build_storyboard_user(SCENE, acts, [{"name": "沈砚", "identity": "落第书生"}], "anime style")
        self.assertIn("第 3 场《破庙夜话》", text)
        self.assertIn("内景", text)
        self.assertIn("anime style", text)
        self.assertIn("本场共 2 幕", text)
        self.assertIn("第 1 幕 · 推门", text)
        self.assertIn("4–15 秒", text)
        self.assertIn("3.5 字", text)
        self.assertIn("沈砚：落第书生", text)
        self.assertIn("「有人吗？」", text)
        self.assertIn("keyframeCount", text)

    def test_act_block_keeps_dialogue_and_quote(self):
        block = api.format_storyboard_act(SCENE["acts"][1], 2)
        self.assertIn("第 2 幕 · 说书人抬头", block)
        self.assertIn("危险逼近", block)
        self.assertIn("说书人：「等了你好久。」", block)
        self.assertIn("原文锚点：他抬起头。", block)

    def test_project_setting_is_injected_into_storyboard_prompt(self):
        """项目设定是这部戏的改编方向：分镜也必须照着走，不能只有角色和剧本吃它。"""
        acts = SCENE["acts"]
        setting = "冷峻写实，节奏偏慢，情绪克制，不写爽点。"
        with_setting = api.build_storyboard_user(SCENE, acts, [], "realistic", setting)
        without = api.build_storyboard_user(SCENE, acts, [], "realistic")
        self.assertIn("【项目整体设定 · 分镜节奏与画面取向需遵循】", with_setting)
        self.assertIn(setting, with_setting)
        # 设定块在最前面：优先级要先于场次信息被读到。
        self.assertTrue(with_setting.startswith("【项目整体设定"))
        self.assertNotIn("项目整体设定", without)
        # 场次内容不能因为塞了设定就丢。
        self.assertIn("第 1 幕 · 推门", with_setting)


class KeyframePlanTests(unittest.TestCase):
    """关键帧数量由镜头需求决定：一帧够就别硬拆成三帧。"""

    def test_single_frame_plan_keeps_only_first(self):
        shots, warnings = api.normalize_storyboard(
            {"shots": [shot(keyframeCount=1, keyframeReason="角色维持一个动作"), shot(actIndex=2)]}, SCENE
        )
        self.assertEqual(shots[0]["keyframeCount"], 1)
        self.assertEqual(shots[0]["keyframeRoles"], ["first"])
        self.assertEqual(shots[0]["keyframeReason"], "角色维持一个动作")
        self.assertEqual(warnings, [])

    def test_two_frames_map_to_first_and_last(self):
        shots, _ = api.normalize_storyboard(
            {"shots": [shot(keyframeCount=2), shot(actIndex=2, keyframeCount=2)]}, SCENE
        )
        self.assertEqual(shots[0]["keyframeRoles"], ["first", "last"])

    def test_three_frames_map_to_first_mid_last(self):
        shots, _ = api.normalize_storyboard(
            {"shots": [shot(keyframeCount=3), shot(actIndex=2, keyframeCount=3)]}, SCENE
        )
        self.assertEqual(shots[0]["keyframeRoles"], ["first", "mid", "last"])

    def test_out_of_range_count_is_clamped_and_warned(self):
        shots, warnings = api.normalize_storyboard(
            {"shots": [shot(keyframeCount=7), shot(actIndex=2, keyframeCount=0)]}, SCENE
        )
        self.assertEqual([row["keyframeCount"] for row in shots], [3, 1])
        self.assertTrue(any("关键帧数量" in row for row in warnings))

    def test_accepts_nested_plan_object(self):
        shots, _ = api.normalize_storyboard(
            {"shots": [shot(keyframePlan={"count": 2, "reason": "有起身动作"}), shot(actIndex=2)]}, SCENE
        )
        self.assertEqual(shots[0]["keyframeCount"], 2)
        self.assertEqual(shots[0]["keyframeReason"], "有起身动作")

    def test_missing_count_falls_back_to_duration_and_camera(self):
        # 机位固定 + 时长短 → 一帧足够
        still_short, _ = api.normalize_storyboard(
            {"shots": [shot(durationSec=5, cameraMove="固定"), shot(actIndex=2)]}, SCENE
        )
        self.assertEqual(still_short[0]["keyframeCount"], 1)
        self.assertTrue(still_short[0]["keyframeReason"])
        # 时长拉到 12 秒 → 动作跨度大，需要三帧
        long_shot, _ = api.normalize_storyboard(
            {"shots": [shot(durationSec=12, cameraMove="固定"), shot(actIndex=2)]}, SCENE
        )
        self.assertEqual(long_shot[0]["keyframeCount"], 3)
        # 机位固定、10 秒 → 有推进但不算大跨度，两帧
        medium, _ = api.normalize_storyboard(
            {"shots": [shot(durationSec=10, cameraMove="固定"), shot(actIndex=2)]}, SCENE
        )
        self.assertEqual(medium[0]["keyframeCount"], 2)
        # 机位在动（跟拍/推近）→ 构图会重构，三帧
        moving, _ = api.normalize_storyboard(
            {"shots": [shot(durationSec=10, cameraMove="跟拍"), shot(actIndex=2)]}, SCENE
        )
        self.assertEqual(moving[0]["keyframeCount"], 3)


if __name__ == "__main__":
    unittest.main()
