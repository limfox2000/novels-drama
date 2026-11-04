import {
  PanelsTopLeft,
  BookOpen,
  Clapperboard,
  Film,
  ScrollText,
  Users,
  Video,
  type LucideIcon,
} from 'lucide-react';

export type StepId = 'setup' | 'casting' | 'screenplay' | 'storyboard' | 'shoot' | 'assemble';

export type StepStatus = 'waiting' | 'locked' | 'optional';

export interface StepMeta {
  id: StepId;
  index: string;
  label: string;
  en: string;
  agent: string;
  title: string;
  description: string;
  icon: LucideIcon;
  status: StepStatus;
  optional?: boolean;
}

export const STEPS: StepMeta[] = [
  {
    id: 'setup',
    index: '01',
    label: '项目设定',
    en: 'PROJECT SETUP',
    agent: 'PROJECT BIBLE',
    title: '项目设定',
    description: '导入原文，写项目整体设定与统一画风，再启动人物分析。',
    icon: BookOpen,
    status: 'waiting',
  },
  {
    id: 'casting',
    index: '02',
    label: '角色',
    en: 'CHARACTERS',
    agent: 'CHARACTER GENERATION',
    title: '角色生成',
    description: '从原文识别人物，推敲性格、身份与可直接生图的形象描述。',
    icon: Users,
    status: 'locked',
  },
  {
    id: 'screenplay',
    index: '03',
    label: '剧本',
    en: 'SCREENPLAY',
    agent: 'SCREENWRITER',
    title: '段落划分',
    description: '把章节重新划分为幕，逐幕重构成可拍摄的剧本。',
    icon: ScrollText,
    status: 'locked',
  },
  {
    id: 'storyboard',
    index: '04',
    label: '分镜',
    en: 'STORYBOARD',
    agent: 'STORYBOARD ARTIST',
    title: '分镜设计',
    description: '把每一幕拆成 ≤15 秒的分镜，为 MiniMax H3 写出可执行的视频提示词。',
    icon: PanelsTopLeft,
    status: 'locked',
  },
  {
    id: 'shoot',
    index: '05',
    label: '拍摄',
    en: 'SHOOTING',
    agent: 'CINEMATOGRAPHER',
    title: '逐镜拍摄',
    description: '按场次逐镜拍摄：分镜提示词 + 关键帧参考帧，可单条点击，也可整场批量。',
    icon: Clapperboard,
    status: 'locked',
  },
  {
    id: 'assemble',
    index: '06',
    label: '合成',
    en: 'ASSEMBLY',
    agent: 'EDITOR',
    title: '成片合成',
    description: '把选中的片段、字幕与音乐拼成成片，可选后处理。',
    icon: Film,
    status: 'optional',
    optional: true,
  },
];

export const STEP_MAP: Record<StepId, StepMeta> = Object.fromEntries(
  STEPS.map((step) => [step.id, step]),
) as Record<StepId, StepMeta>;

export const MAIN_STEPS = STEPS.filter((step) => !step.optional);

export const STEP_STATUS_LABEL: Record<StepStatus, string> = {
  waiting: '等待原文',
  locked: '等待上游',
  optional: '可选后处理',
};

export interface ProjectBrief {
  title: string;
  subtitle: string;
  format: string;
  ratio: string;
  duration: string;
  actStrategy: string;
  videoMode: string;
  chapters: number;
  revision: number;
  approvedSteps: number;
}

/** 界面占位：全部为真实的空项目状态，没有任何演示数据。 */
export const EMPTY_PROJECT: ProjectBrief = {
  title: '未命名改编',
  subtitle: '草稿 · 界面原型',
  format: '竖屏短剧',
  ratio: '9:16',
  duration: '60–120 秒',
  actStrategy: '按章节分组',
  videoMode: '多参考图',
  chapters: 0,
  revision: 0,
  approvedSteps: 0,
};

export interface ChecklistItem {
  label: string;
  detail: string;
}

export const STEP_CHECKLISTS: Record<StepId, ChecklistItem[]> = {
  setup: [
    { label: '导入原文', detail: '章节切分与字符偏移' },
    { label: '项目整体设定', detail: '时代 / 题材 / 基调 / 内容要求' },
    { label: '统一画风', detail: '预设类别或自定义描述' },
    { label: '启动人物分析', detail: '分段采证与形象定稿' },
  ],
  casting: [
    { label: '查看人物档案', detail: '身份 / 性格 / 动机 / 关系' },
    { label: '核对形象描述', detail: '英文生图提示词与锚点' },
    { label: '生成参考图', detail: '标准人物设定图，落到本地' },
    { label: '确认核心人物', detail: '批准后进入剧本阶段' },
  ],
  screenplay: [
    { label: '确认角色', detail: '主要人物已批准' },
    { label: '划分幕结构', detail: '默认按章节分组' },
    { label: '逐幕生成剧本', detail: '场景头 / 动作 / 对白 / 旁白' },
    { label: '批准全剧', detail: '批准后才能进入分镜' },
  ],
  storyboard: [
    { label: '确认剧本', detail: '逐幕剧本已批准' },
    { label: '按幕拆分镜', detail: '每镜 4–15 秒（H3 限制）' },
    { label: '生成 H3 提示词', detail: '运镜 / 主体 / 动作 / 光线' },
    { label: '校验覆盖率', detail: '每幕至少一镜，顺序不变' },
  ],
  shoot: [
    { label: '分镜表就绪', detail: '每镜有时长与提示词' },
    { label: '关键帧参考帧', detail: '起幅 / 中段 / 落幅' },
    { label: '逐镜拍摄', detail: '单条点击或整场批量' },
    { label: '契约待定', detail: '视频请求格式未定，先装配' },
  ],
  assemble: [
    { label: '已选视频 Take', detail: '至少一个镜头有选中结果' },
    { label: '字幕与音乐', detail: '来自已批准的对白 / 旁白' },
    { label: '时间线确认', detail: '片段顺序与转场' },
    { label: '导出成片', detail: '可选后处理' },
  ],
};

export interface ModelChannel {
  id: 'text' | 'image' | 'video';
  label: string;
  detail: string;
  configured: boolean;
}

export const MODEL_CHANNELS: ModelChannel[] = [
  { id: 'text', label: '文本模型', detail: '角色 / 编剧', configured: false },
  { id: 'image', label: '生图模型', detail: '人物 / 场景参考图', configured: false },
  { id: 'video', label: '视频模型', detail: '多参考图生成', configured: false },
];
