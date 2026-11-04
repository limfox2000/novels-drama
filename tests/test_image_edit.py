# -*- coding: utf-8 -*-
"""生图 / 修图双渠道测试：公共模型共用、工作流分离、修图请求组装。

核心约定：
  public   一个模型兼顾生图与修图（images/generations + images/edits），editModel 留空即继承；
  workflow 生图与修图是两个 workflow，editModel 必须单独指定，绝不拿生图工作流顶替。

运行：python -m unittest tests.test_image_edit -v
"""
import base64
import sys
import unittest
from pathlib import Path
from typing import Any

from aiohttp import web

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

import drama_api as api

PNG_BYTES = b"\x89PNG\r\n\x1a\nfake-image"
B64_PNG = base64.b64encode(PNG_BYTES).decode()


class EditConfigTests(unittest.TestCase):
    def test_public_inherits_generation_model_for_edit(self):
        profile = api.normalize_image_profile("public", {"baseUrl": "https://api.example.com", "model": "gpt-image-1"})
        self.assertEqual(api.image_model_for(profile, "public", "generate"), "gpt-image-1")
        # 公共模型自带修图能力：没单独配 editModel 就复用生图模型
        self.assertEqual(api.image_model_for(profile, "public", "edit"), "gpt-image-1")
        self.assertTrue(api.image_operation_ready(profile, "public", "edit"))

    def test_public_uses_dedicated_edit_model_when_set(self):
        profile = api.normalize_image_profile(
            "public",
            {"baseUrl": "https://api.example.com", "model": "gpt-image-1", "editModel": "gpt-image-1-edit"},
        )
        self.assertEqual(api.image_model_for(profile, "public", "generate"), "gpt-image-1")
        self.assertEqual(api.image_model_for(profile, "public", "edit"), "gpt-image-1-edit")

    def test_workflow_never_falls_back_to_generation_workflow(self):
        """工作流的生图与修图是两个 workflow：没配修图就是没有修图能力。"""
        profile = api.normalize_image_profile(
            "workflow",
            {"baseUrl": "https://wf.example.com", "model": "API-B18-Qwenimage2.1"},
        )
        self.assertEqual(api.image_model_for(profile, "workflow", "generate"), "API-B18-Qwenimage2.1")
        self.assertEqual(api.image_model_for(profile, "workflow", "edit"), "")
        self.assertFalse(api.image_operation_ready(profile, "workflow", "edit"))
        self.assertTrue(api.image_operation_ready(profile, "workflow", "generate"))

    def test_workflow_edit_model_stored(self):
        profile = api.normalize_image_profile(
            "workflow",
            {
                "baseUrl": "https://wf.example.com",
                "model": "api-gen",
                "editModel": "api-edit",
                "editSteps": 12,
                "editImageField": "input_image",
                "editImageMode": "base64",
            },
        )
        self.assertEqual(profile["editModel"], "api-edit")
        self.assertEqual(profile["editSteps"], 12)
        self.assertEqual(profile["editImageField"], "input_image")
        self.assertEqual(profile["editImageMode"], "base64")
        self.assertEqual(api.image_model_for(profile, "workflow", "edit"), "api-edit")

    def test_edit_field_and_mode_defaults(self):
        self.assertEqual(api.normalize_edit_image_field(""), "image")
        self.assertEqual(api.normalize_edit_image_field("  "), "image")
        self.assertEqual(api.normalize_edit_image_field("input_image"), "input_image")
        self.assertEqual(api.normalize_edit_image_mode(""), "auto")
        self.assertEqual(api.normalize_edit_image_mode("weird"), "auto")
        self.assertEqual(api.normalize_edit_image_mode("UPLOAD"), "upload")

    def test_capabilities_exposed_in_public_config(self):
        raw = {
            "image": {
                "activeChannel": "workflow",
                "channels": {
                    "public": {
                        "baseUrl": "https://api.example.com",
                        "apiKey": "sk-1234567890",
                        "model": "gpt-image-1",
                        "editModel": "",
                        "timeoutSec": 600,
                    },
                    "workflow": {
                        "baseUrl": "https://wf.example.com",
                        "apiKey": "",
                        "model": "api-gen",
                        "editModel": "api-edit",
                        "steps": 20,
                        "editSteps": 20,
                        "megapixels": 1.0,
                        "timeoutSec": 900,
                    },
                },
            }
        }
        public = api.public_image_config(raw)
        self.assertEqual(public["activeChannel"], "workflow")
        self.assertEqual(public["channels"]["public"]["capabilities"], {"generate": True, "edit": True})
        self.assertTrue(public["channels"]["public"]["editModelInherited"])
        self.assertEqual(public["channels"]["public"]["resolvedEditModel"], "gpt-image-1")
        self.assertEqual(public["channels"]["workflow"]["capabilities"], {"generate": True, "edit": True})
        self.assertFalse(public["channels"]["workflow"]["editModelInherited"])
        self.assertNotIn("sk-1234567890", public["channels"]["public"]["apiKey"])


class EditPatchTests(unittest.TestCase):
    def base(self) -> dict[str, Any]:
        return api.default_image_config()

    def test_patch_sets_edit_fields(self):
        image = api.apply_image_patch(
            self.base(),
            {
                "channel": "workflow",
                "baseUrl": "https://wf.example.com",
                "model": "api-gen",
                "editModel": "api-edit",
                "editSteps": 8,
                "editImageField": "input_image",
                "editImageMode": "base64",
            },
        )
        cfg = image["channels"]["workflow"]
        self.assertEqual(cfg["editModel"], "api-edit")
        self.assertEqual(cfg["editSteps"], 8)
        self.assertEqual(cfg["editImageField"], "input_image")
        self.assertEqual(cfg["editImageMode"], "base64")

    def test_patch_rejects_bad_mode(self):
        with self.assertRaises(web.HTTPBadRequest):
            api.apply_image_patch(self.base(), {"channel": "workflow", "editImageMode": "s3"})

    def test_patch_rejects_bad_edit_steps(self):
        with self.assertRaises(web.HTTPBadRequest):
            api.apply_image_patch(self.base(), {"channel": "workflow", "editSteps": "many"})

    def test_patch_can_clear_edit_model(self):
        image = api.apply_image_patch(self.base(), {"channel": "workflow", "editModel": "api-edit"})
        image = api.apply_image_patch(image, {"channel": "workflow", "editModel": ""})
        self.assertEqual(image["channels"]["workflow"]["editModel"], "")


class ComposeEditPromptTests(unittest.TestCase):
    def test_locks_composition_and_keeps_instruction(self):
        out = api.compose_edit_prompt("把天空改成正午晴天，去掉灯笼")
        self.assertTrue(out.startswith(api.EDIT_PROMPT_PREFIX))
        self.assertIn("把天空改成正午晴天，去掉灯笼", out)
        self.assertTrue(out.endswith(api.EDIT_PROMPT_SUFFIX))
        # 不能混入生图模板，否则会变成整张重画
        self.assertNotIn("character design sheet", out)
        self.assertNotIn("establishing shot", out)

    def test_truncates_long_instruction(self):
        out = api.compose_edit_prompt("x" * 1500)
        self.assertIn("x" * 1200, out)
        self.assertNotIn("x" * 1201, out)


class WorkflowEditChannelTests(unittest.IsolatedAsyncioTestCase):
    async def asyncSetUp(self) -> None:
        self.payloads: list[dict[str, Any]] = []
        self.uploads: list[str] = []
        self.upload_ok = True
        self.app = web.Application()
        self.app.router.add_post("/upload/image", self.upload)
        self.app.router.add_post("/api/workflow/generate", self.generate)
        self.app.router.add_get("/api/workflow/result", self.result)
        self.app.router.add_get("/output/edit_00001.png", self.image)
        self.runner = web.AppRunner(self.app)
        await self.runner.setup()
        self.site = web.TCPSite(self.runner, "127.0.0.1", 0)
        await self.site.start()
        port = self.site._server.sockets[0].getsockname()[1]  # type: ignore[union-attr]
        self.base_url = f"http://127.0.0.1:{port}"

    async def asyncTearDown(self) -> None:
        await self.runner.cleanup()

    async def upload(self, request: web.Request) -> web.Response:
        if not self.upload_ok:
            return web.Response(status=404, text="not found")
        form = await request.post()
        field = form.get("image")
        self.uploads.append(getattr(field, "filename", "") or "")
        return web.json_response({"name": "source.png", "subfolder": "", "type": "input"})

    async def generate(self, request: web.Request) -> web.Response:
        self.payloads.append(await request.json())
        return web.json_response({"success": True, "prompt_id": "prompt-edit"})

    async def result(self, _: web.Request) -> web.Response:
        return web.json_response(
            {
                "success": True,
                "pending": False,
                "prompt_id": "prompt-edit",
                "results": [{"type": "image", "url": "/output/edit_00001.png"}],
            }
        )

    async def image(self, _: web.Request) -> web.Response:
        return web.Response(body=PNG_BYTES, content_type="image/png")

    def cfg(self, **overrides: Any) -> dict[str, Any]:
        cfg = {
            "baseUrl": self.base_url,
            "apiKey": "",
            "model": "api-gen",
            "editModel": "api-edit",
            "editImageField": "input_image",
            "editImageMode": "auto",
            "steps": 20,
            "editSteps": 16,
            "megapixels": 1.0,
            "timeoutSec": 30,
        }
        cfg.update(overrides)
        return cfg

    async def test_uses_edit_workflow_and_uploads_source_image(self):
        data = await api.edit_image_workflow(
            self.cfg(), "make it noon", "sunset", [(PNG_BYTES, "image/png")], timeout=60
        )
        self.assertEqual(data, PNG_BYTES)
        self.assertEqual(len(self.uploads), 1)
        body = self.payloads[0]
        self.assertEqual(body["workflow_id"], "api-edit")  # 不是 api-gen
        values = body["input_values"]
        self.assertEqual(values["prompt"], "make it noon")
        self.assertEqual(values["negative_prompt"], "sunset")
        self.assertEqual(values["steps"], 16)  # 用 editSteps 而不是 steps
        self.assertEqual(values["input_image"], "source.png")
        # 修图不传尺寸类参数：输出尺寸由原图决定
        self.assertNotIn("aspect_ratio", values)
        self.assertNotIn("megapixels", values)

    async def test_falls_back_to_base64_when_upload_unavailable(self):
        self.upload_ok = False
        await api.edit_image_workflow(self.cfg(), "make it noon", "", [(PNG_BYTES, "image/png")], timeout=60)
        values = self.payloads[0]["input_values"]
        self.assertTrue(values["input_image"].startswith("data:image/png;base64,"))
        self.assertIn(B64_PNG, values["input_image"])

    async def test_upload_mode_fails_loudly(self):
        self.upload_ok = False
        with self.assertRaises(api.UpstreamError) as ctx:
            await api.edit_image_workflow(
                self.cfg(editImageMode="upload"), "fix", "", [(PNG_BYTES, "image/png")], timeout=60
            )
        self.assertIn("base64", str(ctx.exception))

    async def test_missing_edit_workflow_rejected(self):
        with self.assertRaises(api.UpstreamError) as ctx:
            await api.edit_image_workflow(
                self.cfg(editModel=""), "fix", "", [(PNG_BYTES, "image/png")], timeout=60
            )
        self.assertIn("修图工作流", str(ctx.exception))
        self.assertEqual(self.payloads, [])

    async def test_generation_still_uses_generation_workflow(self):
        await api.generate_image_workflow(self.cfg(), "a prompt", "", 1024, 1024, timeout=60)
        body = self.payloads[0]
        self.assertEqual(body["workflow_id"], "api-gen")
        self.assertIn("aspect_ratio", body["input_values"])

    async def test_multiple_images_map_to_sequential_fields(self):
        """多图参考：第一张进配置字段，后续依次 image2 / image3，不能互相覆盖。"""
        await api.edit_image_workflow(
            self.cfg(),
            "compose a new frame",
            "",
            [(PNG_BYTES, "image/png"), (PNG_BYTES, "image/png"), (PNG_BYTES, "image/png")],
            timeout=60,
        )
        values = self.payloads[0]["input_values"]
        self.assertEqual(values["input_image"], "source.png")
        self.assertEqual(values["input_image2"], "source.png")
        self.assertEqual(values["input_image3"], "source.png")
        self.assertEqual(len(self.uploads), 3)

    async def test_multiple_images_base64_fallback_keeps_each_field(self):
        self.upload_ok = False
        await api.edit_image_workflow(
            self.cfg(),
            "compose",
            "",
            [(PNG_BYTES, "image/png"), (PNG_BYTES, "image/png")],
            timeout=60,
        )
        values = self.payloads[0]["input_values"]
        self.assertTrue(values["input_image"].startswith("data:image/png;base64,"))
        self.assertTrue(values["input_image2"].startswith("data:image/png;base64,"))
        self.assertNotIn("input_image3", values)


class PublicEditChannelTests(unittest.IsolatedAsyncioTestCase):
    """公共修图通道：多图字段写法按「重复 image → image[] → image1/image2」依次降级。

    重点覆盖中转站那种「200 但没图，回一句请重新上传参考图」的失败方式——
    必须当成字段没被认出来，换写法重试，而不是把这句话术当结果。
    """

    async def asyncSetUp(self) -> None:
        self.forms: list[dict[str, Any]] = []
        self.requests: list[list[str]] = []
        self.paths: list[str] = []
        self.v1_edit_status = 200
        self.reject_fields: set[str] = set()
        self.ignore_fields: set[str] = set()
        self.app = web.Application()
        self.app.router.add_post("/v1/images/edits", self.legacy_edit)
        self.app.router.add_post("/images/edits", self.edit)
        self.app.router.add_post("/v1/images/generations", self.generate)
        self.runner = web.AppRunner(self.app)
        await self.runner.setup()
        self.site = web.TCPSite(self.runner, "127.0.0.1", 0)
        await self.site.start()
        port = self.site._server.sockets[0].getsockname()[1]  # type: ignore[union-attr]
        self.base_url = f"http://127.0.0.1:{port}"

    async def asyncTearDown(self) -> None:
        await self.runner.cleanup()

    async def legacy_edit(self, request: web.Request) -> web.Response:
        self.paths.append("/v1/images/edits")
        if self.v1_edit_status != 200:
            return web.Response(status=self.v1_edit_status, text="nope")
        return await self.edit(request)

    @staticmethod
    def image_fields(form: Any) -> list[str]:
        """这次请求到底用哪些字段名带了图（image / image[] / image1 / image2）。"""
        used: list[str] = []
        for key in ("image", "image[]", "images", "image1", "image2", "image3", "input_image"):
            if form.getall(key, []):
                used.extend([key] * len(form.getall(key, [])))
        return used

    async def edit(self, request: web.Request) -> web.Response:
        self.paths.append("/images/edits")
        form = await request.post()
        used = self.image_fields(form)
        self.requests.append(used)
        kind = set(used)
        if kind & self.reject_fields:
            # 模拟只认别的写法的实现：直接 400 并点名 image 字段
            return web.Response(
                status=400,
                text='{"error":{"message":"invalid multipart field: image/file array expected"}}',
                content_type="application/json",
            )
        if kind & self.ignore_fields:
            # 模拟中转站：200 却没有图，只回一句「请重新上传两张参考图片」
            return web.json_response(
                {
                    "data": [],
                    "message": "请重新上传两张参考图片（图1人物参考、图2场景参考）",
                    "image": "",
                }
            )
        if not used:
            return web.Response(status=400, text='{"error":{"message":"image required"}}')
        payloads = []
        names = []
        for key in ("image", "image[]", "images", "image1", "image2", "image3", "input_image"):
            for item in form.getall(key, []):
                payloads.append(item.file.read())
                names.append(getattr(item, "filename", ""))
        self.forms.append(
            {
                "model": form.get("model"),
                "prompt": form.get("prompt"),
                "negative_prompt": form.get("negative_prompt"),
                "n": form.get("n"),
                "size": form.get("size"),
                "count": len(payloads),
                "fields": used,
                "filenames": names,
                "images": payloads,
                # 兼容单图断言
                "filename": names[0] if names else "",
                "bytes": payloads[0] if payloads else b"",
            }
        )
        return web.json_response({"data": [{"b64_json": B64_PNG}]})

    async def generate(self, _: web.Request) -> web.Response:
        return web.json_response({"data": [{"b64_json": B64_PNG}]})

    def cfg(self, **overrides: Any) -> dict[str, Any]:
        cfg = {
            "baseUrl": self.base_url,
            "apiKey": "sk-test",
            "model": "gpt-image-1",
            "editModel": "",
            "editImageField": "",
            "timeoutSec": 30,
        }
        cfg.update(overrides)
        return cfg

    async def test_posts_multipart_to_edit_endpoint(self):
        data = await api.edit_image_public(self.cfg(), "make it noon", "sunset", [(PNG_BYTES, "image/png")], timeout=60)
        self.assertEqual(data, PNG_BYTES)
        self.assertEqual(len(self.forms), 1)
        form = self.forms[0]
        self.assertEqual(form["model"], "gpt-image-1")  # 未配 editModel 时继承生图模型
        self.assertEqual(form["prompt"], "make it noon")
        self.assertEqual(form["negative_prompt"], "sunset")
        self.assertEqual(form["filename"], "source.png")
        self.assertEqual(form["bytes"], PNG_BYTES)
        self.assertEqual(form["fields"], ["image"])  # 单图只用 image
        # 不传 size：让上游按输入图输出，避免各实现参数不兼容
        self.assertIsNone(form["size"])

    async def test_uses_dedicated_edit_model(self):
        await api.edit_image_public(
            self.cfg(editModel="gpt-image-1-edit"), "fix hands", "", [(PNG_BYTES, "image/png")], timeout=60
        )
        self.assertEqual(self.forms[0]["model"], "gpt-image-1-edit")

    async def test_falls_back_to_unversioned_path(self):
        self.v1_edit_status = 404
        data = await api.edit_image_public(self.cfg(), "fix", "", [(PNG_BYTES, "image/png")], timeout=60)
        self.assertEqual(data, PNG_BYTES)
        self.assertEqual(self.paths, ["/v1/images/edits", "/images/edits"])

    async def test_missing_model_rejected(self):
        with self.assertRaises(api.UpstreamError):
            await api.edit_image_public(self.cfg(model=""), "fix", "", [(PNG_BYTES, "image/png")], timeout=60)

    async def test_multiple_images_prefer_repeated_plain_field(self):
        """多图默认走 OpenAI 官方写法：同一个 image 字段重复，按序编号。"""
        await api.edit_image_public(
            self.cfg(),
            "character + location reference",
            "",
            [(PNG_BYTES, "image/png"), (PNG_BYTES, "image/png")],
            timeout=60,
        )
        form = self.forms[0]
        self.assertEqual(form["fields"], ["image", "image"])
        self.assertEqual(form["count"], 2)
        self.assertEqual(form["filenames"], ["reference-1.png", "reference-2.png"])

    async def test_multiple_images_fall_back_to_bracket_field(self):
        """上游只认 image[]（拒收重复 image）时换写法，而不是直接失败。"""
        self.reject_fields = {"image"}
        await api.edit_image_public(
            self.cfg(),
            "compose",
            "",
            [(PNG_BYTES, "image/png"), (PNG_BYTES, "image/png")],
            timeout=60,
        )
        self.assertEqual(self.forms[0]["fields"], ["image[]", "image[]"])

    async def test_200_without_image_switches_field(self):
        """中转站典型的失败方式：200，但只回一句「请重新上传参考图」，没有任何图。"""
        self.ignore_fields = {"image"}
        data = await api.edit_image_public(
            self.cfg(),
            "compose",
            "",
            [(PNG_BYTES, "image/png"), (PNG_BYTES, "image/png")],
            timeout=60,
        )
        self.assertEqual(data, PNG_BYTES)
        # 第一次用 image 拿到了话术，第二次换 image[] 才真拿到图
        self.assertEqual(self.requests[0], ["image", "image"])
        self.assertEqual(self.forms[0]["fields"], ["image[]", "image[]"])

    async def test_indexed_fields_as_last_resort(self):
        """只认 image1 / image2 的实现：前面的重复字段写法都被拒，最后按序编号。"""
        self.reject_fields = {"image", "image[]", "images"}
        data = await api.edit_image_public(
            self.cfg(),
            "compose",
            "",
            [(PNG_BYTES, "image/png"), (PNG_BYTES, "image/png")],
            timeout=60,
        )
        self.assertEqual(data, PNG_BYTES)
        self.assertEqual(self.forms[0]["fields"], ["image1", "image2"])

    async def test_configured_field_tried_first(self):
        """配置里指定了字段名就先按它发：换上游不用改代码。"""
        await api.edit_image_public(
            self.cfg(editImageField="input_image"),
            "compose",
            "",
            [(PNG_BYTES, "image/png"), (PNG_BYTES, "image/png")],
            timeout=60,
        )
        self.assertEqual(self.forms[0]["fields"], ["input_image", "input_image"])

    async def test_all_strategies_without_image_raises_with_hint(self):
        """三种写法都拿不到图时，报错要说清「已尝试哪些写法」，并带上上游原话。"""
        self.ignore_fields = {"image", "image[]", "images", "image1"}
        with self.assertRaises(api.UpstreamError) as ctx:
            await api.edit_image_public(
                self.cfg(),
                "compose",
                "",
                [(PNG_BYTES, "image/png"), (PNG_BYTES, "image/png")],
                timeout=60,
            )
        message = str(ctx.exception)
        self.assertIn("请重新上传两张参考图片", message)
        self.assertIn("已尝试写法", message)


class ImageModelForMissingBaseTests(unittest.TestCase):
    def test_base_url_required(self):
        profile = api.normalize_image_profile("public", {"model": "gpt-image-1"})
        self.assertFalse(api.image_operation_ready(profile, "public", "generate"))
        self.assertFalse(api.image_operation_ready(profile, "public", "edit"))


if __name__ == "__main__":
    unittest.main()
