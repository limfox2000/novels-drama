import { useMemo, useState, type ReactNode } from 'react';
import {
  CheckCheck,
  CornerDownLeft,
  FolderOpen,
  Plus,
  Save,
  Search,
  Sparkles,
  ArrowUpRight,
} from 'lucide-react';
import { Dialog } from '@/components/ui/Dialog';
import { cx } from '@/components/ui/utils';
import { useDramaStore } from '@/stores/useDramaStore';
import { STAGES, STAGE_META, type DramaProject, type StageId } from '@/types/drama';

interface PaletteCommand {
  id: string;
  group: string;
  label: string;
  hint?: string;
  shortcut?: string;
  icon: ReactNode;
  run: () => void;
}

export function CommandPalette({
  project,
  onClose,
  onOpenShelf,
  onNewProject,
  onOpenAgent,
}: {
  project: DramaProject;
  onClose: () => void;
  onOpenShelf: () => void;
  onNewProject: () => void;
  onOpenAgent: () => void;
}) {
  const [query, setQuery] = useState('');
  const [index, setIndex] = useState(0);
  const setStage = useDramaStore((s) => s.setStage);
  const approveStage = useDramaStore((s) => s.approveStage);
  const save = useDramaStore((s) => s.save);
  const activeStage = useDramaStore((s) => s.activeStage);

  const commands = useMemo<PaletteCommand[]>(() => {
    const nav: PaletteCommand[] = STAGES.map((stage, i) => ({
      id: `stage-${stage.id}`,
      group: '跳转阶段',
      label: stage.label,
      hint: project.stages[stage.id].status === 'locked' ? '未解锁' : STAGE_META[stage.id].short,
      shortcut: String(i + 1),
      icon: <span className="font-mono text-[10px]">{String(i + 1).padStart(2, '0')}</span>,
      run: () => setStage(stage.id as StageId),
    }));

    const actions: PaletteCommand[] = [
      {
        id: 'approve',
        group: '操作',
        label: `批准「${STAGE_META[activeStage].label}」并继续`,
        hint: project.stages[activeStage].status === 'approved' ? '已批准' : undefined,
        icon: <CheckCheck />,
        run: () => approveStage(activeStage),
      },
      { id: 'save', group: '操作', label: '保存项目', shortcut: '⌘S', icon: <Save />, run: save },
      { id: 'agent', group: '操作', label: '打开创作助手', icon: <Sparkles />, run: onOpenAgent },
      { id: 'shelf', group: '项目', label: '返回项目库', icon: <FolderOpen />, run: onOpenShelf },
      { id: 'new', group: '项目', label: '新建项目', icon: <Plus />, run: onNewProject },
    ];
    return [...nav, ...actions];
  }, [project, activeStage, setStage, approveStage, save, onOpenAgent, onOpenShelf, onNewProject]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return commands;
    return commands.filter((c) => `${c.group} ${c.label} ${c.hint ?? ''}`.toLowerCase().includes(q));
  }, [commands, query]);

  const grouped = useMemo(() => {
    const map = new Map<string, PaletteCommand[]>();
    filtered.forEach((c) => {
      const list = map.get(c.group) ?? [];
      list.push(c);
      map.set(c.group, list);
    });
    return Array.from(map.entries());
  }, [filtered]);

  const safeIndex = Math.min(index, Math.max(0, filtered.length - 1));

  const choose = (cmd: PaletteCommand | undefined) => {
    if (!cmd) return;
    cmd.run();
    onClose();
  };

  return (
    <Dialog
      onClose={onClose}
      title="命令面板"
      subtitle="跳转阶段，或执行一个当前可用的操作"
      icon={<Search />}
      width="md"
      scroll="inner"
      bodyClassName="pb-2"
    >
      <div className="flex h-9 items-center gap-2 rounded-[10px] border border-slate-200 bg-slate-50 px-2.5 focus-within:border-brand-300 focus-within:bg-white focus-within:ring-4 focus-within:ring-brand-500/10">
        <Search className="h-3.5 w-3.5 shrink-0 text-slate-400" />
        <input
          autoFocus
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setIndex(0);
          }}
          onKeyDown={(e) => {
            if (e.key === 'ArrowDown') {
              e.preventDefault();
              setIndex((i) => Math.min(filtered.length - 1, i + 1));
            } else if (e.key === 'ArrowUp') {
              e.preventDefault();
              setIndex((i) => Math.max(0, i - 1));
            } else if (e.key === 'Enter') {
              e.preventDefault();
              choose(filtered[safeIndex]);
            }
          }}
          placeholder="输入阶段名或操作…"
          className="min-w-0 flex-1 bg-transparent text-[13px] text-slate-700 placeholder:text-slate-400 focus:outline-none"
        />
        <kbd className="rounded border border-slate-200 bg-white px-1 font-mono text-[9.5px] text-slate-400">ESC</kbd>
      </div>

      <div className="mt-2 min-h-0 flex-1 overflow-y-auto pb-1">
        {grouped.map(([group, items]) => (
          <div key={group} className="mb-1">
            <div className="px-2 pb-1 pt-2 text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-400">{group}</div>
            {items.map((cmd) => {
              const globalIndex = filtered.indexOf(cmd);
              const active = globalIndex === safeIndex;
              return (
                <button
                  key={cmd.id}
                  type="button"
                  onMouseEnter={() => setIndex(globalIndex)}
                  onClick={() => choose(cmd)}
                  className={cx(
                    'flex w-full items-center gap-2.5 rounded-[9px] px-2 py-1.5 text-left transition',
                    active ? 'bg-brand-50 text-brand-700' : 'text-slate-600 hover:bg-slate-50',
                  )}
                >
                  <span className={cx('shrink-0 [&>svg]:h-3.5 [&>svg]:w-3.5', active ? 'text-brand-500' : 'text-slate-400')}>
                    {cmd.icon}
                  </span>
                  <span className="min-w-0 flex-1 truncate text-[12.5px]">{cmd.label}</span>
                  {cmd.hint && <span className="shrink-0 text-[10.5px] text-slate-400">{cmd.hint}</span>}
                  {cmd.shortcut && (
                    <kbd className="shrink-0 rounded border border-slate-200 bg-white px-1 font-mono text-[9.5px] text-slate-400">
                      {cmd.shortcut}
                    </kbd>
                  )}
                  {active && <ArrowUpRight className="h-3 w-3 shrink-0 text-brand-400" />}
                </button>
              );
            })}
          </div>
        ))}
        {filtered.length === 0 && (
          <div className="py-8 text-center text-[12px] text-slate-400">没有匹配的命令</div>
        )}
      </div>

      <div className="flex flex-shrink-0 items-center gap-3 border-t border-slate-100 px-1 pt-2 text-[10.5px] text-slate-400">
        <span className="inline-flex items-center gap-1">
          <kbd className="rounded border border-slate-200 px-1 font-mono">↑↓</kbd> 选择
        </span>
        <span className="inline-flex items-center gap-1">
          <CornerDownLeft className="h-3 w-3" /> 执行
        </span>
        <span className="ml-auto">共 {filtered.length} 项</span>
      </div>
    </Dialog>
  );
}
