# -*- coding: utf-8 -*-
"""本地优先 / 无状态后端单元测试：归一化、任务公开视图、清理、工作区隔离。

运行：python -m unittest tests.test_local_only -v
"""
import hashlib
import shutil
import sys
import tempfile
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

import drama_api as api


class NormalizeSourceTests(unittest.TestCase):
    def test_idempotent_crlf_bom(self):
        raw = "﻿第一章 开始\r\n\r\n正文。\r结束。"
        once = api.normalize_source(raw)
        self.assertEqual(once, "第一章 开始\n\n正文。\n结束。")
        self.assertEqual(api.normalize_source(once), once)

    def test_hash_matches_prepare_text(self):
        meta, text, chapters, digest = api._source_request(
            {"source": {"title": "测试", "text": "﻿第一章 开始\r\n正文。"}},
            require_hash=False,
        )
        self.assertEqual(digest, hashlib.sha256(text.encode("utf-8")).hexdigest())
        self.assertEqual(meta["hash"], digest)
        self.assertEqual(meta["chapterCount"], len(chapters))
        self.assertEqual(meta["charCount"], len("".join(text.split())))

    def test_hash_mismatch_conflict(self):
        with self.assertRaises(api.web.HTTPConflict):
            api._source_request(
                {"source": {"text": "第一章 开始\n正文。", "hash": "deadbeef"}},
                require_hash=True,
            )

    def test_empty_source_rejected(self):
        with self.assertRaises(api.web.HTTPBadRequest):
            api._source_request({"source": {"text": "   "}}, require_hash=False)

    def test_project_request_requires_id(self):
        meta, text, chapters, _ = api._source_request(
            {"source": {"title": "书", "text": "第一章 开始\n正文。"}},
            require_hash=False,
        )
        project = api._project_request({"project": {"id": "proj-abc123"}}, meta)
        self.assertEqual(project["id"], "proj-abc123")
        self.assertEqual(project["source"]["hash"], meta["hash"])
        with self.assertRaises(api.web.HTTPBadRequest):
            api._project_request({}, meta)


class PublicJobTests(unittest.TestCase):
    def test_result_and_workspace_never_leak(self):
        job = {
            "id": "job-1",
            "projectId": "proj-1",
            "status": "succeeded",
            "result": {"report": {"secret": True}},
            "workspace": Path("/tmp/x"),
            "_workspace": Path("/tmp/x"),
            "sourceText": "原文",
            "projectSeed": {"id": "p"},
        }
        public = api.public_job(job)
        for key in ("result", "workspace", "_workspace", "sourceText", "projectSeed"):
            self.assertNotIn(key, public)
        self.assertTrue(public["resultReady"])
        self.assertFalse(public["resultPersisted"])


class PruneJobsTests(unittest.TestCase):
    def setUp(self):
        self.saved = api.JOBS
        self.ttl = api.JOB_RESULT_TTL_MS
        self.limit = api.MAX_TERMINAL_JOBS
        api.JOBS = {}

    def tearDown(self):
        api.JOBS = self.saved
        api.JOB_RESULT_TTL_MS = self.ttl
        api.MAX_TERMINAL_JOBS = self.limit

    def job(self, job_id, status, finished):
        return {
            "id": job_id,
            "status": status,
            "finishedAt": finished,
            "updatedAt": finished,
        }

    def test_prune_ttl_but_keep_running(self):
        now = api.now_ms()
        api.JOB_RESULT_TTL_MS = 10_000
        api.MAX_TERMINAL_JOBS = 100
        api.JOBS["old"] = self.job("old", "succeeded", now - 20_000)
        api.JOBS["new"] = self.job("new", "succeeded", now)
        api.JOBS["running"] = self.job("running", "running", now - 60_000)
        api.prune_jobs()
        self.assertNotIn("old", api.JOBS)
        self.assertIn("new", api.JOBS)
        self.assertIn("running", api.JOBS)

    def test_prune_max_terminal(self):
        now = api.now_ms()
        api.JOB_RESULT_TTL_MS = 10**12
        api.MAX_TERMINAL_JOBS = 2
        for index in range(4):
            api.JOBS[f"j{index}"] = self.job(f"j{index}", "succeeded", now + index)
        api.prune_jobs()
        self.assertEqual(sorted(api.JOBS), ["j2", "j3"])


class WorkspaceIsolationTests(unittest.TestCase):
    def setUp(self):
        self.old_tmp = api.TMP_DIR
        self.tmp = Path(tempfile.mkdtemp(prefix="drama-ws-"))
        api.TMP_DIR = self.tmp

    def tearDown(self):
        api.TMP_DIR = self.old_tmp
        shutil.rmtree(self.tmp, ignore_errors=True)

    def test_project_dir_is_per_workspace(self):
        ws1 = api.new_workspace("job-aaa")
        ws2 = api.new_workspace("job-bbb")
        with api.workspace_scope(ws1):
            p1 = api.project_dir("proj-1")
        with api.workspace_scope(ws2):
            p2 = api.project_dir("proj-1")
        self.assertNotEqual(p1, p2)
        self.assertTrue(str(p1).startswith(str(ws1.resolve())))
        self.assertTrue(str(p2).startswith(str(ws2.resolve())))

    def test_project_dir_outside_workspace_rejected(self):
        with self.assertRaises(RuntimeError):
            api.project_dir("proj-1")

    def test_cleanup_removes_workspace(self):
        ws = api.new_workspace("job-ccc")
        marker = ws / "project" / "project.json"
        marker.write_text("{}", encoding="utf-8")
        api.cleanup_workspace(ws)
        self.assertFalse(ws.exists())


if __name__ == "__main__":
    unittest.main()
