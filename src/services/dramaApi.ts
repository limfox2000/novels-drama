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

/** public = OpenAI 兼容生图；workflow = ComfyUI 控制面板工作流 API（私有生图统一走这里）。 */
export type ImageChannel = 'public' | 'workflow';

export interface ImageChannelConfig {
  baseUrl: string;
  /** 打码值，仅用于展示服务端已有密钥。 */
  apiKey: string;
  keySet: boolean;
  configured: boolean;
  /** public = 模型 ID；workflow = workflow_id（如 API-B18-Qwenimage2.1）。 */
  model: string;
  /**
   * 修图模型 / 工作流：
   * public 的模型自带修图能力，留空即复用 model；workflow 的生图与修图是两个独立
   * workflow，留空表示该渠道不支持修图。
   */
  editModel?: string;
  /** public 且 editModel 留空：修图复用生图模型。 */
  editModelInherited?: boolean;
  /** 实际生效的修图模型/工作流（继承后解析结果）。 */
  resolvedEditModel?: string;
  /** 每个操作的渠道可用性，由后端按「地址 + 对应模型」判定。 */
  capabilities?: { generate: boolean; edit: boolean };
  timeoutSec: number;
  /** 仅 workflow 通道：生图采样步数。 */
  steps?: number;
  /** 仅 workflow 通道：修图采样步数。 */
  editSteps?: number;
  /** 仅 workflow 通道：修图工作流接收图片的字段名。 */
  editImageField?: string;
  /** 仅 workflow 通道：图片传给工作流的方式。 */
  editImageMode?: 'auto' | 'upload' | 'base64';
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
  editModel?: string;
  timeoutSec?: number;
  steps?: number;
  editSteps?: number;
  editImageField?: string;
  editImageMode?: 'auto' | 'upload' | 'base64';
  megapixels?: number;
}

export interface WorkflowInfo {
  id: string;
  name: string;
  lastPromptId?: string;
}

export interface ImageTestResult {
  ok: boolean;
  channel: ImageChannel;
  latencyMs: number;
  models?: string[];
  modelCount?: number;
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
  /** 人种/地域外貌（来自 visual.ethnicity）；服务端以此为准，缺省时按中文故事默认补东亚人。 */
  ethnicity?: string;
  channel?: ImageChannel;
  size?: string;
  requestId?: string;
}

/** 场景空镜：prompt 直接取 screenplay.json 的 scene.imagePrompt（已并入项目画风）。 */
export interface SceneImageRequest {
  sceneId?: string;
  prompt: string;
  negativePrompt?: string;
  channel?: ImageChannel;
  size?: string;
  requestId?: string;
}

export interface GeneratedSceneImage {
  blob: Blob;
  sceneId: string;
  channel: string;
  model: string;
  size: string;
  latencyMs: number;
  createdAt: number;
}

/** 修图请求：原图 + 修改指令。与生图是两个操作，渠道上分别路由到生图模型 / 修图模型。 */
export interface ImageEditRequest {
  kind: 'character' | 'scene';
  targetId: string;
  /** data URL 或裸 base64 */
  image: string;
  /** 要改的地方（中文指令即可，由后端套上「锁构图」的修图模板） */
  instruction: string;
  negativePrompt?: string;
  channel?: ImageChannel;
  requestId?: string;
}

export interface GeneratedImageEdit {
  blob: Blob;
  kind: 'character' | 'scene';
  targetId: string;
  channel: string;
  operation: string;
  model: string;
  latencyMs: number;
  createdAt: number;
}

/** 生成结果的视觉评价：由当前文本模型（需支持图片输入）打分并给出可执行的修改方向。 */
export interface ImageReviewIssue {
  severity: 'high' | 'medium' | 'low';
  detail: string;
}

export interface ImageReview {
  score: number | null;
  verdict: string;
  positives: string[];
  issues: ImageReviewIssue[];
  suggestions: string[];
  /** 英文短语：并入正向提示词 */
  promptAdd: string;
  /** 英文短语：追加负向词 */
  negativeAdd: string;
  kind: 'character' | 'scene';
  model: string;
  latencyMs: number;
  promptTokens: number;
  completionTokens: number;
  createdAt: number;
}

/** 画风反推结果：四维组合与前端 stylePresets 的 id 对齐，可直接 composeStyle 应用。 */
export interface StyleAnalysisResult {
  styleSelection: Partial<Record<'medium' | 'genre' | 'era' | 'texture', string>>;
  /** 四维组合表达不了的补充描述（英文短语），可为空。 */
  customStyle: string;
  /** 人物设计偏好（中文）：体型比例、脸型五官、发型、服装、色彩、气质等。 */
  characterPreferences: string;
  rationale: string;
  images: number;
  model: string;
  latencyMs: number;
  createdAt: number;
}

export interface ImageReviewRequest {
  kind: 'character' | 'scene';
  /** data URL 或裸 base64 */
  image: string;
  name?: string;
  prompt?: string;
  negativePrompt?: string;
  style?: string;
  description?: string;
}

/* ───────────────────────── 分镜 ───────────────────────── */

/** 分镜 = 一次视频生成调用；H3 单段 4–15 秒，因此每镜时长必须在区间内。 */
export interface StoryboardShot {
  id: string;
  index: number;
  sceneId: string;
  sceneIndex: number;
  sceneTitle: string;
  sceneSlug: string;
  /** 来源幕 */
  actId: string;
  actIndex: number;
  actHeading: string;
  /** 同一幕被拆成多镜时的序号与总数 */
  part: number;
  parts: number;
  durationSec: number;
  shotSize: 'ELS' | 'LS' | 'MS' | 'MCU' | 'CU' | 'ECU';
  cameraAngle: string;
  cameraMove: string;
  description: string;
  action: string;
  characters: string[];
  dialogue: { character: string; line: string }[];
  narration: string;
  /** 可直接投喂 MiniMax H3 的视频提示词（英文单段） */
  videoPrompt: string;
  continuity: string;
  /** 这一镜需要几帧关键帧（1–3）：由画面变化幅度决定，不是固定三帧 */
  keyframeCount: number;
  /** 对应的帧角色，与 keyframeCount 一一对应（1→起幅，2→起幅+落幅，3→起中落） */
  keyframeRoles: KeyframeRole[];
  /** 为什么需要这么多帧（中文，模型给的理由） */
  keyframeReason: string;
}

export interface StoryboardLimits {
  minShotSec: number;
  maxShotSec: number;
  promptLimit: number;
}

export interface StoryboardSkill {
  name: string;
  version: string;
  loaded: boolean;
  fingerprint: string;
}

export interface StoryboardStats {
  shots: number;
  acts: number;
  actsCovered: number;
  actsSplit: number;
  totalDurationSec: number;
  maxShotSec: number;
  /** 本场实际需要的关键帧总数（按各镜的 keyframeCount 累加） */
  keyframes?: number;
  /** 只需要一帧的镜头数：分镜拆得合不合理，看这个比例最直观 */
  singleFrameShots?: number;
}

export interface StoryboardSceneResult {
  ok: boolean;
  version: string;
  sceneId: string;
  sceneIndex: number;
  shots: StoryboardShot[];
  warnings: string[];
  stats: StoryboardStats;
  skill: StoryboardSkill;
  limits: StoryboardLimits;
  /** 这次分镜吃了多少项目整体设定：改设定后旧结果该重拆 */
  setting?: { present: boolean; hash: string; chars: number };
  model: string;
  latencyMs: number;
  promptTokens: number;
  completionTokens: number;
  createdAt: number;
}

export interface StoryboardSceneRequest {
  scene: ScreenplayScene;
  characters?: { name: string; identity?: string }[];
  style?: string;
  /** 项目整体设定：这一部戏的改编方向与倾向性，分镜也要照着走 */
  overallSetting?: string;
  /** 重新拆分的修改方向（可空）：用户在重做对话框里填的理由，服务端并入用户提示词 */
  revisionNote?: string;
}

export interface StoryboardSkillInfo extends StoryboardSkill {
  skillVersion: string;
  chars: number;
  limits: StoryboardLimits;
  contractVersion: string;
}

/** 分镜的本地状态：按场记录，便于逐场续跑与跳过。 */
export interface StoryboardSceneState {
  sceneId: string;
  status: 'done' | 'failed';
  updatedAt: number;
  shots: number;
  totalDurationSec: number;
  error?: string;
  warnings?: string[];
}

export interface StoryboardData {
  version: string;
  projectId: string;
  sourceHash: string;
  createdAt: number;
  updatedAt: number;
  model: string;
  skill: { name: string; version: string };
  /** 生成时用的项目整体设定指纹：设定改过就提示重拆，别让旧分镜继续错下去 */
  settingSignature?: string;
  stats: { shots: number; scenes: number; acts: number; totalDurationSec: number; maxShotSec: number };
  shots: StoryboardShot[];
  scenes: Record<string, StoryboardSceneState>;
  warnings: string[];
}

/**
 * 项目设定的稳定指纹（FNV-1a 32 位）。
 * 只用于前端「设定改过了」的比对，不上送、不与服务端 sha256 混用。
 */
export function settingSignature(text?: string | null): string {
  const value = (text ?? '').trim();
  if (!value) return 'none';
  let hash = 0x811c9dc5;
  for (let index = 0; index < value.length; index += 1) {
    hash ^= value.charCodeAt(index);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return `${hash.toString(16)}-${value.length}`;
}

/* ───────────────────────── 关键帧 / 视频任务 ───────────────────────── */

/** 一个分镜的三帧：起幅、中段、落幅。既是故事板，也是视频生成的参考帧。 */
export type KeyframeRole = 'first' | 'mid' | 'last';

/** 生成顺序即数组顺序：先起幅，再由起幅推出中段与落幅。 */
export const KEYFRAME_ROLES: KeyframeRole[] = ['first', 'mid', 'last'];

/**
 * 帧数 → 具体角色。一镜要几帧由分镜决定（画面变化大才需要更多帧），
 * 不是每镜固定三帧：角色维持一个动作的镜头，一帧就够。
 */
export const KEYFRAME_ROLES_FOR_COUNT: Record<number, KeyframeRole[]> = {
  1: ['first'],
  2: ['first', 'last'],
  3: ['first', 'mid', 'last'],
};

/** 取某镜真正需要的帧；老分镜数据没有 keyframeRoles 时只要求起幅，不硬凑三帧。 */
export function keyframeRolesOf(shot: {
  keyframeRoles?: KeyframeRole[];
  keyframeCount?: number;
}): KeyframeRole[] {
  const planned = shot.keyframeRoles?.filter((role) => KEYFRAME_ROLES.includes(role)) ?? [];
  if (planned.length) return planned;
  const count = Math.max(1, Math.min(3, Math.round(shot.keyframeCount ?? 1)));
  return KEYFRAME_ROLES_FOR_COUNT[count] ?? ['first'];
}


export const KEYFRAME_ROLE_LABELS: Record<KeyframeRole, string> = {
  first: '起幅',
  mid: '中段',
  last: '落幅',
};

/** 关键帧参考图：角色设定图定人，场景空镜定屋子和光。 */
export interface KeyframeReference {
  role: 'character' | 'scene' | 'other';
  /** 角色 id 或场景 id，仅用于回显与排查。 */
  id?: string;
  /** data URL */
  image: string;
}

/** 参考图就绪情况：有角色的镜头必须先有角色设定图，否则不允许生成。 */
export interface KeyframeReferenceStatus {
  /** 本镜出场人物数 */
  requested: number;
  /** 已生成设定图的人物数（最多按 2 张统计） */
  characters: number;
  /** 本场是否已有场景空镜 */
  scene: boolean;
}

export interface KeyframeRequest {
  shot: StoryboardShot;
  role: KeyframeRole;
  shotId?: string;
  /** 项目统一画风；只用于文生图那一帧。 */
  style?: string;
  negativePrompt?: string;
  /** 上一帧（通常是起幅）的 data URL；给了就在它上面推进动作，保证主体一致。 */
  anchorImage?: string;
  /** 角色设定图 + 场景空镜；没有锚图时用它合成这一帧，别让模型凭空造人。 */
  references?: KeyframeReference[];
  /**
   * 有角色的镜头置 true：服务端在既无锚图又无参考图时直接拒绝，
   * 不静默降级成纯文字生成——那样出来的脸一定不是这个角色。
   */
  requireReferences?: boolean;
  mode?: 'auto' | 'generate' | 'edit';
  /** 重新生成这一帧的修改方向（可空）：并入画面提示词或修图指令 */
  revisionNote?: string;
  channel?: ImageChannel;
  size?: string;
  requestId?: string;
}

export interface GeneratedKeyframe {
  blob: Blob;
  shotId: string;
  role: KeyframeRole;
  /** generate = 文生图，edit = 在锚图上推进动作。 */
  operation: string;
  /** anchor-edit / reference-compose / text-only，用来判断这一帧有没有真的参考到人景。 */
  source: string;
  /** 实际吃到几张参考图、分别是什么角色。 */
  referenceRoles: string[];
  channel: string;
  model: string;
  size: string;
  latencyMs: number;
  createdAt: number;
}

/** 视频任务的参考帧：有图就带 image，只有尺寸时给 bytes（装配校验用）。 */
export interface VideoTaskReference {
  role: KeyframeRole | 'reference';
  image?: string;
  mime?: string;
  bytes?: number;
}

export interface VideoTaskRequest {
  shotId: string;
  prompt: string;
  durationSec: number;
  references?: VideoTaskReference[];
  dryRun?: boolean;
}

export interface AssembledVideoReference {
  order: number;
  role: KeyframeRole | 'reference';
  mime: string;
  bytes: number;
  sha256: string;
  verified: boolean;
}

/**
 * 视频任务：只描述「生成一条视频需要什么」。
 * vendorContract 刻意留空——厂商请求格式（模型/分辨率/帧率/字段名）还没定。
 */
export interface AssembledVideoTask {
  contractVersion: string;
  shotId: string;
  durationSec: number;
  prompt: string;
  promptLength: number;
  references: AssembledVideoReference[];
  referenceCount: number;
  verifiedReferenceCount: number;
  vendorContract: null;
  createdAt: number;
}

export interface VideoTaskResult {
  ok: boolean;
  status: 'ready' | 'contract-pending';
  task: AssembledVideoTask;
  warnings: string[];
  error?: string;
}

/* ───────────────────────── 拍摄（逐镜 Take） ───────────────────────── */

/** 一条镜头的拍摄记录。视频契约没定之前只存装配结果，状态固定为 contract-pending。 */
export interface ShootTake {
  shotId: string;
  sceneId: string;
  index: number;
  status: 'contract-pending' | 'failed';
  contractVersion: string;
  durationSec: number;
  promptLength: number;
  referenceCount: number;
  verifiedReferenceCount: number;
  warnings: string[];
  assembledAt: number;
  error?: string;
}

export interface ShootData {
  version: string;
  projectId: string;
  updatedAt: number;
  /** key 是 shotId：重拍覆盖同一条，不做多 Take 版本。 */
  takes: Record<string, ShootTake>;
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
  /** 人种/民族/地域外貌（如 East Asian / Chinese）；旧档案可能缺省。 */
  ethnicity?: string;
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
  /** 重写理由（可空）：重新改编/重写本场时的修改方向，服务端并入编剧提示词 */
  revisionNote?: string;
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

/** 生图类请求的共用壳：返回原始字节与响应头，人物图 / 场景图各自组装结果对象。 */
async function postImageBlob(
  path: string,
  body: unknown,
  timeoutMs: number,
): Promise<{ blob: Blob; headers: Headers }> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(`${DRAMA_API_BASE}${path}`, {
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
    return { blob: await response.blob(), headers: response.headers };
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
}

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
    const { blob, headers } = await postImageBlob('/api/drama/character-image', body, timeoutMs);
    return {
      blob,
      characterId: body.characterId ?? 'character',
      channel: headers.get('X-Image-Channel') ?? '',
      model: headers.get('X-Image-Model') ?? '',
      size: headers.get('X-Image-Size') ?? '',
      latencyMs: Number(headers.get('X-Image-Latency-Ms') ?? 0),
      createdAt: Number(headers.get('X-Image-Created-At') ?? Date.now()),
    };
  },
  /** 场景空镜：同一中转通道，提示词框架换成「无人物的 establishing shot」。 */
  generateSceneImage: async (
    body: SceneImageRequest,
    timeoutMs = 600_000,
  ): Promise<GeneratedSceneImage> => {
    const { blob, headers } = await postImageBlob('/api/drama/scene-image', body, timeoutMs);
    return {
      blob,
      sceneId: body.sceneId ?? 'scene',
      channel: headers.get('X-Image-Channel') ?? '',
      model: headers.get('X-Image-Model') ?? '',
      size: headers.get('X-Image-Size') ?? '',
      latencyMs: Number(headers.get('X-Image-Latency-Ms') ?? 0),
      createdAt: Number(headers.get('X-Image-Created-At') ?? Date.now()),
    };
  },
  /** 图片评价：把生成结果交给带视觉能力的文本模型，返回评分与修改建议。 */
  reviewImage: (body: ImageReviewRequest, timeoutMs = 180_000) =>
    request<ImageReview>('/api/drama/image-review', { method: 'POST', body: JSON.stringify(body) }, timeoutMs),
  /**
   * 画风反推：1-4 张参考图 → 四维画风组合 + 自由画风补充 + 人物设计偏好。
   * 无状态中转：图片只在内存里送上游，结果由浏览器保存进项目设定。
   */
  analyzeStyle: (images: string[], timeoutMs = 180_000) =>
    request<StyleAnalysisResult>(
      '/api/drama/style-analysis',
      { method: 'POST', body: JSON.stringify({ images }) },
      timeoutMs,
    ),
  /**
   * 修图纯中转：原图 + 修改指令 → 新 PNG。
   * 公共渠道走 images/edits（同一模型）；工作流渠道走独立的 editModel 工作流。
   */
  editImage: async (body: ImageEditRequest, timeoutMs = 600_000): Promise<GeneratedImageEdit> => {
    const { blob, headers } = await postImageBlob('/api/drama/image-edit', body, timeoutMs);
    return {
      blob,
      kind: body.kind,
      targetId: body.targetId,
      channel: headers.get('X-Image-Channel') ?? '',
      operation: headers.get('X-Image-Operation') ?? 'edit',
      model: headers.get('X-Image-Model') ?? '',
      latencyMs: Number(headers.get('X-Image-Latency-Ms') ?? 0),
      createdAt: Number(headers.get('X-Image-Created-At') ?? Date.now()),
    };
  },
  /**
   * 分镜纯中转：一场戏的全部幕 → 分镜表（每镜 ≤15 秒，含 H3 视频提示词）。
   * 系统提示词来自 skills/minimax-h3-storyboard，服务端不落盘。
   */
  storyboardScene: (body: StoryboardSceneRequest, timeoutMs = 240_000) =>
    request<StoryboardSceneResult>(
      '/api/drama/storyboard/scene',
      { method: 'POST', body: JSON.stringify(body) },
      timeoutMs,
    ),
  /** 分镜技能自述：是否加载到技能文件、时长上限、提示词上限。 */
  storyboardSkill: () => request<StoryboardSkillInfo>('/api/drama/storyboard/skill', {}, 10_000),
  /**
   * 分镜关键帧：一帧一帧出图。
   * 起幅走文生图；其余帧带上 anchorImage 走修图，保证同一镜的帧是同一个主体、同一处场景。
   */
  shotKeyframe: async (body: KeyframeRequest, timeoutMs = 600_000): Promise<GeneratedKeyframe> => {
    const { blob, headers } = await postImageBlob('/api/drama/shot-keyframe', body, timeoutMs);
    return {
      blob,
      shotId: body.shotId ?? body.shot.id,
      role: (headers.get('X-Image-Keyframe-Role') as KeyframeRole | null) ?? body.role,
      operation: headers.get('X-Image-Keyframe-Operation') ?? 'generate',
      source: headers.get('X-Image-Keyframe-Source') ?? '',
      referenceRoles: (headers.get('X-Image-Keyframe-Ref-Roles') ?? '')
        .split(',')
        .map((row) => row.trim())
        .filter(Boolean),
      channel: headers.get('X-Image-Channel') ?? '',
      model: headers.get('X-Image-Model') ?? '',
      size: headers.get('X-Image-Size') ?? '',
      latencyMs: Number(headers.get('X-Image-Latency-Ms') ?? 0),
      createdAt: Number(headers.get('X-Image-Created-At') ?? Date.now()),
    };
  },
  /** 视频任务装配：dryRun 只校验结构，不调用任何厂商接口。 */
  assembleVideoTask: (body: VideoTaskRequest) =>
    request<VideoTaskResult>(
      '/api/drama/video-task',
      { method: 'POST', body: JSON.stringify({ ...body, dryRun: true }) },
      30_000,
    ),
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
