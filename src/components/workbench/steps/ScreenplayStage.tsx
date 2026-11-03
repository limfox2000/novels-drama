import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clapperboard,
  Clock3,
  Copy,
  FileText,
  Image as ImageIcon,
  Layers,
  Loader2,
  MessageSquare,
  Play,
  Quote,
  RefreshCw,
  ScrollText,
  Square,
  XCircle,
} from 'lucide-react';
import { cx } from '@/components/ui/utils';
import type {
  CastingReport,
  ModelConfig,
  ScreenplayAct,
  ScreenplayData,
  ScreenplayJob,
  ScreenplayScene,
} from '@/services/dramaApi';
import { STEP_MAP } from '../pipeline';
import { ActionButton, HudLabel, Panel, StageHeader, Tag } from '../ui';
import { formatChars, formatDuration, formatNumber } from '../characterMeta';

export function ScreenplayStage({
  report,
  screenplay,
  screenplayJob,
  config,
  online,
  busy,
  onGoSetup,
  onGoCasting,
  onNotify,
  onStart,
  onCancel,
  onApproveScene,
  onApproveAll,
  onRegenerateScene,
}: {
  report: CastingReport | null;
  screenplay: ScreenplayData | null;
  screenplayJob: ScreenplayJob | null;
  config: ModelConfig | null;
  online: boolean | null;
  busy: string | null;
  onGoSetup: () => void;
  onGoCasting: () => void;
  onNotify: (message: string) => void;
  onStart: () => Promise<unknown>;
  onCancel: () => Promise<unknown>;
  onApproveScene: (sceneId: string, approved: boolean) => Promise<unknown>;
  onApproveAll: (approved: boolean) => Promise<unknown>;
  onRegenerateScene: (sceneId: string) => Promise<unknown>;
}) {
  const step = STEP_MAP.screenplay;
  const [showAllWarnings, setShowAllWarnings] = useState(false);

  const running = screenplayJob
    ? screenplayJob.status === 'queued' || screenplayJob.status === 'running'
    : false;
  const scenes = screenplay?.scenes ?? [];
  const actsTotal = useMemo(
    () => scenes.reduce((total, scene) => total + (scene.acts?.length ?? 0), 0),
    [scenes],
  );
  const approvedTotal = scenes.filter((scene) => scene.status === 'approved').length;

  const start = async () => {
    try {
      await onStart();
      onNotify('改编任务已启动：先规划场表，再逐场生成幕');
    } catch (error) {
      onNotify(error instanceof Error ? error.message : '无法启动改编');
    }
  };

  const cancel = async () => {
    try {
      await onCancel();
      onNotify('已请求取消改编');
    } catch (error) {
      onNotify(error instanceof Error ? error.message : '取消失败');
    }
  };

  const approveAll = async () => {
    if (!screenplay) return;
    try {
      await onApproveAll(approvedTotal < scenes.length);
      onNotify(approvedTotal < scenes.length ? '全部场次已批准，可进入运镜阶段' : '已撤销全部批准');
    } catch (error) {
      onNotify(error instanceof Error ? error.message : '操作失败');
    }
  };

  return (
    <div className="wb-fade-up">
      <StageHeader
        step={step}
        stats={[
          { value: String(scenes.length), label: '场' },
          { value: String(actsTotal), label: '幕' },
          { value: `${approvedTotal}/${scenes.length || 0}`, label: '已批准' },
        ]}
        action={
          running ? (
            <ActionButton variant="ghost" icon={<Square className="h-3.5 w-3.5" />} onClick={() => void cancel()}>
              取消改编
            </ActionButton>
          ) : !report ? (
            <ActionButton variant="ghost" onClick={onGoCasting}>
              去角色页
            </ActionButton>
          ) : (
            <div className="flex flex-wrap gap-2">
              {screenplay && (
                <ActionButton variant="ghost" onClick={() => void start()} disabled={online !== true || busy === 'screenplay'}>
                  <RefreshCw className="h-3.5 w-3.5" /> 重新改编
                </ActionButton>
              )}
              <ActionButton
                variant="primary"
                icon={<Play className="h-3.5 w-3.5" />}
                onClick={() => void start()}
                disabled={online !== true || busy === 'screenplay' || !config?.configured}
              >
                {busy === 'screenplay' ? '启动中…' : screenplay ? '再改一版' : '开始改编'}
              </ActionButton>
            </div>
          )
        }
      />

      {online === false && (
        <div className="mt-5 flex flex-wrap items-center gap-3 rounded-[7px] border border-rust-400/25 bg-rust-400/[0.045] px-4 py-3">
          <AlertTriangle className="h-4 w-4 shrink-0 text-rust-300" />
          <span className="text-[10px] text-bone-400">分析服务未连接，无法改编剧本。</span>
        </div>
      )}

      {!report && (
        <Panel className="mt-6 flex flex-col items-center gap-3 px-6 py-16 text-center">
          <div className="flex h-14 w-14 items-center justify-center rounded-full border border-ember-400/20 bg-ember-400/[0.045] text-ember-400/70">
            <ScrollText className="h-6 w-6" strokeWidth={1.1} />
          </div>
          <div className="font-display text-[18px] text-bone-100">还没有人物档案</div>
          <p className="max-w-[460px] text-[10.5px] leading-5 text-bone-500">
            剧本改编依赖人物分析结果：先在「项目设定」导入原文并分析，
            再在「角色」页确认人物，然后回到这里开始改编。
          </p>
          <div className="mt-1 flex gap-2">
            <ActionButton variant="ghost" onClick={onGoSetup}>
              去项目设定
            </ActionButton>
            <ActionButton variant="primary" onClick={onGoCasting}>
              去角色页
            </ActionButton>
          </div>
        </Panel>
      )}

      {report && running && screenplayJob && (
        <ScreenplayRunning job={screenplayJob} onCancel={() => void cancel()} />
      )}

      {report && !running && screenplayJob && screenplayJob.status !== 'succeeded' && (
        <JobTerminalBanner job={screenplayJob} onRetry={() => void start()} />
      )}

      {report && !screenplay && !running && (
        <LaunchPanel
          report={report}
          config={config}
          online={online}
          busy={busy === 'screenplay'}
          onStart={() => void start()}
        />
      )}

      {screenplay && (
        <ScreenplayBoard
          screenplay={screenplay}
          jobRunning={running}
          activeSceneBusy={(sceneId) =>
            busy === `scene:${sceneId}` ||
            Boolean(running && screenplayJob?.plan.onlyScene === sceneId)
          }
          showAllWarnings={showAllWarnings}
          onToggleWarnings={() => setShowAllWarnings((value) => !value)}
          onApproveAll={() => void approveAll()}
          onApproveScene={(sceneId, approved) =>
            onApproveScene(sceneId, approved)
              .then(() => onNotify(approved ? '本场已批准' : '已撤销本场批准'))
              .catch((error) => onNotify(error instanceof Error ? error.message : '操作失败'))
          }
          onRegenerateScene={(sceneId) =>
            onRegenerateScene(sceneId)
              .then(() => onNotify('已开始重写本场，进度实时回传'))
              .catch((error) => onNotify(error instanceof Error ? error.message : '重写失败'))
          }
        />
      )}
    </div>
  );
}

/* ───────────────────────── 启动面板 ───────────────────────── */

function LaunchPanel({
  report,
  config,
  online,
  busy,
  onStart,
}: {
  report: CastingReport;
  config: ModelConfig | null;
  online: boolean | null;
  busy: boolean;
  onStart: () => void;
}) {
  const ready = Boolean(config?.configured);
  return (
    <div className="mt-6 grid gap-5 xl:grid-cols-[minmax(0,1.5fr)_minmax(300px,0.82fr)]">
      <Panel active className="p-6">
        <div className="flex items-start justify-between gap-4">
          <div>
            <HudLabel>SCREENPLAY PLAN</HudLabel>
            <h2 className="mt-2 font-display text-[24px] leading-tight text-bone-50">把原文改编成场与幕</h2>
            <p className="mt-2 max-w-[560px] text-[11.5px] leading-6 text-bone-400">
              剧本以「场」为大划分：一场 = 同一地点、连续时间的剧情；
              一场之内分为多「幕」，每幕是一个可拍摄的单元（约 5–20 秒），
              后续运镜与视频生成都会以幕为单位拆解。
            </p>
          </div>
          <div className="hidden h-16 w-16 shrink-0 items-center justify-center rounded-full border border-ember-400/20 bg-ember-400/[0.045] text-ember-400/70 sm:flex">
            <Clapperboard className="h-7 w-7" strokeWidth={1.1} />
          </div>
        </div>

        <div className="mt-5 divide-y divide-bone-100/[0.06] overflow-hidden rounded-[8px] border border-bone-100/[0.08] bg-white/[0.012]">
          <PlanRow
            icon={<Layers className="h-3 w-3" />}
            label="第一步 · 规划场表"
            value="逐段识别 场（地点 · 时间）边界"
            detail="模型按影视剧方法切场，跨章的连续剧情自动合并为一场。"
          />
          <PlanRow
            icon={<ScrollText className="h-3 w-3" />}
            label="第二步 · 逐场编剧"
            value="每场一次调用 · 生成多幕"
            detail="注入人物档案与项目整体设定；动作 / 对白 / 旁白按幕组织。"
          />
          <PlanRow
            icon={<CheckCircle2 className="h-3 w-3" />}
            label="第三步 · 逐场批准"
            value="批准后运镜阶段解锁"
            detail="不满意的单场可单独重写；全剧批准后才进入运镜。"
          />
        </div>

        <div className="mt-4 flex flex-wrap items-center gap-3 border-t border-bone-100/[0.06] pt-4">
          <ActionButton
            variant="primary"
            icon={<Play className="h-3.5 w-3.5" />}
            onClick={onStart}
            disabled={!ready || online !== true || busy}
          >
            {busy ? '正在启动…' : '开始改编'}
          </ActionButton>
          <span className="text-[9px] leading-4 text-bone-500">
            {online === false ? '分析服务离线。' : !ready ? '配置模型后启用。' : `${report.characters.length} 个人物档案将注入编剧提示词。`}
          </span>
        </div>
      </Panel>

      <div className="flex flex-col gap-5">
        <Panel className="p-5">
          <div className="flex items-center justify-between">
            <div>
              <HudLabel>FIDELITY</HudLabel>
              <h2 className="mt-1.5 font-display text-[16px] text-bone-100">改编保真</h2>
            </div>
            <FileText className="h-4 w-4 text-bone-500" strokeWidth={1.2} />
          </div>
          <ul className="mt-4 space-y-3">
            {[
              '每一场都回链原文区间，可溯源',
              '不新增未登记的有名人物',
              '对白保留原文语言风格与关键台词',
              '项目整体设定注入每场改编',
            ].map((item, i) => (
              <li key={item} className="flex items-start gap-2.5">
                <span className="mt-0.5 font-mono text-[7.5px] text-ember-400/60">0{i + 1}</span>
                <span className="text-[10px] leading-4 text-bone-400">{item}</span>
              </li>
            ))}
          </ul>
        </Panel>

        <Panel className="p-5">
          <div className="flex items-center justify-between">
            <div>
              <HudLabel>CONTEXT</HudLabel>
              <h2 className="mt-1.5 font-display text-[16px] text-bone-100">改编预算</h2>
            </div>
            <Clock3 className="h-4 w-4 text-bone-500" strokeWidth={1.2} />
          </div>
          <div className="mt-4 space-y-2 font-mono text-[10px] text-bone-400">
            <div className="flex justify-between">
              <span className="text-bone-500">模型</span>
              <span>{config?.model || '未配置'}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-bone-500">单段规划上限</span>
              <span>{config ? `${formatNumber(config.budget.sourceCharsPerCall)} 字` : '—'}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-bone-500">人物档案</span>
              <span>{report.characters.length} 人</span>
            </div>
          </div>
        </Panel>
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
  icon: React.ReactNode;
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

function ScreenplayRunning({ job, onCancel }: { job: ScreenplayJob; onCancel: () => void }) {
  const now = useTick(job.status === 'running');
  const startedAt = job.startedAt ?? job.createdAt;
  const elapsed = (job.finishedAt ?? now) - startedAt;
  const planning = job.plan.planning ?? [];
  const scenes = job.plan.scenes ?? [];
  const onlyScene = job.plan.onlyScene;

  return (
    <Panel active className="p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <span className="h-1.5 w-1.5 rounded-full bg-ember-400 wb-pulse-soft" />
            <span className="font-mono text-[8px] tracking-[0.2em] text-ember-400/80">
              {job.status === 'queued' ? 'QUEUED' : 'SCREENPLAY RUNNING'}
            </span>
            <Tag tone="ember">{job.stage}</Tag>
            {onlyScene && <Tag tone="muted">单场重写</Tag>}
          </div>
          <h2 className="mt-2 font-display text-[18px] text-bone-100">
            {job.counts.sceneTotal > 0 ? '逐场编剧中' : '规划场表中'}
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
            {job.counts.sceneTotal > 0
              ? `SCENE ${String(job.counts.sceneDone).padStart(3, '0')} / ${String(job.counts.sceneTotal).padStart(3, '0')}`
              : `PLAN ${String(job.counts.planDone).padStart(3, '0')} / ${String(job.counts.planTotal).padStart(3, '0')}`}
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
        <RunStat label="规划段" value={`${job.counts.planDone}/${job.counts.planTotal}`} />
        <RunStat label="已完成场" value={`${job.counts.sceneDone}/${job.counts.sceneTotal || '—'}`} />
        <RunStat label="失败" value={String(job.counts.scenesFailed)} tone={job.counts.scenesFailed ? 'rust' : undefined} />
        <RunStat label="模型调用" value={String(job.stats.calls)} />
        <RunStat label="输出 Tokens" value={formatChars(job.stats.completionTokens)} />
        <RunStat label="已用时" value={formatDuration(elapsed)} />
      </div>

      {!onlyScene && planning.length > 0 && (
        <div className="mt-4">
          <HudLabel>PLANNING UNITS</HudLabel>
          <div className="mt-2 max-h-[86px] overflow-y-auto rounded-[6px] border border-bone-100/[0.06] bg-ink-950/35 p-2">
            <div className="grid grid-cols-[repeat(auto-fill,minmax(9px,1fr))] gap-[3px]">
              {planning.map((unit) => (
                <span
                  key={unit.id}
                  title={`${unit.id} · 第 ${unit.chapterIndex} 章《${unit.chapterTitle}》· ${unit.chars} 字 · ${unit.status}`}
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
      )}

      {scenes.length > 0 && (
        <div className="mt-4">
          <HudLabel>SCENE QUEUE</HudLabel>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {scenes.map((scene) => (
              <span
                key={scene.id}
                title={`第 ${scene.index} 场《${scene.title}》· ${scene.slug} · ${scene.status}`}
                className={cx(
                  'rounded-[4px] border px-1.5 py-0.5 font-mono text-[7.5px] transition-colors',
                  scene.status === 'done' && 'border-jade-400/25 bg-jade-400/[0.05] text-jade-300',
                  scene.status === 'running' && 'border-ember-400/40 bg-ember-400/[0.08] text-ember-200',
                  scene.status === 'failed' && 'border-rust-400/30 bg-rust-400/[0.06] text-rust-300',
                  (scene.status === 'pending' || scene.status === 'cached') && 'border-bone-100/[0.08] text-bone-500',
                )}
              >
                {String(scene.index).padStart(2, '0')} {scene.title}
              </span>
            ))}
          </div>
        </div>
      )}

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

function JobTerminalBanner({ job, onRetry }: { job: ScreenplayJob; onRetry: () => void }) {
  const failed = job.status === 'failed';
  return (
    <div
      className={cx(
        'flex flex-wrap items-center gap-3 rounded-[8px] border px-4 py-3',
        failed ? 'border-rust-400/25 bg-rust-400/[0.04]' : 'border-ember-400/20 bg-ember-400/[0.035]',
      )}
    >
      {failed ? <XCircle className="h-4 w-4 shrink-0 text-rust-300" /> : <Clock3 className="h-4 w-4 shrink-0 text-ember-300" />}
      <div className="min-w-0 flex-1">
        <div className="font-mono text-[8px] tracking-[0.16em] text-bone-400">
          {failed ? 'SCREENPLAY FAILED' : job.status === 'cancelled' ? 'SCREENPLAY CANCELLED' : 'SCREENPLAY INTERRUPTED'}
        </div>
        <p className="mt-1 text-[10px] leading-4 text-bone-400">
          {job.error || job.detail}
          {job.status !== 'failed' && ' 重跑改编会从零开始生成规划段与场次。'}
        </p>
      </div>
      <button
        type="button"
        onClick={onRetry}
        className="wb-focus flex items-center gap-1.5 rounded-[5px] border border-bone-100/15 px-2.5 py-1.5 font-mono text-[8px] text-bone-300 transition-colors hover:border-ember-400/30 hover:text-ember-200"
      >
        <RefreshCw className="h-3 w-3" /> 重新改编
      </button>
    </div>
  );
}

/* ───────────────────────── 剧本纸 ───────────────────────── */

function ScreenplayBoard({
  screenplay,
  jobRunning,
  activeSceneBusy,
  showAllWarnings,
  onToggleWarnings,
  onApproveAll,
  onApproveScene,
  onRegenerateScene,
}: {
  screenplay: ScreenplayData;
  jobRunning: boolean;
  activeSceneBusy: (sceneId: string) => boolean;
  showAllWarnings: boolean;
  onToggleWarnings: () => void;
  onApproveAll: () => void;
  onApproveScene: (sceneId: string, approved: boolean) => void;
  onRegenerateScene: (sceneId: string) => void;
}) {
  const scenes = screenplay.scenes;
  const approvedTotal = scenes.filter((scene) => scene.status === 'approved').length;
  const allApproved = scenes.length > 0 && approvedTotal === scenes.length;
  const warnings = screenplay.warnings ?? [];
  const shownWarnings = showAllWarnings ? warnings : warnings.slice(0, 4);
  const stats = screenplay.stats;

  // 每场一个标签页：只渲染当前场，避免整本剧本堆成一页。
  const [activeSceneId, setActiveSceneId] = useState<string | null>(scenes[0]?.id ?? null);
  const activeIndex = Math.max(0, scenes.findIndex((scene) => scene.id === activeSceneId));
  const activeScene = scenes[activeIndex] ?? scenes[0];
  const tabRefs = useRef<Record<string, HTMLButtonElement | null>>({});

  useEffect(() => {
    if (scenes.length === 0) {
      if (activeSceneId !== null) setActiveSceneId(null);
      return;
    }
    if (!scenes.some((scene) => scene.id === activeSceneId)) {
      setActiveSceneId(scenes[0].id);
    }
  }, [scenes, activeSceneId]);

  useEffect(() => {
    if (activeSceneId) {
      tabRefs.current[activeSceneId]?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    }
  }, [activeSceneId]);

  const moveScene = (delta: number) => {
    const next = Math.min(scenes.length - 1, Math.max(0, activeIndex + delta));
    if (next !== activeIndex) setActiveSceneId(scenes[next].id);
  };

  return (
    <div className="mt-6 space-y-5">
      <Panel className="p-4">
        <div className="flex flex-wrap items-center gap-x-5 gap-y-3">
          <div className="flex items-center gap-2.5">
            <span className="flex h-8 w-8 items-center justify-center rounded-full border border-jade-400/25 bg-jade-400/[0.05] text-jade-300">
              <ScrollText className="h-4 w-4" strokeWidth={1.4} />
            </span>
            <div>
              <div className="font-mono text-[9px] tracking-[0.18em] text-jade-300/80">SCREENPLAY READY</div>
              <div className="mt-0.5 text-[13px] text-bone-200">
                {stats.scenes} 场 · {stats.acts} 幕
                {stats.scenesFailed > 0 && <span className="text-rust-300"> · {stats.scenesFailed} 场失败</span>}
                {stats.overallSetting && <span className="text-bone-500"> · 已注入项目设定</span>}
              </div>
            </div>
          </div>

          <div className="hidden h-8 w-px bg-bone-100/10 md:block" />

          <div className="flex flex-wrap items-center gap-x-5 gap-y-2 font-mono text-[10.5px] text-bone-500">
            <span>模型 <span className="text-bone-300">{screenplay.model.model || '—'}</span></span>
            <span>调用 <span className="text-bone-300">{stats.calls}</span></span>
            <span>Tokens <span className="text-bone-300">{formatChars(stats.promptTokens + stats.completionTokens)}</span></span>
            <span>用时 <span className="text-bone-300">{formatDuration(stats.elapsedMs)}</span></span>
          </div>

          <div className="ml-auto flex items-center gap-2">
            <Tag tone={approvedTotal === scenes.length ? 'jade' : 'muted'}>
              {approvedTotal}/{scenes.length} 批准
            </Tag>
            <ActionButton variant={allApproved ? 'ghost' : 'primary'} onClick={onApproveAll} disabled={jobRunning}>
              {allApproved ? '撤销全部批准' : '全剧批准'}
            </ActionButton>
          </div>
        </div>

        {warnings.length > 0 && (
          <div className="mt-3 border-t border-bone-100/[0.06] pt-3">
            <div className="flex flex-wrap items-center gap-2">
              <AlertTriangle className="h-3.5 w-3.5 text-ember-400/70" />
              <span className="font-mono text-[9.5px] tracking-[0.12em] text-bone-500">警告 {warnings.length} 条</span>
              {warnings.length > 4 && (
                <button
                  type="button"
                  onClick={onToggleWarnings}
                  className="wb-focus ml-auto flex items-center gap-1 font-mono text-[9.5px] text-bone-500 transition-colors hover:text-bone-200"
                >
                  {showAllWarnings ? '收起' : '全部展开'}
                  <ChevronDown className={cx('h-2.5 w-2.5 transition-transform', showAllWarnings && 'rotate-180')} />
                </button>
              )}
            </div>
            <ul className="mt-2 grid gap-1 sm:grid-cols-2">
              {shownWarnings.map((warning, index) => (
                <li key={`${warning}-${index}`} className="flex items-start gap-1.5 text-[11.5px] leading-5 text-bone-400">
                  <span className="mt-[6px] h-1 w-1 shrink-0 rounded-full bg-ember-400/60" />
                  {warning}
                </li>
              ))}
            </ul>
          </div>
        )}
      </Panel>

      <div>
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <HudLabel>SCENE TABS</HudLabel>
            <p className="mt-1 text-[10px] leading-4 text-bone-500">
              每场一个标签页；批准与重写只作用于当前场。
            </p>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => moveScene(-1)}
              disabled={activeIndex <= 0}
              aria-label="上一场"
              className="wb-focus flex h-7 w-7 items-center justify-center rounded-[5px] border border-bone-100/10 text-bone-400 transition-colors hover:border-ember-400/30 hover:text-ember-200 disabled:cursor-not-allowed disabled:opacity-30"
            >
              <ChevronLeft className="h-3.5 w-3.5" />
            </button>
            <span className="min-w-[52px] text-center font-mono text-[10px] text-bone-400">
              {activeScene ? activeIndex + 1 : 0} / {scenes.length}
            </span>
            <button
              type="button"
              onClick={() => moveScene(1)}
              disabled={activeIndex >= scenes.length - 1}
              aria-label="下一场"
              className="wb-focus flex h-7 w-7 items-center justify-center rounded-[5px] border border-bone-100/10 text-bone-400 transition-colors hover:border-ember-400/30 hover:text-ember-200 disabled:cursor-not-allowed disabled:opacity-30"
            >
              <ChevronRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        <div
          role="tablist"
          aria-label="剧本场次"
          className="mt-2.5 flex gap-1.5 overflow-x-auto rounded-[8px] border border-bone-100/[0.07] bg-ink-950/30 p-1.5"
        >
          {scenes.map((scene) => {
            const selected = scene.id === activeScene?.id;
            const busy = activeSceneBusy(scene.id);
            return (
              <button
                key={scene.id}
                ref={(element) => {
                  tabRefs.current[scene.id] = element;
                }}
                type="button"
                role="tab"
                aria-selected={selected}
                onClick={() => setActiveSceneId(scene.id)}
                className={cx(
                  'wb-focus flex shrink-0 items-center gap-2 rounded-[6px] border px-2.5 py-1.5 text-left transition-colors',
                  selected
                    ? 'border-ember-400/35 bg-ember-400/[0.09]'
                    : 'border-transparent hover:border-bone-100/10 hover:bg-white/[0.02]',
                )}
              >
                <span
                  className={cx(
                    'font-mono text-[8px] tracking-[0.12em]',
                    selected ? 'text-ember-300' : 'text-bone-500',
                  )}
                >
                  {String(scene.index).padStart(2, '0')}
                </span>
                <span
                  className={cx(
                    'max-w-[140px] truncate text-[11px]',
                    selected ? 'text-bone-100' : 'text-bone-400',
                  )}
                >
                  {scene.title}
                </span>
                {busy ? (
                  <Loader2 className="h-2.5 w-2.5 shrink-0 animate-spin text-ember-300" />
                ) : scene.status === 'approved' ? (
                  <Check className="h-2.5 w-2.5 shrink-0 text-jade-300" />
                ) : scene.error ? (
                  <AlertTriangle className="h-2.5 w-2.5 shrink-0 text-rust-300" />
                ) : (
                  <span className="h-1 w-1 shrink-0 rounded-full bg-bone-500/40" />
                )}
              </button>
            );
          })}
        </div>

        <div className="mt-3" role="tabpanel">
          {activeScene ? (
            <SceneCard
              scene={activeScene}
              busy={activeSceneBusy(activeScene.id)}
              jobRunning={jobRunning}
              onApprove={(approved) => onApproveScene(activeScene.id, approved)}
              onRegenerate={() => onRegenerateScene(activeScene.id)}
            />
          ) : (
            <Panel className="px-6 py-16 text-center text-[11px] text-bone-500">
              还没有场次；重新改编后会按场生成标签页。
            </Panel>
          )}
        </div>
      </div>
    </div>
  );
}

function SceneCard({
  scene,
  busy,
  jobRunning,
  onApprove,
  onRegenerate,
}: {
  scene: ScreenplayScene;
  busy: boolean;
  jobRunning: boolean;
  onApprove: (approved: boolean) => void;
  onRegenerate: () => void;
}) {
  const approved = scene.status === 'approved';
  return (
    <Panel className={cx('overflow-hidden', approved && 'border-jade-400/20')}>
      <div className="flex flex-wrap items-start gap-x-4 gap-y-2 border-b border-bone-100/[0.06] px-4 py-3">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-mono text-[9px] tracking-[0.16em] text-ember-400/70">
              SCENE {String(scene.index).padStart(3, '0')}
            </span>
            <span className="font-display text-[16px] text-bone-100">{scene.title}</span>
            <Tag tone="muted">{scene.slug}</Tag>
            {approved && <Tag tone="jade">已批准</Tag>}
            {scene.error && <Tag tone="rust">失败</Tag>}
          </div>
          {scene.synopsis && (
            <p className="mt-1.5 max-w-[640px] text-[10.5px] leading-5 text-bone-500">{scene.synopsis}</p>
          )}
          {scene.characters.length > 0 && (
            <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
              <UserGlyph />
              {scene.characters.map((name) => (
                <span
                  key={name}
                  className="rounded-[4px] border border-bone-100/[0.08] px-1.5 py-0.5 text-[10px] text-bone-300"
                >
                  {name}
                </span>
              ))}
            </div>
          )}
          <SceneSetting scene={scene} />
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <span className="hidden font-mono text-[8px] text-bone-500/70 sm:inline">
            {scene.acts.length} 幕 · {formatChars(scene.charCount)} 字
            {scene.sourceChapters.length > 0 && ` · 第 ${scene.sourceChapters[0]}-${scene.sourceChapters[scene.sourceChapters.length - 1]} 章`}
          </span>
          <ActionButton variant="ghost" onClick={onRegenerate} disabled={jobRunning || busy}>
            {busy ? <Loader2 className="h-3 w-3 animate-spin" /> : <RefreshCw className="h-3 w-3" />}
            重写本场
          </ActionButton>
          <ActionButton
            variant={approved ? 'ghost' : 'primary'}
            onClick={() => onApprove(!approved)}
            disabled={jobRunning || busy || (!approved && scene.acts.length === 0)}
          >
            {approved ? '撤销批准' : '批准本场'}
          </ActionButton>
        </div>
      </div>

      {scene.error && (
        <div className="flex items-start gap-2 border-b border-bone-100/[0.06] bg-rust-400/[0.04] px-4 py-2.5">
          <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-rust-300" />
          <span className="text-[10px] leading-4 text-rust-300/90">{scene.error}</span>
        </div>
      )}

      {scene.acts.length === 0 && !scene.error && (
        <div className="px-4 py-6 text-center text-[10.5px] text-bone-500">
          本场还没有剧本内容；点击「重写本场」重新生成。
        </div>
      )}

      {scene.acts.length > 0 && (
        <div className="space-y-0 divide-y divide-bone-100/[0.04]">
          {scene.acts.map((act) => (
            <ActBlock key={act.id} act={act} />
          ))}
        </div>
      )}
    </Panel>
  );
}

function SceneSetting({ scene }: { scene: ScreenplayScene }) {
  const [open, setOpen] = useState(false);
  const [copyState, setCopyState] = useState<'idle' | 'done' | 'error'>('idle');
  const description = scene.description ?? '';
  const prompt = scene.imagePrompt ?? '';

  if (!description && !prompt) {
    return (
      <p className="mt-2 font-mono text-[9px] text-bone-500/70">
        旧版场次：重新改编后生成场景描述与空镜提示词。
      </p>
    );
  }

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(prompt);
      setCopyState('done');
    } catch {
      setCopyState('error');
    }
    window.setTimeout(() => setCopyState('idle'), 1600);
  };

  return (
    <div className="mt-2.5 max-w-[720px]">
      {description && (
        <div className="border-l-2 border-ember-400/25 pl-3">
          <div className="font-mono text-[8px] tracking-[0.16em] text-bone-500">SCENE DESCRIPTION · 场景描述</div>
          <p className="mt-1 font-reading text-[11.5px] leading-5 text-bone-300">{description}</p>
        </div>
      )}

      {prompt && (
        <div className="mt-2 overflow-hidden rounded-[7px] border border-ember-400/15 bg-ember-400/[0.025]">
          <div className="flex items-center gap-2 px-3 py-2">
            <ImageIcon className="h-3 w-3 shrink-0 text-ember-400/70" strokeWidth={1.5} />
            <button
              type="button"
              onClick={() => setOpen((value) => !value)}
              className="wb-focus flex min-w-0 flex-1 items-center gap-1.5 text-left font-mono text-[8.5px] tracking-[0.14em] text-bone-500 transition-colors hover:text-bone-200"
            >
              EMPTY PLATE PROMPT · 空镜提示词
              <ChevronDown className={cx('h-2.5 w-2.5 transition-transform', open && 'rotate-180')} />
            </button>
            <span className="hidden font-mono text-[8px] text-bone-500/60 sm:inline">不含人物 · 可直接生图</span>
            <button
              type="button"
              onClick={() => void copy()}
              className="wb-focus flex shrink-0 items-center gap-1 font-mono text-[9px] text-bone-500 transition-colors hover:text-ember-300"
            >
              {copyState === 'done' ? <Check className="h-3 w-3 text-jade-300" /> : <Copy className="h-3 w-3" />}
              {copyState === 'done' ? '已复制' : copyState === 'error' ? '复制失败' : '复制'}
            </button>
          </div>
          {open && (
            <div className="border-t border-bone-100/[0.06] px-3 py-2.5">
              <p className="font-mono text-[10.5px] leading-5 text-bone-200">{prompt}</p>
              {scene.negativePrompt && (
                <div className="mt-2 border-t border-bone-100/[0.05] pt-2">
                  <div className="font-mono text-[8px] tracking-[0.14em] text-bone-500">NEGATIVE</div>
                  <p className="mt-1 font-mono text-[10px] leading-5 text-bone-500">{scene.negativePrompt}</p>
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function ActBlock({ act }: { act: ScreenplayAct }) {
  return (
    <div className="px-4 py-3.5 sm:px-5">
      <div className="flex flex-wrap items-baseline gap-2">
        <span className="font-mono text-[8.5px] tracking-[0.16em] text-ember-400/60">
          ACT {String(act.index).padStart(2, '0')}
        </span>
        <span className="font-display text-[13px] text-bone-200">{act.heading}</span>
        {act.beat && <span className="text-[9.5px] text-bone-500">· {act.beat}</span>}
        {act.characters.length > 0 && (
          <span className="ml-auto font-mono text-[8px] text-bone-500/70">{act.characters.join(' / ')}</span>
        )}
      </div>

      {act.action.length > 0 && (
        <div className="mt-2.5 space-y-1.5">
          {act.action.map((line, i) => (
            <p key={i} className="max-w-[720px] font-reading text-[12px] leading-6 text-bone-200">
              {line}
            </p>
          ))}
        </div>
      )}

      {act.dialogue.length > 0 && (
        <div className="mt-3 space-y-2.5">
          {act.dialogue.map((row, i) => (
            <div key={i} className="max-w-[720px]">
              <div className="flex items-center gap-2">
                <span className="font-mono text-[10px] tracking-[0.1em] text-ember-200/90">{row.character}</span>
                {row.parenthetical && (
                  <span className="font-reading text-[10px] italic text-bone-500">（{row.parenthetical}）</span>
                )}
              </div>
              <p className="mt-0.5 pl-3 font-reading text-[12.5px] leading-6 text-bone-100">{row.line}</p>
            </div>
          ))}
        </div>
      )}

      {act.narration.length > 0 && (
        <div className="mt-3 space-y-1">
          {act.narration.map((line, i) => (
            <p key={i} className="max-w-[720px] font-reading text-[11.5px] italic leading-5 text-bone-400/90">
              旁白：{line}
            </p>
          ))}
        </div>
      )}

      {act.sourceQuote && (
        <div className="mt-2.5 flex items-start gap-1.5 border-t border-bone-100/[0.05] pt-2">
          <Quote className="mt-0.5 h-2.5 w-2.5 shrink-0 text-bone-500/60" />
          <span className="text-[9.5px] leading-4 text-bone-500/80">原文锚点：{act.sourceQuote}</span>
        </div>
      )}
    </div>
  );
}

function UserGlyph() {
  return <MessageSquare className="h-3 w-3 shrink-0 text-bone-500" />;
}
