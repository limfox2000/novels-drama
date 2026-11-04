/** Agent 生图评价：分数 + 结论 + 问题 / 建议 + 可直接并入提示词的英文短语。 */
import { AlertTriangle, Brush, Check, Loader2, Sparkles, ThumbsUp } from 'lucide-react';
import { cx } from '@/components/ui/utils';
import type { ImageReview } from '@/services/dramaApi';

const SEVERITY_META: Record<string, { label: string; className: string }> = {
  high: { label: '高', className: 'border-rust-400/35 text-rust-200' },
  medium: { label: '中', className: 'border-ember-400/35 text-ember-200' },
  low: { label: '低', className: 'border-bone-100/15 text-bone-400' },
};

export function ImageReviewCard({
  review,
  compact = false,
  onApply,
  applyBusy = false,
  applyLabel = '按建议重新生成',
  onApplyEdit,
  editBusy = false,
  editLabel = '在原图上修',
  onDismiss,
}: {
  review: ImageReview;
  compact?: boolean;
  /** 走生图渠道：按建议重画一张。 */
  onApply?: () => void;
  applyBusy?: boolean;
  applyLabel?: string;
  /** 走修图渠道：把建议当成指令在原图上改（构图不变）。 */
  onApplyEdit?: (instruction: string) => void;
  editBusy?: boolean;
  editLabel?: string;
  onDismiss?: () => void;
}) {
  const score = review.score;
  const tone =
    score === null
      ? 'text-bone-300 border-bone-100/15'
      : score >= 80
        ? 'text-jade-200 border-jade-400/35'
        : score >= 60
          ? 'text-ember-200 border-ember-400/35'
          : 'text-rust-200 border-rust-400/35';
  const hasPatch = Boolean(review.promptAdd || review.negativeAdd);
  // 修图指令取中文建议（模型听得懂），没有建议时退回英文短语；
  // 只追加负向词时没有可执行的改动，不给修图按钮。
  const editInstruction = (review.suggestions.length > 0 ? review.suggestions : [review.promptAdd])
    .filter(Boolean)
    .join('；');
  const busy = applyBusy || editBusy;

  return (
    <div
      className={cx(
        'overflow-hidden rounded-[8px] border border-bone-100/12 bg-white/[0.02]',
        compact ? 'mt-2' : 'mt-4',
      )}
    >
      <div className="flex flex-wrap items-center gap-2 border-b border-bone-100/[0.06] px-3 py-2">
        <Sparkles className="h-3 w-3 shrink-0 text-ember-400/70" strokeWidth={1.5} />
        <span className="font-mono text-[8px] tracking-[0.16em] text-bone-500">AGENT REVIEW · 生图评价</span>
        {score !== null && (
          <span className={cx('rounded-[4px] border px-1.5 py-0.5 font-mono text-[9px]', tone)}>
            {score} / 100
          </span>
        )}
        <span className="hidden font-mono text-[8px] text-bone-500/60 sm:inline">
          {review.model} · {Math.round(review.latencyMs / 1000)}s
        </span>
        {onDismiss && (
          <button
            type="button"
            onClick={onDismiss}
            className="wb-focus ml-auto font-mono text-[8.5px] text-bone-500 transition-colors hover:text-bone-200"
          >
            收起
          </button>
        )}
      </div>

      <div className={cx('space-y-2', compact ? 'px-3 py-2' : 'px-3 py-2.5')}>
        {review.verdict && (
          <p className={cx('font-reading leading-5 text-bone-200', compact ? 'text-[11px]' : 'text-[11.5px]')}>
            {review.verdict}
          </p>
        )}

        {review.positives.length > 0 && (
          <ul className="space-y-1">
            {review.positives.map((item) => (
              <li key={item} className="flex items-start gap-1.5 text-[10.5px] leading-4 text-bone-400">
                <ThumbsUp className="mt-0.5 h-2.5 w-2.5 shrink-0 text-jade-300/70" strokeWidth={1.6} />
                {item}
              </li>
            ))}
          </ul>
        )}

        {review.issues.length > 0 && (
          <div>
            <div className="font-mono text-[8px] tracking-[0.14em] text-bone-500">ISSUES · 问题</div>
            <ul className="mt-1 space-y-1">
              {review.issues.map((issue, index) => {
                const meta = SEVERITY_META[issue.severity] ?? SEVERITY_META.medium;
                return (
                  <li key={`${issue.detail}-${index}`} className="flex items-start gap-1.5 text-[10.5px] leading-4">
                    <span
                      className={cx(
                        'mt-0.5 shrink-0 rounded-[3px] border px-1 font-mono text-[8px]',
                        meta.className,
                      )}
                    >
                      {meta.label}
                    </span>
                    <span className="text-bone-300">{issue.detail}</span>
                  </li>
                );
              })}
            </ul>
          </div>
        )}

        {review.suggestions.length > 0 && (
          <div>
            <div className="font-mono text-[8px] tracking-[0.14em] text-bone-500">SUGGESTIONS · 修改建议</div>
            <ol className="mt-1 space-y-1">
              {review.suggestions.map((item, index) => (
                <li key={item} className="flex items-start gap-1.5 text-[10.5px] leading-4 text-bone-300">
                  <span className="mt-0.5 shrink-0 font-mono text-[8.5px] text-ember-400/70">{index + 1}.</span>
                  {item}
                </li>
              ))}
            </ol>
          </div>
        )}

        {hasPatch && (
          <div className="rounded-[5px] border border-ember-400/15 bg-ember-400/[0.03] px-2.5 py-2">
            <div className="font-mono text-[8px] tracking-[0.14em] text-ember-400/70">PROMPT PATCH · 可并入提示词</div>
            {review.promptAdd && (
              <p className="mt-1 font-mono text-[9.5px] leading-4 text-bone-300">
                <span className="text-bone-500">+ </span>
                {review.promptAdd}
              </p>
            )}
            {review.negativeAdd && (
              <p className="mt-0.5 font-mono text-[9.5px] leading-4 text-bone-400">
                <span className="text-bone-500">− </span>
                {review.negativeAdd}
              </p>
            )}
          </div>
        )}

        {review.issues.length === 0 && review.suggestions.length === 0 && (
          <p className="flex items-center gap-1.5 text-[10.5px] text-jade-300/80">
            <Check className="h-3 w-3" /> 未发现明显问题。
          </p>
        )}
      </div>

      {(onApply || onApplyEdit) && hasPatch && (
        <div className="flex flex-wrap items-center justify-end gap-2 border-t border-bone-100/[0.06] px-3 py-2">
          {onApply && (
            <button
              type="button"
              onClick={onApply}
              disabled={busy}
              title="用修好的提示词重新生成一张（生图渠道）"
              className="wb-focus inline-flex h-7 items-center gap-1.5 rounded-[5px] border border-bone-100/15 px-2.5 text-[10.5px] text-bone-200 transition-colors hover:border-bone-100/30 hover:text-bone-50 disabled:cursor-not-allowed disabled:opacity-45"
            >
              {applyBusy ? <Loader2 className="h-3 w-3 animate-spin" /> : null}
              {applyBusy ? '生成中…' : applyLabel}
            </button>
          )}
          {onApplyEdit && editInstruction && (
            <button
              type="button"
              onClick={() => onApplyEdit(editInstruction)}
              disabled={busy}
              title="把建议当指令在原图上改，保留构图与人物身份（修图渠道）"
              className="wb-focus inline-flex h-7 items-center gap-1.5 rounded-[5px] border border-ember-400/35 bg-ember-400/[0.07] px-2.5 text-[10.5px] text-ember-200 transition-colors hover:border-ember-400/60 hover:text-ember-100 disabled:cursor-not-allowed disabled:opacity-45"
            >
              {editBusy ? (
                <Loader2 className="h-3 w-3 animate-spin" />
              ) : (
                <Brush className="h-3 w-3" strokeWidth={1.5} />
              )}
              {editBusy ? '修图中…' : editLabel}
            </button>
          )}
        </div>
      )}

      {!onApply && !onApplyEdit && !hasPatch && review.issues.length > 0 && (
        <div className="flex items-center gap-1.5 border-t border-bone-100/[0.06] px-3 py-1.5 text-[9px] text-bone-500/70">
          <AlertTriangle className="h-2.5 w-2.5" /> 评价未给出可并入提示词的英文短语，可在单张卡片上手动重画。
        </div>
      )}
    </div>
  );
}
