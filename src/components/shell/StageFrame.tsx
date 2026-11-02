import type { ReactNode } from 'react';
import { CheckCheck, Lock } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { StageStatusBadge } from '@/components/common/bits';
import { useDramaStore } from '@/stores/useDramaStore';
import { STAGES, STAGE_META, type DramaProject, type StageId } from '@/types/drama';
import { cx } from '@/components/ui/utils';

export function StageFrame({
  stage,
  project,
  actions,
  children,
  fullWidth,
  bodyClassName,
}: {
  stage: StageId;
  project: DramaProject;
  actions?: ReactNode;
  children: ReactNode;
  fullWidth?: boolean;
  bodyClassName?: string;
}) {
  const meta = STAGE_META[stage];
  const state = project.stages[stage];
  const approveStage = useDramaStore((s) => s.approveStage);
  const isApproved = state.status === 'approved';
  const isLocked = state.status === 'locked';
  const next = STAGES[meta.index + 1];

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex-shrink-0 border-b border-slate-200/70 bg-white/60 px-5 pb-3.5 pt-4 backdrop-blur">
        <div className="flex items-start gap-4">
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.18em] text-slate-400">
              <span className="text-brand-400">{meta.kicker}</span>
              <span>·</span>
              <span>
                {String(meta.index + 1).padStart(2, '0')} / {String(STAGES.length).padStart(2, '0')}
              </span>
            </div>
            <div className="mt-1 flex flex-wrap items-center gap-2">
              <h1 className="text-[19px] font-semibold tracking-tight text-slate-800">{meta.label}</h1>
              <StageStatusBadge status={state.status} />
            </div>
            <p className="mt-1 max-w-2xl text-[12px] leading-relaxed text-slate-500">{meta.description}</p>
          </div>
          <div className="flex shrink-0 items-center gap-2 pt-2">
            {actions}
            <Button
              variant={isApproved ? 'secondary' : 'primary'}
              size="sm"
              icon={isApproved ? <CheckCheck /> : undefined}
              disabled={isApproved || isLocked}
              onClick={() => approveStage(stage)}
              title={
                isLocked
                  ? '阶段尚未解锁'
                  : isApproved
                    ? '该阶段已批准'
                    : next
                      ? `批准后自动进入「${next.label}」`
                      : '批准后完成全部阶段'
              }
            >
              {isApproved ? '已批准' : '批准并继续'}
            </Button>
          </div>
        </div>
      </div>
      <div className={cx('min-h-0 flex-1 overflow-y-auto', bodyClassName)}>
        <div className={cx('mx-auto px-5 py-5', fullWidth ? 'max-w-none' : 'max-w-[1200px]')}>{children}</div>
      </div>
    </div>
  );
}

export function LockedStage({ stage }: { stage: StageId }) {
  const setStage = useDramaStore((s) => s.setStage);
  const meta = STAGE_META[stage];
  const prev = STAGES[meta.index - 1];

  return (
    <div className="flex min-h-0 flex-1 items-center justify-center p-8">
      <div className="max-w-md text-center">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-300 shadow-sm">
          <Lock className="h-5 w-5" />
        </div>
        <h2 className="mt-4 text-[17px] font-semibold text-slate-700">{meta.label}尚未解锁</h2>
        <p className="mt-2 text-[13px] leading-relaxed text-slate-500">
          批准上一阶段后，这一阶段会自动解锁并带着上下文进入草稿。
        </p>
        {prev && (
          <Button className="mt-4" size="sm" onClick={() => setStage(prev.id)}>
            前往「{prev.label}」
          </Button>
        )}
      </div>
    </div>
  );
}
