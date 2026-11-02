import type { ReactNode } from 'react';
import { cx } from '@/components/ui/utils';
import type { DramaProject, Episode } from '@/types/drama';

export function StatCard({
  label,
  value,
  sub,
  icon,
  tone = 'neutral',
}: {
  label: ReactNode;
  value: ReactNode;
  sub?: ReactNode;
  icon?: ReactNode;
  tone?: 'neutral' | 'brand' | 'warn' | 'success';
}) {
  const toneClass = {
    neutral: 'text-slate-700',
    brand: 'text-brand-600',
    warn: 'text-amber-600',
    success: 'text-emerald-600',
  }[tone];
  return (
    <div className="rounded-[12px] border border-slate-200/80 bg-white px-3 py-2.5 shadow-sm">
      <div className="flex items-center gap-1.5 text-[10.5px] text-slate-400">
        {icon && <span className="shrink-0 [&>svg]:h-3 [&>svg]:w-3">{icon}</span>}
        {label}
      </div>
      <div className={cx('mt-1 text-[19px] font-semibold leading-none tabular-nums', toneClass)}>{value}</div>
      {sub && <div className="mt-1 text-[10px] text-slate-400">{sub}</div>}
    </div>
  );
}

export function Card({
  title,
  subtitle,
  actions,
  children,
  className,
  bodyClassName,
}: {
  title?: ReactNode;
  subtitle?: ReactNode;
  actions?: ReactNode;
  children: ReactNode;
  className?: string;
  bodyClassName?: string;
}) {
  return (
    <section className={cx('flex min-h-0 flex-col overflow-hidden rounded-[14px] border border-slate-200/80 bg-white shadow-sm', className)}>
      {(title || actions) && (
        <div className="flex flex-shrink-0 items-center gap-2 border-b border-slate-100 px-3.5 py-2.5">
          <div className="min-w-0 flex-1">
            <div className="text-[12.5px] font-semibold text-slate-700">{title}</div>
            {subtitle && <div className="mt-0.5 truncate text-[10.5px] text-slate-400">{subtitle}</div>}
          </div>
          {actions}
        </div>
      )}
      <div className={cx('min-h-0 flex-1', bodyClassName)}>{children}</div>
    </section>
  );
}

export function EpisodeTabs({
  project,
  value,
  onChange,
}: {
  project: DramaProject;
  value: string | null;
  onChange: (id: string) => void;
}) {
  if (project.episodes.length === 0) return null;
  return (
    <div className="flex gap-1.5 overflow-x-auto pb-0.5">
      {project.episodes.map((ep: Episode) => {
        const active = ep.id === value;
        return (
          <button
            key={ep.id}
            type="button"
            onClick={() => onChange(ep.id)}
            className={cx(
              'flex shrink-0 items-center gap-2 rounded-[10px] border px-3 py-1.5 text-left transition',
              active
                ? 'border-brand-200 bg-brand-50/80 text-brand-700'
                : 'border-slate-200 bg-white text-slate-500 hover:border-slate-300',
            )}
          >
            <span className={cx('font-mono text-[10px]', active ? 'text-brand-400' : 'text-slate-300')}>
              E{String(ep.index).padStart(2, '0')}
            </span>
            <span className="text-[12px] font-medium">{ep.title}</span>
            <span className="text-[10px] text-slate-400">{ep.targetSec}s</span>
          </button>
        );
      })}
    </div>
  );
}

export function KeyValue({ label, children }: { label: ReactNode; children: ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-3 py-1 text-[12px]">
      <span className="shrink-0 text-slate-400">{label}</span>
      <span className="text-right font-medium text-slate-600">{children}</span>
    </div>
  );
}
