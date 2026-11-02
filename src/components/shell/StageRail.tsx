import { Check, ChevronRight, Circle, Lock, Sparkles } from 'lucide-react';
import { ProgressBar } from '@/components/common/bits';
import { cx } from '@/components/ui/utils';
import { useDramaStore } from '@/stores/useDramaStore';
import { STAGES, STAGE_STATUS_LABEL, type DramaProject, type StageId } from '@/types/drama';

export function StageRail({ project }: { project: DramaProject }) {
  const activeStage = useDramaStore((s) => s.activeStage);
  const setStage = useDramaStore((s) => s.setStage);

  const approved = STAGES.filter((s) => project.stages[s.id].status === 'approved').length;
  const total = STAGES.length;

  return (
    <aside
      className="flex flex-shrink-0 flex-col border-r border-slate-200/80 bg-white/70"
      style={{ width: 'var(--rail-w)' }}
    >
      <div className="border-b border-slate-100 px-3 py-3">
        <div className="flex items-center gap-2.5">
          <div
            className="relative h-10 w-10 shrink-0 overflow-hidden rounded-[10px] shadow-sm"
            style={{ background: `linear-gradient(140deg, ${project.cover[0]}, ${project.cover[1]})` }}
          >
            <div
              aria-hidden
              className="absolute inset-0 opacity-30"
              style={{ backgroundImage: 'repeating-linear-gradient(120deg, rgba(255,255,255,.35) 0 1px, transparent 1px 7px)' }}
            />
            <span className="absolute inset-0 flex items-center justify-center text-[13px] font-semibold text-white/90">
              {project.title.slice(0, 1)}
            </span>
          </div>
          <div className="min-w-0">
            <div className="truncate text-[13px] font-semibold text-slate-800">{project.title}</div>
            <div className="mt-0.5 text-[11px] text-slate-400">
              rev.{project.revision} · {project.chapters.length} 章 / {project.scenes.length} 场
            </div>
          </div>
        </div>
      </div>

      <div className="flex items-center justify-between px-4 pb-1.5 pt-4">
        <span className="text-[10.5px] font-semibold uppercase tracking-[0.16em] text-slate-400">制作流程</span>
        <span className="font-mono text-[10.5px] text-slate-400">
          {approved}/{total}
        </span>
      </div>

      <nav className="min-h-0 flex-1 overflow-y-auto px-2 pb-3" aria-label="制作阶段">
        {STAGES.map((stage, i) => {
          const state = project.stages[stage.id];
          const active = stage.id === activeStage;
          const locked = state.status === 'locked';
          const isApproved = state.status === 'approved';
          const isLast = i === STAGES.length - 1;
          return (
            <div key={stage.id} className="relative">
              {!isLast && (
                <span
                  aria-hidden
                  className={cx(
                    'absolute left-[21px] top-[34px] h-[22px] w-px',
                    isApproved ? 'bg-emerald-200' : 'bg-slate-200',
                  )}
                />
              )}
              <button
                type="button"
                onClick={() => setStage(stage.id)}
                aria-current={active ? 'step' : undefined}
                title={stage.description}
                className={cx(
                  'group relative flex w-full items-center gap-2.5 rounded-[10px] px-2 py-[7px] text-left transition-colors',
                  active ? 'bg-brand-50' : 'hover:bg-slate-50',
                  locked && !active && 'opacity-60',
                )}
              >
                <span
                  className={cx(
                    'relative z-[1] flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded-full border text-[10px] font-semibold transition-colors',
                    isApproved && 'border-emerald-200 bg-emerald-50 text-emerald-600',
                    active && !isApproved && 'border-brand-300 bg-white text-brand-600',
                    !active && !isApproved && !locked && 'border-slate-200 bg-white text-slate-400',
                    locked && 'border-slate-200 bg-slate-50 text-slate-300',
                  )}
                >
                  {isApproved ? <Check className="h-3 w-3" /> : locked ? <Lock className="h-2.5 w-2.5" /> : i + 1}
                </span>
                <span className="min-w-0 flex-1">
                  <span
                    className={cx(
                      'block truncate text-[12.5px] leading-5',
                      active ? 'font-semibold text-brand-700' : 'font-medium text-slate-600',
                    )}
                  >
                    {stage.label}
                  </span>
                  <span className="block truncate text-[10.5px] leading-3.5 text-slate-400">
                    {state.status === 'locked' ? '等待上一阶段' : STAGE_STATUS_LABEL[state.status]}
                  </span>
                </span>
                {state.status === 'reviewing' && (
                  <span className="h-1.5 w-1.5 shrink-0 animate-pulse rounded-full bg-amber-500" />
                )}
                {active && <ChevronRight className="h-3.5 w-3.5 shrink-0 text-brand-400" />}
              </button>
            </div>
          );
        })}
      </nav>

      <div className="border-t border-slate-100 px-4 py-3">
        <div className="mb-1.5 flex items-center justify-between text-[11px]">
          <span className="text-slate-400">流程完成度</span>
          <span className="font-medium text-slate-600">{Math.round((approved / total) * 100)}%</span>
        </div>
        <ProgressBar value={(approved / total) * 100} />
        <div className="mt-2.5 flex items-center gap-1.5 text-[10.5px] text-slate-400">
          <Sparkles className="h-3 w-3 text-brand-400" />
          数字 1–8 快速切换阶段
        </div>
      </div>
    </aside>
  );
}
