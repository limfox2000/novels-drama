/** 重新生成理由对话框：所有「重做」类操作的统一入口。
 *
 *  理由可留空——留空就是按原提示词直接重做；填了就作为本次的修改方向，
 *  随请求送给模型（文本环节并入用户提示词，生图环节并入画面提示词）。
 */
import { useEffect, useRef, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import { Modal } from '../Modal';

export function RegenerateReasonDialog({
  title,
  description,
  confirmLabel = '开始重新生成',
  busy = false,
  onConfirm,
  onClose,
}: {
  title: string;
  /** 说明这次重做会影响什么，例如「会覆盖当前这张参考图并产生生图费用」。 */
  description?: string;
  confirmLabel?: string;
  busy?: boolean;
  onConfirm: (reason: string) => void;
  onClose: () => void;
}) {
  const [reason, setReason] = useState('');
  const inputRef = useRef<HTMLTextAreaElement | null>(null);

  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  useEffect(() => {
    // 捕获阶段拦下 Esc：叠在其他 Modal（如人物档案）上时只关自己，不穿透。
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || busy) return;
      event.stopPropagation();
      event.preventDefault();
      onClose();
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [onClose, busy]);

  const trimmed = reason.trim();

  return (
    <Modal
      kicker="REGENERATE"
      title={title}
      description={description}
      width="max-w-[520px]"
      onClose={busy ? () => undefined : onClose}
      footer={
        <div className="flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            disabled={busy}
            className="wb-focus inline-flex h-8 items-center rounded-[6px] border border-bone-100/15 px-3 text-[11px] text-bone-300 transition-colors hover:border-bone-100/30 hover:text-bone-100 disabled:cursor-not-allowed disabled:opacity-50"
          >
            取消
          </button>
          <button
            type="button"
            onClick={() => onConfirm(trimmed)}
            disabled={busy}
            className="wb-focus inline-flex h-8 items-center gap-1.5 rounded-[6px] border border-ember-400/35 bg-ember-400/10 px-3 text-[11px] text-ember-200 transition-colors hover:border-ember-400/60 hover:bg-ember-400/15 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <RefreshCw className="h-3 w-3" />
            {confirmLabel}
          </button>
        </div>
      }
    >
      <div className="px-5 py-4">
        <label className="block font-mono text-[8.5px] tracking-[0.16em] text-bone-500" htmlFor="regen-reason">
          REASON · 修改方向（可留空）
        </label>
        <textarea
          id="regen-reason"
          ref={inputRef}
          value={reason}
          onChange={(event) => setReason(event.target.value)}
          rows={4}
          maxLength={400}
          placeholder="例如：台词太书面，改成口语化；表情再狠一点；构图偏左，主体放中间……"
          className="wb-focus mt-2 w-full resize-none rounded-[7px] border border-bone-100/15 bg-ink-950/40 px-3 py-2.5 text-[12px] leading-5 text-bone-100 placeholder:text-bone-500/50"
        />
        <p className="mt-2 text-[10px] leading-4 text-bone-500">
          留空 → 按原提示词直接重做；填写 → 作为本次重新生成的修改方向送给模型。{trimmed.length}/400
        </p>
      </div>
    </Modal>
  );
}
