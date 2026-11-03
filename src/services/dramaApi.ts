/** novels-drama 独立分析后端客户端。
 *  生产环境走 nginx /novels-drama-api/，开发环境由 vite 代理到 127.0.0.1:8770。
 *  密钥永远不进前端：配置接口只返回打码值。 */
const configuredBase = (import.meta.env.VITE_DRAMA_API_BASE as string | undefined) ?? '';
export const DRAMA_API_BASE = (configuredBase || '/novels-drama-api').replace(/\/+$/, '');

export interface ApiError extends Error {
  status?: number;
}

async function request<T>(
  path: string,
  init: RequestInit = {},
  timeoutMs = 30_000,
): Promise<T> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(`${DRAMA_API_BASE}${path}`, {
      ...init,
      signal: init.signal ?? controller.signal,
      headers: {
        ...(init.body ? { 'Content-Type': 'application/json' } : {}),
        ...(init.headers ?? {}),
      },
    });
    if (!response.ok) {
      let detail = `${response.status} ${response.statusText}`;
      try {
        const body = (await response.json()) as { error?: string };
        if (body?.error) detail = body.error;
      } catch {
        /* 非 JSON 错误体 */
      }
      const error = new Error(detail) as ApiError;
      error.status = response.status;
      throw error;
    }
    return (await response.json()) as T;
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') {
      throw new Error(`请求超时（${Math.round(timeoutMs / 1000)} 秒）`);
    }
    if (error instanceof TypeError) {
      throw new Error('无法连接分析服务，请检查后端是否已启动');
    }
    throw error;
  } finally {
    window.clearTimeout(timer);
  }
}

/* ───────────────────────── 模型配置 ───────────────────────── */

export type ModelProtocol = 'chat-completions' | 'responses';

export interface ModelBudget {
  promptTokenBudget: number;
  rawCharBudget: number;
  callCharBudget: number;
  sourceCharsPerCall: number;
  charBudgetRatio: number;
  warnings: string[];
}

export type ModelProfile = 'public' | 'private';

export interface ModelProfileConfig {
  provider: string;
  protocol: ModelProtocol;
  baseUrl: string;
  model: string;
  /** 打码值，仅用于展示服务端已有密钥。 */
  apiKey: string;
  keySet: boolean;
  configured: boolean;
  contextWindow: number;
  maxOutputTokens: number;
  temperature: number;
  safetyMarginTokens: number;
  charBudgetRatio: number;
  maxCharsPerCall: number;
  timeoutSec: number;
  /** 显式关闭思考型模型的推理；后端按模型自动选择可用的参数写法并试错降级。 */
  disableThinking: boolean;
}

export interface ModelConfig extends ModelProfileConfig {
  activeProfile: ModelProfile;
  profiles: Record<ModelProfile, ModelProfileConfig>;
  budget: ModelBudget;
  image?: ImageConfig;
}

export interface ModelConfigPatch {
  profile?: ModelProfile;
  activeProfile?: ModelProfile;
  protocol?: ModelProtocol;
  baseUrl?: string;
  model?: string;
  apiKey?: string;
  clearApiKey?: boolean;
  contextWindow?: number;
  maxOutputTokens?: number;
  temperature?: number;
  safetyMarginTokens?: number;
  charBudgetRatio?: number;
  maxCharsPerCall?: number;
  timeoutSec?: number;
  disableThinking?: boolean;
}

export interface ModelTestResult {
  ok: boolean;
  baseUrl?: string;
  latencyMs: number;
  models?: string[];
  modelCount?: number;
  /** 上游报告的上下文长度（tokens）；0 或缺省表示上游未提供。 */
  contextWindow?: number | null;
  /** 上下文来源：props = llama.cpp /props；model-meta = 模型元数据；none = 未提供。 */
  contextSource?: 'props' | 'model-meta' | 'none';
  error?: string;
}

export const DEFAULT_MODEL_FORM: Omit<ModelProfileConfig, 'apiKey' | 'keySet' | 'configured' | 'provider'> = {
  protocol: 'chat-completions',
  baseUrl: '',
  model: '',
  contextWindow: 131072,
  maxOutputTokens: 4096,
  temperature: 0.4,
  safetyMarginTokens: 4096,
  charBudgetRatio: 0.8,
  maxCharsPerCall: 0,
  timeoutSec: 900,
  disableThinking: false,
};

/** 与服务端一致的预算计算，用于表单实时预览。 */
export function computeBudget(input: {
  contextWindow: number;
  maxOutputTokens: number;
  safetyMarginTokens: number;
  charBudgetRatio: number;
  maxCharsPerCall: number;
}): ModelBudget {
  const promptTokenBudget = Math.max(1024, input.contextWindow - input.maxOutputTokens - input.safetyMarginTokens);
  const rawCharBudget = Math.max(600, Math.floor(promptTokenBudget * input.charBudgetRatio));
  const callCharBudget = Math.max(600, input.maxCharsPerCall > 0 ? Math.min(rawCharBudget, input.maxCharsPerCall) : rawCharBudget);
  const sourceCharsPerCall = Math.max(400, callCharBudget - 2000);
  const warnings: string[] = [];
  if (input.contextWindow < 131072) {
    warnings.push('上下文窗口低于 128K；请确认这是上游服务真实支持的长度，分析切段预算会按实际值收紧。');
  }
  if (input.contextWindow - input.maxOutputTokens - input.safetyMarginTokens < 2048) {
    warnings.push('上下文窗口减去输出预算与安全余量后过小，模型可能无法容纳提示词。');
  }
  if (input.maxOutputTokens >= input.contextWindow) {
    warnings.push('最大输出 Token 不应大于或等于上下文窗口。');
  }
  if (sourceCharsPerCall < 800) {
    warnings.push('单次原文预算不足 800 字，建议增大上下文窗口或减小输出预算。');
  }
  return { promptTokenBudget, rawCharBudget, callCharBudget, sourceCharsPerCall, charBudgetRatio: input.charBudgetRatio, warnings };
}

/* ───────────────────────── 生图配置 ───────────────────────── */

export type ImageChannel = 'public' | 'comfyui' | 'workflow';

export interface ImageChannelConfig {
  baseUrl: string;
  /** 打码值，仅用于展示服务端已有密钥。 */
  apiKey: string;
  keySet: boolean;
  configured: boolean;
  /** public = 模型 ID；workflow = workflow_id（如 API-B18-Qwenimage2.1）。 */
  model: string;
  timeoutSec: number;
  /** 仅 workflow 通道：采样步数。 */
  steps?: number;
  /** 仅 workflow 通道：目标像素量（百万）。 */
  megapixels?: number;
}

export interface ImageConfig {
  activeChannel: ImageChannel;
  channels: Partial<Record<ImageChannel, ImageChannelConfig>>;
}

export interface ImageConfigPatch {
  channel?: ImageChannel;
  baseUrl?: string;
  apiKey?: string;
  clearApiKey?: boolean;
  model?: string;
  timeoutSec?: number;
  steps?: number;
  megapixels?: number;
}

export interface WorkflowInfo {
  id: string;
  name: string;
  lastPromptId?: string;
}

export interface ComfyDeviceInfo {
  name: string;
  type: string;
  vramTotal: number;
}

export interface ImageTestResult {
  ok: boolean;
  channel: ImageChannel;
  latencyMs: number;
  models?: string[];
  modelCount?: number;
  comfyVersion?: string;
  devices?: ComfyDeviceInfo[];
  checkpoints?: string[];
  checkpointCount?: number;
  workflows?: WorkflowInfo[];
  workflowCount?: number;
  error?: string;
}

export interface GeneratedCharacterImage {
  blob: Blob;
  characterId: string;
  channel: string;
  model: string;
  size: string;
  latencyMs: number;
  createdAt: number;
}

export interface CharacterImageRequest {
  characterId?: string;
  prompt: string;
  negativePrompt?: string;
  style?: string;
  channel?: ImageChannel;
  size?: string;
  requestId?: string;
}

/* ───────────────────────── 项目 / 原文 ───────────────────────── */

export type AnalysisStatus =
  | 'none'
  | 'running'
  | 'ready'
  | 'ready-with-errors'
  | 'failed'
  | 'cancelled'
  | 'interrupted';

export interface AnalysisState {
  status: AnalysisStatus;
  jobId?: string;
  startedAt?: number;
  finishedAt?: number;
  model?: string;
  characters?: number;
  warnings?: number;
  failedUnits?: number;
  error?: string;
}

export interface SourceMeta {
  title: string;
  hash: string;
  charCount: number;
  chapterCount: number;
  importedAt: number;
  sizeBytes: number;
}

export type ScreenplayRunStatus =
  | 'none'
  | 'running'
  | 'ready'
  | 'ready-with-errors'
  | 'failed'
  | 'cancelled'
  | 'interrupted';

export interface ScreenplayState {
  status: ScreenplayRunStatus;
  jobId?: string;
  startedAt?: number;
  finishedAt?: number;
  model?: string;
  scenes?: number;
  approvedScenes?: number;
  failedScenes?: number;
  error?: string;
}

export interface DramaProject {
  id: string;
  title: string;
  /** 项目统一画风（英文生图描述，空 = 默认 2D 动画插画）。 */
  imageStyle?: string;
  /** 项目整体设定：角色形象定稿与剧本编写的倾向性要求。 */
  overallSetting?: string;
  createdAt: number;
  updatedAt: number;
  revision: number;
  source: SourceMeta | null;
  analysis: AnalysisState;
  screenplay?: ScreenplayState;
}

export interface ChapterMeta {
  id: string;
  index: number;
  title: string;
  start: number;
  end: number;
  charCount: number;
  preview: string;
}

export interface SourceData {
  source: SourceMeta;
  chapters: ChapterMeta[];
  charCount: number;
  preview: string;
}

export interface ImportResponse {
  project: DramaProject;
  source: SourceMeta;
  chapters: ChapterMeta[];
  preview: string;
}

/* ───────────────────────── 任务 / 报告 ───────────────────────── */

export type JobStatus = 'queued' | 'running' | 'succeeded' | 'failed' | 'cancelled' | 'interrupted';
export type UnitStatus = 'pending' | 'running' | 'done' | 'failed' | 'cached';

export interface JobUnit {
  id: string;
  chapterIndex: number;
  chapterTitle: string;
  part: number;
  /** 全书阶段编号（1..4） */
  stageIndex?: number;
  start?: number;
  end?: number;
  chars: number;
  preview: string;
  status: UnitStatus;
  characters: string[];
  error?: string;
}

export interface DramaJob {
  id: string;
  projectId: string;
  kind: 'casting' | 'screenplay';
  status: JobStatus;
  stage: string;
  detail: string;
  progress: number;
  createdAt: number;
  updatedAt: number;
  startedAt: number | null;
  finishedAt: number | null;
  model: string;
  protocol: string;
  sourceHash: string;
  plan: {
    unitCount: number;
    units: JobUnit[];
    budget: ModelBudget;
    estimatedCalls: number;
  };
  counts: {
    unitsTotal: number;
    unitsDone: number;
    unitsFailed: number;
    synthTotal: number;
    synthDone: number;
  };
  stats: {
    calls: number;
    promptTokens: number;
    completionTokens: number;
    retries: number;
    estimatedCalls: number;
    elapsedMs?: number;
  };
  warnings: string[];
  log: Array<{ at: number; level: 'info' | 'warn' | 'error'; message: string }>;
  error: string | null;
  cancelRequested: boolean;
  /** 成功任务的结果是否已在内存中可取（服务器重启后丢失）。 */
  resultReady?: boolean;
  /** 结果仅存在服务器内存，不落盘。 */
  resultPersisted?: boolean;
  /** 服务端最终项目状态；前端用它更新本地 project.json。 */
  projectState?: DramaProject;
}

export type CharacterRole = 'protagonist' | 'antagonist' | 'supporting' | 'cameo' | 'unknown';

export interface VisualProfile {
  provenance: 'stated' | 'inferred' | 'mixed';
  face: string;
  hair: string;
  eyes: string;
  body: string;
  skin: string;
  wardrobe: string;
  accessories: string;
  signatureProp: string;
  aura: string;
  palette: string;
  eraStyle: string;
  description: string;
  imagePrompt: string;
  negativePrompt: string;
  anchors: string[];
  confidence: number;
  dimensionCount?: number;
}

export interface CharacterRelation {
  target: string;
  relation: string;
  evidence?: string;
}

export interface CharacterStage {
  /** 阶段编号（1..N，全书按章节均衡分为 4 个阶段） */
  stage: number;
  /** 阶段主题（≤16 字） */
  title: string;
  /** 该阶段的身份处境、外形状态与心境 */
  state: string;
}

export interface CastingCharacter {
  id: string;
  name: string;
  aliases: string[];
  role: CharacterRole;
  gender: 'male' | 'female' | 'unknown';
  age: string;
  identity: string;
  personality: string[];
  motivation: string;
  arc: string;
  speechStyle: string;
  relations: CharacterRelation[];
  /** 主要人物在各全书阶段的演变；配角为空数组或缺省 */
  stages?: CharacterStage[];
  visual: VisualProfile | null;
  quotes: string[];
  evidence: string[];
  confidence: number;
  mentions: number;
}

export interface CastingReport {
  version: string;
  projectId: string;
  sourceHash: string;
  createdAt: number;
  model: {
    baseUrl: string;
    model: string;
    protocol: string;
    contextWindow: number;
    maxOutputTokens: number;
  };
  stats: {
    chapters: number;
    sourceChars: number;
    units: number;
    unitsFailed: number;
    synthesisBatches: number;
    calls: number;
    promptTokens: number;
    completionTokens: number;
    elapsedMs: number;
    cachedUnits: number;
  };
  characters: CastingCharacter[];
  warnings: string[];
  units: Array<{
    id: string;
    chapterIndex: number;
    chapterTitle: string;
    part: number;
    chars: number;
    status: UnitStatus;
    characters: string[];
  }>;
}

export interface Health {
  ok: boolean;
  service: string;
  version: string;
  mode: 'stateless';
  storage: 'local-folder';
  time: number;
  activeJobs: number;
  modelStatus: {
    text: 'ready' | 'missing';
    profile?: ModelProfile;
    model: string;
    contextWindow: number;
  };
  limits: {
    sourceMaxChars: number;
    maxUnits: number;
    maxCharacters: number;
  };
}

/* ───────────────────────── 剧本（场 / 幕） ───────────────────────── */

export interface ScreenplayDialogueLine {
  character: string;
  parenthetical?: string;
  line: string;
}

/** 幕 = 拍摄单元；一场之内有多幕。 */
export interface ScreenplayAct {
  id: string;
  index: number;
  heading: string;
  beat?: string;
  characters: string[];
  action: string[];
  narration: string[];
  dialogue: ScreenplayDialogueLine[];
  sourceQuote?: string;
}

export interface ScreenplayScene {
  id: string;
  index: number;
  title: string;
  /** 场景头：地点 · 日/夜 · 内/外 */
  slug: string;
  location: string;
  timeOfDay: string;
  interior: boolean;
  characters: string[];
  synopsis: string;
  /** 场级环境描述（中文，100–200 字） */
  description?: string;
  /** 场级空镜生图提示词（英文，已并入项目画风） */
  imagePrompt?: string;
  /** 空镜负向提示词（英文） */
  negativePrompt?: string;
  sourceChapters: number[];
  sourceStart: number;
  sourceEnd: number;
  charCount: number;
  status: 'draft' | 'approved';
  approvedAt: number | null;
  acts: ScreenplayAct[];
  error: string | null;
}

export interface ScreenplayData {
  version: string;
  projectId: string;
  sourceHash: string;
  createdAt: number;
  updatedAt: number;
  model: {
    profile: string;
    baseUrl: string;
    model: string;
    protocol: string;
  };
  stats: {
    scenes: number;
    acts: number;
    scenesFailed: number;
    approvedScenes: number;
    calls: number;
    promptTokens: number;
    completionTokens: number;
    elapsedMs: number;
    overallSetting: boolean;
  };
  scenes: ScreenplayScene[];
  warnings: string[];
}

export interface ScreenplayPlanUnit {
  id: string;
  chapterIndex: number;
  chapterTitle: string;
  part: number;
  chars: number;
  preview: string;
  status: UnitStatus;
  error?: string | null;
}

export interface ScreenplayPlanScene {
  id: string;
  index: number;
  title: string;
  slug: string;
  characters: string[];
  chars: number;
  status: UnitStatus;
  error?: string | null;
}

export interface ScreenplayJob extends Omit<DramaJob, 'kind' | 'plan' | 'counts'> {
  kind: 'screenplay';
  plan: {
    planning: ScreenplayPlanUnit[];
    scenes: ScreenplayPlanScene[];
    budget: ModelBudget;
    estimatedCalls: number;
    onlyScene?: string;
  };
  counts: {
    planTotal: number;
    planDone: number;
    sceneTotal: number;
    sceneDone: number;
    scenesFailed: number;
  };
}

/* ───────────────────────── 无状态任务请求 / 响应 ───────────────────────── */

export interface PrepareSourceResponse {
  source: SourceMeta;
  chapters: ChapterMeta[];
  preview: string;
  /** 服务器规范化后的全文，前端必须原样写入 canon/source.txt。 */
  text: string;
}

export interface JobSourcePayload {
  title: string;
  text: string;
  hash: string;
  importedAt?: number;
}

export interface AnalysisJobRequest {
  jobId: string;
  project: DramaProject;
  source: JobSourcePayload;
}

export interface ScreenplayJobRequest extends AnalysisJobRequest {
  report: CastingReport;
  screenplay?: ScreenplayData;
  onlySceneId?: string;
}

export interface AnalysisJobResult {
  job: DramaJob;
  report: CastingReport;
  /** 最终项目状态随 job 返回；保留顶层字段兼容旧版响应。 */
  projectState?: DramaProject;
}

export interface ScreenplayJobResult {
  job: ScreenplayJob;
  screenplay: ScreenplayData;
  /** 最终项目状态随 job 返回；保留顶层字段兼容旧版响应。 */
  projectState?: DramaProject;
}

/* ───────────────────────── API ───────────────────────── */

export const dramaApi = {
  health: () => request<Health>('/api/drama/health', {}, 6_000),
  getModelConfig: () => request<ModelConfig>('/api/drama/model-config', {}, 10_000),
  saveModelConfig: (patch: ModelConfigPatch) =>
    request<ModelConfig>('/api/drama/model-config', {
      method: 'POST',
      body: JSON.stringify(patch),
    }),
  testModelConfig: (patch: ModelConfigPatch) =>
    request<ModelTestResult>(
      '/api/drama/model-config/test',
      { method: 'POST', body: JSON.stringify(patch) },
      25_000,
    ),
  saveImageConfig: (patch: ImageConfigPatch) =>
    request<ModelConfig>(
      '/api/drama/image-config',
      { method: 'POST', body: JSON.stringify(patch) },
      30_000,
    ),
  testImageConfig: (patch: ImageConfigPatch) =>
    request<ImageTestResult>(
      '/api/drama/image-config/test',
      { method: 'POST', body: JSON.stringify(patch) },
      60_000,
    ),
  /** 生图纯中转：返回 PNG 字节（元数据在 X-Image-* 响应头），服务器不落盘。 */
  generateCharacterImage: async (
    body: CharacterImageRequest,
    timeoutMs = 600_000,
  ): Promise<GeneratedCharacterImage> => {
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), timeoutMs);
    const characterId = body.characterId ?? 'character';
    try {
      const response = await fetch(`${DRAMA_API_BASE}/api/drama/character-image`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
        signal: controller.signal,
      });
      if (!response.ok) {
        let detail = `${response.status} ${response.statusText}`;
        try {
          const payload = (await response.json()) as { error?: string };
          if (payload?.error) detail = payload.error;
        } catch {
          /* 非 JSON 错误体 */
        }
        throw new Error(detail);
      }
      const blob = await response.blob();
      return {
        blob,
        characterId,
        channel: response.headers.get('X-Image-Channel') ?? '',
        model: response.headers.get('X-Image-Model') ?? '',
        size: response.headers.get('X-Image-Size') ?? '',
        latencyMs: Number(response.headers.get('X-Image-Latency-Ms') ?? 0),
        createdAt: Number(response.headers.get('X-Image-Created-At') ?? Date.now()),
      };
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') {
        throw new Error(`生图请求超时（${Math.round(timeoutMs / 1000)} 秒）`);
      }
      if (error instanceof TypeError) {
        throw new Error('无法连接分析服务，请检查后端是否已启动');
      }
      throw error;
    } finally {
      window.clearTimeout(timer);
    }
  },
  /** 原文规范化 + 切章 + hash；不落盘，供浏览器写入本地文件夹。 */
  prepareSource: (payload: { text: string; title?: string }) =>
    request<PrepareSourceResponse>(
      '/api/drama/source/prepare',
      { method: 'POST', body: JSON.stringify(payload) },
      120_000,
    ),
  startAnalysisJob: (payload: AnalysisJobRequest) =>
    request<DramaJob>(
      '/api/drama/analysis/jobs',
      { method: 'POST', body: JSON.stringify(payload) },
      60_000,
    ),
  startScreenplayJob: (payload: ScreenplayJobRequest) =>
    request<ScreenplayJob>(
      '/api/drama/screenplay/jobs',
      { method: 'POST', body: JSON.stringify(payload) },
      120_000,
    ),
  getJob: (id: string) => request<DramaJob>(`/api/drama/jobs/${encodeURIComponent(id)}`, {}, 10_000),
  getAnalysisJobResult: (id: string) =>
    request<AnalysisJobResult>(`/api/drama/jobs/${encodeURIComponent(id)}/result`, {}, 60_000),
  getScreenplayJobResult: (id: string) =>
    request<ScreenplayJobResult>(`/api/drama/jobs/${encodeURIComponent(id)}/result`, {}, 60_000),
  cancelJob: (id: string) =>
    request<DramaJob>(`/api/drama/jobs/${encodeURIComponent(id)}/cancel`, { method: 'POST', body: '{}' }),
};
