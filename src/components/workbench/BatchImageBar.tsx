/** 批量生图的进度条 / 结果条：串行执行的可见反馈与取消入口。 */
import { AlertTriangle, CheckCircle2, Loader2, X } from 'lucide-react';
import { cx } from '@/components/ui/utils';
import type { BatchState } from '@/hooks/useBatchImages';
import { Panel } from './ui';

export function BatchImageBar({
  state,
  noun,
  onCancel,
  onDismiss,
}: {
  state: BatchState;
  /** 「角色图」「场景图」 */
  noun: string;
  onCancel: () => void;
  onDismiss: () => void;
}) {
  if (state.running) {
    const processed = state.done + state.skipped + state.failed;
    const percent = state.total > 0 ? Math.round((processed / state.total) * 100) : 0;
    return (
      <Panel className="mt-3 border-ember-400/25 px-4 py-3">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
          <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin text-ember-300" />
          <span className="font-mono text-[9px] tracking-[0.16em] text-ember-400/80">BATCH IMAGE</span>
          <span className="text-[11px] text-bone-200">
            正在批量生成{noun} · {processed}/{state.total}
            {state.current && <span className="text-bone-400"> · 当前「{state.current}」</span>}
          </span>
          <span className="ml-auto flex items-center gap-3 font-mono text-[9px] text-bone-500">
            <span>新增 {state.done}</span>
            <span>跳过 {state.skipped}</span>
            {state.failed > 0 && <span className="text-rust-300">失败 {state.failed}</span>}
          </span>
          <button
            type="button"
            onClick={onCancel}
            className="wb-focus inline-flex h-7 shrink-0 items-center rounded-[5px] border border-bone-100/12 px-2.5 text-[10.5px] text-bone-300 transition-colors hover:border-rust-400/40 hover:text-rust-200"
          >
            中止
          </button>
        </div>
        <div className="mt-2.5 h-1 overflow-hidden rounded-full bg-bone-100/[0.06]">
          <div
            className="h-full rounded-full bg-ember-400/70 transition-all duration-500"
            style={{ width: `${percent}%` }}
          />
        </div>
        <p className="mt-2 font-mono text-[8.5px] leading-4 text-bone-500/70">
          串行逐张生成；已有图片会跳过，不重复计费。中止只影响尚未开始的剩余{noun}。
        </p>
      </Panel>
    );
  }

  if (state.finishedAt === null) return null;
  if (state.failed === 0 && !state.cancelled) return null;

  return (
    <Panel
      className={cx('mt-3 px-4 py-3', state.failed > 0 ? 'border-rust-400/25' : 'border-bone-100/12')}
    >
      <div className="flex flex-wrap items-start gap-x-3 gap-y-2">
        {state.failed > 0 ? (
          <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-rust-300" />
        ) : (
          <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-jade-300" />
        )}
        <span className="text-[11px] text-bone-200">
          批量生成{noun}已{state.cancelled ? '中止' : '结束'} · 新增 {state.done} · 跳过 {state.skipped}
          {state.failed > 0 && <span className="text-rust-300"> · 失败 {state.failed}</span>}
        </span>
        <button
          type="button"
          onClick={onDismiss}
          aria-label="关闭结果"
          className="wb-focus ml-auto flex h-6 w-6 shrink-0 items-center justify-center rounded-[4px] text-bone-500 transition-colors hover:bg-white/[0.06] hover:text-bone-100"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>
      {state.failures.length > 0 && (
        <ul className="mt-2 space-y-1 border-t border-bone-100/[0.06] pt-2">
          {state.failures.slice(0, 4).map((failure) => (
            <li key={failure.label} className="text-[10px] leading-4 text-rust-300/90">
              <span className="font-mono text-[9px] text-rust-300/70">{failure.label}</span>
              <span className="ml-2 text-bone-400">{failure.message}</span>
            </li>
          ))}
          {state.failures.length > 4 && (
            <li className="font-mono text-[9px] text-bone-500">另有 {state.failures.length - 4} 个失败</li>
          )}
        </ul>
      )}
    </Panel>
  );
}
