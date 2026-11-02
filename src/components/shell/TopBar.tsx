import {
  AlertTriangle,
  CheckCircle2,
  ChevronLeft,
  CloudUpload,
  Command,
  Film,
  Loader2,
  PanelRight,
  Sparkles,
} from 'lucide-react';
import { IconButton } from '@/components/ui/IconButton';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { formatClock } from '@/components/common/bits';
import { useDramaStore } from '@/stores/useDramaStore';
import { ASPECT_LABEL, FORMAT_LABEL, type DramaProject } from '@/types/drama';
import { cx } from '@/components/ui/utils';

export function TopBar({
  project,
  rightOpen,
  onBack,
  onOpenPalette,
  onToggleAgent,
  onToggleRight,
}: {
  project: DramaProject;
  rightOpen: boolean;
  onBack: () => void;
  onOpenPalette: () => void;
  onToggleAgent: () => void;
  onToggleRight: () => void;
}) {
  const saveStatus = useDramaStore((s) => s.saveStatus);
  const lastSavedAt = useDramaStore((s) => s.lastSavedAt);
  const save = useDramaStore((s) => s.save);

  const saveView = (() => {
    if (saveStatus === 'saving') {
      return (
        <span className="inline-flex items-center gap-1.5 text-slate-400">
          <Loader2 className="h-3.5 w-3.5 animate-spin" /> 保存中
        </span>
      );
    }
    if (saveStatus === 'dirty') {
      return (
        <button
          type="button"
          onClick={save}
          className="inline-flex items-center gap-1.5 rounded-md px-1.5 py-1 text-amber-600 hover:bg-amber-50"
          title="立即保存（Ctrl/⌘ + S）"
        >
          <CloudUpload className="h-3.5 w-3.5" /> 未保存
        </button>
      );
    }
    if (saveStatus === 'error') {
      return (
        <button type="button" onClick={save} className="inline-flex items-center gap-1.5 text-rose-500 hover:underline">
          <AlertTriangle className="h-3.5 w-3.5" /> 保存失败，重试
        </button>
      );
    }
    return (
      <span className="inline-flex items-center gap-1.5 text-slate-400" title={lastSavedAt ? `上次保存 ${formatClock(lastSavedAt)}` : undefined}>
        <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500" />
        {lastSavedAt ? `${formatClock(lastSavedAt)} 已保存` : '已保存'}
      </span>
    );
  })();

  return (
    <header
      className="flex flex-shrink-0 items-center gap-2 border-b border-slate-200/80 bg-white/90 px-3 backdrop-blur"
      style={{ height: 'var(--topbar-h)' }}
    >
      <div className="flex items-center gap-1.5 pr-1">
        <span className="flex h-7 w-7 items-center justify-center rounded-[9px] bg-gradient-to-br from-brand-500 to-violet-600 text-white shadow-sm">
          <Film className="h-4 w-4" />
        </span>
        <span className="hidden text-[13px] font-semibold tracking-tight text-slate-800 lg:inline">novels-drama</span>
      </div>

      <span className="h-5 w-px bg-slate-200" />

      <IconButton icon={<ChevronLeft />} title="返回项目库" onClick={onBack} />

      <div className="flex min-w-0 items-center gap-2">
        <button
          type="button"
          onClick={onBack}
          className="max-w-[190px] truncate rounded-md px-1 text-[13.5px] font-semibold text-slate-800 hover:bg-slate-100 sm:max-w-[280px]"
          title="返回项目库"
        >
          {project.title}
        </button>
        <Badge tone="neutral" className="hidden sm:inline-flex">
          {FORMAT_LABEL[project.format]}
        </Badge>
        <span className="hidden text-[11.5px] text-slate-400 md:inline">
          {project.genre} · {ASPECT_LABEL[project.aspectRatio]} · {project.episodeCount} 集
        </span>
      </div>

      <span className="flex-1" />

      <span className="hidden items-center gap-1 text-[11.5px] sm:inline-flex">{saveView}</span>

      <button
        type="button"
        onClick={onOpenPalette}
        className="hidden h-7 items-center gap-1.5 rounded-[9px] border border-slate-200 bg-slate-50 px-2 text-[12px] text-slate-400 transition hover:border-slate-300 hover:bg-white hover:text-slate-500 md:inline-flex"
        title="打开命令面板"
      >
        <Command className="h-3.5 w-3.5" />
        搜索或跳转
        <kbd className="rounded border border-slate-200 bg-white px-1 font-mono text-[10px] text-slate-400">⌘K</kbd>
      </button>

      <Button
        variant="soft"
        size="sm"
        icon={<Sparkles />}
        onClick={onToggleAgent}
        className={cx('hidden sm:inline-flex')}
      >
        助手
      </Button>

      <IconButton
        icon={<PanelRight />}
        title={rightOpen ? '收起侧栏' : '展开侧栏'}
        onClick={onToggleRight}
        variant={rightOpen ? 'ghost' : 'secondary'}
        className={rightOpen ? 'bg-slate-100 text-slate-700' : undefined}
      />
    </header>
  );
}
