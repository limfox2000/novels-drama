# -*- coding: utf-8 -*-
"""工作流 API 生图通道测试：工作流列表探测、提交参数、轮询与取图。

运行：python -m unittest tests.test_image_workflow -v
"""
import sys
import unittest
from pathlib import Path
from typing import Any

from aiohttp import web

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

import drama_api as api

PNG_BYTES = b"\x89PNG\r\n\x1a\nfake-image"


class WorkflowApiTests(unittest.IsolatedAsyncioTestCase):
    async def asyncSetUp(self) -> None:
        self.payloads: list[dict[str, Any]] = []
        self.polls = 0
        self.app = web.Application()
        self.app.router.add_get("/api/workflow/list", self.list_workflows)
        self.app.router.add_post("/api/workflow/generate", self.generate)
        self.app.router.add_get("/api/workflow/result", self.result)
        self.app.router.add_get("/api/comfy/view", self.view)
        self.app.router.add_get("/output/ComfyUI_00001.png", self.image)
        self.runner = web.AppRunner(self.app)
        await self.runner.setup()
        self.site = web.TCPSite(self.runner, "127.0.0.1", 0)
        await self.site.start()
        port = self.site._server.sockets[0].getsockname()[1]  # type: ignore[union-attr]
        self.base_url = f"http://127.0.0.1:{port}"

    async def asyncTearDown(self) -> None:
        await self.runner.cleanup()

    async def list_workflows(self, _: web.Request) -> web.Response:
        return web.json_response(
            {
                "success": True,
                "workflows": [
                    {"id": "API-B18-Qwenimage2.1", "name": "API-B18-Qwenimage2.1.json"},
                    {"id": "API-Other"},
                ],
            }
        )

    async def generate(self, request: web.Request) -> web.Response:
        self.payloads.append(await request.json())
        return web.json_response({"success": True, "prompt_id": "prompt-123"})

    async def result(self, _: web.Request) -> web.Response:
        self.polls += 1
        if self.polls < 2:
            return web.json_response({"success": True, "pending": True, "prompt_id": "prompt-123"})
        return web.json_response(
            {
                "success": True,
                "pending": False,
                "prompt_id": "prompt-123",
                "results": [
                    {
                        "type": "image",
                        "url": "/output/ComfyUI_00001.png",
                        "raw": {
                            "filename": "ComfyUI_00001.png",
                            "subfolder": "",
                            "type": "output",
                        },
                    }
                ],
            }
        )

    async def view(self, _: web.Request) -> web.Response:
        return web.Response(body=PNG_BYTES, content_type="image/png")

    async def image(self, _: web.Request) -> web.Response:
        return web.Response(body=PNG_BYTES, content_type="image/png")

    def cfg(self, **overrides: Any) -> dict[str, Any]:
        cfg = {
            "baseUrl": self.base_url,
            "apiKey": "",
            "model": "API-B18-Qwenimage2.1",
            "steps": 24,
            "megapixels": 2,
            "timeoutSec": 30,
        }
        cfg.update(overrides)
        return cfg

    def test_normalize_keeps_workflow_settings(self):
        profile = api.normalize_image_profile(
            "workflow",
            {
                "baseUrl": self.base_url,
                "model": "API-B18-Qwenimage2.1",
                "steps": 33,
                "megapixels": 2.5,
                "timeoutSec": 1200,
            },
        )
        self.assertEqual(profile["steps"], 33)
        self.assertEqual(profile["megapixels"], 2.5)
        self.assertEqual(profile["timeoutSec"], 1200)

    async def test_probe_lists_workflows(self):
        info = await api.probe_workflow_api(self.base_url, timeout=5)
        self.assertEqual([w["id"] for w in info["workflows"]], ["API-B18-Qwenimage2.1", "API-Other"])
        self.assertEqual(info["workflows"][0]["name"], "API-B18-Qwenimage2.1.json")

    async def test_generate_submits_inputs_and_downloads(self):
        data = await api.generate_image_workflow(
            self.cfg(), "a prompt", "bad hands", 1216, 832, timeout=60
        )
        self.assertEqual(data, PNG_BYTES)
        self.assertEqual(len(self.payloads), 1)
        body = self.payloads[0]
        self.assertEqual(body["workflow_id"], "API-B18-Qwenimage2.1")
        values = body["input_values"]
        self.assertEqual(values["steps"], 24)
        self.assertEqual(values["prompt"], "a prompt")
        self.assertEqual(values["negative_prompt"], "bad hands")
        self.assertEqual(values["aspect_ratio"], "3:2 (Photo)")
        self.assertEqual(values["megapixels"], 2.0)
        self.assertGreaterEqual(self.polls, 2)

    async def test_missing_workflow_id_rejected(self):
        with self.assertRaises(api.UpstreamError):
            await api.generate_image_workflow(self.cfg(model=""), "p", "", 1024, 1024, timeout=60)

    async def test_empty_workflow_list_rejected(self):
        app = web.Application()
        app.router.add_get(
            "/api/workflow/list", lambda _: web.json_response({"success": True, "workflows": []})
        )
        runner = web.AppRunner(app)
        await runner.setup()
        site = web.TCPSite(runner, "127.0.0.1", 0)
        await site.start()
        port = site._server.sockets[0].getsockname()[1]  # type: ignore[union-attr]
        try:
            with self.assertRaises(api.UpstreamError):
                await api.probe_workflow_api(f"http://127.0.0.1:{port}", timeout=5)
        finally:
            await runner.cleanup()


if __name__ == "__main__":
    unittest.main()
