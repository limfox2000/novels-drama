# -*- coding: utf-8 -*-
"""分镜 E2E：真起 drama_api + mock 文本上游，验证两件事。

① 项目整体设定真的进了分镜提示词（角色 / 剧本 / 分镜吃同一份改编方向）；
② 每一镜的关键帧数量由模型按镜头需求给出，服务端只做收敛，不再固定三帧。

mock 上游会把收到的 messages 原样记下来，供断言提示词内容；分镜 JSON 里
故意给出 1 帧、3 帧、以及「没写 keyframeCount」三种情况，验证兜底推断。

运行：python scripts/e2e_storyboard_plan.py
"""
import asyncio
import json
import os
import socket
import sys
import tempfile
import urllib.request
from pathlib import Path

from aiohttp import web

ROOT = Path(__file__).resolve().parent.parent
SETTING = "冷峻写实，节奏偏慢，情绪克制，不要爽点，人物关系暧昧不点破。"

SCENE = {
    "id": "scene-003",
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

# 上游会原样返回这段 JSON：1 帧 / 3 帧 / 没给帧数（靠时长与运镜推断）各一条。
MODEL_SHOTS = {
    "shots": [
        {
            "actIndex": 1,
            "durationSec": 6,
            "shotSize": "MS",
            "cameraAngle": "平视",
            "cameraMove": "固定",
            "keyframeCount": 1,
            "keyframeReason": "角色站在门口说完一句话，画面没有变化",
            "description": "沈砚推门立在门口，雨水顺着衣角滴落。",
            "action": "推门而入",
            "characters": ["沈砚"],
            "dialogue": [{"character": "沈砚", "line": "有人吗？"}],
            "narration": "",
            "videoPrompt": "static locked-off shot, a rain-soaked traveler stands in the ruined temple doorway",
            "continuity": "承接雨中赶路",
        },
        {
            "actIndex": 2,
            "durationSec": 12,
            "shotSize": "MCU",
            "cameraAngle": "平视",
            "cameraMove": "缓慢推近",
            "keyframeCount": 3,
            "keyframeReason": "从中景推到特写，构图在镜头内重构",
            "description": "镜头推近，说书人抬头，火光逐渐照亮他的脸。",
            "action": "抬头",
            "characters": ["沈砚", "说书人"],
            "dialogue": [],
            "narration": "雨声忽然大了。",
            "videoPrompt": "slow push in from a medium shot to a close-up as the storyteller lifts his head",
            "continuity": "接沈砚视线方向",
        },
        {
            "actIndex": 2,
            "durationSec": 5,
            "shotSize": "CU",
            "cameraAngle": "平视",
            "cameraMove": "固定",
            "description": "火堆噼啪一声，火星升起。",
            "action": "火星升起",
            "characters": [],
            "dialogue": [],
            "narration": "",
            "videoPrompt": "static close-up on a dying campfire as sparks drift up in the dark",
            "continuity": "接说书人脸光",
        },
    ]
}

seen: dict = {}


async def chat(request: web.Request) -> web.Response:
    body = await request.json()
    seen["payload"] = body
    return web.json_response(
        {
            "id": "mock-1",
            "object": "chat.completion",
            "choices": [{"index": 0, "message": {"role": "assistant", "content": json.dumps(MODEL_SHOTS)}, "finish_reason": "stop"}],
            "usage": {"prompt_tokens": 1200, "completion_tokens": 400, "total_tokens": 1600},
        }
    )


async def main() -> int:
    mock = web.Application()
    mock.router.add_post("/v1/chat/completions", chat)
    mock_runner = web.AppRunner(mock)
    await mock_runner.setup()
    await web.TCPSite(mock_runner, "127.0.0.1", 8796).start()

    data_dir = Path(tempfile.mkdtemp(prefix="drama-sb-"))
    (data_dir / "config").mkdir(parents=True)
    (data_dir / "config" / "model-config.json").write_text(
        json.dumps(
            {
                "activeProfile": "public",
                "profiles": {
                    "public": {
                        "baseUrl": "http://127.0.0.1:8796",
                        "apiKey": "e2e-key",
                        "model": "mock-chat",
                        "timeoutSec": 60,
                    }
                },
                "image": {"activeChannel": "public", "channels": {}},
            }
        ),
        encoding="utf-8",
    )

    env = dict(os.environ, DRAMA_DATA_DIR=str(data_dir), DRAMA_API_PORT="8797")
    (ROOT / "tmp").mkdir(exist_ok=True)
    server = await asyncio.create_subprocess_exec(
        sys.executable,
        str(ROOT / "drama_api.py"),
        env=env,
        stdout=open(ROOT / "tmp" / "server-e2e-storyboard.log", "wb"),
        stderr=asyncio.subprocess.STDOUT,
    )
    opener = urllib.request.build_opener(urllib.request.ProxyHandler({}))
    checks: list[tuple[str, bool]] = []
    try:
        ready = False
        for _ in range(80):
            try:
                with socket.create_connection(("127.0.0.1", 8797), timeout=0.5):
                    ready = True
                    break
            except OSError:
                await asyncio.sleep(0.25)
        if not ready:
            log = (ROOT / "tmp" / "server-e2e-storyboard.log").read_text(encoding="utf-8", errors="replace")
            print("服务未启动，日志：", log[-2000:])
            return 2

        def blocking_post(path: str, payload: dict):
            request = urllib.request.Request(
                f"http://127.0.0.1:8797{path}",
                data=json.dumps(payload).encode(),
                headers={"Content-Type": "application/json"},
                method="POST",
            )
            with opener.open(request, timeout=120) as response:
                return response.status, json.loads(response.read())

        payload = {
            "scene": SCENE,
            "characters": [{"name": "沈砚", "identity": "落第书生"}, {"name": "说书人", "identity": "来历不明"}],
            "style": "cold realistic cinematic",
            "overallSetting": SETTING,
        }
        status, data = await asyncio.to_thread(blocking_post, "/api/drama/storyboard/scene", payload)

        shots = data.get("shots") or []
        stats = data.get("stats") or {}
        first, second, third = (shots + [{}, {}, {}])[:3]
        messages = (seen.get("payload") or {}).get("messages") or []
        system_text = "\n".join(str(row.get("content") or "") for row in messages if row.get("role") == "system")
        user_text = "\n".join(str(row.get("content") or "") for row in messages if row.get("role") == "user")

        checks += [
            ("HTTP 200", status == 200),
            ("契约版本 storyboard-v2", data.get("version") == "storyboard-v2"),
            ("拆出 3 镜", len(shots) == 3),
            ("1 帧镜 → 只要起幅", first.get("keyframeCount") == 1 and first.get("keyframeRoles") == ["first"]),
            ("模型给的理由被保留", "说完一句话" in str(first.get("keyframeReason"))),
            ("3 帧镜 → 起中落", second.get("keyframeRoles") == ["first", "mid", "last"]),
            ("没写帧数 → 按时长/运镜推断", third.get("keyframeCount") == 1),
            ("推断也要给理由", bool(str(third.get("keyframeReason") or "").strip())),
            ("统计总帧数 = 1+3+1", stats.get("keyframes") == 5),
            ("统计单帧镜头数", stats.get("singleFrameShots") == 2),
            ("回报设定已注入", (data.get("setting") or {}).get("present") is True),
            ("回报设定指纹", len(str((data.get("setting") or {}).get("hash") or "")) == 12),
            ("提示词注入项目设定块", "【项目整体设定 · 分镜节奏与画面取向需遵循】" in user_text),
            ("提示词带设定正文", "情绪克制" in user_text),
            ("提示词要求判断帧数", "keyframeCount" in user_text),
            ("技能里也有帧数口径", "keyframeCount" in system_text),
            ("设定块排在场景信息之前", user_text.index("项目整体设定") < user_text.index("第 3 场《破庙夜话》")),
            ("提示词要求按动作单元拆镜", "动作单元" in user_text),
        ]
    finally:
        server.terminate()
        await server.wait()
        await mock_runner.cleanup()

    failed = [name for name, ok in checks if not ok]
    for name, ok in checks:
        print(("  ok  " if ok else " FAIL ") + name)
    print(f"\n{len(checks) - len(failed)}/{len(checks)} checks passed")
    return 0 if not failed else 1


if __name__ == "__main__":
    raise SystemExit(asyncio.run(main()))
