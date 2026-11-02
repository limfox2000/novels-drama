/** novels-drama 领域契约（框架阶段的最小可用子集）。
 *  与 docs/设计方案.md §5 对齐；实现深化时只增字段，不改语义。 */

export const STAGE_ORDER = [
  'ingest',
  'decompose',
  'analyze',
  'design',
  'screenplay',
  'storyboard',
  'render',
  'assemble',
] as const;

export type StageId = (typeof STAGE_ORDER)[number];

export interface StageMeta {
  id: StageId;
  index: number;
  label: string;
  short: string;
  kicker: string;
  description: string;
}

export const STAGES: StageMeta[] = [
  {
    id: 'ingest',
    index: 0,
    label: '小说导入',
    short: '导入',
    kicker: 'CANON',
    description: '切分章节、建立原文索引，后续所有场景都可回溯到字符偏移。',
  },
  {
    id: 'decompose',
    index: 1,
    label: '结构拆解',
    short: '拆解',
    kicker: 'STRUCTURE',
    description: '章节 → 幕 / 场景 / 节拍 / 事件，逐条保留原文引用。',
  },
  {
    id: 'analyze',
    index: 2,
    label: '故事分析',
    short: '分析',
    kicker: 'ANALYSIS',
    description: '人物弧光、关系网络、世界规则与分集规划。',
  },
  {
    id: 'design',
    index: 3,
    label: '人物设计',
    short: '设计',
    kicker: 'DESIGN',
    description: '角色档案、状态、定妆照与跨镜头一致性锚点。',
  },
  {
    id: 'screenplay',
    index: 4,
    label: '剧本创作',
    short: '剧本',
    kicker: 'SCREENPLAY',
    description: '分集 → 分场 → 动作、对白与旁白。',
  },
  {
    id: 'storyboard',
    index: 5,
    label: '故事板',
    short: '分镜',
    kicker: 'STORYBOARD',
    description: '镜头表、景别、机位、运镜与连续性约束。',
  },
  {
    id: 'render',
    index: 6,
    label: '镜头渲染',
    short: '渲染',
    kicker: 'RENDER',
    description: '关键帧、图生视频与配音任务队列。',
  },
  {
    id: 'assemble',
    index: 7,
    label: '成片合成',
    short: '合成',
    kicker: 'ASSEMBLE',
    description: '拼接、转场、字幕、混音与导出。',
  },
];

export const STAGE_META: Record<StageId, StageMeta> = Object.fromEntries(
  STAGES.map((s) => [s.id, s]),
) as Record<StageId, StageMeta>;

export type StageStatus = 'locked' | 'draft' | 'reviewing' | 'approved' | 'stale';

export const STAGE_STATUS_LABEL: Record<StageStatus, string> = {
  locked: '未解锁',
  draft: '草稿',
  reviewing: '待审核',
  approved: '已批准',
  stale: '已过期',
};

export interface StageState {
  id: StageId;
  status: StageStatus;
  progress?: number;
  updatedAt?: number;
}

export type ProjectFormat = 'short-drama' | 'anime' | 'comic-video' | 'narrated';
export type AspectRatio = '9:16' | '16:9' | '1:1';

export const FORMAT_LABEL: Record<ProjectFormat, string> = {
  'short-drama': '竖屏短剧',
  anime: '动画番剧',
  'comic-video': '动态漫',
  narrated: '小说解说',
};

export const ASPECT_LABEL: Record<AspectRatio, string> = {
  '9:16': '竖屏 9:16',
  '16:9': '横屏 16:9',
  '1:1': '方形 1:1',
};

export interface Chapter {
  id: string;
  index: number;
  title: string;
  charCount: number;
  body: string;
}

export type TimeOfDay = '黎明' | '白天' | '黄昏' | '夜晚' | '深夜' | '凌晨';

export type BeatType = 'action' | 'dialogue' | 'voiceover' | 'transition';

export interface Beat {
  id: string;
  type: BeatType;
  text: string;
  characterId?: string;
  parenthetical?: string;
}

export interface Scene {
  id: string;
  chapterId: string;
  episodeId: string;
  index: number;
  title: string;
  location: string;
  timeOfDay: TimeOfDay;
  indoor: boolean;
  characterIds: string[];
  summary: string;
  goal: string;
  conflict: string;
  outcome: string;
  confidence: number;
  sourceQuote: string;
  beats: Beat[];
}

export type CharacterRole = 'protagonist' | 'antagonist' | 'supporting' | 'cameo';
export type CharacterGender = 'male' | 'female' | 'unknown';
export type CharacterStatus = 'draft' | 'approved' | 'archived';

export const ROLE_LABEL: Record<CharacterRole, string> = {
  protagonist: '主角',
  antagonist: '对手',
  supporting: '配角',
  cameo: '客串',
};

export const CHARACTER_STATUS_LABEL: Record<CharacterStatus, string> = {
  draft: '草稿',
  approved: '已锁定',
  archived: '已归档',
};

export interface CharacterState {
  id: string;
  label: string;
  age?: number;
  appearance: string;
  wardrobe: string;
}

export interface DramaCharacter {
  id: string;
  name: string;
  gender: CharacterGender;
  age: number;
  role: CharacterRole;
  status: CharacterStatus;
  states: CharacterState[];
  activeStateId: string;
  anchors: string[];
  visualTags: string[];
  voice: string;
  color: [string, string];
  initials: string;
}

export interface Episode {
  id: string;
  index: number;
  title: string;
  logline: string;
  hook: string;
  targetSec: number;
  status: 'draft' | 'approved';
}

export const SHOT_SIZES = ['ELS', 'LS', 'MS', 'MCU', 'CU', 'ECU'] as const;
export type ShotSize = (typeof SHOT_SIZES)[number];

export const SHOT_SIZE_LABEL: Record<ShotSize, string> = {
  ELS: '大远景',
  LS: '远景',
  MS: '中景',
  MCU: '中近景',
  CU: '近景',
  ECU: '特写',
};

export const SHOT_ANGLES = ['eye', 'high', 'low', 'dutch', 'over-shoulder', 'pov'] as const;
export type ShotAngle = (typeof SHOT_ANGLES)[number];

export const SHOT_ANGLE_LABEL: Record<ShotAngle, string> = {
  eye: '平视',
  high: '俯拍',
  low: '仰拍',
  dutch: '斜角',
  'over-shoulder': '过肩',
  pov: '主观',
};

export const SHOT_MOVES = ['static', 'pan', 'tilt', 'dolly', 'track', 'handheld', 'crane', 'zoom'] as const;
export type ShotMovement = (typeof SHOT_MOVES)[number];

export const SHOT_MOVE_LABEL: Record<ShotMovement, string> = {
  static: '固定',
  pan: '摇镜',
  tilt: '俯仰',
  dolly: '推拉',
  track: '跟拍',
  handheld: '手持',
  crane: '升降',
  zoom: '变焦',
};

export type ShotStatus = 'draft' | 'ready' | 'keyframe_done' | 'video_done' | 'failed' | 'approved';

export const SHOT_STATUS_LABEL: Record<ShotStatus, string> = {
  draft: '草稿',
  ready: '待生成',
  keyframe_done: '已出图',
  video_done: '已出片',
  failed: '失败',
  approved: '已选定',
};

export interface ShotLine {
  id: string;
  characterId?: string;
  kind: 'dialogue' | 'voiceover';
  text: string;
}

export interface Shot {
  id: string;
  episodeId: string;
  sceneId: string;
  index: number;
  number: string;
  shotSize: ShotSize;
  angle: ShotAngle;
  movement: ShotMovement;
  durationSec: number;
  characterIds: string[];
  location: string;
  action: string;
  dialogue: ShotLine[];
  status: ShotStatus;
  anchors: string[];
  prompt: string;
}

export type JobKind = 'image' | 'video' | 'tts' | 'assemble';
export type JobStatus = 'queued' | 'running' | 'succeeded' | 'failed' | 'cancelled';

export const JOB_STATUS_LABEL: Record<JobStatus, string> = {
  queued: '排队中',
  running: '进行中',
  succeeded: '已完成',
  failed: '失败',
  cancelled: '已取消',
};

export interface RenderJob {
  id: string;
  label: string;
  kind: JobKind;
  target: string;
  status: JobStatus;
  progress: number;
  stage: string;
  cost: number;
  elapsedSec?: number;
}

export interface WorldFact {
  id: string;
  category: '规则' | '历史' | '地点' | '道具' | '设定';
  statement: string;
  locked: boolean;
}

export interface Relationship {
  id: string;
  fromId: string;
  toId: string;
  type: string;
  intensity: number;
  hidden?: string;
}

export type OutputFps = 24 | 30 | 60;
export type SubtitleStyle = 'short' | 'clean';

export interface OutputSettings {
  aspectRatio: AspectRatio;
  fps: OutputFps;
  subtitles: boolean;
  subtitleStyle: SubtitleStyle;
  music: boolean;
  watermark: boolean;
}

export interface ActivityItem {
  id: string;
  at: number;
  kind: 'import' | 'run' | 'approve' | 'edit' | 'render' | 'system';
  text: string;
}

export interface DramaProject {
  id: string;
  title: string;
  logline: string;
  genre: string;
  format: ProjectFormat;
  aspectRatio: AspectRatio;
  episodeCount: number;
  output: OutputSettings;
  createdAt: number;
  updatedAt: number;
  revision: number;
  cover: [string, string];
  stages: Record<StageId, StageState>;
  chapters: Chapter[];
  scenes: Scene[];
  characters: DramaCharacter[];
  episodes: Episode[];
  shots: Shot[];
  jobs: RenderJob[];
  activity: ActivityItem[];
  worldFacts: WorldFact[];
  relationships: Relationship[];
  demo?: boolean;
}

export interface NewProjectInput {
  title: string;
  logline: string;
  genre: string;
  format: ProjectFormat;
  aspectRatio: AspectRatio;
  episodeCount: number;
}

export function emptyStages(): Record<StageId, StageState> {
  return Object.fromEntries(STAGES.map((s) => [s.id, { id: s.id, status: 'locked' }])) as Record<
    StageId,
    StageState
  >;
}
