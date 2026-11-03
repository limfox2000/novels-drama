# -*- coding: utf-8 -*-
"""思考型模型调用测试：关闭思考参数选择、400 降级、耗尽兜底。

运行：python -m unittest tests.test_reasoning -v
"""
import sys
import unittest
from pathlib import Path
from typing import Any
from unittest import mock

from aiohttp import web

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

import drama_api as api


def chat_response(content: str, finish: str = "stop", reasoning_tokens: int = 0) -> dict[str, Any]:
    return {
        "choices": [{"message": {"content": content}, "finish_reason": finish}],
        "usage": {
            "prompt_tokens": 10,
            "completion_tokens": 20,
            "completion_tokens_details": {"reasoning_tokens": reasoning_tokens},
        },
    }


class ReasoningTests(unittest.IsolatedAsyncioTestCase):
    async def asyncSetUp(self) -> None:
        self.payloads: list[dict[str, Any]] = []
        self.app = web.Application()
        self.app.router.add_post("/v1/chat/completions", self.handle)
        self.runner = web.AppRunner(self.app)
        await self.runner.setup()
        self.site = web.TCPSite(self.runner, "127.0.0.1", 0)
        await self.site.start()
        port = self.site._server.sockets[0].getsockname()[1]  # type: ignore[union-attr]
        self.base_url = f"http://127.0.0.1:{port}"

    async def asyncTearDown(self) -> None:
        await self.runner.cleanup()

    def config(self, *, model: str, disable: bool) -> dict[str, Any]:
        return {
            "baseUrl": self.base_url,
            "model": model,
            "apiKey": "",
            "protocol": "chat-completions",
            "temperature": 0.2,
            "timeoutSec": 30,
            "contextWindow": 32768,
            "maxOutputTokens": 4096,
            "disableThinking": disable,
        }

    def job(self) -> dict[str, Any]:
        return {
            "id": "job-test",
            "stats": {
                "calls": 0,
                "retries": 0,
                "promptTokens": 0,
                "completionTokens": 0,
                "estimatedCalls": 0,
            },
            "log": [],
        }

    async def handle(self, request: web.Request) -> web.Response:
        payload = await request.json()
        self.payloads.append(payload)
        if "reasoning_effort" in payload:
            return web.json_response({"error": {"message": "unknown parameter reasoning_effort"}}, status=400)
        if payload.get("chat_template_kwargs", {}).get("enable_thinking") is False:
            return web.json_response(chat_response('{"ok": true}'))
        return web.json_response(
            chat_response("", finish="length", reasoning_tokens=4096)
        )

    async def test_qwen_prefers_chat_template(self):
        config = self.config(model="Qwen3-27B.gguf", disable=True)
        text, _, _ = await api.upstream_chat(config, "", "hi", max_tokens=64, disable_thinking=True)
        self.assertEqual(text, '{"ok": true}')
        self.assertIn("chat_template_kwargs", self.payloads[0])
        self.assertNotIn("reasoning_effort", self.payloads[0])

    async def test_unknown_model_falls_back_after_400(self):
        config = self.config(model="some-model", disable=True)
        text, _, _ = await api.upstream_chat(config, "", "hi", max_tokens=64, disable_thinking=True)
        self.assertEqual(text, '{"ok": true}')
        self.assertGreaterEqual(len(self.payloads), 2)
        self.assertIn("chat_template_kwargs", self.payloads[-1])

    async def test_model_call_disables_thinking_after_exhausted(self):
        config = self.config(model="Qwen3-27B.gguf", disable=False)
        job = self.job()
        text = await api.model_call(job, config, "", "hi", max_tokens=64)
        self.assertEqual(text, '{"ok": true}')
        self.assertEqual(job["stats"]["calls"], 2)
        self.assertTrue(any("自动切换为关闭思考" in row["message"] for row in job["log"]))

    async def test_model_call_disables_thinking_after_timeout(self):
        config = self.config(model="Qwen3-27B.gguf", disable=False)
        job = self.job()
        seen: list[bool] = []

        async def fake_upstream_chat(config, system, user, **kwargs):
            seen.append(bool(kwargs.get("disable_thinking")))
            if not kwargs.get("disable_thinking"):
                raise api.UpstreamError("模型请求超时", retryable=True, timed_out=True)
            return '{"ok": true}', 1, 1

        with mock.patch.object(api, "upstream_chat", fake_upstream_chat):
            text = await api.model_call(job, config, "", "hi", max_tokens=64)
        self.assertEqual(text, '{"ok": true}')
        self.assertEqual(seen, [False, True])
        self.assertTrue(any("模型请求超时" in row["message"] for row in job["log"]))

    async def test_thinking_enabled_sends_no_extra_params(self):
        config = self.config(model="some-model", disable=False)
        try:
            await api.upstream_chat(config, "", "hi", max_tokens=64, disable_thinking=False)
        except api.UpstreamError:
            pass
        self.assertNotIn("chat_template_kwargs", self.payloads[0])
        self.assertNotIn("reasoning_effort", self.payloads[0])


if __name__ == "__main__":
    unittest.main()
