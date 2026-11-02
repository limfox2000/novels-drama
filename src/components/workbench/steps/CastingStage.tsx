import { useEffect, useMemo, useState, type ReactNode } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  CircleDashed,
  Clock3,
  Cpu,
  FileText,
  Fingerprint,
  Layers,
  ListChecks,
  Loader2,
  Play,
  Quote,
  RefreshCw,
  ServerCrash,
  SlidersHorizontal,
  Sparkles,
  Square,
  Upload,
  UserRound,
  Users,
  XCircle,
} from 'lucide-react';
import { cx } from '@/components/ui/utils';
import {
  type CastingCharacter,
  type CastingReport,
  type DramaJob,
  type DramaProject,
  type ModelConfig,
  type SourceData,
} from '@/services/dramaApi';
import { STEP_MAP } from '../pipeline';
import { ActionButton, FrameMarks, HudLabel, Panel, Silhouette, StageHeader, Tag } from '../ui';
import {
  confidenceLabel,
  formatChars,
  formatDateTime,
  formatDuration,
  formatNumber,
  GENDER_LABEL,
  ROLE_META,
} from '../characterMeta';

type RoleFilter = 'all' | 'protagonist' | 'antagonist' | 'supporting' | 'other';

export function CastingStage({
  project,
  source,
  job,
  report,
  config,
  online,
  loading,
  busy,
  onOpenImport,
  onOpenModel,
  onStartAnalysis,
  onCancelAnalysis,
  onOpenCharacter,
  onReconnect,
  onNotify,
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
  onOpenModel: () => void;
  onStartAnalysis: () => Promise<unknown>;
  onCancelAnalysis: () => Promise<unknown>;
  onOpenCharacter: (character: CastingCharacter) => void;
  onReconnect: () => Promise<unknown>;
  onNotify: (message: string) => void;
}) {
  const step = STEP_MAP.casting;
  const [filter, setFilter] = useState<RoleFilter>('all');
  const [showAllWarnings, setShowAllWarnings] = useState(false);

  const chapters = source?.chapters.length ?? project?.source?.chapterCount ?? 0;
  const chars = source?.charCount ?? project?.source?.charCount ?? 0;
  const characters = report?.characters ?? [];
  const visualCount = characters.filter((character) => character.visual).length;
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

  let action: ReactNode;
  if (running) {
    action = (
      <ActionButton variant="ghost" icon={<Square className="h-3.5 w-3.5" />} onClick={() => void cancel()}>
        取消分析
      </ActionButton>
    );
  } else if (!source) {
    action = (
      <ActionButton
        variant="primary"
        icon={<Upload className="h-3.5 w-3.5" />}
        onClick={onOpenImport}
        disabled={online === false}
      >
        导入小说
      </ActionButton>
    );
  } else if (!configured) {
    action = (
      <div className="flex flex-wrap gap-2">
        <ActionButton variant="ghost" onClick={onOpenImport}>
          替换原文
        </ActionButton>
        <ActionButton variant="primary" icon={<SlidersHorizontal className="h-3.5 w-3.5" />} onClick={onOpenModel}>
          配置模型
        </ActionButton>
      </div>
    );
  } else {
    action = (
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
  }

  return (
    <div className="wb-fade-up">
      <StageHeader
        step={step}
        stats={[
          { value: String(chapters), label: '章节' },
          { value: formatChars(chars), label: '字数' },
          { value: String(characters.length), label: '人物' },
          { value: String(visualCount), label: '形象定稿' },
        ]}
        action={action}
      />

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
                <HudLabel>CASTING DIRECTOR</HudLabel>
                <h2 className="mt-2 font-display text-[24px] leading-tight text-bone-50">
                  先把原文交给选角导演
                </h2>
                <p className="mt-2 max-w-[520px] text-[11.5px] leading-6 text-bone-400">
                  导入小说后，分析会按上下文预算切成若干段：逐段采证人物与原文依据，再做跨段别名归并，
                  最后为每个人物写形象描述、生图提示词与一致性锚点。
                </p>
              </div>
              <div className="hidden h-16 w-16 shrink-0 items-center justify-center rounded-full border border-ember-400/20 bg-ember-400/[0.045] text-ember-400/70 sm:flex">
                <UserRound className="h-7 w-7" strokeWidth={1.1} />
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
              <ActionButton
                variant="ghost"
                icon={<SlidersHorizontal className="h-3.5 w-3.5" />}
                onClick={onOpenModel}
              >
                {configured ? '检查模型配置' : '先配置文本模型'}
              </ActionButton>
            </div>

            <div className="mt-6 grid gap-3 sm:grid-cols-3">
              <ProcessStep
                index="01"
                title="分段采证"
                detail="每段独立调用模型，只提取原文中的人物证据与逐字短引。"
              />
              <ProcessStep
                index="02"
                title="别名归并"
                detail="由程序合并同一人物的不同称谓，不依赖模型记忆整本书。"
              />
              <ProcessStep
                index="03"
                title="形象定稿"
                detail="分批完成形象描述、英文生图提示词、负向提示词与锚点。"
              />
            </div>

            <div className="mt-6 flex flex-wrap items-center gap-x-5 gap-y-2 border-t border-bone-100/[0.06] pt-4">
              <span className="flex items-center gap-1.5 text-[9px] text-bone-500">
                <CheckCircle2 className="h-3 w-3 text-jade-400/70" />
                原文只在服务端项目目录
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
            <ModelRouteCard config={config} online={online} onOpenModel={onOpenModel} />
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
            onOpenModel={onOpenModel}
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
            <ReportBoard
              report={report}
              filter={filter}
              onFilter={setFilter}
              showAllWarnings={showAllWarnings}
              onToggleWarnings={() => setShowAllWarnings((value) => !value)}
              onOpenCharacter={onOpenCharacter}
            />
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
              onOpenModel={onOpenModel}
            />
          )}
        </div>
      )}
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
  onOpenModel,
}: {
  config: ModelConfig | null;
  online: boolean | null;
  onOpenModel: () => void;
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
            {online === false ? '分析服务离线' : ready ? `${formatNumber(config?.contextWindow ?? 0)} tokens 上下文` : '配置后才能启动原文分析'}
          </div>
        </div>
      </div>

      <button
        type="button"
        onClick={onOpenModel}
        className="wb-focus mt-4 flex w-full items-center justify-center gap-1.5 rounded-[6px] border border-bone-100/10 py-2 font-mono text-[8.5px] tracking-[0.1em] text-bone-400 transition-colors hover:border-ember-400/30 hover:text-ember-300"
      >
        <SlidersHorizontal className="h-3 w-3" />
        {ready ? '打开模型配置' : '配置文本模型'}
      </button>

      <p className="mt-3 border-t border-bone-100/[0.06] pt-3 text-[9px] leading-4 text-bone-500/80">
        生图与视频通道尚未接入；选角阶段只使用文本模型。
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
  onOpenModel,
}: {
  project: DramaProject | null;
  source: SourceData;
  config: ModelConfig | null;
  onOpenImport: () => void;
  onOpenModel: () => void;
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
          <button
            type="button"
            onClick={onOpenModel}
            className={cx(
              'wb-focus flex h-8 items-center gap-1.5 rounded-[5px] border px-2.5 font-mono text-[8px] tracking-[0.08em] transition-colors',
              config?.configured
                ? 'border-jade-400/20 text-jade-300/80 hover:bg-jade-400/[0.05]'
                : 'border-ember-400/20 text-ember-300/80 hover:bg-ember-400/[0.05]',
            )}
          >
            <Cpu className="h-3 w-3" />
            {config?.model || '未配置模型'}
          </button>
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
  onOpenModel,
}: {
  source: SourceData;
  config: ModelConfig | null;
  online: boolean | null;
  estimatedUnits: number;
  job: DramaJob | null;
  busy: boolean;
  onStart: () => void;
  onOpenModel: () => void;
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
            label="断点与失败"
            value="每段完成即写断点"
            detail="中断后重跑会复用已完成分段；单段失败不会立刻中断整本书。"
          />
        </div>

        {!ready && (
          <div className="mt-4 flex flex-wrap items-center gap-3 rounded-[7px] border border-ember-400/20 bg-ember-400/[0.04] px-3.5 py-3">
            <AlertTriangle className="h-4 w-4 shrink-0 text-ember-400/80" />
            <div className="min-w-0 flex-1">
              <div className="text-[10px] text-ember-200">文本模型尚未配置</div>
              <div className="mt-0.5 text-[9px] leading-4 text-bone-500">
                配置服务地址、模型名和上下文窗口后才能开始分析。
              </div>
            </div>
            <button
              type="button"
              onClick={onOpenModel}
              className="wb-focus rounded-[5px] border border-ember-400/30 px-2.5 py-1.5 font-mono text-[8px] text-ember-300 transition-colors hover:bg-ember-400/[0.08]"
            >
              去配置
            </button>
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
        <ModelRouteCard config={config} online={online} onOpenModel={onOpenModel} />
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
          {job.status !== 'failed' && ' 已完成的分段断点会在重新分析时复用。'}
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
            <LegendDot status="cached" label="断点复用" />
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

/* ───────────────────────── 报告 ───────────────────────── */

function ReportBoard({
  report,
  filter,
  onFilter,
  showAllWarnings,
  onToggleWarnings,
  onOpenCharacter,
}: {
  report: CastingReport;
  filter: RoleFilter;
  onFilter: (filter: RoleFilter) => void;
  showAllWarnings: boolean;
  onToggleWarnings: () => void;
  onOpenCharacter: (character: CastingCharacter) => void;
}) {
  const counts = useMemo(() => {
    const rows = { all: report.characters.length, protagonist: 0, antagonist: 0, supporting: 0, other: 0 };
    for (const character of report.characters) {
      if (character.role === 'protagonist') rows.protagonist += 1;
      else if (character.role === 'antagonist') rows.antagonist += 1;
      else if (character.role === 'supporting') rows.supporting += 1;
      else rows.other += 1;
    }
    return rows;
  }, [report.characters]);

  const visible = useMemo(() => {
    if (filter === 'all') return report.characters;
    if (filter === 'other') {
      return report.characters.filter((character) => character.role === 'cameo' || character.role === 'unknown');
    }
    return report.characters.filter((character) => character.role === filter);
  }, [filter, report.characters]);

  const warnings = report.warnings;
  const shownWarnings = showAllWarnings ? warnings : warnings.slice(0, 4);

  return (
    <div className="space-y-5">
      <Panel className="p-4">
        <div className="flex flex-wrap items-center gap-x-5 gap-y-3">
          <div className="flex items-center gap-2.5">
            <span className="flex h-8 w-8 items-center justify-center rounded-full border border-jade-400/25 bg-jade-400/[0.05] text-jade-300">
              <CheckCircle2 className="h-4 w-4" strokeWidth={1.4} />
            </span>
            <div>
              <div className="font-mono text-[8px] tracking-[0.18em] text-jade-300/80">ANALYSIS COMPLETE</div>
              <div className="mt-0.5 text-[11px] text-bone-200">
                {report.characters.length} 个人物 · {report.stats.units} 个分段
              </div>
            </div>
          </div>

          <div className="hidden h-8 w-px bg-bone-100/10 md:block" />

          <div className="flex flex-wrap items-center gap-x-5 gap-y-2 font-mono text-[8px] text-bone-500">
            <span>模型 <span className="text-bone-300">{report.model.model || '—'}</span></span>
            <span>调用 <span className="text-bone-300">{report.stats.calls}</span></span>
            <span>Tokens <span className="text-bone-300">{formatChars(report.stats.promptTokens + report.stats.completionTokens)}</span></span>
            <span>用时 <span className="text-bone-300">{formatDuration(report.stats.elapsedMs)}</span></span>
            <span>断点复用 <span className="text-bone-300">{report.stats.cachedUnits}</span></span>
            <span>完成 <span className="text-bone-300">{formatDateTime(report.createdAt)}</span></span>
          </div>

          <div className="ml-auto flex items-center gap-2">
            <Tag tone={report.stats.unitsFailed ? 'rust' : 'jade'}>
              {report.stats.unitsFailed ? `${report.stats.unitsFailed} 段失败` : 'ALL UNITS OK'}
            </Tag>
            <Tag>{report.characters.filter((character) => character.visual).length} 形象</Tag>
            <Tag>0 参考图</Tag>
          </div>
        </div>

        {warnings.length > 0 && (
          <div className="mt-3 border-t border-bone-100/[0.06] pt-3">
            <div className="flex flex-wrap items-center gap-2">
              <AlertTriangle className="h-3.5 w-3.5 text-ember-400/70" />
              <span className="font-mono text-[8px] tracking-[0.12em] text-bone-500">
                警告 {warnings.length} 条
              </span>
              {warnings.length > 4 && (
                <button
                  type="button"
                  onClick={onToggleWarnings}
                  className="wb-focus ml-auto flex items-center gap-1 font-mono text-[8px] text-bone-500 transition-colors hover:text-bone-200"
                >
                  {showAllWarnings ? '收起' : '全部展开'}
                  <ChevronDown className={cx('h-2.5 w-2.5 transition-transform', showAllWarnings && 'rotate-180')} />
                </button>
              )}
            </div>
            <ul className="mt-2 grid gap-1 sm:grid-cols-2">
              {shownWarnings.map((warning, index) => (
                <li key={`${warning}-${index}`} className="flex items-start gap-1.5 text-[9px] leading-4 text-bone-500">
                  <span className="mt-[6px] h-1 w-1 shrink-0 rounded-full bg-ember-400/60" />
                  {warning}
                </li>
              ))}
            </ul>
          </div>
        )}
      </Panel>

      <div className="flex flex-wrap items-center gap-2">
        {(
          [
            { id: 'all', label: '全部', count: counts.all },
            { id: 'protagonist', label: '主角', count: counts.protagonist },
            { id: 'antagonist', label: '对手', count: counts.antagonist },
            { id: 'supporting', label: '配角', count: counts.supporting },
            { id: 'other', label: '客串 / 待定', count: counts.other },
          ] as const
        ).map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => onFilter(item.id)}
            className={cx(
              'wb-focus flex items-center gap-1.5 rounded-[5px] border px-2.5 py-1.5 font-mono text-[8.5px] tracking-[0.06em] transition-colors',
              filter === item.id
                ? 'border-ember-400/35 bg-ember-400/[0.07] text-ember-200'
                : 'border-bone-100/[0.08] text-bone-500 hover:border-bone-100/20 hover:text-bone-300',
            )}
          >
            {item.label}
            <span className={cx('text-[7.5px]', filter === item.id ? 'text-ember-300/70' : 'text-bone-500/60')}>
              {item.count}
            </span>
          </button>
        ))}
        <span className="ml-auto font-mono text-[7.5px] text-bone-500/60">
          点击卡片查看形象定稿与生图提示词
        </span>
      </div>

      {visible.length > 0 ? (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
          {visible.map((character) => (
            <CharacterCard
              key={character.id}
              character={character}
              onOpen={() => onOpenCharacter(character)}
            />
          ))}
        </div>
      ) : (
        <Panel className="px-5 py-12 text-center">
          <Users className="mx-auto h-6 w-6 text-bone-500/50" strokeWidth={1.2} />
          <p className="mt-2 text-[11px] text-bone-400">这个筛选下没有人物</p>
          <button
            type="button"
            onClick={() => onFilter('all')}
            className="wb-focus mt-2 font-mono text-[8px] text-ember-300/80 transition-colors hover:text-ember-200"
          >
            查看全部人物
          </button>
        </Panel>
      )}
    </div>
  );
}

function CharacterCard({
  character,
  onOpen,
}: {
  character: CastingCharacter;
  onOpen: () => void;
}) {
  const role = ROLE_META[character.role];
  return (
    <button
      type="button"
      onClick={onOpen}
      className="wb-focus group relative overflow-hidden rounded-[10px] wb-panel text-left transition-all duration-300 hover:-translate-y-0.5 hover:border-ember-400/30 hover:shadow-[0_24px_50px_-34px_rgba(0,0,0,.95),0_0_40px_-24px_rgba(230,179,94,.4)]"
    >
      <div className="relative aspect-[16/8] overflow-hidden border-b border-bone-100/[0.07] bg-gradient-to-br from-white/[0.03] via-transparent to-ember-400/[0.045]">
        <FrameMarks label={`CAST · ${character.id.replace('char-', '')}`} />
        <div className="absolute inset-x-[28%] bottom-0 top-3 text-bone-100/[0.13] transition-colors group-hover:text-bone-100/[0.19]">
          <Silhouette />
        </div>
        <div className="absolute left-2.5 top-2.5 flex items-center gap-1.5">
          <Tag tone={role.tone}>{role.label}</Tag>
          {!character.visual && <Tag tone="rust">形象待补</Tag>}
        </div>
        <div className="absolute bottom-2.5 right-2.5 font-mono text-[7px] tracking-[0.1em] text-bone-400/70">
          {confidenceLabel(character.confidence)} CONF
        </div>
      </div>

      <div className="p-3.5">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <div className="truncate font-display text-[16px] text-bone-50">{character.name}</div>
            <div className="mt-0.5 truncate font-mono text-[7.5px] tracking-[0.06em] text-bone-500">
              {character.aliases.slice(0, 3).join(' · ') || '无别名'}
            </div>
          </div>
          <ArrowGlyph />
        </div>

        <div className="mt-2 line-clamp-1 text-[9.5px] text-bone-400">
          {character.identity || '身份未明确'}
          {character.age ? ` · ${character.age}` : ''}
          {` · ${GENDER_LABEL[character.gender] ?? '未注明'}`}
        </div>

        {character.personality.length > 0 && (
          <div className="mt-2 flex flex-wrap gap-1">
            {character.personality.slice(0, 3).map((trait) => (
              <span
                key={trait}
                className="rounded-[3px] border border-bone-100/[0.08] px-1.5 py-0.5 font-mono text-[7px] text-bone-400"
              >
                {trait}
              </span>
            ))}
          </div>
        )}

        <div className="mt-2.5 flex items-center gap-1.5 border-t border-bone-100/[0.06] pt-2 font-mono text-[7.5px] text-bone-500">
          <Fingerprint className="h-2.5 w-2.5 text-ember-400/60" />
          {character.visual
            ? `${character.visual.dimensionCount ?? 0} 视觉维度 · ${character.visual.anchors.length} 锚点`
            : '未获得形象定稿'}
          <span className="ml-auto">{character.mentions} 段采证</span>
        </div>

        {character.quotes[0] && (
          <div className="mt-2 flex items-start gap-1.5">
            <Quote className="mt-0.5 h-2.5 w-2.5 shrink-0 text-bone-500/50" />
            <p className="line-clamp-1 font-reading text-[9px] leading-4 text-bone-500">{character.quotes[0]}</p>
          </div>
        )}
      </div>
    </button>
  );
}

function ArrowGlyph() {
  return (
    <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full border border-bone-100/10 text-bone-500 transition-all group-hover:border-ember-400/30 group-hover:text-ember-300">
      <svg viewBox="0 0 12 12" className="h-2.5 w-2.5" fill="none" aria-hidden>
        <path d="M3 9 9 3M4 3h5v5" stroke="currentColor" strokeWidth="1.1" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    </span>
  );
}
