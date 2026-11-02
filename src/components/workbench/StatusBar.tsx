import { Command, Cpu } from 'lucide-react';
import type { CastingReport, DramaJob, ModelConfig, SourceData } from '@/services/dramaApi';
import type { ProjectBrief, StepMeta } from './pipeline';
import { formatChars, formatNumber } from './characterMeta';

export function StatusBar({
  step,
  project,
  source,
  report,
  job,
  config,
  online,
}: {
  step: StepMeta;
  project: ProjectBrief;
  source: SourceData | null;
  report: CastingReport | null;
  job: DramaJob | null;
  config: ModelConfig | null;
  online: boolean | null;
}) {
  const running = job ? job.status === 'queued' || job.status === 'running' : false;
  const readiness = online === false
    ? 'offline'
    : running
      ? 'running'
      : report
        ? 'ready'
        : source
          ? 'source'
          : 'standby';
  const modelCount = 1 * (config?.configured && online !== false ? 1 : 0);

  return (
    <footer className="relative z-20 flex h-[30px] shrink-0 items-center gap-4 border-t border-white/[0.09] bg-zone-status px-4 font-mono text-[8px] tracking-[0.12em] text-bone-500 shadow-[inset_0_1px_0_rgba(255,255,255,.025)]">
      <span
        aria-hidden
        className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-ember-400/20 to-transparent"
      />
      <span className="flex min-w-0 items-center gap-1.5">
        <span
          className={
            readiness === 'offline'
              ? 'h-1 w-1 rounded-full bg-rust-400'
              : readiness === 'running'
                ? 'h-1 w-1 rounded-full bg-ember-400 wb-pulse-soft'
                : readiness === 'ready'
                  ? 'h-1 w-1 rounded-full bg-jade-400/85'
                  : readiness === 'source'
                    ? 'h-1 w-1 rounded-full bg-ember-400/75'
                    : 'h-1 w-1 rounded-full bg-bone-100/20'
          }
        />
        <span
          className={
            readiness === 'offline'
              ? 'text-rust-300/90'
              : readiness === 'running'
                ? 'text-ember-300/90'
                : readiness === 'ready'
                  ? 'text-jade-300/85'
                  : readiness === 'source'
                    ? 'text-ember-300/80'
                    : 'text-bone-500'
          }
        >
          {readiness === 'offline'
            ? 'OFFLINE'
            : readiness === 'running'
              ? 'ANALYZING'
              : readiness === 'ready'
                ? 'CAST READY'
                : readiness === 'source'
                  ? 'SOURCE READY'
                  : 'STANDBY'}
        </span>
        <span className="hidden min-w-0 truncate text-bone-500/70 sm:inline">
          {readiness === 'offline'
            ? '分析服务未连接 · 不展示模拟状态'
            : readiness === 'running' && job
              ? `${job.stage} · ${job.detail}`
              : readiness === 'ready' && report
                ? `${report.characters.length} 人物 · ${report.stats.units} 分段 · ${report.warnings.length} 警告`
                : readiness === 'source' && source
                  ? `${source.chapters.length} 章 · ${formatChars(source.charCount)} 字 · 等待分析`
                  : '界面已就绪 · 等待导入小说'}
        </span>
      </span>

      <span className="hidden h-3 w-px bg-bone-100/10 md:block" />
      <span className="hidden md:inline">REV {String(project.revision).padStart(3, '0')}</span>
      {running && job && (
        <span className="hidden items-center gap-1 text-ember-300/70 lg:flex">
          {job.progress}% · {formatNumber(job.stats.calls)} CALLS
        </span>
      )}
      {!running && readiness === 'ready' && online !== false && (
        <span className="hidden lg:inline">
          {step.index} · {step.en}
        </span>
      )}

      <span className="ml-auto flex items-center gap-1.5">
        <Cpu className="h-2.5 w-2.5" />
        MODELS
        <span className={modelCount ? 'text-jade-300/80' : 'text-bone-400'}>{modelCount} / 3</span>
        <span
          className={
            online === false
              ? 'h-1 w-1 rounded-full bg-rust-400/80'
              : modelCount
                ? 'h-1 w-1 rounded-full bg-jade-400/80'
                : 'h-1 w-1 rounded-full bg-ember-400/70'
          }
        />
        <span className="hidden text-bone-500/70 xl:inline">
          {online === false ? 'TEXT OFFLINE' : config?.configured ? 'TEXT READY' : 'TEXT MISSING'}
        </span>
      </span>
      <span className="hidden h-3 w-px bg-bone-100/10 sm:block" />
      <span className="hidden items-center gap-1 sm:flex">
        <Command className="h-2.5 w-2.5" />K 命令
      </span>
      <span className="hidden text-bone-500/70 lg:inline">NOVELS DRAMA · V2</span>
    </footer>
  );
}
