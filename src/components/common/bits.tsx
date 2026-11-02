/** 跨视图复用的展示碎片：状态徽标、封面、头像、进度条、空态。 */
import type { ReactNode } from 'react';
import { Clapperboard, Inbox } from 'lucide-react';
import { Badge, StatusDot, type BadgeTone, type DotTone } from '@/components/ui/Badge';
import { cx } from '@/components/ui/utils';
import {
  JOB_STATUS_LABEL,
  SHOT_STATUS_LABEL,
  STAGE_STATUS_LABEL,
  type CharacterStatus,
  type DramaCharacter,
  type JobStatus,
  type ShotStatus,
  type StageStatus,
} from '@/types/drama';

const STAGE_TONE: Record<StageStatus, BadgeTone> = {
  locked: 'neutral',
  draft: 'neutral',
  reviewing: 'warn',
  approved: 'success',
  stale: 'danger',
};

const STAGE_DOT: Record<StageStatus, DotTone> = {
  locked: 'idle',
  draft: 'brand',
  reviewing: 'warn',
  approved: 'ok',
  stale: 'down',
};

export function StageStatusBadge({ status }: { status: StageStatus }) {
  return (
    <Badge tone={STAGE_TONE[status]}>
      <StatusDot tone={STAGE_DOT[status]} pulse={status === 'reviewing'} />
      {STAGE_STATUS_LABEL[status]}
    </Badge>
  );
}

const SHOT_TONE: Record<ShotStatus, BadgeTone> = {
  draft: 'neutral',
  ready: 'brand',
  keyframe_done: 'violet',
  video_done: 'success',
  failed: 'danger',
  approved: 'success',
};

export function ShotStatusBadge({ status }: { status: ShotStatus }) {
  return <Badge tone={SHOT_TONE[status]}>{SHOT_STATUS_LABEL[status]}</Badge>;
}

const JOB_TONE: Record<JobStatus, BadgeTone> = {
  queued: 'neutral',
  running: 'brand',
  succeeded: 'success',
  failed: 'danger',
  cancelled: 'neutral',
};

export function JobStatusBadge({ status }: { status: JobStatus }) {
  return <Badge tone={JOB_TONE[status]}>{JOB_STATUS_LABEL[status]}</Badge>;
}

const CHARACTER_TONE: Record<CharacterStatus, BadgeTone> = {
  draft: 'warn',
  approved: 'success',
  archived: 'neutral',
};

export function CharacterStatusBadge({ status }: { status: CharacterStatus }) {
  return <Badge tone={CHARACTER_TONE[status]}>{status === 'approved' ? '已锁定' : status === 'draft' ? '草稿' : '已归档'}</Badge>;
}

export function ProgressBar({
  value,
  tone = 'brand',
  className,
}: {
  value: number;
  tone?: 'brand' | 'success' | 'danger' | 'warn';
  className?: string;
}) {
  const fill =
    tone === 'success' ? 'bg-emerald-500' : tone === 'danger' ? 'bg-rose-500' : tone === 'warn' ? 'bg-amber-500' : 'bg-brand-500';
  return (
    <div className={cx('h-1.5 w-full overflow-hidden rounded-full bg-slate-100', className)}>
      <div className={cx('h-full rounded-full transition-[width] duration-500', fill)} style={{ width: `${Math.max(0, Math.min(100, value))}%` }} />
    </div>
  );
}

export function Avatar({
  character,
  size = 36,
  className,
}: {
  character: Pick<DramaCharacter, 'initials' | 'color' | 'name'>;
  size?: number;
  className?: string;
}) {
  return (
    <span
      className={cx('inline-flex shrink-0 items-center justify-center rounded-full font-semibold text-white ring-2 ring-white/60', className)}
      style={{
        width: size,
        height: size,
        fontSize: Math.round(size * 0.4),
        background: `linear-gradient(135deg, ${character.color[0]}, ${character.color[1]})`,
      }}
      title={character.name}
    >
      {character.initials}
    </span>
  );
}

export function Cover({
  colors,
  title,
  className,
  children,
}: {
  colors: [string, string];
  title?: string;
  className?: string;
  children?: ReactNode;
}) {
  return (
    <div
      className={cx('relative overflow-hidden', className)}
      style={{ background: `linear-gradient(140deg, ${colors[0]}, ${colors[1]})` }}
    >
      <div
        aria-hidden
        className="absolute inset-0 opacity-25"
        style={{
          backgroundImage:
            'repeating-linear-gradient(115deg, rgba(255,255,255,.22) 0 1px, transparent 1px 18px)',
        }}
      />
      <div
        aria-hidden
        className="absolute -right-6 -top-8 h-28 w-28 rounded-full opacity-30 blur-2xl"
        style={{ background: '#fff' }}
      />
      {title && <span className="relative font-semibold tracking-wide text-white/90">{title}</span>}
      {children}
    </div>
  );
}

export function EmptyState({
  title,
  description,
  icon,
  action,
  className,
}: {
  title: ReactNode;
  description?: ReactNode;
  icon?: ReactNode;
  action?: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cx(
        'flex flex-col items-center justify-center gap-2 rounded-[14px] border border-dashed border-slate-200 bg-slate-50/60 px-6 py-10 text-center',
        className,
      )}
    >
      <span className="text-slate-300 [&>svg]:h-6 [&>svg]:w-6">{icon ?? <Inbox />}</span>
      <div className="text-sm font-medium text-slate-600">{title}</div>
      {description && <p className="max-w-sm text-[12.5px] leading-relaxed text-slate-400">{description}</p>}
      {action}
    </div>
  );
}

export function FilmIcon({ className }: { className?: string }) {
  return <Clapperboard className={className} />;
}

export function SectionLabel({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div className={cx('text-[11px] font-semibold uppercase tracking-[0.14em] text-slate-400', className)}>
      {children}
    </div>
  );
}

/* ---------- 时间 ---------- */
export function timeAgo(ts: number): string {
  const diff = Date.now() - ts;
  if (diff < 60_000) return '刚刚';
  if (diff < 3_600_000) return `${Math.floor(diff / 60_000)} 分钟前`;
  if (diff < 86_400_000) return `${Math.floor(diff / 3_600_000)} 小时前`;
  return `${Math.floor(diff / 86_400_000)} 天前`;
}

export function formatClock(ts: number): string {
  return new Date(ts).toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' });
}

export function formatDuration(sec: number): string {
  if (sec < 60) return `${sec}s`;
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return s ? `${m}m ${s}s` : `${m}m`;
}
