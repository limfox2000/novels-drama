import { AlertTriangle, CheckCircle2, Info, X, XCircle } from 'lucide-react';
import { useDramaStore } from '@/stores/useDramaStore';
import { cx } from '@/components/ui/utils';

const TONE = {
  ok: { icon: CheckCircle2, color: 'text-emerald-500' },
  warn: { icon: AlertTriangle, color: 'text-amber-500' },
  error: { icon: XCircle, color: 'text-rose-500' },
  info: { icon: Info, color: 'text-brand-500' },
} as const;

export function ToastHost() {
  const toast = useDramaStore((s) => s.toast);
  const clearToast = useDramaStore((s) => s.clearToast);

  if (!toast) return null;
  const meta = TONE[toast.tone];
  const Icon = meta.icon;

  return (
    <div
      className="pointer-events-none fixed right-3 z-[70]"
      style={{ bottom: 'calc(var(--statusbar-h) + 14px)' }}
      role="status"
      aria-live="polite"
    >
      <div className="nv-in pointer-events-auto flex min-w-[240px] max-w-[380px] items-start gap-2 rounded-[12px] border border-slate-200/80 bg-white px-3 py-2.5 shadow-float">
        <Icon className={cx('mt-0.5 h-4 w-4 shrink-0', meta.color)} />
        <span className="flex-1 text-[12.5px] leading-relaxed text-slate-600">{toast.text}</span>
        <button
          type="button"
          onClick={clearToast}
          className="mt-0.5 rounded p-0.5 text-slate-300 hover:bg-slate-100 hover:text-slate-500"
          aria-label="关闭提示"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
}
