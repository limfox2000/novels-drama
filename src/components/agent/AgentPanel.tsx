import { useEffect, useRef, useState } from 'react';
import { CornerDownLeft, RotateCcw, Sparkles } from 'lucide-react';
import { IconButton } from '@/components/ui/IconButton';
import { cx } from '@/components/ui/utils';
import { useAgentStore } from '@/stores/agentStore';

const QUICK_PROMPTS = ['检查拆解引用', '压缩 E01 节奏', '人物锚点是否完整'];

export function AgentPanel() {
  const messages = useAgentStore((s) => s.messages);
  const thinking = useAgentStore((s) => s.thinking);
  const send = useAgentStore((s) => s.send);
  const reset = useAgentStore((s) => s.reset);
  const [draft, setDraft] = useState('');
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    endRef.current?.scrollIntoView({ block: 'end', behavior: 'smooth' });
  }, [messages.length, thinking]);

  const submit = () => {
    if (!draft.trim() || thinking) return;
    send(draft);
    setDraft('');
  };

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex items-start gap-2 border-b border-slate-100 px-3 py-2.5">
        <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-brand-500 to-violet-600 text-white">
          <Sparkles className="h-3.5 w-3.5" />
        </span>
        <div className="min-w-0 flex-1">
          <div className="text-[12.5px] font-semibold text-slate-700">创作助手</div>
          <div className="text-[10.5px] text-slate-400">了解当前项目与选中对象 · 本地模拟</div>
        </div>
        <IconButton icon={<RotateCcw />} title="清空会话" onClick={reset} />
      </div>

      <div className="min-h-0 flex-1 space-y-3 overflow-y-auto px-3 py-3">
        {messages.map((m) => (
          <div key={m.id} className={cx('flex', m.role === 'user' ? 'justify-end' : 'justify-start')}>
            <div
              className={cx(
                'max-w-[88%] rounded-[12px] px-3 py-2 text-[12.5px] leading-relaxed',
                m.role === 'user'
                  ? 'rounded-br-[4px] bg-brand-600 text-white'
                  : 'rounded-bl-[4px] border border-slate-100 bg-slate-50 text-slate-600',
              )}
            >
              {m.text}
            </div>
          </div>
        ))}
        {thinking && (
          <div className="flex items-center gap-1.5 rounded-[12px] border border-slate-100 bg-slate-50 px-3 py-2.5 text-slate-400">
            <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-slate-300 [animation-delay:-0.2s]" />
            <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-slate-300 [animation-delay:-0.1s]" />
            <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-slate-300" />
            <span className="ml-1 text-[11px]">正在读取当前上下文…</span>
          </div>
        )}
        <div ref={endRef} />
      </div>

      <div className="border-t border-slate-100 px-3 pb-3 pt-2">
        <div className="mb-2 flex flex-wrap gap-1.5">
          {QUICK_PROMPTS.map((p) => (
            <button
              key={p}
              type="button"
              onClick={() => send(p)}
              disabled={thinking}
              className="rounded-full border border-slate-200 bg-white px-2 py-1 text-[11px] text-slate-500 transition hover:border-brand-200 hover:bg-brand-50 hover:text-brand-600 disabled:opacity-50"
            >
              {p}
            </button>
          ))}
        </div>
        <div className="rounded-[12px] border border-slate-200 bg-white p-1.5 focus-within:border-brand-300 focus-within:ring-4 focus-within:ring-brand-500/10">
          <textarea
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
                e.preventDefault();
                submit();
              }
            }}
            rows={2}
            placeholder="问点什么，例如「这场戏的钩子够不够强？」"
            className="max-h-28 w-full resize-none bg-transparent px-1.5 py-1 text-[12.5px] leading-relaxed text-slate-700 placeholder:text-slate-300 focus:outline-none"
          />
          <div className="flex items-center justify-between px-1">
            <span className="text-[10px] text-slate-400">Enter 发送 · Shift+Enter 换行</span>
            <button
              type="button"
              onClick={submit}
              disabled={!draft.trim() || thinking}
              className="inline-flex h-6 items-center gap-1 rounded-[7px] bg-brand-600 px-2 text-[11px] font-medium text-white transition hover:bg-brand-700 disabled:opacity-40"
            >
              <CornerDownLeft className="h-3 w-3" />
              发送
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
