"""关键帧提示词与视频任务装配：纯函数，不触网、不落盘。"""
import base64
import unittest

import drama_api as api

SHOT = {
    "id": "shot-1",
    "shotSize": "MCU",
    "videoPrompt": "slow push in, a young swordsman in a grey robe grips the hilt, rain on stone steps",
    "description": "雨夜拔剑",
}

PNG = base64.b64encode(b"\x89PNG\r\n\x1a\n" + b"frame-bytes").decode()


class KeyframeRoleTests(unittest.TestCase):
    def test_known_roles(self):
        for role in ("first", "mid", "last"):
            self.assertEqual(api.normalize_keyframe_role(role), role)

    def test_uppercase_and_spaces(self):
        self.assertEqual(api.normalize_keyframe_role("  LAST "), "last")

    def test_unknown_falls_back_to_first(self):
        self.assertEqual(api.normalize_keyframe_role("middle"), "first")
        self.assertEqual(api.normalize_keyframe_role(None), "first")


class ComposeKeyframePromptTests(unittest.TestCase):
    def test_wraps_with_film_still_frame(self):
        out = api.compose_keyframe_prompt("first", SHOT)
        self.assertTrue(out.startswith(api.KEYFRAME_PREFIX))
        self.assertTrue(out.endswith(api.KEYFRAME_SUFFIX))

    def test_each_role_uses_its_own_moment(self):
        outs = {role: api.compose_keyframe_prompt(role, SHOT) for role in api.KEYFRAME_ROLES}
        for role, text in outs.items():
            self.assertIn(api.KEYFRAME_ROLE_CLAUSE[role], text)
        self.assertEqual(len(set(outs.values())), 3)

    def test_shot_size_spelled_out_for_model(self):
        out = api.compose_keyframe_prompt("mid", SHOT)
        self.assertIn("medium close-up", out)

    def test_unknown_shot_size_does_not_leak_code(self):
        out = api.compose_keyframe_prompt("mid", {**SHOT, "shotSize": "XXL"})
        self.assertNotIn("XXL", out)

    def test_style_is_prefixed_once(self):
        out = api.compose_keyframe_prompt("last", SHOT, "ink wash painting")
        self.assertEqual(out.count("ink wash painting"), 1)

    def test_blank_style_leaves_no_double_period(self):
        out = api.compose_keyframe_prompt("last", SHOT, "   ")
        self.assertNotIn("..", out)

    def test_falls_back_to_description(self):
        shot = {"shotSize": "LS", "description": "破庙外，风雪压住台阶"}
        out = api.compose_keyframe_prompt("first", shot)
        self.assertIn("破庙外", out)

    def test_truncates_long_source(self):
        shot = {"shotSize": "LS", "videoPrompt": "x" * 2000}
        out = api.compose_keyframe_prompt("first", shot)
        self.assertIn("x" * 1600, out)
        self.assertNotIn("x" * 1601, out)

    def test_never_reuses_scene_or_sheet_framing(self):
        """空镜/设定图模板会改构图，关键帧必须自己起句。"""
        out = api.compose_keyframe_prompt("first", SHOT)
        self.assertNotIn(api.SCENE_PLATE_PREFIX, out)
        self.assertNotIn(api.REFERENCE_SHEET_PREFIX, out)


class ComposeKeyframeEditPromptTests(unittest.TestCase):
    def test_locks_composition_but_advances_action(self):
        out = api.compose_keyframe_edit_prompt("last", SHOT)
        self.assertTrue(out.startswith(api.EDIT_PROMPT_PREFIX))
        self.assertTrue(out.endswith(api.EDIT_PROMPT_SUFFIX))
        self.assertIn("advance the action", out)
        self.assertIn(api.KEYFRAME_EDIT_MOMENT["last"], out)

    def test_moments_differ_per_role(self):
        outs = {role: api.compose_keyframe_edit_prompt(role, SHOT) for role in api.KEYFRAME_ROLES}
        self.assertEqual(len(set(outs.values())), 3)

    def test_keeps_shot_description_for_context(self):
        out = api.compose_keyframe_edit_prompt("mid", SHOT)
        self.assertIn("grips the hilt", out)


class NormalizeKeyframeReferencesTests(unittest.TestCase):
    def test_keeps_order_and_roles(self):
        rows = api.normalize_keyframe_references(
            [
                {"role": "character", "id": "char-1", "image": f"data:image/png;base64,{PNG}"},
                {"role": "scene", "id": "scene-2", "image": f"data:image/png;base64,{PNG}"},
            ]
        )
        self.assertEqual([row["role"] for row in rows], ["character", "scene"])
        self.assertEqual([row["id"] for row in rows], ["char-1", "scene-2"])
        self.assertEqual(rows[0]["mime"], "image/png")
        self.assertGreater(len(rows[0]["bytes"]), 0)

    def test_unknown_role_becomes_other(self):
        rows = api.normalize_keyframe_references(
            [{"role": "prop", "image": f"data:image/png;base64,{PNG}"}]
        )
        self.assertEqual(rows[0]["role"], "other")

    def test_skips_items_without_image(self):
        rows = api.normalize_keyframe_references(
            [{"role": "character"}, {"role": "scene", "image": f"data:image/png;base64,{PNG}"}]
        )
        self.assertEqual(len(rows), 1)
        self.assertEqual(rows[0]["role"], "scene")

    def test_ignores_non_list(self):
        self.assertEqual(api.normalize_keyframe_references(None), [])
        self.assertEqual(api.normalize_keyframe_references("character.png"), [])

    def test_caps_reference_count(self):
        rows = api.normalize_keyframe_references(
            [{"role": "character", "image": f"data:image/png;base64,{PNG}"}] * 7
        )
        self.assertEqual(len(rows), api.KEYFRAME_REFERENCE_LIMIT)


class ComposeKeyframeReferencePromptTests(unittest.TestCase):
    def test_numbers_references_in_order(self):
        out = api.compose_keyframe_reference_prompt("first", SHOT, ["character", "scene"], "ink wash painting")
        self.assertIn("image 1 is the character reference", out)
        self.assertIn("image 2 is the location reference", out)

    def test_forbids_copying_reference_layout(self):
        out = api.compose_keyframe_reference_prompt("first", SHOT, ["character"], "")
        lowered = out.lower()
        self.assertNotIn("character design sheet", lowered)
        # 参考图只定人定景，不能把设定图的排版一起复制过来
        self.assertIn("do not copy the reference layout", lowered)
        self.assertIn("do not output a character sheet", lowered)
        self.assertIn("no collage", lowered)
        self.assertIn("no text", lowered)

    def test_keeps_shot_size_and_style(self):
        out = api.compose_keyframe_reference_prompt("first", SHOT, ["character", "scene"], "ink wash painting")
        self.assertIn("medium close-up", out)
        self.assertIn("ink wash painting.", out)
        self.assertIn("rain on stone steps", out)

    def test_role_moment_differs(self):
        first = api.compose_keyframe_reference_prompt("first", SHOT, ["character"], "")
        last = api.compose_keyframe_reference_prompt("last", SHOT, ["character"], "")
        self.assertIn(api.KEYFRAME_ROLE_CLAUSE["first"], first)
        self.assertIn(api.KEYFRAME_ROLE_CLAUSE["last"], last)
        self.assertNotEqual(first, last)

    def test_scene_only_never_mentions_character_reference(self):
        """只有空镜时就别提角色参考：否则模型会自己补一个不存在的人。"""
        out = api.compose_keyframe_reference_prompt("first", SHOT, ["scene"], "")
        self.assertIn("location reference defines architecture", out)
        self.assertNotIn("character reference", out)
        self.assertNotIn("identity consistent", out)

    def test_character_only_never_mentions_location_reference(self):
        out = api.compose_keyframe_reference_prompt("first", SHOT, ["character"], "")
        self.assertIn("character reference defines face", out)
        self.assertNotIn("location reference", out)

    def test_multiple_characters_are_two_character_references(self):
        out = api.compose_keyframe_reference_prompt("first", SHOT, ["character", "character", "scene"], "")
        self.assertIn("image 1 is the character reference", out)
        self.assertIn("image 2 is the character reference", out)
        self.assertIn("image 3 is the location reference", out)


CHAR_SHOT = dict(SHOT, characters=["沈砚"])


class KeyframeReferenceGateTests(unittest.TestCase):
    """有角色的镜头不许降级成纯文字：没有参考图就拦住。"""

    def test_character_shot_without_references_is_rejected(self):
        reason = api.keyframe_reference_gap(CHAR_SHOT, False, [], True)
        self.assertIn("沈砚", reason)
        self.assertIn("角色设定图", reason)
        self.assertIn("拒绝生成", reason)

    def test_character_shot_with_references_passes(self):
        refs = [{"role": "character", "bytes": b"x", "mime": "image/png"}]
        self.assertEqual(api.keyframe_reference_gap(CHAR_SHOT, False, refs, True), "")

    def test_anchor_bypasses_reference_requirement(self):
        self.assertEqual(api.keyframe_reference_gap(CHAR_SHOT, True, [], True), "")

    def test_opt_out_allows_text_only(self):
        self.assertEqual(api.keyframe_reference_gap(CHAR_SHOT, False, [], False), "")

    def test_empty_scene_shot_is_not_blocked(self):
        shot = dict(SHOT, characters=[])
        self.assertEqual(api.keyframe_reference_gap(shot, False, [], True), "")


class NormalizeVideoReferenceTests(unittest.TestCase):
    def test_image_is_decoded_and_hashed(self):
        ref, verified = api.normalize_video_reference({"role": "first", "image": f"data:image/png;base64,{PNG}"}, 1)
        self.assertTrue(verified)
        self.assertTrue(ref["verified"])
        self.assertEqual(ref["mime"], "image/png")
        self.assertGreater(ref["bytes"], 0)
        self.assertEqual(len(ref["sha256"]), 16)

    def test_declared_bytes_without_image_is_unverified(self):
        ref, verified = api.normalize_video_reference({"role": "last", "bytes": 2048}, 2)
        self.assertFalse(verified)
        self.assertEqual(ref["bytes"], 2048)
        self.assertEqual(ref["sha256"], "")
        self.assertEqual(ref["order"], 2)

    def test_unknown_role_becomes_reference(self):
        ref, _ = api.normalize_video_reference({"role": "cover", "bytes": 10}, 1)
        self.assertEqual(ref["role"], "reference")

    def test_rejects_item_without_image_or_bytes(self):
        with self.assertRaises(api.web.HTTPBadRequest):
            api.normalize_video_reference({"role": "first"}, 1)

    def test_rejects_non_object(self):
        with self.assertRaises(api.web.HTTPBadRequest):
            api.normalize_video_reference("shot-1.png", 1)


class AssembleVideoTaskTests(unittest.TestCase):
    def test_minimal_task_has_no_vendor_contract(self):
        task, warnings = api.assemble_video_task({"shotId": "s1", "prompt": "a b c", "durationSec": 6})
        self.assertEqual(task["contractVersion"], api.VIDEO_TASK_VERSION)
        self.assertEqual(task["shotId"], "s1")
        self.assertEqual(task["durationSec"], 6)
        self.assertIsNone(task["vendorContract"])
        self.assertEqual(task["referenceCount"], 0)
        self.assertTrue(any("没有参考帧" in row for row in warnings))

    def test_references_are_ordered_and_counted(self):
        task, _ = api.assemble_video_task(
            {
                "shotId": "s1",
                "prompt": "a b c",
                "durationSec": 8,
                "references": [
                    {"role": "first", "image": f"data:image/png;base64,{PNG}"},
                    {"role": "mid", "bytes": 100},
                    {"role": "last", "bytes": 200},
                ],
            }
        )
        self.assertEqual([row["order"] for row in task["references"]], [1, 2, 3])
        self.assertEqual(task["referenceCount"], 3)
        self.assertEqual(task["verifiedReferenceCount"], 1)

    def test_duration_is_clamped_with_warning(self):
        task, warnings = api.assemble_video_task({"prompt": "p", "durationSec": 40})
        self.assertEqual(task["durationSec"], api.MAX_SHOT_SEC)
        self.assertTrue(any("40s" in row for row in warnings))

    def test_duration_rounds_to_integer(self):
        task, _ = api.assemble_video_task({"prompt": "p", "durationSec": "7.6"})
        self.assertEqual(task["durationSec"], 8)

    def test_prompt_is_truncated_with_warning(self):
        task, warnings = api.assemble_video_task({"prompt": "x" * (api.SHOT_PROMPT_LIMIT + 50), "durationSec": 5})
        self.assertEqual(task["promptLength"], api.SHOT_PROMPT_LIMIT)
        self.assertTrue(any("上限" in row for row in warnings))

    def test_reference_limit(self):
        rows = [{"role": "reference", "bytes": 10} for _ in range(api.VIDEO_REFERENCE_LIMIT + 3)]
        task, warnings = api.assemble_video_task({"prompt": "p", "durationSec": 5, "references": rows})
        self.assertEqual(task["referenceCount"], api.VIDEO_REFERENCE_LIMIT)
        self.assertTrue(any("上限" in row for row in warnings))

    def test_default_shot_id(self):
        task, _ = api.assemble_video_task({"prompt": "p", "durationSec": 5})
        self.assertEqual(task["shotId"], "shot")

    def test_missing_prompt_rejected(self):
        with self.assertRaises(api.web.HTTPBadRequest):
            api.assemble_video_task({"durationSec": 5})

    def test_missing_duration_rejected(self):
        with self.assertRaises(api.web.HTTPBadRequest):
            api.assemble_video_task({"prompt": "p"})

    def test_bad_duration_rejected(self):
        with self.assertRaises(api.web.HTTPBadRequest):
            api.assemble_video_task({"prompt": "p", "durationSec": "六秒"})


if __name__ == "__main__":
    unittest.main()
