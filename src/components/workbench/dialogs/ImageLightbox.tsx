/** 原图查看器：点击缩略图后铺满屏幕看生成图原尺寸，支持适应窗口 / 1:1 切换与新标签打开。 */
import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Maximize2, Minimize2, ExternalLink, X } from 'lucide-react';
import { cx } from '@/components/ui/utils';

export function ImageLightbox({
  src,
  title,
  subtitle,
  meta,
  onClose,
}: {
  src: string;
  title: string;
  subtitle?: string;
  /** 底部元信息行，例如「public · gpt-image-2.5 · 1216×832」或本地相对路径 */
  meta?: string[];
  onClose: () => void;
}) {
  const [fit, setFit] = useState(true);
  const [natural, setNatural] = useState<{ width: number; height: number } | null>(null);

  useEffect(() => {
    // 捕获阶段拦下 Esc：避免同层的 Modal（人物档案）跟着一起关掉。
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      event.stopPropagation();
      event.preventDefault();
      onClose();
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [onClose]);

  useEffect(() => {
    // 打开期间锁住页面滚动，1:1 模式下滚动只发生在图内。
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = previous;
    };
  }, []);

  const openInNewTab = () => {
    // blob URL 在新标签里可直接用浏览器查看器缩放/另存为原图。
    window.open(src, '_blank', 'noopener');
  };

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label={title}
      // 门户 + 内联定位：不依赖祖先是否创建了包含块，避免落在长页面里被推到很下面。
      style={{ position: 'fixed', inset: 0, height: '100dvh' }}
      className="z-[80] flex flex-col overflow-hidden bg-ink-950/95 backdrop-blur-[3px]"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <header className="flex shrink-0 items-start gap-4 border-b border-white/[0.08] px-4 py-3">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <span className="h-1 w-1 rounded-full bg-ember-400/90" />
            <span className="truncate font-display text-[15px] text-bone-50">{title}</span>
            {natural && (
              <span className="shrink-0 font-mono text-[8.5px] tracking-[0.1em] text-bone-500">
                {natural.width}×{natural.height}
              </span>
            )}
          </div>
          {subtitle && (
            <p className="mt-1 truncate font-mono text-[8.5px] tracking-[0.12em] text-bone-500">{subtitle}</p>
          )}
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          <button
            type="button"
            onClick={() => setFit((value) => !value)}
            title={fit ? '按实际像素显示（可滚动）' : '缩放到适合窗口'}
            className="wb-focus inline-flex h-7 items-center gap-1.5 rounded-[5px] border border-bone-100/12 px-2.5 font-mono text-[9px] tracking-[0.1em] text-bone-300 transition-colors hover:border-bone-100/25 hover:text-bone-100"
          >
            {fit ? <Maximize2 className="h-3 w-3" /> : <Minimize2 className="h-3 w-3" />}
            {fit ? '1:1 原始像素' : '适应窗口'}
          </button>
          <button
            type="button"
            onClick={openInNewTab}
            title="在新标签页打开原图，可缩放或另存"
            className="wb-focus inline-flex h-7 items-center gap-1.5 rounded-[5px] border border-bone-100/12 px-2.5 font-mono text-[9px] tracking-[0.1em] text-bone-300 transition-colors hover:border-bone-100/25 hover:text-bone-100"
          >
            <ExternalLink className="h-3 w-3" />
            新标签打开
          </button>
          <button
            type="button"
            onClick={onClose}
            aria-label="关闭原图"
            className="wb-focus flex h-7 w-7 items-center justify-center rounded-[5px] text-bone-500 transition-colors hover:bg-white/[0.06] hover:text-bone-100"
          >
            <X className="h-4 w-4" strokeWidth={1.5} />
          </button>
        </div>
      </header>

      <div
        className={cx(
          'min-h-0 flex-1 overflow-auto',
          fit && 'flex items-center justify-center',
        )}
        onClick={(event) => {
          if (event.target === event.currentTarget) onClose();
        }}
      >
        <img
          src={src}
          alt={title}
          onLoad={(event) => {
            const image = event.currentTarget;
            setNatural({ width: image.naturalWidth, height: image.naturalHeight });
          }}
          className={cx(
            'select-none',
            fit ? 'max-h-[80vh] max-w-[94vw] object-contain' : 'max-h-none max-w-none',
          )}
          draggable={false}
        />
      </div>

      <footer className="flex shrink-0 flex-wrap items-center gap-x-3 gap-y-1 border-t border-white/[0.08] px-4 py-2">
        {meta?.filter(Boolean).map((item) => (
          <span key={item} className="font-mono text-[8.5px] tracking-[0.1em] text-bone-500/80">
            {item}
          </span>
        ))}
        <span className="ml-auto font-mono text-[8.5px] text-bone-500/60">
          Esc 或点击背景关闭 · {fit ? '当前为适应窗口' : '当前为 1:1，可拖动滚动条'}
        </span>
      </footer>
    </div>,
    document.body,
  );
}
