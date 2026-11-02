import { SlidersHorizontal, Sparkles, X } from 'lucide-react';
import { IconButton } from '@/components/ui/IconButton';
import { cx } from '@/components/ui/utils';
import { InspectorPanel } from '@/components/inspector/InspectorPanel';
import { AgentPanel } from '@/components/agent/AgentPanel';
import type { DramaProject, StageId } from '@/types/drama';

export type RightTab = 'inspector' | 'agent';

export function RightPanel({
  project,
  stage,
  tab,
  onTab,
  onClose,
}: {
  project: DramaProject;
  stage: StageId;
  tab: RightTab;
  onTab: (tab: RightTab) => void;
  onClose: () => void;
}) {
  return (
    <aside
      className="flex flex-shrink-0 flex-col border-l border-slate-200/80 bg-white"
      style={{ width: 'var(--rightpanel-w)' }}
    >
      <div className="flex flex-shrink-0 items-center gap-1 border-b border-slate-100 px-2 py-1.5">
        <button
          type="button"
          onClick={() => onTab('inspector')}
          className={cx(
            'inline-flex h-7 items-center gap-1.5 rounded-[8px] px-2.5 text-[12px] font-medium transition',
            tab === 'inspector' ? 'bg-slate-100 text-slate-700' : 'text-slate-400 hover:bg-slate-50 hover:text-slate-600',
          )}
        >
          <SlidersHorizontal className="h-3.5 w-3.5" />
          检查器
        </button>
        <button
          type="button"
          onClick={() => onTab('agent')}
          className={cx(
            'inline-flex h-7 items-center gap-1.5 rounded-[8px] px-2.5 text-[12px] font-medium transition',
            tab === 'agent' ? 'bg-brand-50 text-brand-700' : 'text-slate-400 hover:bg-slate-50 hover:text-slate-600',
          )}
        >
          <Sparkles className="h-3.5 w-3.5" />
          助手
        </button>
        <span className="flex-1" />
        <IconButton icon={<X />} title="收起侧栏" onClick={onClose} />
      </div>
      <div className={cx('min-h-0 flex-1', tab === 'agent' ? 'flex flex-col overflow-hidden' : 'overflow-y-auto')}>
        {tab === 'agent' ? <AgentPanel /> : <InspectorPanel project={project} stage={stage} />}
      </div>
    </aside>
  );
}
