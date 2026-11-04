# novels-drama · 小说到视频工作台

以 **选角导演 Agent** 为核心的小说改编生产线：

```
小说解析 / 选角 → 重点场景 → 逐幕剧本 → 运镜提示词 → 视频生成 → [可选] 合成
```

当前已落地「原文导入 + 文本模型配置 + 角色分析 + 逐场剧本」；运镜、视频、合成仍显示真实空态，不提供伪造结果。项目、原文与全部产出只保存在用户选择的本地文件夹，服务器仅保留模型配置与运行期临时工作区。

线上入口：`<部署域名>/novels-canvas/drama.html`（实际地址由 `.env` 的 `DEPLOY_URL` 决定）。

## 已实现

| 能力 | 说明 |
| --- | --- |
| 文本模型配置 | 公共大模型 / 私有模型两套配置独立保存、随时切换；OpenAI 兼容 `chat-completions` / `responses`；预设 DeepSeek / Grok / Qwen 27B 128K；服务端持久化 |
| 密钥保护 | API Key 只存服务端，GET 返回打码值；前端不接触密钥 |
| 连接测试 | 查询 `/v1/models`（兼容 `/models`），返回真实延迟与模型列表 |
| 原文导入 | `.txt` / `.md`，拖拽或粘贴；UTF-8 → GB18030 → GBK 自动解码；章节识别 |
| 长文分阶段分析 | 章节内按句切分单元 → 逐段采证 → 别名归并 → 分批形象定稿 |
| 上下文预算 | 按模型上下文、输出上限、安全余量和字符比例计算每次调用的原文额度 |
| 本地项目 | 原文、报告、剧本、人物图只写入本地文件夹（File System Access API）；重跑一律从零开始，无跨任务断点 |
| 任务状态 | 真实轮询；队列 / 运行 / 成功 / 失败 / 取消 / 中断；支持取消与一次 JSON 修复；刷新/重开按本地 jobId 恢复落盘 |
| 角色报告 | 人物档案、原文证据、11 维形象描述、英文生图提示词、负向提示词、一致性锚点 |
| 逐场剧本 | 场表规划 + 逐场编剧、场级空镜描述/提示词、逐场批准与单场重写 |
| 模型路由 | 保存当前 profile 即切换分析路由；另一套配置原样保留，切换回来无需重填 |
| 上下文下限 | 只按 128K 及以上规划，上下文窗口最低 131072 tokens；更低的值保存时自动提升 |

尚未接入：运镜、生视频、成片合成。页面对这些阶段明确标注「尚未接入」。

## 快速开始

```bash
pnpm install
pip install -r requirements.txt

# 终端 1：独立分析后端（默认 127.0.0.1:8770）
python drama_api.py

# 终端 2：前端（Vite 代理 /novels-drama-api → 8770）
pnpm dev
```

打开 `http://127.0.0.1:5173/drama.html`。页面无访问口令，打开即用；密钥仍只存在服务端。

### 推荐流程

1. 「导入原文」：选择一个本地项目文件夹（必须，Chrome / Edge），再上传或粘贴小说，确认章节划分；全部项目文件只写入该文件夹。
2. 「配置模型」：在「公共大模型」与「私有模型」之间选择；填 Base URL、模型名、API Key，先做连接测试，保存即启用该 profile。
3. 「开始分析」：查看逐段进度与实时日志；失败分段可单独重试，整轮可取消。
4. 在人物卡中核对原文证据、形象定稿与生图提示词。
5. 进入「剧本」：先规划场表、再逐场生成幕；每场「场景描述」下方可直接用空镜提示词生成场景图，保存为 `images/scenes/<场次ID>.png`。
6. 进入「分镜」：**按场次标签页**打开，逐场把幕拆成 ≤15 秒的分镜（MiniMax H3 单段上限），由 `skills/minimax-h3-storyboard` 生成 H3 提示词（默认折叠），结果存入 `storyboard/storyboard.json`。拆镜按**动作单元**而非句子，并且每一镜会自己判断需要**几帧关键帧**（1–3；角色维持一个动作的镜头一帧就够）。项目设定（改编方向 / 倾向性）会作为提示词的第一段注入，角色、剧本、分镜三个阶段吃的是同一份设定。
7. 在每个分镜卡片里按计划生成关键帧（单帧镜只需一帧）：**起幅拿角色设定图 + 场景空镜做多图参考合成**（`images/<角色ID>.png` + `images/scenes/<场次ID>.png`），其余帧以起幅为锚图走修图（保证同一张脸同一处景），存为 `storyboard/frames/<镜头ID>-<角色>.png`。这些帧会被拍摄页自动挂接为参考帧；切到别的阶段再回来，展开状态、已生成帧数与**正在生成的进度**都会自己恢复（生成在后台继续跑）。**本镜有角色却没有角色设定图时直接禁止生成**（按钮置灰、文案「缺角色设定图」，后端也会 400 拒绝），不会降级成纯文字生成。
8. 进入「拍摄」：同样按场次标签页，每个镜头一行（关键帧缩略图 + 折叠的运镜提示词），点「生成视频」单条装配，或「生成本场 / 生成全剧视频」批量；**这一镜计划内的关键帧没齐就置灰、批量自动跳过**（缺哪几帧会写明）。记录存 `shoot/takes.json`。视频契约未定，此步只装配、不产出视频文件。

预算公式（前后端一致）：

```
promptTokenBudget = max(1024, contextWindow - maxOutputTokens - safetyMarginTokens)
callCharBudget    = max(600, floor(promptTokenBudget × charBudgetRatio))
sourceCharsPerCall= max(400, callCharBudget - 2000)
```

128K 上下文 + 4K 输出 + 4K 安全余量，默认约每次可容纳 96K 原文；单元不会跨章节，且优先在句末切分。

## 部署

```bash
bash scripts/deploy.sh
```

脚本会：

1. 构建前端，只上传 `drama.html` 与 `drama-*` 产物；
2. 上传独立后端到 `/home/ubuntu/novels-drama-api/`；
3. 安装并重启 **仅属于本项目** 的 `novels-drama-api.service`（127.0.0.1:8770）；
4. 幂等新增 nginx `/novels-drama-api/` 路由（备份配置、`nginx -t`、reload）；
5. 清空服务器旧项目/任务目录，只保留 `config/` 与运行期 `tmp/`；
6. 冒烟：前端资产 200、API health 200、配置 200（无需口令）且双 profile 存在、密钥不回传、旧 `/api/drama/projects` 返回 404、health 为 `stateless`。

部署边界：

- 不覆盖共享的 `dist/index.html`；
- 不修改、不重启共享 `server.py`；
- 不触碰其他页面与端口（8765–8768）；
- 数据目录 `/home/ubuntu/novels-drama-data` 与代码目录分离。

## 目录

```text
novels-drama/
├─ drama.html / index.html
├─ drama_api.py                 # 无状态后端（配置、原文规范化、分析/改编任务、生图中转）
├─ src/
│  ├─ App.tsx                   # 工作台组合
│  ├─ services/dramaApi.ts      # API 客户端、预算计算、profile 类型
│  ├─ services/localImageStore.ts   # IndexedDB v2、文件夹严格读写
│  ├─ services/localProjectStore.ts # 本地项目真源：导入/快照/产物落盘
│  ├─ hooks/useDramaServer.ts   # 本地优先引导、任务恢复、轮询与结果落盘
│  └─ components/workbench/
│     ├─ steps/CastingStage.tsx # 选角工作台主体
│     ├─ steps/ScreenplayStage.tsx # 剧本工作台（场 / 幕）
│     ├─ dialogs/               # 模型配置（双 profile）/ 导入 / 人物档案
│     └─ ...                    # 顶栏、步骤轨、状态栏、命令面板
├─ scripts/deploy.sh            # 前端 + 后端 + systemd + nginx + 冒烟
├─ server.py                    # 旧的共享本地后端（8769，不参与部署）
└─ docs/设计方案.md
```

## 数据与安全

- 密钥只存服务器数据目录，文件权限 600；前端只拿到打码值。
- 分析请求只发往当前 profile 配置的 Base URL；未配置时不发起任何模型调用。
- 配置接口无需访问口令；公网部署时请自行限制来源（防火墙、反向代理白名单）。
- 服务器只持久化 `config/model-config.json`（及生图配置）；任务运行在 `tmp/job-<id>/`，结束/重启自动清理。服务器被攻破不会泄露任何项目正文或剧本。
- 项目正文与产物只保存在用户选择的本地文件夹；IndexedDB 只保存句柄与索引，不保存正文。
- 文件写入采用临时文件 + 原子替换；任务结果写盘失败会明确提示并支持重试。
- `.env`、`drama-data/`、`dist/` 不进入版本库。

## 后续

1. 镜头单元与运镜提示词。
2. 生视频通道与角色/场景参考图一致性。
3. 可选成片合成。
4. 本地项目版本历史与导入导出（便于跨设备迁移）。
