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
}

export interface ModelConfig extends ModelProfileConfig {
  activeProfile: ModelProfile;
  profiles: Record<ModelProfile, ModelProfileConfig>;
  budget: ModelBudget;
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
}

export interface ModelTestResult {
  ok: boolean;
  baseUrl?: string;
  latencyMs: number;
  models?: string[];
  modelCount?: number;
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
    warnings.push('本项目只按 128K 及以上上下文规划；低于 131072 的设置会在保存时提升到 131072。');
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

export interface DramaProject {
  id: string;
  title: string;
  createdAt: number;
  updatedAt: number;
  revision: number;
  source: SourceMeta | null;
  analysis: AnalysisState;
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
  kind: 'casting';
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
  time: number;
  projects: number;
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
  listProjects: () => request<DramaProject[]>('/api/drama/projects'),
  createProject: (title: string) =>
    request<DramaProject>('/api/drama/projects', {
      method: 'POST',
      body: JSON.stringify({ title }),
    }),
  getProject: (id: string) => request<DramaProject>(`/api/drama/projects/${encodeURIComponent(id)}`),
  importSource: (id: string, payload: { title: string; text: string }) =>
    request<ImportResponse>(
      `/api/drama/projects/${encodeURIComponent(id)}/import`,
      { method: 'POST', body: JSON.stringify(payload) },
      120_000,
    ),
  getSource: (id: string) => request<SourceData>(`/api/drama/projects/${encodeURIComponent(id)}/source`),
  startAnalysis: (id: string) =>
    request<DramaJob>(
      `/api/drama/projects/${encodeURIComponent(id)}/analysis/run`,
      { method: 'POST', body: JSON.stringify({}) },
      30_000,
    ),
  getJob: (id: string) => request<DramaJob>(`/api/drama/jobs/${encodeURIComponent(id)}`, {}, 10_000),
  cancelJob: (id: string) =>
    request<DramaJob>(`/api/drama/jobs/${encodeURIComponent(id)}/cancel`, { method: 'POST', body: '{}' }),
  getLatestJob: (projectId: string) =>
    request<DramaJob>(`/api/drama/projects/${encodeURIComponent(projectId)}/analysis/latest`, {}, 10_000),
  getReport: (projectId: string) =>
    request<CastingReport>(`/api/drama/projects/${encodeURIComponent(projectId)}/analysis`),
};
