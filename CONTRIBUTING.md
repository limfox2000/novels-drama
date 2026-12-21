# 贡献指南

感谢你愿意改进 novels-drama！无论是修 bug、加功能、改进文档还是补充测试，都欢迎提交 Issue 或 Pull Request。

## 开发环境

- Node.js ≥ 20（使用 pnpm）
- Python ≥ 3.10

```bash
pnpm install
pip install -r requirements.txt

# 终端 1：分析后端（127.0.0.1:8770）
python drama_api.py

# 终端 2：前端开发服务器
pnpm dev
```

打开 `http://127.0.0.1:5173/drama.html`。

## 提交前自检

```bash
pnpm typecheck
pnpm build
python -m unittest discover -s tests -p "test_*.py"
```

CI 会在 PR 上执行同样的检查，请确保全部通过。

## 代码约定

- 前端使用 TypeScript + React 19 + Zustand + Tailwind CSS；后端是单文件 `drama_api.py`（aiohttp），尽量保持无状态：服务器只保存模型配置与运行期临时工作区，项目正文与产物只写入用户选择的本地文件夹。
- 新增模型能力时，保持「前后端预算公式一致」与「密钥只在服务端、GET 返回打码值」两条约束。
- `skills/` 下的技能正文会直接作为系统提示词，修改生成行为时请同步更新对应测试与文档。
- 不提交 `.env`、`drama-data/`、`dist/`、`tmp/` 以及任何真实 API Key、服务器地址或账号信息。
- 测试不依赖真实模型服务：用本地 mock HTTP 服务模拟上游，保持测试可离线运行。

## 提交 PR

1. 从 `main` 切出分支，保持改动聚焦。
2. 写清改动动机、行为变化与验证方式；涉及界面改动时附上截图更佳。
3. 新增或修改行为请补充对应单元测试。
4. 确认没有引入密钥、个人服务器信息或版权不明的内容。

## 报告安全问题

请勿在公开 Issue 中披露漏洞细节，按 [SECURITY.md](SECURITY.md) 中的方式私下联系维护者。

## 行为准则

参与本项目即表示你同意遵守 [CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md)。
