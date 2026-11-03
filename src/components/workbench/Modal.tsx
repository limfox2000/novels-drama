import { useEffect, type ReactNode } from 'react';
import { X } from 'lucide-react';
import { cx } from '@/components/ui/utils';

export function Modal({
  kicker,
  title,
  description,
  onClose,
  children,
  footer,
  width = 'max-w-[860px]',
}: {
  kicker: string;
  title: string;
  description?: string;
  onClose: () => void;
  children: ReactNode;
  footer?: ReactNode;
  width?: string;
}) {
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center bg-ink-950/78 p-3 backdrop-blur-[4px] sm:p-6"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className={cx(
          'wb-rise relative flex max-h-[94vh] w-full flex-col overflow-hidden rounded-[13px] border border-white/[0.14] bg-zone-track shadow-[0_50px_140px_-30px_rgba(0,0,0,.98)]',
          width,
        )}
      >
        <span
          aria-hidden
          className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-ember-400/45 to-transparent"
        />
        <header className="flex shrink-0 items-start gap-4 border-b border-white/[0.08] bg-white/[0.018] px-5 py-4">
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2.5">
              <span className="h-1 w-1 rounded-full bg-ember-400/90 wb-pulse-soft" />
              <span className="font-mono text-[8.5px] tracking-[0.24em] text-ember-400/80">{kicker}</span>
            </div>
            <h2 className="mt-1.5 font-display text-[20px] leading-tight text-bone-50">{title}</h2>
            {description && (
              <p className="mt-1.5 max-w-[640px] text-[12px] leading-5.5 text-bone-400">{description}</p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="关闭"
            className="wb-focus flex h-7 w-7 shrink-0 items-center justify-center rounded-[5px] text-bone-500 transition-colors hover:bg-white/[0.06] hover:text-bone-100"
          >
            <X className="h-4 w-4" strokeWidth={1.5} />
          </button>
        </header>

        <div className="min-h-0 flex-1 overflow-y-auto">{children}</div>

        {footer && (
          <footer className="shrink-0 border-t border-white/[0.08] bg-white/[0.018] px-5 py-3">
            {footer}
          </footer>
        )}
      </div>
    </div>
  );
}
