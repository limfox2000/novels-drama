import type { ReactNode } from 'react';
import { Check, ChevronRight, Image, SlidersHorizontal, Type, Video, X } from 'lucide-react';
import { cx } from '@/components/ui/utils';
import type { CastingReport, DramaJob, ModelConfig, SourceData } from '@/services/dramaApi';
import {
  STEP_CHECKLISTS,
  STEP_STATUS_LABEL,
  type ProjectBrief,
  type StepMeta,
} from './pipeline';
import { Corners, HudLabel, Tag } from './ui';
import { formatChars, formatDateTime, formatDuration, formatNumber } from './characterMeta';

const MODEL_ICON = { text: Type, image: Image, video: Video } as const;

export function Inspector({
  open,
  step,
  project,
  source,
  report,
  job,
  config,
  online,
  onClose,
  onOpenModel,
}: {
  open: boolean;
  step: StepMeta;
  project: ProjectBrief;
  source: SourceData | null;
  report: CastingReport | null;
  job: DramaJob | null;
  config: ModelConfig | null;
  online: boolean | null;
  onClose: () => void;
  onOpenModel: () => void;
}) {
  const Icon = step.icon;
  const checklist = STEP_CHECKLISTS[step.id];
  const running = job ? job.status === 'queued' || job.status === 'running' : false;
  const visualCount = report?.characters.filter((character) => character.visual).length ?? 0;

  const castingRows = [
    { done: Boolean(source), value: source ? `${source.chapters.length} 章` : '未导入' },
    { done: Boolean(report), value: report ? `${report.characters.length} 人` : '—' },
    {
      done: Boolean(report) && report!.characters.length > 0 && visualCount === report!.characters.length,
      value: report ? `${visualCount} / ${report.characters.length}` : '—',
    },
    { done: false, value: '0 张' },
  ];
  const doneCount =
    step.id === 'casting'
      ? castingRows.filter((row) => row.done).length
      : 0;

  const projectStatus = running
    ? 'running'
    : report
      ? 'ready'
      : source
        ? 'source'
        : 'draft';
  const statusTag =
    projectStatus === 'ready'
      ? { tone: 'jade' as const, label: 'ANALYZED' }
      : projectStatus === 'running'
        ? { tone: 'ember' as const, label: 'RUNNING' }
        : projectStatus === 'source'
          ? { tone: 'ember' as const, label: 'SOURCE' }
          : { tone: 'muted' as const, label: 'DRAFT' };

  const channelRows = [
    {
      id: 'text' as const,
      label: config?.model || '文本模型',
      detail: config?.configured
        ? `${config.activeProfile === 'private' ? '私有模型' : '公共大模型'} · ${formatNumber(config.contextWindow)} tokens · ${formatNumber(config.budget.sourceCharsPerCall)} 字/段`
        : '选角 / 场景 / 编剧',
      status: online === false ? '服务离线' : config?.configured ? '已配置' : '未配置',
      ready: Boolean(config?.configured) && online !== false,
    },
    { id: 'image' as const, label: '生图模型', detail: '人物 / 场景参考图', status: '未接入', ready: false },
    { id: 'video' as const, label: '视频模型', detail: '多参考图生成', status: '未接入', ready: false },
  ];

  return (
    <aside
      aria-label="检视器"
      aria-hidden={!open}
      inert={!open}
      className={cx(
        'absolute inset-y-0 right-0 z-40 overflow-hidden border-l border-white/[0.1] bg-zone-inspector shadow-[-24px_0_50px_-46px_rgba(0,0,0,.95)] transition-[transform,width] duration-300 ease-out lg:relative lg:inset-auto lg:z-10',
        open
          ? 'w-[min(356px,100vw)] translate-x-0 lg:w-[356px]'
          : 'w-[min(356px,100vw)] translate-x-full lg:w-0 lg:translate-x-0',
      )}
    >
      <span
        aria-hidden
        className="pointer-events-none absolute inset-y-0 left-0 z-20 w-px bg-gradient-to-b from-ember-400/35 via-bone-100/[0.08] to-bone-100/[0.12]"
      />
      <div className="flex h-full w-[min(356px,100vw)] flex-col">
        <div className="flex h-[52px] shrink-0 items-center justify-between border-b border-white/[0.08] bg-white/[0.02] px-4">
          <div className="flex items-center gap-2.5">
            <span className="h-1 w-1 rounded-full bg-ember-400/80 wb-pulse-soft" />
            <span className="font-mono text-[9px] tracking-[0.24em] text-bone-300">INSPECTOR</span>
            <span className="font-mono text-[8px] tracking-[0.16em] text-bone-500">检视器</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="wb-focus flex h-6 w-6 items-center justify-center rounded-[5px] text-bone-500 transition-colors hover:bg-white/[0.05] hover:text-bone-100"
            aria-label="关闭检视器"
          >
            <X className="h-3.5 w-3.5" strokeWidth={1.5} />
          </button>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto px-4 py-4">
          <section>
            <HudLabel>PROJECT BRIEF</HudLabel>
            <div className="relative mt-2 rounded-[10px] wb-panel p-3.5">
              <Corners tone="muted" />
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="truncate font-display text-[16px] text-bone-100">{project.title}</div>
                  <div className="mt-1 truncate font-mono text-[8.5px] tracking-[0.1em] text-bone-500">
                    {online === false
                      ? '分析服务离线'
                      : source
                        ? `${source.chapters.length} 章 · ${formatChars(source.charCount)} 字 · 修订 ${project.revision}`
                        : '尚未导入原文'}
                  </div>
                </div>
                <Tag tone={statusTag.tone}>{statusTag.label}</Tag>
              </div>

              <div className="mt-3.5 grid grid-cols-2 gap-x-3 gap-y-2.5 border-t border-bone-100/[0.06] pt-3">
                <BriefRow label="格式" value={project.format} />
                <BriefRow label="画幅" value={project.ratio} />
                <BriefRow label="目标时长" value={project.duration} />
                <BriefRow label="原文" value={`${project.chapters} 章`} />
                <BriefRow label="人物" value={report ? `${report.characters.length} 人` : '—'} />
                <BriefRow label="形象定稿" value={report ? `${visualCount} 人` : '—'} />
                <BriefRow label="划幕策略" value={project.actStrategy} />
                <BriefRow label="视频模式" value={project.videoMode} />
              </div>
            </div>
          </section>

          <section className="mt-5">
            <HudLabel>STEP BRIEF</HudLabel>
            <div className="mt-2 rounded-[10px] wb-panel-soft p-3.5">
              <div className="flex items-center gap-3">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-ember-400/25 bg-ember-400/[0.06] text-ember-300">
                  <Icon className="h-4 w-4" strokeWidth={1.4} />
                </span>
                <div className="min-w-0 flex-1">
                  <div className="truncate text-[12.5px] text-bone-100">{step.title}</div>
                  <div className="mt-0.5 font-mono text-[8px] tracking-[0.14em] text-bone-500">
                    {step.index} / {step.agent}
                  </div>
                </div>
                <Tag tone={step.status === 'optional' ? 'rust' : 'muted'}>
                  {STEP_STATUS_LABEL[step.status]}
                </Tag>
              </div>
              <p className="mt-3 text-[10.5px] leading-5 text-bone-500">{step.description}</p>
            </div>
          </section>

          <section className="mt-5">
            <div className="flex items-center justify-between">
              <HudLabel>执行清单</HudLabel>
              <span className="font-mono text-[9px] text-bone-500">
                {doneCount} / {checklist.length}
              </span>
            </div>
            <div className="mt-2 overflow-hidden rounded-[10px] border border-bone-100/[0.07]">
              {checklist.map((item, i) => {
                const row = step.id === 'casting' ? castingRows[i] : null;
                return (
                  <div
                    key={item.label}
                    className={cx(
                      'flex items-start gap-3 bg-white/[0.012] px-3 py-2.5',
                      i > 0 && 'border-t border-bone-100/[0.05]',
                    )}
                  >
                    <span
                      className={cx(
                        'mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full border text-[7.5px] font-mono',
                        row?.done
                          ? 'border-jade-400/35 bg-jade-400/[0.08] text-jade-300'
                          : 'border-bone-100/15 text-bone-500',
                      )}
                    >
                      {row?.done ? <Check className="h-2.5 w-2.5" strokeWidth={2} /> : i + 1}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-[11px] leading-4 text-bone-300">{item.label}</span>
                      <span className="mt-0.5 block font-mono text-[8px] leading-3.5 text-bone-500/80">
                        {item.detail}
                      </span>
                    </span>
                    <span className="mt-0.5 shrink-0 font-mono text-[7.5px] text-bone-500/80">
                      {row?.value ?? '—'}
                    </span>
                  </div>
                );
              })}
            </div>
          </section>

          {(running || report) && (
            <section className="mt-5">
              <HudLabel>ANALYSIS</HudLabel>
              {running && job ? (
                <div className="mt-2 rounded-[10px] border border-ember-400/20 bg-ember-400/[0.03] p-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="truncate text-[10px] text-bone-200">{job.stage}</span>
                    <span className="font-mono text-[10px] text-ember-200">{job.progress}%</span>
                  </div>
                  <div className="mt-2 h-1 overflow-hidden rounded-full bg-bone-100/[0.08]">
                    <div
                      className="h-full rounded-full bg-ember-400 transition-[width] duration-700"
                      style={{ width: `${Math.max(1, job.progress)}%` }}
                    />
                  </div>
                  <p className="mt-2 line-clamp-2 text-[9px] leading-4 text-bone-500">{job.detail}</p>
                  <div className="mt-2 flex items-center justify-between border-t border-bone-100/[0.06] pt-2 font-mono text-[7.5px] text-bone-500">
                    <span>UNIT {job.counts.unitsDone}/{job.counts.unitsTotal}</span>
                    <span>{job.stats.calls} CALLS</span>
                    <span>{formatNumber(job.stats.promptTokens + job.stats.completionTokens)} TOKENS</span>
                  </div>
                </div>
              ) : report ? (
                <div className="mt-2 rounded-[10px] wb-panel-soft p-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="truncate text-[10px] text-bone-200">{report.model.model || '文本模型'}</span>
                    <Tag tone={report.stats.unitsFailed ? 'rust' : 'jade'}>
                      {report.stats.unitsFailed ? `${report.stats.unitsFailed} 段失败` : 'COMPLETE'}
                    </Tag>
                  </div>
                  <div className="mt-2.5 space-y-1.5">
                    <AnalysisRow label="人物 / 分段" value={`${report.characters.length} / ${report.stats.units}`} />
                    <AnalysisRow label="模型调用" value={String(report.stats.calls)} />
                    <AnalysisRow label="Tokens" value={formatChars(report.stats.promptTokens + report.stats.completionTokens)} />
                    <AnalysisRow label="用时" value={formatDuration(report.stats.elapsedMs)} />
                    <AnalysisRow label="断点复用" value={String(report.stats.cachedUnits)} />
                    <AnalysisRow label="完成时间" value={formatDateTime(report.createdAt)} />
                    <AnalysisRow label="警告" value={String(report.warnings.length)} />
                  </div>
                </div>
              ) : null}
            </section>
          )}

          <section className="mt-5">
            <div className="flex items-center justify-between">
              <HudLabel>MODEL CHANNELS</HudLabel>
              <button
                type="button"
                onClick={onOpenModel}
                className="wb-focus flex items-center gap-1 font-mono text-[8.5px] text-bone-500 transition-colors hover:text-ember-300"
              >
                配置 <ChevronRight className="h-2.5 w-2.5" />
              </button>
            </div>
            <div className="mt-2 overflow-hidden rounded-[10px] border border-bone-100/[0.07]">
              {channelRows.map((channel, i) => {
                const ChannelIcon = MODEL_ICON[channel.id];
                return (
                  <button
                    type="button"
                    key={channel.id}
                    onClick={onOpenModel}
                    className={cx(
                      'wb-focus flex w-full items-center gap-3 bg-white/[0.012] px-3 py-2.5 text-left transition-colors hover:bg-white/[0.035]',
                      i > 0 && 'border-t border-bone-100/[0.05]',
                    )}
                  >
                    <ChannelIcon
                      className={cx('h-3.5 w-3.5', channel.ready ? 'text-jade-300/80' : 'text-bone-500')}
                      strokeWidth={1.5}
                    />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[10.5px] leading-4 text-bone-300">{channel.label}</span>
                      <span className="mt-0.5 block truncate font-mono text-[8px] leading-3 text-bone-500/80">
                        {channel.detail}
                      </span>
                    </span>
                    <span
                      className={cx(
                        'flex shrink-0 items-center gap-1.5 font-mono text-[8px] tracking-[0.08em]',
                        channel.ready ? 'text-jade-300/80' : channel.id === 'text' ? 'text-ember-400/80' : 'text-bone-500/70',
                      )}
                    >
                      <span
                        className={cx(
                          'h-1 w-1 rounded-full',
                          channel.ready ? 'bg-jade-400/80' : channel.id === 'text' ? 'bg-ember-400/80' : 'bg-bone-100/20',
                        )}
                      />
                      {channel.status}
                    </span>
                  </button>
                );
              })}
            </div>
          </section>

          <section className="mt-5">
            <HudLabel>DEFAULT STRATEGY</HudLabel>
            <div className="mt-2 space-y-2 rounded-[10px] wb-panel-soft p-3">
              <StrategyRow icon={<SlidersHorizontal className="h-3 w-3" />} label="划幕" value={project.actStrategy} />
              <StrategyRow icon={<Video className="h-3 w-3" />} label="视频" value={project.videoMode} />
              <StrategyRow icon={<Image className="h-3 w-3" />} label="参考图槽位" value="1–9 张" />
            </div>
          </section>

          <div className="mt-5 border-t border-bone-100/[0.06] pt-3">
            <p className="font-mono text-[8px] leading-4 tracking-[0.06em] text-bone-500/70">
              {online === false
                ? '分析服务未连接：不展示伪造的项目、模型或分析状态。'
                : '文本模型与原文分析已接入；生图、视频及后续步骤仍为空态。'}
            </p>
          </div>
        </div>
      </div>
    </aside>
  );
}

function BriefRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="min-w-0">
      <div className="font-mono text-[7.5px] tracking-[0.14em] text-bone-500/80">{label}</div>
      <div className="mt-0.5 truncate text-[10.5px] text-bone-300">{value}</div>
    </div>
  );
}

function StrategyRow({ icon, label, value }: { icon: ReactNode; label: string; value: string }) {
  return (
    <div className="flex items-center gap-2.5">
      <span className="text-bone-500">{icon}</span>
      <span className="font-mono text-[8.5px] tracking-[0.1em] text-bone-500">{label}</span>
      <span className="ml-auto text-[10px] text-bone-300">{value}</span>
    </div>
  );
}

function AnalysisRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-baseline justify-between gap-2">
      <span className="font-mono text-[7.5px] tracking-[0.1em] text-bone-500">{label}</span>
      <span className="truncate font-mono text-[8.5px] text-bone-300">{value}</span>
    </div>
  );
}
