import { useEffect, useMemo, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from 'react';
import {
  Aperture,
  BookOpen,
  Command,
  CornerDownLeft,
  Film,
  Mountain,
  PanelRight,
  Play,
  Plus,
  RefreshCw,
  ScrollText,
  Search,
  SlidersHorizontal,
  Square,
  Upload,
  Users,
  Video,
  X,
  type LucideIcon,
} from 'lucide-react';
import { cx } from '@/components/ui/utils';
import type { CastingReport, DramaJob, ModelConfig, SourceData } from '@/services/dramaApi';
import { STEPS, type StepId } from './pipeline';

interface CommandItem {
  id: string;
  group: '导航' | '操作' | '视图';
  label: string;
  detail?: string;
  hint?: string;
  icon: LucideIcon;
  run: () => void;
}

const STEP_ICONS: Record<StepId, LucideIcon> = {
  setup: BookOpen,
  casting: Users,
  screenplay: ScrollText,
  camera: Aperture,
  videos: Video,
  assemble: Film,
};

export function CommandPalette({
  onClose,
  onStep,
  onToggleInspector,
  onNotify,
  onOpenImport,
  onOpenModel,
  onNewProject,
  onStartAnalysis,
  onCancelAnalysis,
  config,
  source,
  report,
  job,
  online,
}: {
  onClose: () => void;
  onStep: (id: StepId) => void;
  onToggleInspector: () => void;
  onNotify: (message: string) => void;
  onOpenImport: () => void;
  onOpenModel: () => void;
  onNewProject: () => void;
  onStartAnalysis: () => void;
  onCancelAnalysis: () => void;
  config: ModelConfig | null;
  source: SourceData | null;
  report: CastingReport | null;
  job: DramaJob | null;
  online: boolean | null;
}) {
  const [query, setQuery] = useState('');
  const [cursor, setCursor] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const running = job ? job.status === 'queued' || job.status === 'running' : false;
  const configured = Boolean(config?.configured);

  const commands = useMemo<CommandItem[]>(() => {
    const nav = STEPS.map<CommandItem>((step) => ({
      id: `go-${step.id}`,
      group: '导航',
      label: `前往 · ${step.title}`,
      detail: `${step.index} · ${step.en}`,
      hint: step.optional ? 'OPT' : String(Number(step.index)),
      icon: STEP_ICONS[step.id],
      run: () => onStep(step.id),
    }));

    const actions: CommandItem[] = [
      {
        id: 'import',
        group: '操作',
        label: source ? '替换原文' : '导入小说',
        detail: source
          ? `${source.chapters.length} 章 · ${new Intl.NumberFormat('zh-CN').format(source.charCount)} 字`
          : '上传 .TXT / .MD 或粘贴文本',
        icon: Upload,
        run: onOpenImport,
      },
      {
        id: 'analysis',
        group: '操作',
        label: running ? '分析运行中' : report ? '重新分析原文' : '开始原文分析',
        detail: running
          ? `${job?.stage} · ${job?.progress}%`
          : !source
            ? '需先导入原文'
            : !configured
              ? '需先配置文本模型'
              : `分阶段采证 · ${config?.model}`,
        hint: running ? 'RUN' : undefined,
        icon: running ? RefreshCw : Play,
        run: () => {
          if (running) {
            onNotify('分析已在运行中');
            return;
          }
          if (!source) {
            onNotify('请先导入小说原文');
            return;
          }
          if (!configured) {
            onNotify('请先配置文本模型');
            return;
          }
          if (online !== true) {
            onNotify('分析服务未连接');
            return;
          }
          onStartAnalysis();
        },
      },
      ...(running
        ? [
            {
              id: 'cancel-analysis',
              group: '操作' as const,
              label: '取消当前分析',
              detail: `${job?.stage} · ${job?.counts.unitsDone}/${job?.counts.unitsTotal} 段`,
              icon: Square,
              run: () => onCancelAnalysis(),
            },
          ]
        : []),
      {
        id: 'models',
        group: '操作',
        label: '模型配置',
        detail: configured
          ? `${config?.model} · ${new Intl.NumberFormat('zh-CN').format(config?.contextWindow ?? 0)} tokens`
          : online === false
            ? '分析服务离线'
            : '文本模型未配置',
        icon: SlidersHorizontal,
        run: onOpenModel,
      },
      {
        id: 'new-project',
        group: '操作',
        label: '新建项目',
        detail: '创建空项目并进入原文导入',
        icon: Plus,
        run: onNewProject,
      },
    ];

    return [
      ...nav,
      ...actions,
      {
        id: 'inspector',
        group: '视图',
        label: '切换检视器',
        detail: 'Inspector',
        hint: '[',
        icon: PanelRight,
        run: () => onToggleInspector(),
      },
    ];
  }, [
    config,
    configured,
    job,
    onCancelAnalysis,
    onNewProject,
    onNotify,
    onOpenImport,
    onOpenModel,
    onStartAnalysis,
    onStep,
    onToggleInspector,
    online,
    report,
    running,
    source,
  ]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return commands;
    return commands.filter((item) =>
      `${item.label} ${item.detail ?? ''} ${item.group}`.toLowerCase().includes(q),
    );
  }, [commands, query]);

  useEffect(() => {
    setCursor(0);
  }, [query]);

  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  const runAt = (index: number) => {
    const item = filtered[index];
    if (!item) return;
    onClose();
    item.run();
  };

  const onKeyDown = (event: ReactKeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      setCursor((value) => (filtered.length ? (value + 1) % filtered.length : 0));
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      setCursor((value) => (filtered.length ? (value - 1 + filtered.length) % filtered.length : 0));
    } else if (event.key === 'Enter') {
      event.preventDefault();
      runAt(cursor);
    } else if (event.key === 'Escape') {
      event.preventDefault();
      onClose();
    }
  };

  let lastGroup = '';

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-ink-950/70 px-4 pt-[10vh] backdrop-blur-[3px] sm:pt-[13vh]"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="命令面板"
        className="wb-rise w-full max-w-[620px] overflow-hidden rounded-[12px] border border-white/[0.14] bg-zone-track shadow-[0_40px_120px_-24px_rgba(0,0,0,.95)]"
      >
        <div className="flex items-center gap-3 border-b border-bone-100/[0.07] px-4 py-3">
          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-ember-400/25 bg-ember-400/[0.06] text-ember-300">
            <Command className="h-3.5 w-3.5" strokeWidth={1.5} />
          </span>
          <div className="hidden sm:block">
            <div className="font-mono text-[8px] tracking-[0.2em] text-ember-400/70">COMMAND DECK</div>
            <div className="mt-0.5 font-mono text-[8px] tracking-[0.12em] text-bone-500">命令面板</div>
          </div>
          <div className="ml-2 flex min-w-0 flex-1 items-center gap-2 rounded-[6px] border border-bone-100/[0.08] bg-white/[0.02] px-2.5">
            <Search className="h-3.5 w-3.5 shrink-0 text-bone-500" strokeWidth={1.5} />
            <input
              ref={inputRef}
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              onKeyDown={onKeyDown}
              placeholder="输入命令或步骤…"
              className="h-9 min-w-0 flex-1 bg-transparent text-[12px] text-bone-100 outline-none placeholder:text-bone-500/70"
            />
          </div>
          <button
            type="button"
            onClick={onClose}
            className="wb-focus flex h-7 w-7 items-center justify-center rounded text-bone-500 transition-colors hover:bg-white/[0.05] hover:text-bone-100"
            aria-label="关闭命令面板"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>

        <div className="max-h-[380px] overflow-y-auto py-1.5">
          {filtered.length === 0 && (
            <div className="px-4 py-10 text-center">
              <div className="font-mono text-[9px] tracking-[0.18em] text-bone-500">NO MATCHING SIGNAL</div>
              <div className="mt-2 text-[11px] text-bone-500">没有找到对应命令</div>
            </div>
          )}

          {filtered.map((item, index) => {
            const Icon = item.icon;
            const showGroup = item.group !== lastGroup;
            lastGroup = item.group;
            return (
              <div key={item.id}>
                {showGroup && (
                  <div className="px-4 pb-1 pt-3 font-mono text-[7.5px] tracking-[0.2em] text-bone-500/70">
                    {item.group}
                  </div>
                )}
                <button
                  type="button"
                  onMouseEnter={() => setCursor(index)}
                  onClick={() => runAt(index)}
                  className={cx(
                    'relative flex w-full items-center gap-3 px-4 py-2 text-left transition-colors',
                    index === cursor ? 'bg-ember-400/[0.07]' : 'hover:bg-white/[0.025]',
                  )}
                >
                  {index === cursor && (
                    <span className="absolute inset-y-1 left-0 w-px bg-ember-400" />
                  )}
                  <Icon
                    className={cx(
                      'h-3.5 w-3.5 shrink-0',
                      index === cursor ? 'text-ember-300' : 'text-bone-500',
                    )}
                    strokeWidth={1.5}
                  />
                  <span className="min-w-0 flex-1">
                    <span className="block text-[11.5px] leading-4 text-bone-200">{item.label}</span>
                    {item.detail && (
                      <span className="mt-0.5 block truncate font-mono text-[8px] tracking-[0.06em] text-bone-500/80">
                        {item.detail}
                      </span>
                    )}
                  </span>
                  {item.hint && (
                    <span className="rounded border border-bone-100/10 px-1.5 py-0.5 font-mono text-[8px] text-bone-500">
                      {item.hint}
                    </span>
                  )}
                  {index === cursor && <CornerDownLeft className="h-3 w-3 text-ember-400/60" />}
                </button>
              </div>
            );
          })}
        </div>

        <div className="flex items-center gap-4 border-t border-bone-100/[0.06] px-4 py-2 font-mono text-[8px] tracking-[0.1em] text-bone-500/80">
          <span>↑↓ 选择</span>
          <span>↵ 执行</span>
          <span>ESC 关闭</span>
          <span className={cx('ml-auto', online === false ? 'text-rust-300/70' : 'text-bone-500/50')}>
            {online === false ? '分析服务离线' : '真实服务 · 操作直接生效'}
          </span>
        </div>
      </div>
    </div>
  );
}
