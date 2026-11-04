# skills/

后端在生成时直接读取这里的技能正文作为系统提示词，因此**技能是产品的一部分**，随 `drama_api.py` 一起部署到 `DramaApiApp/skills/`。

## 约定

- 每个技能一个目录，主文件必须是 `SKILL.md`。
- `SKILL.md` 顶部是 YAML frontmatter（`name` / `description` / `version`），加载时会被剥离，只取正文。
- 正文里放**判断规则与输出契约**，不要放实现细节或服务地址——模型读到的就是这些字。
- 改了技能正文即等于改了生成行为，需要同时更新 `docs/开发进度.md` 里的版本说明。

## 已集成

| 技能 | 用途 | 被谁使用 |
|---|---|---|
| `minimax-h3-storyboard` | 幕 → ≤15 秒分镜，产出 H3 视频提示词 | `POST /api/drama/storyboard/scene` |
