import {
  Aperture,
  BookOpen,
  Clapperboard,
  Film,
  ScrollText,
  Users,
  Video,
  type LucideIcon,
} from 'lucide-react';

export type StepId = 'setup' | 'casting' | 'screenplay' | 'camera' | 'videos' | 'assemble';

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
    id: 'camera',
    index: '04',
    label: '运镜',
    en: 'CAMERA',
    agent: 'CINEMATOGRAPHER',
    title: '运镜提示词',
    description: '把每一场拆成镜头，确定景别、机位、运动与参考图槽位。',
    icon: Aperture,
    status: 'locked',
  },
  {
    id: 'videos',
    index: '05',
    label: '视频',
    en: 'VIDEO',
    agent: 'GENERATION',
    title: '视频生成',
    description: '用人物与场景参考图，加上运镜提示词，生成可选的视频 Take。',
    icon: Video,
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
    { label: '批准全剧', detail: '批准后才能进入运镜' },
  ],
  camera: [
    { label: '确认剧本', detail: '逐幕剧本已批准' },
    { label: '拆分镜头单元', detail: '景别 / 机位 / 运动 / 时长' },
    { label: '生成运镜提示词', detail: '参考图槽位与连续性' },
    { label: '校验连续性', detail: '轴线 / 屏幕方向 / 服装' },
  ],
  videos: [
    { label: '锁定镜头表', detail: '镜头与参考图已就绪' },
    { label: '配置视频模型', detail: '当前未连接生成通道' },
    { label: '生成视频 Take', detail: '多参考图 + 运镜提示词' },
    { label: '人工选中', detail: '质检通过后进入合成' },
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
