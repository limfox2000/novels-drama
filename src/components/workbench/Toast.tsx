import { Info, X } from 'lucide-react';

export interface ToastState {
  id: number;
  message: string;
}

export function Toast({ toast, onClose }: { toast: ToastState | null; onClose: () => void }) {
  if (!toast) return null;
  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-12 z-[60] flex justify-center px-4">
      <div
        key={toast.id}
        role="status"
        className="wb-rise pointer-events-auto flex max-w-[560px] items-center gap-3 rounded-[8px] border border-ember-400/20 bg-ink-800/95 px-3.5 py-2.5 shadow-[0_20px_60px_-20px_rgba(0,0,0,.9)] backdrop-blur-xl"
      >
        <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full border border-ember-400/20 bg-ember-400/[0.06] text-ember-300">
          <Info className="h-3 w-3" strokeWidth={1.6} />
        </span>
        <span className="min-w-0">
          <span className="block font-mono text-[7.5px] tracking-[0.2em] text-ember-400/70">SYSTEM</span>
          <span className="mt-0.5 block text-[11px] leading-4 text-bone-200">{toast.message}</span>
        </span>
        <button
          type="button"
          onClick={onClose}
          className="wb-focus ml-2 flex h-5 w-5 shrink-0 items-center justify-center rounded text-bone-500 transition-colors hover:bg-white/[0.05] hover:text-bone-100"
          aria-label="关闭提示"
        >
          <X className="h-3 w-3" />
        </button>
      </div>
    </div>
  );
}
