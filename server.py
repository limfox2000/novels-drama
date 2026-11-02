"""novels-drama 框架后端（独立于 novels-studio 的 8769 端口）。

职责边界：
  - 项目与文档的存取（原子写 + revision 冲突检测）
  - 静态资源托管（dist）
  - 未来的模型代理与任务队列（当前不接入任何模型密钥）

运行：
  python server.py                 # http://127.0.0.1:8769
  DRAMA_DATA_DIR=/path/to/data python server.py
"""
from __future__ import annotations

import json
import os
import re
import time
import uuid
from pathlib import Path
from typing import Any

from aiohttp import web

ROOT = Path(__file__).resolve().parent
DATA_DIR = Path(os.environ.get("DRAMA_DATA_DIR", ROOT / "drama-data")).resolve()
PROJECTS_DIR = DATA_DIR / "projects"
DIST_DIR = ROOT / "dist"
PORT = int(os.environ.get("DRAMA_PORT", "8769"))

ID_RE = re.compile(r"^[A-Za-z0-9_-]{1,64}$")
DOC_RE = re.compile(r"^[A-Za-z0-9_-]{1,40}$")


def safe_id(value: str, pattern: re.Pattern[str] = ID_RE) -> str:
    if not pattern.match(value):
        raise web.HTTPBadRequest(text="非法标识符")
    return value


def project_dir(project_id: str) -> Path:
    return PROJECTS_DIR / safe_id(project_id)


def atomic_json(path: Path, payload: Any) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    tmp = path.with_suffix(f"{path.suffix}.{uuid.uuid4().hex}.tmp")
    tmp.write_text(json.dumps(payload, ensure_ascii=False, indent=2), encoding="utf-8")
    os.replace(tmp, path)


def read_json(path: Path) -> Any:
    return json.loads(path.read_text(encoding="utf-8"))


async def json_body(request: web.Request) -> dict[str, Any]:
    try:
        payload = await request.json()
    except json.JSONDecodeError as exc:
        raise web.HTTPBadRequest(text=f"JSON 解析失败: {exc}") from exc
    if not isinstance(payload, dict):
        raise web.HTTPBadRequest(text="请求体必须是 JSON 对象")
    return payload


@web.middleware
async def cors(request: web.Request, handler):
    if request.method == "OPTIONS":
        response: web.StreamResponse = web.Response(status=204)
    else:
        response = await handler(request)
    response.headers["Access-Control-Allow-Origin"] = "*"
    response.headers["Access-Control-Allow-Methods"] = "GET,POST,PUT,DELETE,OPTIONS"
    response.headers["Access-Control-Allow-Headers"] = "Content-Type"
    return response


async def health(_: web.Request) -> web.Response:
    return web.json_response({"ok": True, "mode": "server", "time": int(time.time() * 1000)})


async def list_projects(_: web.Request) -> web.Response:
    PROJECTS_DIR.mkdir(parents=True, exist_ok=True)
    projects = []
    for entry in sorted(PROJECTS_DIR.iterdir(), key=lambda p: p.stat().st_mtime, reverse=True):
        meta = entry / "project.json"
        if entry.is_dir() and meta.exists():
            try:
                projects.append(read_json(meta))
            except (OSError, json.JSONDecodeError):
                continue
    return web.json_response(projects)


async def create_project(request: web.Request) -> web.Response:
    body = await json_body(request)
    title = str(body.get("title", "")).strip()
    if not title:
        raise web.HTTPBadRequest(text="缺少项目名")
    now = int(time.time() * 1000)
    project_id = f"proj-{uuid.uuid4().hex[:12]}"
    project = {
        "id": project_id,
        "title": title[:80],
        "logline": str(body.get("logline", ""))[:200],
        "genre": str(body.get("genre", ""))[:40],
        "format": body.get("format", "short-drama"),
        "aspectRatio": body.get("aspectRatio", "9:16"),
        "episodeCount": int(body.get("episodeCount", 12)),
        "output": {
            "aspectRatio": body.get("aspectRatio", "9:16"),
            "fps": 30,
            "subtitles": True,
            "subtitleStyle": "short",
            "music": True,
            "watermark": False,
        },
        "createdAt": now,
        "updatedAt": now,
        "revision": 1,
        "cover": ["#0f172a", "#1d4ed8"],
        "stages": {
            "ingest": {"id": "ingest", "status": "draft", "updatedAt": now},
            "decompose": {"id": "decompose", "status": "locked"},
            "analyze": {"id": "analyze", "status": "locked"},
            "design": {"id": "design", "status": "locked"},
            "screenplay": {"id": "screenplay", "status": "locked"},
            "storyboard": {"id": "storyboard", "status": "locked"},
            "render": {"id": "render", "status": "locked"},
            "assemble": {"id": "assemble", "status": "locked"},
        },
        "chapters": [],
        "scenes": [],
        "characters": [],
        "episodes": [],
        "shots": [],
        "jobs": [],
        "activity": [],
        "worldFacts": [],
        "relationships": [],
    }
    atomic_json(project_dir(project_id) / "project.json", project)
    return web.json_response(project, status=201)


async def get_project(request: web.Request) -> web.Response:
    meta = project_dir(request.match_info["project_id"]) / "project.json"
    if not meta.exists():
        raise web.HTTPNotFound(text="项目不存在")
    return web.json_response(read_json(meta))


async def put_project(request: web.Request) -> web.Response:
    project_id = request.match_info["project_id"]
    body = await json_body(request)
    meta = project_dir(project_id) / "project.json"
    if not meta.exists():
        raise web.HTTPNotFound(text="项目不存在")
    current = read_json(meta)
    incoming_revision = int(body.get("revision", 0))
    if incoming_revision and incoming_revision < int(current.get("revision", 0)):
        raise web.HTTPConflict(text="revision 冲突：请先重新载入项目")
    body["id"] = project_id
    body["updatedAt"] = int(time.time() * 1000)
    body["revision"] = int(current.get("revision", 0)) + 1
    atomic_json(meta, body)
    return web.json_response({"revision": body["revision"], "updatedAt": body["updatedAt"]})


async def get_document(request: web.Request) -> web.Response:
    project_id = safe_id(request.match_info["project_id"])
    kind = safe_id(request.match_info["kind"], DOC_RE)
    path = project_dir(project_id) / "documents" / f"{kind}.json"
    if not path.exists():
        raise web.HTTPNotFound(text="文档不存在")
    return web.json_response(read_json(path))


async def put_document(request: web.Request) -> web.Response:
    project_id = safe_id(request.match_info["project_id"])
    kind = safe_id(request.match_info["kind"], DOC_RE)
    body = await json_body(request)
    atomic_json(project_dir(project_id) / "documents" / f"{kind}.json", body)
    return web.json_response({"ok": True})


async def import_text(request: web.Request) -> web.Response:
    """最小导入接口：追加章节并置 ingest 为 reviewing。"""
    project_id = request.match_info["project_id"]
    body = await json_body(request)
    meta = project_dir(project_id) / "project.json"
    if not meta.exists():
        raise web.HTTPNotFound(text="项目不存在")
    project = read_json(meta)
    text = str(body.get("body", "")).strip()
    if not text:
        raise web.HTTPBadRequest(text="正文为空")
    index = len(project.get("chapters", [])) + 1
    chapter = {
        "id": f"ch-{uuid.uuid4().hex[:8]}",
        "index": index,
        "title": str(body.get("title", "")).strip() or f"第{index}章 未命名",
        "charCount": len(re.sub(r"\s", "", text)),
        "body": text,
    }
    project.setdefault("chapters", []).append(chapter)
    stage = project.setdefault("stages", {}).setdefault("ingest", {"id": "ingest", "status": "reviewing"})
    stage["status"] = "reviewing"
    stage["updatedAt"] = int(time.time() * 1000)
    project["revision"] = int(project.get("revision", 0)) + 1
    project["updatedAt"] = int(time.time() * 1000)
    atomic_json(meta, project)
    return web.json_response({"chapter": chapter, "revision": project["revision"]}, status=201)


async def index(_: web.Request) -> web.StreamResponse:
    page = DIST_DIR / "drama.html"
    if not page.exists():
        return web.json_response(
            {
                "ok": True,
                "message": "novels-drama 后端已运行。前端请使用 pnpm dev，或先 pnpm build 生成 dist。",
                "health": "/api/drama/health",
            }
        )
    return web.FileResponse(page)


def create_app() -> web.Application:
    app = web.Application(middlewares=[cors], client_max_size=16 * 1024 * 1024)
    app.router.add_get("/api/drama/health", health)
    app.router.add_get("/api/drama/projects", list_projects)
    app.router.add_post("/api/drama/projects", create_project)
    app.router.add_get("/api/drama/projects/{project_id}", get_project)
    app.router.add_put("/api/drama/projects/{project_id}", put_project)
    app.router.add_post("/api/drama/projects/{project_id}/import", import_text)
    app.router.add_get("/api/drama/projects/{project_id}/documents/{kind}", get_document)
    app.router.add_put("/api/drama/projects/{project_id}/documents/{kind}", put_document)

    if DIST_DIR.exists():
        app.router.add_static("/assets", DIST_DIR / "assets", show_index=False)
        app.router.add_get("/", index)
        app.router.add_get("/drama.html", index)
    else:
        app.router.add_get("/", index)

    return app


if __name__ == "__main__":
    print(f"novels-drama server → http://127.0.0.1:{PORT}  (data: {DATA_DIR})")
    web.run_app(create_app(), host="127.0.0.1", port=PORT, print=None)
