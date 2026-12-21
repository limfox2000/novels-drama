import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import {
  AlertTriangle,
  BookOpenText,
  CheckCircle2,
  CircleDashed,
  Clock3,
  Cpu,
  FileText,
  Image as ImageIcon,
  Layers,
  ListChecks,
  Loader2,
  Play,
  RefreshCw,
  Save,
  ServerCrash,
  Sparkles,
  Square,
  Upload,
  UserRound,
  XCircle,
} from 'lucide-react';
import { cx } from '@/components/ui/utils';
import {
  type CastingReport,
  type DramaJob,
  type DramaProject,
  type ModelConfig,
  type SourceData,
  type StyleAnalysisResult,
} from '@/services/dramaApi';
import {
  STYLE_GROUPS,
  STYLE_PROMPT_LIMIT,
  composeStyle,
  isComposedStyle,
  parseStyle,
  styleLabelOf,
} from '@/services/stylePresets';
import { STEP_MAP } from '../pipeline';
import { ActionButton, HudLabel, Panel, Tag } from '../ui';
import {
  formatChars,
  formatDateTime,
  formatDuration,
  formatNumber,
} from '../characterMeta';

export function SetupStage({
  project,
  source,
  job,
  report,
  config,
  online,
  loading,
  busy,
  onOpenImport,
  onStartAnalysis,
  onCancelAnalysis,
  onReconnect,
  onNotify,
  onSaveStyle,
  onSaveSettings,
  onAnalyzeStyle,
}: {
  project: DramaProject | null;
  source: SourceData | null;
  job: DramaJob | null;
  report: CastingReport | null;
  config: ModelConfig | null;
  online: boolean | null;
  loading: boolean;
  busy: string | null;
  onOpenImport: () => void;
  onStartAnalysis: () => Promise<unknown>;
  onCancelAnalysis: () => Promise<unknown>;
  onReconnect: () => Promise<unknown>;
  onNotify: (message: string) => void;
  onSaveStyle: (projectId: string, settings: { imageStyle?: string }) => Promise<unknown>;
  onSaveSettings: (
    projectId: string,
    settings: { overallSetting?: string },
  ) => Promise<unknown>;
  onAnalyzeStyle: (images: string[]) => Promise<StyleAnalysisResult>;
}) {
  const step = STEP_MAP.setup;

  const chapters = source?.chapters.length ?? project?.source?.chapterCount ?? 0;
  const chars = source?.charCount ?? project?.source?.charCount ?? 0;
  const configured = Boolean(config?.configured);
  const running = job ? job.status === 'queued' || job.status === 'running' : false;
  const analysisBusy = busy === 'analysis';

  const estimatedUnits = useMemo(() => {
    const perCall = config?.budget.sourceCharsPerCall ?? 0;
    if (!source || perCall <= 0) return 0;
    return source.chapters.reduce(
      (total, chapter) => total + Math.max(1, Math.ceil(chapter.charCount / perCall)),
      0,
    );
  }, [config?.budget.sourceCharsPerCall, source]);

  const start = async () => {
    try {
      await onStartAnalysis();
      onNotify('分析任务已启动，进度会由后端实时回传');
    } catch (error) {
      onNotify(error instanceof Error ? error.message : '无法启动分析');
    }
  };

  const cancel = async () => {
    try {
      await onCancelAnalysis();
      onNotify('已请求取消；正在等待当前模型调用结束');
    } catch (error) {
      onNotify(error instanceof Error ? error.message : '取消失败');
    }
  };

  const reconnect = async () => {
    try {
      await onReconnect();
      onNotify('已重新连接分析服务');
    } catch (error) {
      onNotify(error instanceof Error ? error.message : '重新连接失败');
    }
  };

  const action: ReactNode = running ? (
    <ActionButton variant="ghost" icon={<Square className="h-3.5 w-3.5" />} onClick={() => void cancel()}>
      取消分析
    </ActionButton>
  ) : !source ? (
    <ActionButton
      variant="primary"
      icon={<Upload className="h-3.5 w-3.5" />}
      onClick={onOpenImport}
      disabled={online === false}
    >
      导入小说
    </ActionButton>
  ) : !configured ? (
    <div className="flex flex-wrap items-center gap-2">
      <ActionButton variant="ghost" onClick={onOpenImport}>
        替换原文
      </ActionButton>
      <span className="font-mono text-[8px] tracking-[0.1em] text-ember-300/80">
        模型未配置 · 请在顶栏「配置文本模型」中设置
      </span>
    </div>
  ) : (
    <div className="flex flex-wrap gap-2">
      <ActionButton variant="ghost" onClick={onOpenImport}>
        替换原文
      </ActionButton>
      <ActionButton
        variant="primary"
        icon={report ? <RefreshCw className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
        onClick={() => void start()}
        disabled={online !== true || analysisBusy}
      >
        {analysisBusy ? '启动中…' : report ? '重新分析' : '开始分析'}
      </ActionButton>
    </div>
  );

  return (
    <div className="wb-fade-up">
      <StageHeaderLite
        stats={[
          { value: String(chapters), label: '章节' },
          { value: formatChars(chars), label: '字数' },
        ]}
        action={action}
      />

      {project && (
        <SettingCard project={project} onSave={(value) => onSaveSettings(project.id, { overallSetting: value })} onNotify={onNotify} />
      )}

      {project && (
        <StyleBar
          project={project}
          online={online}
          onAnalyzeStyle={onAnalyzeStyle}
          onAppendPreferences={(text) =>
            onSaveSettings(project.id, {
              overallSetting: appendPreferences(project.overallSetting, text),
            })
          }
          onNotify={onNotify}
          onSave={(value) =>
            onSaveStyle(project.id, { imageStyle: value })
              .then(() => onNotify(value ? `画风已保存：${styleLabelOf(value)}；重新生成参考图后生效` : '画风已恢复默认'))
              .catch((error) => onNotify(error instanceof Error ? error.message : '画风保存失败'))
          }
        />
      )}

      {online === false && (
        <div className="mt-5 flex flex-wrap items-center gap-3 rounded-[7px] border border-rust-400/25 bg-rust-400/[0.045] px-4 py-3">
          <ServerCrash className="h-4 w-4 shrink-0 text-rust-300" />
          <div className="min-w-0 flex-1">
            <div className="font-mono text-[8px] tracking-[0.18em] text-rust-300/80">SERVICE OFFLINE</div>
            <p className="mt-1 text-[10px] leading-4 text-bone-400">
              分析服务未连接。页面不会伪造项目、模型或任务状态；请确认后端已启动后重试。
            </p>
          </div>
          <button
            type="button"
            onClick={() => void reconnect()}
            className="wb-focus rounded-[5px] border border-rust-400/25 px-2.5 py-1.5 font-mono text-[8px] tracking-[0.1em] text-rust-300 transition-colors hover:bg-rust-400/[0.08]"
          >
            重新连接
          </button>
        </div>
      )}

      {loading && online === null && (
        <div className="mt-6 flex items-center justify-center rounded-[10px] border border-bone-100/[0.08] bg-white/[0.015] py-16">
          <div className="text-center">
            <Loader2 className="mx-auto h-5 w-5 animate-spin text-ember-400/70" />
            <div className="mt-3 font-mono text-[8.5px] tracking-[0.18em] text-bone-500">
              CONNECTING ANALYSIS SERVICE
            </div>
          </div>
        </div>
      )}

      {!loading && !source && (
        <div className="mt-6 grid gap-5 xl:grid-cols-[minmax(0,1.5fr)_minmax(300px,0.82fr)]">
          <Panel active className="p-6">
            <div className="flex items-start justify-between gap-4">
              <div>
                <HudLabel>PROJECT SETUP</HudLabel>
                <h2 className="mt-2 font-display text-[24px] leading-tight text-bone-50">
                  导入原文，写下项目设定
                </h2>
                <p className="mt-2 max-w-[520px] text-[11.5px] leading-6 text-bone-400">
                  导入小说原文，再写下项目整体设定与统一画风：这些设定会作为倾向性要求注入
                  角色形象定稿与后续剧本编写。随后启动分析，按上下文预算分段采证、跨段归并、形象定稿。
                </p>
              </div>
              <div className="hidden h-16 w-16 shrink-0 items-center justify-center rounded-full border border-ember-400/20 bg-ember-400/[0.045] text-ember-400/70 sm:flex">
                <BookOpenText className="h-7 w-7" strokeWidth={1.1} />
              </div>
            </div>

            <div className="mt-5 flex flex-wrap gap-2.5">
              <ActionButton
                variant="primary"
                icon={<Upload className="h-3.5 w-3.5" />}
                onClick={onOpenImport}
                disabled={online === false}
              >
                导入小说原文
              </ActionButton>
            </div>

            <div className="mt-6 grid gap-3 sm:grid-cols-3">
              <ProcessStep
                index="01"
                title="导入原文"
                detail="章节切分与字符偏移；原文与设定都随项目保存。"
              />
              <ProcessStep
                index="02"
                title="项目设定与画风"
                detail="整体设定与统一画风影响角色形象与剧本倾向。"
              />
              <ProcessStep
                index="03"
                title="启动分析"
                detail="逐段采证、别名归并、形象定稿，结果在角色页查看。"
              />
            </div>

            <div className="mt-6 flex flex-wrap items-center gap-x-5 gap-y-2 border-t border-bone-100/[0.06] pt-4">
              <span className="flex items-center gap-1.5 text-[9px] text-bone-500">
                <CheckCircle2 className="h-3 w-3 text-jade-400/70" />
                原文只在本地项目文件夹
              </span>
              <span className="flex items-center gap-1.5 text-[9px] text-bone-500">
                <CheckCircle2 className="h-3 w-3 text-jade-400/70" />
                密钥只存服务端
              </span>
              <span className="flex items-center gap-1.5 text-[9px] text-bone-500">
                <CheckCircle2 className="h-3 w-3 text-jade-400/70" />
                进度不伪造
              </span>
            </div>
          </Panel>

          <div className="flex flex-col gap-5">
            <ModelRouteCard config={config} online={online} />
            <ContextCard source={null} config={config} estimatedUnits={0} />
          </div>
        </div>
      )}

      {source && (
        <div className="mt-6 space-y-5">
          <SourceStrip
            project={project}
            source={source}
            config={config}
            onOpenImport={onOpenImport}
          />

          {running && job && <AnalysisRunning job={job} onCancel={() => void cancel()} />}

          {!running && job && (job.status === 'failed' || job.status === 'cancelled' || job.status === 'interrupted') && (
            <JobTerminalBanner job={job} onRetry={() => void start()} disabled={!configured || online !== true} />
          )}

          {!running && job?.status === 'succeeded' && !report && (
            <Panel className="flex flex-wrap items-center gap-3 px-4 py-3.5">
              <Loader2 className="h-3.5 w-3.5 animate-spin text-ember-400/70" />
              <span className="text-[10px] text-bone-400">分析已完成，正在读取报告…</span>
              <button
                type="button"
                onClick={() => void reconnect()}
                className="wb-focus ml-auto font-mono text-[8px] text-bone-500 transition-colors hover:text-ember-300"
              >
                刷新
              </button>
            </Panel>
          )}

          {!running && report && (
            <Panel className="flex flex-wrap items-center gap-3 px-4 py-3.5">
              <CheckCircle2 className="h-4 w-4 text-jade-400/80" strokeWidth={1.4} />
              <span className="text-[11px] text-bone-300">
                分析已完成 · {report.characters.length} 个人物，结果在「角色」页查看
              </span>
              <div className="ml-auto flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => void start()}
                  disabled={online !== true || analysisBusy}
                  className="wb-focus flex items-center gap-1.5 rounded-[5px] border border-bone-100/15 px-2.5 py-1.5 font-mono text-[8px] text-bone-300 transition-colors hover:border-ember-400/30 hover:text-ember-200 disabled:opacity-40"
                >
                  <RefreshCw className="h-3 w-3" /> 重新分析
                </button>
              </div>
            </Panel>
          )}

          {!running && !report && job?.status !== 'succeeded' && (
            <AnalysisLaunch
              source={source}
              config={config}
              online={online}
              estimatedUnits={estimatedUnits}
              job={job}
              busy={analysisBusy}
              onStart={() => void start()}
            />
          )}
        </div>
      )}
    </div>
  );
}

/* ───────────────────────── 阶段头 ───────────────────────── */

function StageHeaderLite({
  stats,
  action,
}: {
  stats: { value: string; label: string }[];
  action: ReactNode;
}) {
  const step = STEP_MAP.setup;
  return (
    <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
      <div>
        <div className="flex items-baseline gap-2.5">
          <span className="font-mono text-[9px] tracking-[0.2em] text-ember-400/70">{step.index}</span>
          <h1 className="font-display text-[26px] leading-tight text-bone-50">{step.title}</h1>
          <span className="font-mono text-[8px] tracking-[0.18em] text-bone-500">{step.en}</span>
        </div>
        <p className="mt-1 text-[11px] text-bone-500">{step.description}</p>
      </div>
      <div className="flex flex-wrap items-end gap-x-6 gap-y-2">
        <div className="flex gap-5">
          {stats.map((stat) => (
            <div key={stat.label}>
              <div className="font-display text-[20px] leading-none text-bone-100">{stat.value}</div>
              <div className="mt-1 font-mono text-[7.5px] tracking-[0.14em] text-bone-500">{stat.label}</div>
            </div>
          ))}
        </div>
        {action}
      </div>
    </div>
  );
}

/* ───────────────────────── 项目整体设定 ───────────────────────── */

const MAX_SETTING_CHARS = 4000;

function SettingCard({
  project,
  onSave,
  onNotify,
}: {
  project: DramaProject;
  onSave: (value: string) => Promise<unknown>;
  onNotify: (message: string) => void;
}) {
  const [draft, setDraft] = useState(project.overallSetting ?? '');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setDraft(project.overallSetting ?? '');
  }, [project.id, project.overallSetting]);

  const dirty = draft.trim() !== (project.overallSetting ?? '').trim();
  const tooLong = draft.length > MAX_SETTING_CHARS;

  const save = async () => {
    if (saving || !dirty || tooLong) return;
    setSaving(true);
    try {
      await onSave(draft.trim());
      onNotify('项目整体设定已保存；重新分析后角色形象会遵循新设定');
    } catch (error) {
      onNotify(error instanceof Error ? error.message : '保存失败');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Panel className="mt-4 p-4">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <HudLabel>OVERALL SETTING</HudLabel>
        <span className="text-[11px] text-bone-300">项目整体设定</span>
        <span className="font-mono text-[8px] text-bone-500">
          影响角色形象定稿与后续剧本编写
        </span>
        <div className="ml-auto flex items-center gap-2.5">
          <span className="font-mono text-[8.5px] tracking-[0.08em] text-bone-500">
            {draft.trim().length} / {MAX_SETTING_CHARS} 字{dirty ? ' · 未保存' : ' · 已同步'}
          </span>
          <button
            type="button"
            onClick={() => void save()}
            disabled={saving || tooLong || !dirty}
            className="wb-focus inline-flex h-7 items-center gap-1.5 rounded-[6px] bg-ember-400 px-3 font-mono text-[9px] tracking-[0.08em] text-ink-950 transition-colors hover:bg-ember-300 disabled:cursor-not-allowed disabled:opacity-40"
          >
            {saving ? <Loader2 className="h-3 w-3 animate-spin" /> : <Save className="h-3 w-3" />}
            保存设定
          </button>
        </div>
      </div>
      <textarea
        value={draft}
        onChange={(event) => setDraft(event.target.value)}
        onBlur={() => void save()}
        spellCheck={false}
        placeholder={
          '例如：\n· 明朝万历年间江南小镇，市井烟火气，基调写实偏冷\n· 主角群气质内敛坚韧，反派不宜脸谱化\n· 服装道具考据明代形制，整体色彩低饱和\n· 后续剧本节奏快，单集强钩子'
        }
        className="wb-focus mt-3 min-h-[120px] w-full resize-y rounded-[8px] border border-bone-100/12 bg-ink-950/55 p-3 font-reading text-[12px] leading-6 text-bone-100 outline-none transition-colors placeholder:text-bone-500/40 focus:border-ember-400/35"
      />
      {tooLong && <p className="mt-1.5 text-[10px] text-rust-300">超过 {MAX_SETTING_CHARS} 字上限，请精简。</p>}
    </Panel>
  );
}

/* ───────────────────────── 统一画风 ───────────────────────── */

/** 人物设计偏好并入整体设定：已存在同段就替换，避免反复点击越拼越长。 */
const PREFERENCES_MARKER = '【人物设计偏好 · 参考图反推】';

function appendPreferences(existing: string | undefined, text: string): string {
  const base = (existing ?? '').split(PREFERENCES_MARKER)[0].trim();
  const combined = base ? `${base}\n\n${PREFERENCES_MARKER}\n${text}` : `${PREFERENCES_MARKER}\n${text}`;
  return combined.slice(0, MAX_SETTING_CHARS);
}

function StyleBar({
  project,
  online,
  onAnalyzeStyle,
  onAppendPreferences,
  onNotify,
  onSave,
}: {
  project: DramaProject;
  online: boolean | null;
  onAnalyzeStyle: (images: string[]) => Promise<StyleAnalysisResult>;
  onAppendPreferences: (text: string) => Promise<unknown>;
  onNotify: (message: string) => void;
  onSave: (style: string) => Promise<void>;
}) {
  const [draft, setDraft] = useState(project.imageStyle ?? '');
  const [customDraft, setCustomDraft] = useState(project.imageStyle ?? '');
  const [customOpen, setCustomOpen] = useState(
    () => draft.trim() !== '' && !isComposedStyle(draft),
  );
  const [saving, setSaving] = useState(false);
  // 参考图反推：1-4 张 data URL + 分析状态与结果。
  const [refs, setRefs] = useState<string[]>([]);
  const [analyzing, setAnalyzing] = useState(false);
  const [analysis, setAnalysis] = useState<StyleAnalysisResult | null>(null);
  const [analysisError, setAnalysisError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    const value = project.imageStyle ?? '';
    setDraft(value);
    setCustomDraft(value);
    setCustomOpen(value.trim() !== '' && !isComposedStyle(value));
  }, [project.id, project.imageStyle]);

  const apply = async (value: string) => {
    const next = value.trim();
    setDraft(next);
    setSaving(true);
    try {
      await onSave(next);
    } finally {
      setSaving(false);
    }
  };

  const selection = parseStyle(draft);

  const toggle = (groupId: (typeof STYLE_GROUPS)[number]['id'], presetId: string) => {
    const next = { ...selection };
    if (next[groupId] === presetId) delete next[groupId];
    else next[groupId] = presetId;
    setCustomOpen(false);
    void apply(composeStyle(next));
  };

  const applyCustom = () => {
    setCustomDraft(customDraft.slice(0, STYLE_PROMPT_LIMIT));
    void apply(customDraft);
  };

  /* ── 参考图反推：选 1-4 张图，让模型反推画风组合与人物设计偏好 ── */
  const addRefFiles = (files: FileList | null) => {
    if (!files?.length) return;
    const images = Array.from(files).filter((file) => file.type.startsWith('image/'));
    if (!images.length) {
      onNotify('请选择图片文件');
      return;
    }
    const room = 4 - refs.length;
    if (room <= 0) {
      onNotify('参考图最多 4 张，请先移除再添加');
      return;
    }
    const picked = images.slice(0, room);
    let pending = picked.length;
    const loaded: string[] = [];
    for (const file of picked) {
      const reader = new FileReader();
      reader.onload = () => {
        if (typeof reader.result === 'string') loaded.push(reader.result);
        pending -= 1;
        if (pending === 0) setRefs((previous) => [...previous, ...loaded].slice(0, 4));
      };
      reader.onerror = () => {
        pending -= 1;
        if (pending === 0) setRefs((previous) => [...previous, ...loaded].slice(0, 4));
      };
      reader.readAsDataURL(file);
    }
  };

  const analyze = async () => {
    if (analyzing || !refs.length) return;
    setAnalyzing(true);
    setAnalysisError(null);
    try {
      const result = await onAnalyzeStyle(refs);
      setAnalysis(result);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      setAnalysisError(message);
      onNotify('画风反推失败');
    } finally {
      setAnalyzing(false);
    }
  };

  const resultSelection = analysis?.styleSelection ?? {};
  const hasSelection = Object.keys(resultSelection).length > 0;
  const applyRecommendation = () => {
    if (!analysis) return;
    const composed = hasSelection ? composeStyle(resultSelection) : '';
    const combined = analysis.customStyle
      ? [composed, analysis.customStyle].filter(Boolean).join(', ')
      : composed;
    if (!combined) return;
    setCustomOpen(false);
    void apply(combined.slice(0, STYLE_PROMPT_LIMIT));
    onNotify(`已应用反推画风：${styleLabelOf(combined)}`);
  };

  return (
    <div className="mt-3 rounded-[8px] border border-bone-100/[0.08] bg-white/[0.015] px-3.5 py-3">
      <div className="flex flex-wrap items-center gap-x-2.5 gap-y-2">
        <span className="font-mono text-[8.5px] tracking-[0.16em] text-bone-500">统一画风</span>
        <span className="rounded-[4px] border border-jade-400/25 bg-jade-400/[0.05] px-1.5 py-0.5 font-mono text-[8.5px] text-jade-300">
          {styleLabelOf(draft)}
        </span>
        {draft.trim() !== '' && (
          <button
            type="button"
            disabled={saving}
            onClick={() => {
              setCustomOpen(false);
              void apply('');
            }}
            className="wb-focus rounded-[5px] border border-bone-100/[0.09] px-2 py-0.5 text-[9.5px] text-bone-500 transition-colors hover:border-bone-100/25 hover:text-bone-200 disabled:opacity-50"
          >
            恢复默认
          </button>
        )}
        {saving && <Loader2 className="h-3 w-3 animate-spin text-ember-300/70" />}
      </div>

      <div className="mt-2.5 space-y-1.5">
        {STYLE_GROUPS.map((group) => (
          <div key={group.id} className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <span
              title={group.hint}
              className="w-[52px] shrink-0 font-mono text-[8.5px] tracking-[0.08em] text-bone-500"
            >
              {group.label}
            </span>
            {group.presets.map((preset) => {
              const selected = selection[group.id] === preset.id;
              return (
                <button
                  key={preset.id}
                  type="button"
                  disabled={saving}
                  title={`${preset.label}${selected ? '（再次点击取消）' : ''}`}
                  onClick={() => toggle(group.id, preset.id)}
                  className={cx(
                    'wb-focus rounded-[5px] border px-2 py-1 text-[10px] transition-colors disabled:opacity-50',
                    selected
                      ? 'border-ember-400/40 bg-ember-400/[0.08] text-ember-200'
                      : 'border-bone-100/[0.09] text-bone-400 hover:border-bone-100/25 hover:text-bone-200',
                  )}
                >
                  {preset.label}
                </button>
              );
            })}
          </div>
        ))}
      </div>

      <div className="mt-2.5 border-t border-bone-100/[0.06] pt-2.5">
        {customOpen ? (
          <div className="flex flex-wrap items-center gap-1.5">
            <input
              value={customDraft}
              maxLength={STYLE_PROMPT_LIMIT}
              onChange={(event) => setCustomDraft(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === 'Enter') applyCustom();
                if (event.key === 'Escape') setCustomOpen(false);
              }}
              placeholder="自由描述画风（英文更佳），覆盖上面的组合"
              className="wb-focus h-7 min-w-[260px] flex-1 rounded-[5px] border border-ember-400/35 bg-ink-950/55 px-2.5 text-[10.5px] text-bone-100 outline-none transition-colors placeholder:text-bone-500/50"
            />
            <button
              type="button"
              disabled={saving}
              onClick={applyCustom}
              className="wb-focus h-7 rounded-[5px] border border-ember-400/35 px-2.5 text-[10px] text-ember-200 transition-colors hover:bg-ember-400/[0.08] disabled:opacity-50"
            >
              应用
            </button>
            <button
              type="button"
              onClick={() => setCustomOpen(false)}
              className="wb-focus h-7 rounded-[5px] border border-bone-100/[0.09] px-2.5 text-[10px] text-bone-500 transition-colors hover:text-bone-200"
            >
              收起
            </button>
            <span className="font-mono text-[8px] text-bone-500">
              {customDraft.length}/{STYLE_PROMPT_LIMIT}
            </span>
          </div>
        ) : (
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setCustomDraft(draft);
                setCustomOpen(true);
              }}
              className="wb-focus rounded-[5px] border border-bone-100/[0.09] px-2 py-1 text-[10px] text-bone-400 transition-colors hover:border-bone-100/25 hover:text-bone-200"
            >
              自由描述画风…
            </button>
            <span className="text-[9px] text-bone-500">
              四个维度均可留空；全部留空使用默认 2D 动画。修改后重新生成参考图生效。
            </span>
          </div>
        )}
      </div>

      {/* 参考图反推：给 1-4 张图，AI 反推统一画风与人物设计偏好 */}
      <div className="mt-2.5 border-t border-bone-100/[0.06] pt-2.5">
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-mono text-[8.5px] tracking-[0.16em] text-bone-500">STYLE REF · 参考图反推</span>
          <span className="text-[9px] text-bone-500/80">1-4 张参考图，AI 反推画风组合与人物设计偏好</span>
          <div className="ml-auto flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              disabled={refs.length >= 4}
              title="支持一次多选；最多 4 张"
              className="wb-focus flex h-6 items-center gap-1 rounded-[4px] border border-bone-100/[0.12] px-2 text-[9.5px] text-bone-300 transition-colors hover:border-bone-100/30 hover:text-bone-100 disabled:cursor-not-allowed disabled:opacity-40"
            >
              <ImageIcon className="h-2.5 w-2.5" /> 选择图片
            </button>
            <button
              type="button"
              onClick={() => void analyze()}
              disabled={!refs.length || analyzing || online !== true}
              title={
                online !== true
                  ? '分析服务未连接'
                  : refs.length
                    ? '把参考图交给视觉模型，反推画风与人物偏好'
                    : '先选择 1-4 张参考图'
              }
              className="wb-focus flex h-6 items-center gap-1 rounded-[4px] border border-ember-400/30 px-2 text-[9.5px] text-ember-200 transition-colors hover:border-ember-400/60 hover:bg-ember-400/[0.08] disabled:cursor-not-allowed disabled:opacity-40"
            >
              {analyzing ? <Loader2 className="h-2.5 w-2.5 animate-spin" /> : <Sparkles className="h-2.5 w-2.5" />}
              {analyzing ? '反推中…' : 'AI 反推画风'}
            </button>
          </div>
        </div>

        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          multiple
          className="hidden"
          onChange={(event) => {
            addRefFiles(event.target.files);
            event.target.value = '';
          }}
        />

        {refs.length > 0 && (
          <div className="mt-2 flex flex-wrap gap-1.5">
            {refs.map((dataUrl, index) => (
              <span key={`${index}-${dataUrl.slice(-16)}`} className="group relative">
                <img
                  src={dataUrl}
                  alt={`参考图 ${index + 1}`}
                  className="h-14 w-20 rounded-[4px] border border-bone-100/[0.12] object-cover"
                />
                <button
                  type="button"
                  onClick={() => setRefs((previous) => previous.filter((_, i) => i !== index))}
                  title="移除这张参考图"
                  className="wb-focus absolute -right-1 -top-1 flex h-4 w-4 items-center justify-center rounded-full border border-bone-100/20 bg-ink-950/90 text-[8px] text-bone-300 opacity-0 transition-opacity group-hover:opacity-100"
                >
                  ×
                </button>
              </span>
            ))}
          </div>
        )}

        {analysisError && (
          <p className="mt-2 break-words text-[9.5px] leading-4 text-rust-300/90">{analysisError}</p>
        )}

        {analysis && (
          <div className="mt-2 rounded-[6px] border border-jade-400/20 bg-jade-400/[0.03] px-3 py-2.5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-mono text-[8px] tracking-[0.14em] text-jade-300/80">ANALYSIS · 反推结果</span>
              <span className="font-mono text-[8px] text-bone-500/70">
                {analysis.model} · {Math.round(analysis.latencyMs / 1000)}s · {analysis.images} 张
              </span>
            </div>
            {analysis.rationale && (
              <p className="mt-1.5 text-[10px] leading-4 text-bone-400">{analysis.rationale}</p>
            )}

            <div className="mt-2 space-y-1">
              {STYLE_GROUPS.map((group) => {
                const presetId = resultSelection[group.id];
                if (!presetId) return null;
                const preset = group.presets.find((row) => row.id === presetId);
                if (!preset) return null;
                return (
                  <div key={group.id} className="flex items-center gap-2">
                    <span className="w-[52px] shrink-0 font-mono text-[8px] text-bone-500">{group.label}</span>
                    <span className="rounded-[4px] border border-ember-400/35 bg-ember-400/[0.08] px-2 py-0.5 text-[10px] text-ember-200">
                      {preset.label}
                    </span>
                  </div>
                );
              })}
              {analysis.customStyle && (
                <div className="mt-1 break-words rounded-[4px] border border-bone-100/[0.09] bg-white/[0.02] px-2 py-1 font-mono text-[8.5px] leading-4 text-bone-300">
                  {analysis.customStyle}
                </div>
              )}
            </div>

            <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={applyRecommendation}
                disabled={saving || (!hasSelection && !analysis.customStyle)}
                className="wb-focus h-6 rounded-[4px] border border-jade-400/35 px-2 text-[9.5px] text-jade-200 transition-colors hover:bg-jade-400/[0.08] disabled:cursor-not-allowed disabled:opacity-40"
              >
                应用推荐画风
              </button>
              {analysis.customStyle && (
                <button
                  type="button"
                  onClick={() => {
                    setCustomDraft(analysis.customStyle);
                    setCustomOpen(true);
                  }}
                  className="wb-focus h-6 rounded-[4px] border border-bone-100/[0.12] px-2 text-[9.5px] text-bone-300 transition-colors hover:border-bone-100/30 hover:text-bone-100"
                >
                  补充描述填入自由画风
                </button>
              )}
              {analysis.characterPreferences && (
                <button
                  type="button"
                  disabled={saving}
                  onClick={() =>
                    void onAppendPreferences(analysis.characterPreferences)
                      .then(() => onNotify('人物设计偏好已并入项目整体设定，记得保存整体设定'))
                      .catch((error) => onNotify(error instanceof Error ? error.message : '并入失败'))
                  }
                  className="wb-focus h-6 rounded-[4px] border border-ember-400/30 px-2 text-[9.5px] text-ember-200 transition-colors hover:bg-ember-400/[0.08] disabled:cursor-not-allowed disabled:opacity-40"
                >
                  人物偏好并入整体设定
                </button>
              )}
            </div>

            {analysis.characterPreferences && (
              <p className="mt-2 border-t border-jade-400/15 pt-2 text-[10px] leading-4 text-bone-300">
                <span className="font-mono text-[8px] tracking-[0.12em] text-bone-500">人物设计偏好 · </span>
                {analysis.characterPreferences}
              </p>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

/* ───────────────────────── 未导入原文 ───────────────────────── */

function ProcessStep({ index, title, detail }: { index: string; title: string; detail: string }) {
  return (
    <div className="rounded-[8px] border border-bone-100/[0.07] bg-white/[0.014] p-3">
      <div className="font-mono text-[8px] tracking-[0.16em] text-ember-400/70">{index}</div>
      <div className="mt-1.5 text-[11px] text-bone-200">{title}</div>
      <p className="mt-1 text-[9px] leading-4 text-bone-500">{detail}</p>
    </div>
  );
}

function ModelRouteCard({
  config,
  online,
}: {
  config: ModelConfig | null;
  online: boolean | null;
}) {
  const ready = Boolean(config?.configured);
  return (
    <Panel className="p-5">
      <div className="flex items-center justify-between">
        <div>
          <HudLabel>MODEL ROUTE</HudLabel>
          <h2 className="mt-1.5 font-display text-[16px] text-bone-100">文本模型</h2>
        </div>
        <Tag tone={ready ? 'jade' : 'muted'}>{ready ? 'READY' : 'MISSING'}</Tag>
      </div>

      <div className="mt-4 flex items-start gap-3">
        <span
          className={cx(
            'flex h-9 w-9 shrink-0 items-center justify-center rounded-full border',
            ready
              ? 'border-jade-400/25 bg-jade-400/[0.05] text-jade-300'
              : 'border-ember-400/20 bg-ember-400/[0.04] text-ember-400/70',
          )}
        >
          <Cpu className="h-4 w-4" strokeWidth={1.3} />
        </span>
        <div className="min-w-0">
          <div className="truncate text-[11px] text-bone-200">
            {config?.activeProfile === 'private' ? '私有模型 · ' : config?.activeProfile === 'public' ? '公共大模型 · ' : ''}
            {config?.model || '未配置模型'}
          </div>
          <div className="mt-1 truncate font-mono text-[8px] tracking-[0.06em] text-bone-500">
            {config?.baseUrl || '尚未填写服务地址'}
          </div>
          <div className="mt-1 font-mono text-[8px] text-bone-500/70">
            {online === false
              ? '分析服务离线'
              : ready
                ? `${formatNumber(config?.contextWindow ?? 0)} tokens 上下文`
                : '在顶栏「配置文本模型」中设置'}
          </div>
        </div>
      </div>

      <p className="mt-4 border-t border-bone-100/[0.06] pt-3 text-[9px] leading-4 text-bone-500/80">
        模型配置统一从顶栏入口进入；生图与视频通道尚未接入，角色生成阶段只使用文本模型。
      </p>
    </Panel>
  );
}

function ContextCard({
  source,
  config,
  estimatedUnits,
}: {
  source: SourceData | null;
  config: ModelConfig | null;
  estimatedUnits: number;
}) {
  const budget = config?.budget;
  return (
    <Panel className="p-5">
      <div className="flex items-center justify-between">
        <div>
          <HudLabel>CONTEXT BUDGET</HudLabel>
          <h2 className="mt-1.5 font-display text-[16px] text-bone-100">单次可处理原文</h2>
        </div>
        <Layers className="h-4 w-4 text-bone-500" strokeWidth={1.3} />
      </div>

      <div className="mt-4 grid grid-cols-2 gap-2">
        <BudgetCell label="上下文" value={config ? formatNumber(config.contextWindow) : '—'} unit="tokens" />
        <BudgetCell label="单次原文" value={budget ? formatNumber(budget.sourceCharsPerCall) : '—'} unit="字" accent />
        <BudgetCell label="最大输出" value={config ? formatNumber(config.maxOutputTokens) : '—'} unit="tokens" />
        <BudgetCell label="安全余量" value={config ? formatNumber(config.safetyMarginTokens) : '—'} unit="tokens" />
      </div>

      {source && config ? (
        <div className="mt-3 rounded-[6px] border border-bone-100/[0.08] bg-white/[0.015] px-3 py-2.5">
          <div className="flex items-center justify-between font-mono text-[8px] text-bone-500">
            <span>当前原文 ≈</span>
            <span className="text-bone-300">≥ {estimatedUnits} 段</span>
          </div>
          <p className="mt-1.5 text-[9px] leading-4 text-bone-500/80">
            实际段数会在句子边界切分后确定；单段永远不超过上面的原文上限。
          </p>
        </div>
      ) : (
        <p className="mt-3 text-[9px] leading-4 text-bone-500/80">
          配置模型后会显示由上下文窗口与输出预算推导出的切段上限。
        </p>
      )}
    </Panel>
  );
}

function BudgetCell({
  label,
  value,
  unit,
  accent,
}: {
  label: string;
  value: string;
  unit: string;
  accent?: boolean;
}) {
  return (
    <div
      className={cx(
        'rounded-[6px] border px-2.5 py-2',
        accent ? 'border-ember-400/25 bg-ember-400/[0.04]' : 'border-bone-100/[0.07] bg-white/[0.014]',
      )}
    >
      <div className="font-mono text-[7px] tracking-[0.12em] text-bone-500">{label}</div>
      <div className={cx('mt-1 truncate font-mono text-[13px]', accent ? 'text-ember-200' : 'text-bone-100')}>
        {value}
      </div>
      <div className="mt-0.5 font-mono text-[6.5px] text-bone-500/70">{unit}</div>
    </div>
  );
}

/* ───────────────────────── 已导入原文 ───────────────────────── */

function SourceStrip({
  project,
  source,
  config,
  onOpenImport,
}: {
  project: DramaProject | null;
  source: SourceData;
  config: ModelConfig | null;
  onOpenImport: () => void;
}) {
  const firstChapters = source.chapters.slice(0, 5);
  return (
    <Panel className="p-4">
      <div className="flex flex-wrap items-start gap-4">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[7px] border border-bone-100/10 bg-white/[0.02] text-bone-400">
          <FileText className="h-4 w-4" strokeWidth={1.3} />
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <HudLabel>CANON · SOURCE</HudLabel>
            <Tag tone="jade">IMPORTED</Tag>
            <span className="font-mono text-[8px] text-bone-500/70">
              {formatDateTime(source.source.importedAt)}
            </span>
          </div>
          <div className="mt-1.5 truncate font-display text-[16px] text-bone-100">
            {source.source.title || project?.title || '未命名原文'}
          </div>
          <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 font-mono text-[8.5px] text-bone-500">
            <span>{source.chapters.length} 章</span>
            <span>{formatNumber(source.charCount)} 字</span>
            <span>{formatNumber(source.source.sizeBytes)} bytes</span>
            <span className="truncate">HASH {source.source.hash.slice(0, 12)}</span>
          </div>
          {firstChapters.length > 0 && (
            <div className="mt-2 flex flex-wrap gap-1.5">
              {firstChapters.map((chapter) => (
                <span
                  key={chapter.id}
                  className="rounded-[4px] border border-bone-100/[0.08] px-1.5 py-0.5 font-mono text-[7.5px] text-bone-500"
                  title={chapter.preview}
                >
                  {chapter.title} · {formatChars(chapter.charCount)}
                </span>
              ))}
              {source.chapters.length > firstChapters.length && (
                <span className="px-1 font-mono text-[7.5px] text-bone-500/60">
                  +{source.chapters.length - firstChapters.length}
                </span>
              )}
            </div>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <span
            className={cx(
              'flex h-8 items-center gap-1.5 rounded-[5px] border px-2.5 font-mono text-[8px] tracking-[0.08em]',
              config?.configured
                ? 'border-jade-400/20 text-jade-300/80'
                : 'border-ember-400/20 text-ember-300/80',
            )}
            title="模型配置统一从顶栏入口进入"
          >
            <Cpu className="h-3 w-3" />
            {config?.model || '未配置模型'}
          </span>
          <button
            type="button"
            onClick={onOpenImport}
            className="wb-focus flex h-8 items-center gap-1.5 rounded-[5px] border border-bone-100/10 px-2.5 font-mono text-[8px] text-bone-500 transition-colors hover:border-bone-100/20 hover:text-bone-300"
          >
            <Upload className="h-3 w-3" /> 替换
          </button>
        </div>
      </div>
    </Panel>
  );
}

function AnalysisLaunch({
  source,
  config,
  online,
  estimatedUnits,
  job,
  busy,
  onStart,
}: {
  source: SourceData;
  config: ModelConfig | null;
  online: boolean | null;
  estimatedUnits: number;
  job: DramaJob | null;
  busy: boolean;
  onStart: () => void;
}) {
  const ready = Boolean(config?.configured);
  const estimatedCalls = estimatedUnits > 0 ? estimatedUnits + Math.ceil(estimatedUnits / 8) + 2 : 0;
  return (
    <div className="grid gap-5 xl:grid-cols-[minmax(0,1.45fr)_minmax(300px,0.8fr)]">
      <Panel active className="p-5">
        <div className="flex items-start justify-between gap-3">
          <div>
            <HudLabel>ANALYSIS PLAN</HudLabel>
            <h2 className="mt-1.5 font-display text-[19px] text-bone-100">分阶段人物分析</h2>
            <p className="mt-1.5 max-w-[560px] text-[10.5px] leading-5 text-bone-500">
              长文不会一次性进入模型。每个分段只携带自己的原文和采证任务；跨段内容由程序归并，
              再由模型分批完成形象定稿。
            </p>
          </div>
          <Sparkles className="h-5 w-5 shrink-0 text-ember-400/50" strokeWidth={1.2} />
        </div>

        <div className="mt-4 divide-y divide-bone-100/[0.06] overflow-hidden rounded-[8px] border border-bone-100/[0.08] bg-white/[0.012]">
          <PlanRow
            icon={<Layers className="h-3 w-3" />}
            label="分段方式"
            value={`${source.chapters.length} 章 → 至少 ${estimatedUnits || '—'} 个分析单元`}
            detail="按章节切分；超长章节在句子边界继续切分。"
          />
          <PlanRow
            icon={<Cpu className="h-3 w-3" />}
            label="上下文上限"
            value={
              config
                ? `${formatNumber(config.contextWindow)} tokens · 单段原文 ≤ ${formatNumber(config.budget.sourceCharsPerCall)} 字`
                : '尚未配置模型'
            }
            detail="每段都按配置预算校验，避免超过本地模型承载能力。"
          />
          <PlanRow
            icon={<ListChecks className="h-3 w-3" />}
            label="调用规模"
            value={estimatedCalls ? `预计 ≥ ${estimatedCalls} 次模型调用` : '配置后计算'}
            detail="逐段调用串行执行；完成后还有分批形象定稿与一次 JSON 修复余量。"
          />
          <PlanRow
            icon={<Clock3 className="h-3 w-3" />}
            label="失败处理"
            value="单段失败不中断全书"
            detail="已完成分段只保留在本次运行内；重新运行会从零开始。"
          />
        </div>

        {!ready && (
          <div className="mt-4 flex flex-wrap items-center gap-3 rounded-[7px] border border-ember-400/20 bg-ember-400/[0.04] px-3.5 py-3">
            <AlertTriangle className="h-4 w-4 shrink-0 text-ember-400/80" />
            <div className="min-w-0 flex-1">
              <div className="text-[10px] text-ember-200">文本模型尚未配置</div>
              <div className="mt-0.5 text-[9px] leading-4 text-bone-500">
                配置服务地址、模型名和上下文窗口后才能开始分析；请使用顶栏的「配置文本模型」入口。
              </div>
            </div>
          </div>
        )}

        <div className="mt-4 flex flex-wrap items-center gap-3 border-t border-bone-100/[0.06] pt-4">
          <ActionButton
            variant="primary"
            icon={<Play className="h-3.5 w-3.5" />}
            onClick={onStart}
            disabled={!ready || online !== true || busy}
          >
            {busy ? '正在启动…' : job ? '重新开始分析' : '开始分析原文'}
          </ActionButton>
          <span className="text-[9px] leading-4 text-bone-500">
            {online === false
              ? '分析服务离线。'
              : !ready
                ? '配置模型后启用。'
                : '启动后会显示真实的模型调用进度。'}
          </span>
        </div>
      </Panel>

      <div className="flex flex-col gap-5">
        <ModelRouteCard config={config} online={online} />
        <ContextCard source={source} config={config} estimatedUnits={estimatedUnits} />
      </div>
    </div>
  );
}

function PlanRow({
  icon,
  label,
  value,
  detail,
}: {
  icon: ReactNode;
  label: string;
  value: string;
  detail: string;
}) {
  return (
    <div className="flex items-start gap-3 px-3.5 py-3">
      <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border border-bone-100/10 text-bone-500">
        {icon}
      </span>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <span className="font-mono text-[8px] tracking-[0.12em] text-bone-500">{label}</span>
          <span className="text-[10px] text-bone-200">{value}</span>
        </div>
        <p className="mt-1 text-[9px] leading-4 text-bone-500/80">{detail}</p>
      </div>
    </div>
  );
}

function JobTerminalBanner({
  job,
  onRetry,
  disabled,
}: {
  job: DramaJob;
  onRetry: () => void;
  disabled: boolean;
}) {
  const tone = job.status === 'failed' ? 'rust' : 'ember';
  return (
    <div
      className={cx(
        'flex flex-wrap items-center gap-3 rounded-[8px] border px-4 py-3',
        tone === 'rust'
          ? 'border-rust-400/25 bg-rust-400/[0.04]'
          : 'border-ember-400/20 bg-ember-400/[0.035]',
      )}
    >
      {tone === 'rust' ? (
        <XCircle className="h-4 w-4 shrink-0 text-rust-300" />
      ) : (
        <CircleDashed className="h-4 w-4 shrink-0 text-ember-300" />
      )}
      <div className="min-w-0 flex-1">
        <div className="font-mono text-[8px] tracking-[0.16em] text-bone-400">
          {job.status === 'failed' ? 'ANALYSIS FAILED' : job.status === 'cancelled' ? 'ANALYSIS CANCELLED' : 'ANALYSIS INTERRUPTED'}
        </div>
        <p className="mt-1 text-[10px] leading-4 text-bone-400">
          {job.error || job.detail}
          {job.status !== 'failed' && ' 重跑分析会从零开始处理全部分段。'}
        </p>
      </div>
      <button
        type="button"
        onClick={onRetry}
        disabled={disabled}
        className="wb-focus flex items-center gap-1.5 rounded-[5px] border border-bone-100/15 px-2.5 py-1.5 font-mono text-[8px] text-bone-300 transition-colors hover:border-ember-400/30 hover:text-ember-200 disabled:opacity-40"
      >
        <RefreshCw className="h-3 w-3" /> 重新分析
      </button>
    </div>
  );
}

/* ───────────────────────── 运行中 ───────────────────────── */

function useTick(active: boolean) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!active) return;
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [active]);
  return now;
}

function AnalysisRunning({ job, onCancel }: { job: DramaJob; onCancel: () => void }) {
  const now = useTick(job.status === 'running');
  const startedAt = job.startedAt ?? job.createdAt;
  const elapsed = (job.finishedAt ?? now) - startedAt;

  return (
    <Panel active className="p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <span className="h-1.5 w-1.5 rounded-full bg-ember-400 wb-pulse-soft" />
            <span className="font-mono text-[8px] tracking-[0.2em] text-ember-400/80">
              {job.status === 'queued' ? 'QUEUED' : 'ANALYSIS RUNNING'}
            </span>
            <Tag tone="ember">{job.stage}</Tag>
          </div>
          <h2 className="mt-2 font-display text-[18px] text-bone-100">
            {job.counts.synthTotal > 0 ? '形象定稿中' : '逐段采证中'}
          </h2>
          <p className="mt-1 truncate text-[10.5px] text-bone-500">{job.detail}</p>
        </div>
        <button
          type="button"
          onClick={onCancel}
          className="wb-focus flex h-8 items-center gap-1.5 rounded-[5px] border border-rust-400/20 px-2.5 font-mono text-[8px] text-rust-300/80 transition-colors hover:bg-rust-400/[0.06]"
        >
          <Square className="h-2.5 w-2.5" /> 取消
        </button>
      </div>

      <div className="mt-4">
        <div className="flex items-end justify-between font-mono text-[8px] text-bone-500">
          <span>
            UNIT {String(job.counts.unitsDone).padStart(3, '0')} / {String(job.counts.unitsTotal).padStart(3, '0')}
            {job.counts.synthTotal > 0 &&
              ` · CAST ${String(job.counts.synthDone).padStart(2, '0')} / ${String(job.counts.synthTotal).padStart(2, '0')}`}
          </span>
          <span className="font-mono text-[13px] text-ember-200">{job.progress}%</span>
        </div>
        <div className="relative mt-1.5 h-1.5 overflow-hidden rounded-full bg-bone-100/[0.08]">
          <div
            className="relative h-full rounded-full bg-gradient-to-r from-ember-500 via-ember-400 to-ember-300 transition-[width] duration-700"
            style={{ width: `${Math.max(1, job.progress)}%` }}
          >
            <span className="absolute inset-0 wb-sweep" />
          </div>
        </div>
      </div>

      <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
        <RunStat label="已分析分段" value={`${job.counts.unitsDone}/${job.counts.unitsTotal}`} />
        <RunStat label="失败分段" value={String(job.counts.unitsFailed)} tone={job.counts.unitsFailed ? 'rust' : undefined} />
        <RunStat label="模型调用" value={String(job.stats.calls)} />
        <RunStat label="输入 Tokens" value={formatChars(job.stats.promptTokens)} />
        <RunStat label="输出 Tokens" value={formatChars(job.stats.completionTokens)} />
        <RunStat label="已用时" value={formatDuration(elapsed)} />
      </div>

      <div className="mt-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <HudLabel>UNIT MAP</HudLabel>
          <div className="flex flex-wrap items-center gap-3 font-mono text-[7px] text-bone-500">
            <LegendDot status="done" label="完成" />
            <LegendDot status="cached" label="本次缓存" />
            <LegendDot status="running" label="进行中" />
            <LegendDot status="pending" label="等待" />
            <LegendDot status="failed" label="失败" />
          </div>
        </div>
        <div className="mt-2 max-h-[118px] overflow-y-auto rounded-[6px] border border-bone-100/[0.06] bg-ink-950/35 p-2">
          <div className="grid grid-cols-[repeat(auto-fill,minmax(9px,1fr))] gap-[3px]">
            {job.plan.units.map((unit) => (
              <span
                key={unit.id}
                title={`${unit.id} · 第 ${unit.chapterIndex} 章《${unit.chapterTitle}》第 ${unit.part} 段 · ${unit.chars} 字 · ${unit.status}${unit.characters.length ? ` · ${unit.characters.join('、')}` : ''}`}
                className={cx(
                  'h-[9px] rounded-[1.5px] transition-colors',
                  unit.status === 'done' && 'bg-jade-400/65',
                  unit.status === 'cached' && 'bg-jade-400/30',
                  unit.status === 'running' && 'bg-ember-400 wb-pulse-soft',
                  unit.status === 'failed' && 'bg-rust-400/80',
                  unit.status === 'pending' && 'bg-bone-100/[0.09]',
                )}
              />
            ))}
          </div>
        </div>
      </div>

      {job.log.length > 0 && (
        <div className="mt-4">
          <HudLabel>LIVE LOG</HudLabel>
          <div className="mt-2 max-h-[148px] overflow-y-auto rounded-[6px] border border-bone-100/[0.06] bg-ink-950/45 px-3 py-2">
            {job.log.slice(-12).map((entry, index) => (
              <div key={`${entry.at}-${index}`} className="flex items-start gap-2 py-0.5">
                <span className="shrink-0 font-mono text-[7px] text-bone-500/60">
                  {new Date(entry.at).toLocaleTimeString('zh-CN', { hour12: false })}
                </span>
                <span
                  className={cx(
                    'min-w-0 flex-1 text-[9px] leading-4',
                    entry.level === 'error'
                      ? 'text-rust-300'
                      : entry.level === 'warn'
                        ? 'text-ember-300/80'
                        : 'text-bone-400',
                  )}
                >
                  {entry.message}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </Panel>
  );
}

function LegendDot({ status, label }: { status: string; label: string }) {
  return (
    <span className="flex items-center gap-1">
      <span
        className={cx(
          'h-1.5 w-1.5 rounded-[1px]',
          status === 'done' && 'bg-jade-400/65',
          status === 'cached' && 'bg-jade-400/30',
          status === 'running' && 'bg-ember-400',
          status === 'failed' && 'bg-rust-400/80',
          status === 'pending' && 'bg-bone-100/[0.12]',
        )}
      />
      {label}
    </span>
  );
}

function RunStat({ label, value, tone }: { label: string; value: string; tone?: 'rust' }) {
  return (
    <div className="rounded-[6px] border border-bone-100/[0.07] bg-white/[0.014] px-2.5 py-2">
      <div className={cx('truncate font-mono text-[12px] leading-none', tone === 'rust' ? 'text-rust-300' : 'text-bone-100')}>
        {value}
      </div>
      <div className="mt-1.5 font-mono text-[7px] tracking-[0.1em] text-bone-500">{label}</div>
    </div>
  );
}
