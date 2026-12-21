# novels-drama · 小说到视频工作台

[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)
[![CI](https://github.com/limfox2000/novels-drama/actions/workflows/ci.yml/badge.svg)](https://github.com/limfox2000/novels-drama/actions/workflows/ci.yml)
[![Node](https://img.shields.io/badge/node-%E2%89%A520-3c873a.svg)](https://nodejs.org/)
[![Python](https://img.shields.io/badge/python-%E2%89%A53.10-3776ab.svg)](https://www.python.org/)

> An open-source, local-first workbench that turns a novel into a shot-by-shot video plan: character casting analysis, scene-by-scene screenplay, storyboard with MiniMax H3 prompts, keyframe generation, and shot assembly. The UI is in Chinese; all project data stays in a folder you choose on your own machine, and the stateless backend only keeps model configuration and temporary job workspaces.

以 **选角导演 Agent** 为核心的小说改编生产线：

```
项目设定 → 角色（选角 / 设定图）→ 剧本（逐场 / 逐幕）→ 分镜（H3 提示词 / 关键帧）→ 拍摄（逐镜装配）→ [可选] 合成
```

当前已落地「原文导入 + 模型配置 + 角色分析与设定图 + 逐场剧本 + 场景空镜 + 分镜拆解 + 关键帧 + 拍摄装配」；「合成」阶段仍显示真实空态，不提供伪造结果。项目、原文与全部产出只保存在用户选择的本地文件夹，服务器仅保留模型配置与运行期临时工作区。

## 功能特性

| 能力 | 说明 |
| --- | --- |
| 文本 / 生图模型配置 | 公共大模型 / 私有模型两套配置独立保存、随时切换；OpenAI 兼容 `chat-completions` / `responses`；预设 DeepSeek / Grok / Qwen 27B 128K；服务端持久化 |
| 密钥保护 | API Key 只存服务端，GET 返回打码值；前端不接触密钥 |
| 连接测试 | 查询 `/v1/models`（兼容 `/models`），返回真实延迟与模型列表 |
| 原文导入 | `.txt` / `.md`，拖拽或粘贴；UTF-8 → GB18030 → GBK 自动解码；章节识别 |
| 项目设定 | 改编方向 / 倾向性 / 统一画风；支持给 1–4 张参考图反推画风组合与人物设计偏好 |
| 长文分阶段分析 | 章节内按句切分单元 → 逐段采证 → 别名归并 → 分批形象定稿 |
| 上下文预算 | 按模型上下文、输出上限、安全余量和字符比例计算每次调用的原文额度 |
| 本地项目 | 原文、报告、剧本、人物图只写入本地文件夹（File System Access API）；重跑一律从零开始，无跨任务断点 |
| 任务状态 | 真实轮询；队列 / 运行 / 成功 / 失败 / 取消 / 中断；支持取消与一次 JSON 修复；刷新/重开按本地 jobId 恢复落盘 |
| 角色报告与设定图 | 人物档案、原文证据、12 维形象描述（含人种/地域外貌）、英文生图提示词、负向提示词、一致性锚点；多视图人物设定图；图片评审与按理由重生成 |
| 逐场剧本 | 场表规划 + 逐场编剧、场级空镜描述/提示词与场景图、逐场批准与单场重写 |
| 分镜 | 按场拆成 ≤15 秒分镜，由 `skills/minimax-h3-storyboard` 生成 H3 运镜提示词；每镜自动判断所需关键帧数（1–3） |
| 关键帧 | 起幅以角色设定图 + 场景空镜多图参考合成，其余帧以起幅为锚图修图；缺角色设定图时明确拒绝生成 |
| 拍摄装配 | 按场 / 全剧批量装配镜头与参考帧，记录存 `shoot/takes.json`（视频契约未定，暂不产出视频文件） |
| 模型路由 | 保存当前 profile 即切换分析路由；另一套配置原样保留，切换回来无需重填 |
| 上下文下限 | 只按 128K 及以上规划，上下文窗口最低 131072 tokens；更低的值保存时自动提升 |

尚未接入：生视频、成片合成。页面对这些阶段明确标注「尚未接入」。

## 快速开始

环境要求：Node.js ≥ 20（pnpm）、Python ≥ 3.10。

```bash
pnpm install
pip install -r requirements.txt

# 终端 1：独立分析后端（默认 127.0.0.1:8770）
python drama_api.py

# 终端 2：前端（Vite 代理 /novels-drama-api → 8770）
pnpm dev
```

打开 `http://127.0.0.1:5173/drama.html`。页面无访问口令，打开即用；密钥仍只存在服务端。推荐使用 Chrome / Edge（依赖 File System Access API 写入本地项目文件夹）。

可复制 `.env.example` 为 `.env` 调整端口、数据目录等配置。

### 推荐流程

1. 「项目设定」：选择一个本地项目文件夹（必须，Chrome / Edge），上传或粘贴小说并确认章节划分；设置改编方向与统一画风（可选：上传参考图反推画风）。全部项目文件只写入该文件夹。
2. 「配置模型」：在「公共大模型」与「私有模型」之间选择；填 Base URL、模型名、API Key，先做连接测试，保存即启用该 profile。生图渠道同理。
3. 「开始分析」：查看逐段进度与实时日志；失败分段可单独重试，整轮可取消。
4. 「角色」：核对原文证据、形象定稿与生图提示词；生成人物设定图，必要时评审或按理由重生成；确认核心人物。
5. 「剧本」：先规划场表、再逐场生成幕；每场可直接用空镜提示词生成场景图，保存为 `images/scenes/<场次ID>.png`。
6. 「分镜」：按场次标签页逐场把幕拆成 ≤15 秒的分镜（MiniMax H3 单段上限），结果存入 `storyboard/storyboard.json`。拆镜按动作单元而非句子，每一镜会判断需要几帧关键帧；项目设定会注入角色、剧本、分镜三个阶段。
7. 在每个分镜卡片里按计划生成关键帧：起幅拿角色设定图 + 场景空镜做多图参考合成（`images/<角色ID>.png` + `images/scenes/<场次ID>.png`），其余帧以起幅为锚图走修图；存为 `storyboard/frames/<镜头ID>-<角色>.png`。有角色但缺角色设定图时禁止生成。
8. 「拍摄」：每个镜头一行（关键帧缩略图 + 运镜提示词），可单条或批量装配；计划内关键帧不齐的镜头置灰并自动跳过。记录存 `shoot/takes.json`。

预算公式（前后端一致）：

```
promptTokenBudget = max(1024, contextWindow - maxOutputTokens - safetyMarginTokens)
callCharBudget    = max(600, floor(promptTokenBudget × charBudgetRatio))
sourceCharsPerCall= max(400, callCharBudget - 2000)
```

128K 上下文 + 4K 输出 + 4K 安全余量，默认约每次可容纳 96K 原文；单元不会跨章节，且优先在句末切分。

## 部署（可选）

仓库附带 `scripts/deploy.sh`，作为 Ubuntu + systemd + nginx 单机部署的参考脚本，按 `.env` 中的 `DEPLOY_*` 配置使用：

```bash
cp .env.example .env   # 填入 DEPLOY_HOST 等参数
bash scripts/deploy.sh
```

脚本会：构建前端并上传 `drama.html` 与 `drama-*` 产物；上传后端到 `DEPLOY_API_DIR`；安装并重启 `novels-drama-api.service`（默认 127.0.0.1:8770）；幂等新增 nginx `/novels-drama-api/` 路由并 `nginx -t`；清理旧任务目录（保留 `config/` 与 `tmp/`）；最后做健康冒烟检查。

> 也可以不部署，按「快速开始」在本机运行即可。

## 测试

```bash
pnpm typecheck
pnpm build
python -m unittest discover -s tests -p "test_*.py"
```

后端测试全部使用本地 mock 上游，不需要真实模型服务或 API Key。

## 目录

```text
novels-drama/
├─ drama.html / index.html
├─ drama_api.py                 # 无状态后端（配置、原文规范化、分析/改编任务、生图/分镜/关键帧中转）
├─ src/
│  ├─ App.tsx                   # 工作台组合
│  ├─ services/dramaApi.ts      # API 客户端、预算计算、profile 类型
│  ├─ services/localImageStore.ts   # IndexedDB v2、文件夹严格读写
│  ├─ services/localProjectStore.ts # 本地项目真源：导入/快照/产物落盘
│  ├─ hooks/useDramaServer.ts   # 本地优先引导、任务恢复、轮询与结果落盘
│  └─ components/workbench/
│     ├─ steps/                 # 项目设定 / 角色 / 剧本 / 分镜 / 拍摄 / 合成
│     ├─ dialogs/               # 模型配置（双 profile）/ 导入 / 人物档案 / 重生成理由
│     └─ ...                    # 顶栏、步骤轨、状态栏、命令面板
├─ skills/                      # 生成技能（系统提示词），如 minimax-h3-storyboard
├─ scripts/                     # 部署脚本与本地端到端脚本
├─ tests/                       # Python 单元测试（aiohttp mock 上游）
├─ docs/                        # 设计方案与开发进度
└─ server.py                    # 旧的共享本地后端（8769，不参与部署）
```

## 数据与安全

- 密钥只存服务器数据目录，文件权限 600；前端只拿到打码值。
- 分析请求只发往当前 profile 配置的 Base URL；未配置时不发起任何模型调用。
- 配置接口无需访问口令；公网部署时请自行限制来源（防火墙、反向代理白名单）。
- 服务器只持久化 `config/model-config.json`（及生图配置）；任务运行在 `tmp/job-<id>/`，结束/重启自动清理。服务器被攻破不会泄露任何项目正文或剧本。
- 项目正文与产物只保存在用户选择的本地文件夹；IndexedDB 只保存句柄与索引，不保存正文。
- 文件写入采用临时文件 + 原子替换；任务结果写盘失败会明确提示并支持重试。
- `.env`、`drama-data/`、`dist/`、`tmp/` 不进入版本库。更多内容见 [SECURITY.md](SECURITY.md)。

## 贡献

欢迎提交 Issue 和 Pull Request，请先阅读 [CONTRIBUTING.md](CONTRIBUTING.md) 与 [CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md)。安全问题请按 [SECURITY.md](SECURITY.md) 私下报告。

## 许可证

本项目基于 [MIT License](LICENSE) 开源。

## 后续

1. 生视频通道接入与角色/场景参考图一致性。
2. 可选成片合成。
3. 本地项目版本历史与导入导出（便于跨设备迁移）。
