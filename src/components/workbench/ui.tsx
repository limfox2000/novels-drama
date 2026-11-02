import type { ReactNode } from 'react';
import { ArrowRight, Lock } from 'lucide-react';
import { cx } from '@/components/ui/utils';
import type { StepMeta } from './pipeline';

export function Corners({ tone = 'ember' }: { tone?: 'ember' | 'jade' | 'muted' }) {
  const color =
    tone === 'jade'
      ? 'border-jade-400/40'
      : tone === 'muted'
        ? 'border-bone-100/20'
        : 'border-ember-400/40';
  return (
    <span aria-hidden className="pointer-events-none absolute inset-0">
      <span className={cx('absolute left-0 top-0 h-2.5 w-2.5 border-l border-t', color)} />
      <span className={cx('absolute right-0 top-0 h-2.5 w-2.5 border-r border-t', color)} />
      <span className={cx('absolute bottom-0 left-0 h-2.5 w-2.5 border-b border-l', color)} />
      <span className={cx('absolute bottom-0 right-0 h-2.5 w-2.5 border-b border-r', color)} />
    </span>
  );
}

export function Panel({
  children,
  className,
  active,
  tone,
}: {
  children: ReactNode;
  className?: string;
  active?: boolean;
  tone?: 'ember' | 'jade' | 'muted';
}) {
  return (
    <section
      className={cx(
        'relative rounded-panel wb-panel',
        active && 'wb-panel-active',
        className,
      )}
    >
      <Corners tone={tone ?? (active ? 'ember' : 'muted')} />
      {children}
    </section>
  );
}

export function HudLabel({ children, className }: { children: ReactNode; className?: string }) {
  return <span className={cx('wb-kicker', className)}>{children}</span>;
}

export function Stat({ value, label, suffix }: { value: string; label: string; suffix?: string }) {
  return (
    <div className="min-w-[64px]">
      <div className="flex items-baseline gap-1">
        <span className="font-mono text-[22px] leading-none text-bone-50">{value}</span>
        {suffix && <span className="font-mono text-[10px] text-bone-500">{suffix}</span>}
      </div>
      <div className="mt-1.5 font-mono text-[9px] uppercase tracking-[0.16em] text-bone-500">
        {label}
      </div>
    </div>
  );
}

export function StageHeader({
  step,
  stats,
  action,
}: {
  step: StepMeta;
  stats: Array<{ value: string; label: string; suffix?: string }>;
  action?: ReactNode;
}) {
  const Icon = step.icon;
  return (
    <header className="flex flex-col gap-6 border-b border-bone-100/[0.07] pb-6 xl:flex-row xl:items-end xl:justify-between">
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-3">
          <span className="inline-flex items-center gap-1.5 rounded-[5px] border border-ember-400/25 bg-ember-400/[0.055] px-2 py-1 font-mono text-[9px] tracking-[0.2em] text-ember-300">
            <Icon className="h-3 w-3" strokeWidth={1.5} />
            STAGE {step.index}
          </span>
          <HudLabel>{step.agent}</HudLabel>
          {step.optional && (
            <span className="rounded-[4px] border border-bone-100/10 px-1.5 py-0.5 font-mono text-[8.5px] tracking-[0.16em] text-bone-500">
              OPTIONAL
            </span>
          )}
        </div>
        <h1 className="wb-title mt-3 text-[28px] leading-[1.1] text-bone-50 sm:text-[34px]">
          {step.title}
        </h1>
        <p className="mt-2 max-w-[600px] text-[12.5px] leading-6 text-bone-400">{step.description}</p>
      </div>
      <div className="flex w-full min-w-0 flex-wrap items-end gap-x-7 gap-y-4 sm:gap-x-9 xl:w-auto xl:shrink-0">
        {stats.map((stat) => (
          <Stat key={stat.label} {...stat} />
        ))}
        {action && (
          <>
            <span aria-hidden className="mb-1 hidden h-8 w-px bg-bone-100/[0.08] sm:block" />
            <div className="mb-0.5 sm:ml-auto xl:ml-0">{action}</div>
          </>
        )}
      </div>
    </header>
  );
}

export function ActionButton({
  children,
  onClick,
  variant = 'ghost',
  locked,
  disabled,
  icon,
  className,
}: {
  children: ReactNode;
  onClick: () => void;
  variant?: 'primary' | 'ghost' | 'quiet';
  locked?: boolean;
  disabled?: boolean;
  icon?: ReactNode;
  className?: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className={cx(
        'wb-focus group inline-flex h-9 items-center justify-center gap-2 rounded-[7px] px-4 text-[11.5px] font-medium tracking-[0.02em] transition-all duration-200',
        variant === 'primary' &&
          'bg-ember-400 text-ink-950 shadow-[0_10px_30px_-14px_rgba(230,179,94,.8)] hover:bg-ember-300 hover:shadow-[0_12px_34px_-12px_rgba(230,179,94,.7)]',
        variant === 'ghost' &&
          'border border-bone-100/12 bg-white/[0.02] text-bone-200 hover:border-bone-100/25 hover:bg-white/[0.05] hover:text-bone-50',
        variant === 'quiet' && 'text-bone-400 hover:text-bone-100',
        locked && 'hover:border-ember-400/25',
        disabled && 'cursor-not-allowed opacity-45 hover:border-bone-100/12 hover:bg-white/[0.02] hover:text-bone-200',
        className,
      )}
    >
      {locked ? <Lock className="h-3.5 w-3.5 opacity-60" strokeWidth={1.5} /> : icon}
      {children}
      {!locked && !disabled && variant !== 'quiet' && (
        <ArrowRight className="h-3.5 w-3.5 opacity-40 transition-transform duration-200 group-hover:translate-x-0.5 group-hover:opacity-80" />
      )}
    </button>
  );
}

export function EmptyCallout({
  title,
  body,
  actions,
  className,
}: {
  title: string;
  body: string;
  actions?: ReactNode;
  className?: string;
}) {
  return (
    <div className={cx('relative border-l border-ember-400/35 pl-4', className)}>
      <div className="flex items-center gap-2">
        <span className="h-1 w-1 rounded-full bg-ember-400 wb-blink" />
        <HudLabel className="text-ember-400/80">AWAITING INPUT</HudLabel>
      </div>
      <h3 className="mt-2 font-display text-[17px] text-bone-100">{title}</h3>
      <p className="mt-1.5 max-w-[460px] text-[11.5px] leading-5 text-bone-500">{body}</p>
      {actions && <div className="mt-4 flex flex-wrap items-center gap-2.5">{actions}</div>}
    </div>
  );
}

export function Silhouette({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 80 98"
      fill="none"
      aria-hidden
      className={cx('h-full w-full', className)}
    >
      <circle cx="40" cy="30" r="13.5" stroke="currentColor" strokeWidth="1" opacity="0.8" />
      <path
        d="M15.5 90c1.6-20.5 11.4-31 24.5-31s22.9 10.5 24.5 31"
        stroke="currentColor"
        strokeWidth="1"
        opacity="0.8"
      />
      <path d="M40 47v12" stroke="currentColor" strokeWidth="0.7" opacity="0.4" />
    </svg>
  );
}

export function FrameMarks({ label, className }: { label?: string; className?: string }) {
  return (
    <div aria-hidden className={cx('pointer-events-none absolute inset-0', className)}>
      <span className="absolute left-2 top-2 h-2.5 w-2.5 border-l border-t border-bone-100/25" />
      <span className="absolute right-2 top-2 h-2.5 w-2.5 border-r border-t border-bone-100/25" />
      <span className="absolute bottom-2 left-2 h-2.5 w-2.5 border-b border-l border-bone-100/25" />
      <span className="absolute bottom-2 right-2 h-2.5 w-2.5 border-b border-r border-bone-100/25" />
      <span className="absolute left-1/2 top-1/2 h-px w-4 -translate-x-1/2 -translate-y-1/2 bg-bone-100/20" />
      <span className="absolute left-1/2 top-1/2 h-4 w-px -translate-x-1/2 -translate-y-1/2 bg-bone-100/20" />
      {label && (
        <span className="absolute bottom-2 left-3 font-mono text-[7.5px] tracking-[0.18em] text-bone-400/70">
          {label}
        </span>
      )}
    </div>
  );
}

export function Tag({ children, tone = 'muted' }: { children: ReactNode; tone?: 'muted' | 'ember' | 'jade' | 'rust' }) {
  return (
    <span
      className={cx(
        'inline-flex items-center rounded-[4px] border px-1.5 py-0.5 font-mono text-[8.5px] tracking-[0.12em]',
        tone === 'muted' && 'border-bone-100/10 text-bone-500',
        tone === 'ember' && 'border-ember-400/25 bg-ember-400/[0.06] text-ember-300',
        tone === 'jade' && 'border-jade-400/25 bg-jade-400/[0.05] text-jade-300',
        tone === 'rust' && 'border-rust-400/25 bg-rust-400/[0.05] text-rust-300',
      )}
    >
      {children}
    </span>
  );
}
