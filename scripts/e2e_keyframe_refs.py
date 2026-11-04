# -*- coding: utf-8 -*-
"""关键帧多图参考 E2E：真起 drama_api + mock 上游，验证参考图真的进了修图通道。

覆盖三种来源：
  reference-compose  角色设定图 + 场景空镜 → 多图合成首帧
  anchor-edit        带锚图 → 单图推进动作
  text-only          两者都没有 → 文生图

mock 上游故意只认重复 image 字段（拒收 image[]），强制走换写法重试的最坏路径。
"""
import asyncio
import base64
import json
import os
import shutil
import sys
import tempfile
import urllib.error
import urllib.request
from pathlib import Path

from aiohttp import web

ROOT = Path(__file__).resolve().parent.parent
PNG = b"\x89PNG\r\n\x1a\n" + b"e2e-frame" * 8
B64 = base64.b64encode(PNG).decode()
DATA_URL = f"data:image/png;base64,{B64}"

SHOT = {
    "id": "shot-007",
    "index": 7,
    "sceneId": "scene-002",
    "sceneIndex": 2,
    "sceneTitle": "雨夜拔剑",
    "sceneSlug": "rain-night",
    "actId": "act-1",
    "actIndex": 1,
    "actHeading": "EXT. 石阶 - 夜",
    "part": 1,
    "parts": 1,
    "durationSec": 6,
    "shotSize": "MCU",
    "cameraAngle": "slightly low",
    "cameraMove": "slow push in",
    "description": "雨夜里，少年剑客握紧剑柄",
    "action": "拔剑",
    "characters": ["沈砚"],
    "dialogue": [],
    "narration": "",
    "videoPrompt": "slow push in, a young swordsman in a grey robe grips the hilt, rain on stone steps",
    "continuity": "",
}

seen: list[dict] = []


# 模拟中转站的多图怪癖：单图用 image 正常；两张图时只认 image1 / image2，
# 用 image 或 image[] 都回 200 + 一句「请重新上传两张参考图片」，但没有任何图。
async def edits(request: web.Request) -> web.Response:
    form = await request.post()
    plain = form.getall("image", [])
    bracket = form.getall("image[]", [])
    plural = form.getall("images", [])
    numbered = form.getall("image1", []) + form.getall("image2", [])
    used = (
        (["image"] * len(plain))
        + (["image[]"] * len(bracket))
        + (["images"] * len(plural))
        + (["image1"] * len(form.getall("image1", [])))
        + (["image2"] * len(form.getall("image2", [])))
    )
    if len(plain) + len(bracket) + len(plural) + len(numbered) > 1 and not numbered:
        seen.append({"canned": used})
        return web.json_response(
            {
                "data": [],
                "message": "请重新上传两张参考图片（图1人物参考、图2场景参考），我就可以按照提示词生成 1024×1024 的电影级科幻真人剧照。",
                "image": "",
            }
        )
    files = numbered or plain or bracket or plural
    payloads = [item.file.read() for item in files]
    seen.append(
        {
            "accepted": used,
            "count": len(files),
            "names": [getattr(item, "filename", "") for item in files],
            "sizes": [len(blob) for blob in payloads],
            "prompt": form.get("prompt"),
            "model": form.get("model"),
            "negative": form.get("negative_prompt"),
        }
    )
    return web.json_response({"data": [{"b64_json": B64}]})


async def generations(request: web.Request) -> web.Response:
    body = await request.json()
    seen.append({"generations": True, "prompt": body.get("prompt")})
    return web.json_response({"data": [{"b64_json": B64}]})


async def main() -> int:
    mock = web.Application()
    mock.router.add_post("/v1/images/edits", edits)
    mock.router.add_post("/v1/images/generations", generations)
    mock_runner = web.AppRunner(mock)
    await mock_runner.setup()
    await web.TCPSite(mock_runner, "127.0.0.1", 8798).start()

    data_dir = Path(tempfile.mkdtemp(prefix="drama-e2e-"))
    (data_dir / "config").mkdir(parents=True)
    (data_dir / "config" / "model-config.json").write_text(
        json.dumps(
            {
                "activeProfile": "public",
                "profiles": {},
                "image": {
                    "activeChannel": "public",
                    "channels": {
                        "public": {
                            "baseUrl": "http://127.0.0.1:8798",
                            "apiKey": "e2e-key",
                            "model": "mock-gen",
                            "editModel": "mock-edit",
                            "timeoutSec": 60,
                        }
                    },
                },
            }
        ),
        encoding="utf-8",
    )

    env = dict(os.environ, DRAMA_DATA_DIR=str(data_dir), DRAMA_API_PORT="8799")
    server = await asyncio.create_subprocess_exec(
        sys.executable,
        str(ROOT / "drama_api.py"),
        env=env,
        stdout=open(ROOT / "tmp" / "server-e2e.log", "wb"),
        stderr=asyncio.subprocess.STDOUT,
    )
    opener = urllib.request.build_opener(urllib.request.ProxyHandler({}))
    failures: list[str] = []
    try:
        import socket

        ready = False
        for _ in range(80):
            try:
                with socket.create_connection(("127.0.0.1", 8799), timeout=0.5):
                    ready = True
                    break
            except OSError:
                await asyncio.sleep(0.25)
        if not ready:
            log = (ROOT / "tmp" / "server-e2e.log").read_text(encoding="utf-8", errors="replace")
            print("服务未启动，日志：", log[-2000:])
            raise SystemExit(2)

        def blocking_post(path: str, payload: dict):
            request = urllib.request.Request(
                f"http://127.0.0.1:8799{path}",
                data=json.dumps(payload).encode(),
                headers={"Content-Type": "application/json"},
                method="POST",
            )
            with opener.open(request, timeout=120) as response:
                return response.status, dict(response.headers), response.read()

        async def post(path: str, payload: dict):
            # 客户端与服务端 mock 在同一个事件循环里：必须丢到线程里，否则互相阻塞。
            return await asyncio.to_thread(blocking_post, path, payload)

        # ① 参考合成：角色图 + 场景图
        seen.clear()
        body = {
            "shot": SHOT,
            "shotId": SHOT["id"],
            "role": "first",
            "style": "ink wash painting",
            "references": [
                {"role": "character", "id": "char-001", "image": DATA_URL},
                {"role": "scene", "id": "scene-002", "image": DATA_URL},
            ],
        }
        status, headers, blob = await post("/api/drama/shot-keyframe", body)
        checks = {
            "status 200": status == 200,
            "返回图字节一致": blob == PNG,
            "source=reference-compose": headers.get("X-Image-Keyframe-Source") == "reference-compose",
            "role=first": headers.get("X-Image-Keyframe-Role") == "first",
            "ref-roles=character,scene": headers.get("X-Image-Keyframe-Ref-Roles") == "character,scene",
            "references=2": headers.get("X-Image-References") == "2",
            "operation=edit": headers.get("X-Image-Operation") == "edit",
            "模型=修图模型": headers.get("X-Image-Model") == "mock-edit",
            "回报最终字段写法": headers.get("X-Image-Edit-Field") == "indexed:image",
        }
        accepted = [row for row in seen if row.get("accepted")]
        canned = [row for row in seen if row.get("canned")]
        checks["先试重复 image（拿到话术）"] = bool(canned) and canned[0]["canned"] == ["image", "image"]
        checks["再试 image[]（还是话术）"] = len(canned) >= 2 and canned[1]["canned"] == ["image[]", "image[]"]
        checks["再试 images（还是话术）"] = len(canned) >= 3 and canned[2]["canned"] == ["images", "images"]
        checks["最后由 image1/image2 成功"] = bool(accepted) and accepted[0]["accepted"] == ["image1", "image2"]
        checks["上游收到 2 张图"] = bool(accepted) and accepted[0]["count"] == 2
        checks["文件按序编号"] = bool(accepted) and accepted[0]["names"] == ["reference-1.png", "reference-2.png"]
        prompt = accepted[0]["prompt"] if accepted else ""
        checks["提示词点名 image 1/2"] = (
            "image 1 is the character reference" in prompt and "image 2 is the location reference" in prompt
        )
        checks["提示词含画风"] = "ink wash painting." in prompt
        checks["提示词含分镜描述"] = "rain on stone steps" in prompt
        checks["提示词禁拼贴"] = "do not copy the reference layout" in prompt

        # ② 锚图推进：中段
        seen.clear()
        body = {
            "shot": SHOT,
            "shotId": SHOT["id"],
            "role": "mid",
            "anchorImage": DATA_URL,
            "references": [
                {"role": "character", "id": "char-001", "image": DATA_URL},
                {"role": "scene", "id": "scene-002", "image": DATA_URL},
            ],
        }
        _, headers, _ = await post("/api/drama/shot-keyframe", body)
        checks["锚图优先：source=anchor-edit"] = headers.get("X-Image-Keyframe-Source") == "anchor-edit"
        checks["锚图优先：只传 1 张"] = headers.get("X-Image-References") == "1"
        checks["单图仍用 image 字段"] = bool(seen) and seen[-1].get("accepted") == ["image"]
        checks["锚图优先：不吃参考角色"] = not headers.get("X-Image-Keyframe-Ref-Roles")

        # ③ 显式放行才允许纯文字（仅空镜/调试用）
        seen.clear()
        _, headers, _ = await post(
            "/api/drama/shot-keyframe",
            {"shot": SHOT, "shotId": SHOT["id"], "role": "first", "requireReferences": False},
        )
        checks["纯文字：source=text-only"] = headers.get("X-Image-Keyframe-Source") == "text-only"
        checks["纯文字：走生图模型"] = headers.get("X-Image-Model") == "mock-gen"
        checks["纯文字：不再输出设定图排版"] = "character design sheet" not in (
            (seen[0].get("prompt") if seen else "") or ""
        ).lower()

        # ④ 有角色却没有参考图：必须 400 拦住，不许降级生成
        blocked_status = 0
        blocked_body = ""
        try:
            await post("/api/drama/shot-keyframe", {"shot": SHOT, "shotId": SHOT["id"], "role": "first"})
        except urllib.error.HTTPError as exc:
            blocked_status = exc.code
            blocked_body = exc.read().decode("utf-8", "replace")
        checks["缺角色图：400 拦住"] = blocked_status == 400
        # aiohttp 的错误响应是 JSON（中文按 \u 转义），先解出来再判断
        try:
            blocked_text = json.loads(blocked_body).get("error", "") or blocked_body
        except json.JSONDecodeError:
            blocked_text = blocked_body
        checks["缺角色图：说明原因"] = "角色设定图" in blocked_text and "拒绝生成" in blocked_text
        checks["缺角色图：不产出图片"] = "image/png" not in blocked_body

        print("\n=== 关键帧多图参考 E2E ===")
        for name, ok in checks.items():
            print(f"{'PASS' if ok else 'FAIL'}  {name}")
            if not ok:
                failures.append(name)
        if accepted:
            print("\n上游收到的 prompt:\n" + accepted[0]["prompt"])
    finally:
        server.terminate()
        await server.wait()
        await mock_runner.cleanup()
        shutil.rmtree(data_dir, ignore_errors=True)

    print(f"\n结果：{len(failures)} 项失败")
    return 1 if failures else 0


if __name__ == "__main__":
    raise SystemExit(asyncio.run(main()))
