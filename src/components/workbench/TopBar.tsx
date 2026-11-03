import { useEffect, useRef, useState } from 'react';
import {
  Aperture,
  ChevronDown,
  Command,
  FolderOpen,
  PanelRightClose,
  PanelRightOpen,
  Plus,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react';
import { cx } from '@/components/ui/utils';
import type { ModelConfig } from '@/services/dramaApi';
import type { LocalProjectIndex } from '@/services/localProjectStore';
import { formatChars } from './characterMeta';
import type { ProjectBrief } from './pipeline';

const ANALYSIS_LABEL: Record<string, string> = {
  none: '待分析',
  running: '分析中',
  ready: '已分析',
  'ready-with-errors': '部分完成',
  failed: '分析失败',
  cancelled: '已取消',
  interrupted: '已中断',
};

interface TopBarProps {
  project: ProjectBrief;
  projects: LocalProjectIndex[];
  activeProjectId: string | null;
  config: ModelConfig | null;
  online: boolean | null;
  inspectorOpen: boolean;
  onToggleInspector: () => void;
  onOpenPalette: () => void;
  onOpenModels: () => void;
  onOpenImport: () => void;
  onCreateProject: () => void;
  onSelectProject: (projectId: string) => void;
  onOpenLocalFolder: () => void;
  onRemoveProject: (projectId: string) => void;
}

export function TopBar({
  project,
  projects,
  activeProjectId,
  config,
  online,
  inspectorOpen,
  onToggleInspector,
  onOpenPalette,
  onOpenModels,
  onOpenImport,
  onCreateProject,
  onSelectProject,
  onOpenLocalFolder,
  onRemoveProject,
}: TopBarProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!menuOpen) return;
    const onPointer = (event: MouseEvent) => {
      if (!menuRef.current?.contains(event.target as Node)) setMenuOpen(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setMenuOpen(false);
    };
    window.addEventListener('mousedown', onPointer);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('mousedown', onPointer);
      window.removeEventListener('keydown', onKey);
    };
  }, [menuOpen]);

  const modelReady = Boolean(config?.configured);
  const profileLabel = config?.activeProfile === 'private' ? 'PRIV' : 'PUB';
  const modelLabel =
    online === false ? '服务离线' : modelReady ? `${profileLabel} · ${config!.model}` : '模型未配置';

  return (
    <header className="relative z-20 flex h-16 min-w-0 shrink-0 items-center gap-3 border-b border-white/[0.09] bg-zone-deck px-4 shadow-[0_16px_30px_-28px_rgba(0,0,0,.95)] sm:px-5">
      <span
        aria-hidden
        className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-white/[0.08] to-transparent"
      />
      <div className="flex min-w-0 items-center gap-3">
        <div className="relative flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-ember-400/30 bg-ember-400/[0.055] text-ember-300">
          <Aperture className="h-[18px] w-[18px]" strokeWidth={1.25} />
          <span className="absolute inset-[-5px] rounded-full border border-ember-400/10" />
          <span className="absolute -right-0.5 -top-0.5 h-1 w-1 rounded-full bg-ember-400 shadow-[0_0_8px_2px_rgba(230,179,94,.45)]" />
        </div>
        <div className="hidden min-w-0 sm:block">
          <div className="font-mono text-[9.5px] leading-none tracking-[0.28em] text-bone-200">
            NOVELS <span className="text-ember-400">/</span> DRAMA
          </div>
          <div className="mt-1.5 font-mono text-[8px] leading-none tracking-[0.18em] text-bone-500">
            小说改编工作台
          </div>
        </div>
      </div>

      <span className="mx-1 hidden h-6 w-px bg-bone-100/10 sm:block" />

      <div ref={menuRef} className="relative min-w-0">
        <button
          type="button"
          onClick={() => setMenuOpen((value) => !value)}
          aria-expanded={menuOpen}
          className="wb-focus group flex min-w-0 max-w-[42vw] items-center gap-2 rounded-[7px] px-2 py-1.5 text-left transition-colors hover:bg-white/[0.035] sm:max-w-none"
        >
          <span className="min-w-0">
            <span className="flex items-center gap-1.5">
              <span className="truncate font-display text-[14.5px] text-bone-100 transition-colors group-hover:text-bone-50">
                {project.title}
              </span>
              <ChevronDown
                className={cx(
                  'h-3 w-3 shrink-0 text-bone-500 transition-transform',
                  menuOpen && 'rotate-180',
                )}
              />
            </span>
            <span className="mt-0.5 flex items-center gap-1.5 font-mono text-[8.5px] tracking-[0.12em] text-bone-500">
              <span
                className={cx(
                  'h-1 w-1 rounded-full',
                  online === false ? 'bg-rust-400' : modelReady ? 'bg-jade-400/80' : 'bg-ember-400/70',
                )}
              />
              <span className="truncate">{project.subtitle}</span>
            </span>
          </span>
        </button>

        {menuOpen && (
          <div className="wb-rise absolute left-0 top-[calc(100%+9px)] z-50 w-[min(330px,calc(100vw-2rem))] overflow-hidden rounded-[9px] border border-white/[0.14] bg-zone-track shadow-[0_28px_80px_-24px_rgba(0,0,0,.98)]">
            <div className="flex items-center justify-between border-b border-white/[0.07] px-3.5 py-2.5">
              <span className="font-mono text-[8px] tracking-[0.18em] text-bone-500">PROJECTS</span>
              <span className="font-mono text-[7.5px] text-bone-500/70">{projects.length} 个</span>
            </div>
            <div className="max-h-[280px] overflow-y-auto py-1">
              {projects.length === 0 && (
                <div className="px-3.5 py-5 text-center">
                  <div className="font-mono text-[8px] tracking-[0.12em] text-bone-500">NO PROJECT</div>
                  <div className="mt-1.5 text-[10px] text-bone-500">导入原文时会自动创建项目</div>
                </div>
              )}
              {projects.map((item) => {
                const active = item.id === activeProjectId;
                const analysisLabel = ANALYSIS_LABEL[item.analysis?.status ?? 'none'] ?? '待分析';
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setMenuOpen(false);
                      onSelectProject(item.id);
                    }}
                    className={cx(
                      'flex w-full items-start gap-2.5 px-3.5 py-2 text-left transition-colors',
                      active ? 'bg-ember-400/[0.06]' : 'hover:bg-white/[0.03]',
                    )}
                  >
                    <span
                      className={cx(
                        'mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full',
                        active ? 'bg-ember-400' : item.analysis?.status === 'ready' ? 'bg-jade-400/70' : 'bg-bone-100/20',
                      )}
                    />
                    <span className="min-w-0 flex-1">
                      <span className="flex items-center gap-1.5">
                        <span className="truncate text-[10.5px] text-bone-200">{item.title}</span>
                        {active && (
                          <span className="rounded border border-ember-400/25 px-1 font-mono text-[6.5px] tracking-[0.1em] text-ember-300">
                            CURRENT
                          </span>
                        )}
                      </span>
                      <span className="mt-0.5 flex items-center gap-1.5 font-mono text-[7.5px] text-bone-500/80">
                        <span>
                          {item.source
                            ? `${item.source.chapterCount} 章 · ${formatChars(item.source.charCount)} 字`
                            : '无原文'}
                        </span>
                        <span>·</span>
                        <span className="truncate" title={item.folderName}>
                          {item.folderName || '文件夹丢失'}
                          {item.permission && item.permission !== 'granted' ? ' · 待授权' : ''}
                        </span>
                        <span>·</span>
                        <span
                          className={cx(
                            item.analysis?.status === 'ready' && 'text-jade-400/80',
                            item.analysis?.status === 'running' && 'text-ember-300/80',
                            item.analysis?.status === 'failed' && 'text-rust-300/80',
                          )}
                        >
                          {analysisLabel}
                        </span>
                      </span>
                    </span>
                  </button>
                );
              })}
            </div>
            <div className="grid grid-cols-2 gap-px border-t border-white/[0.07] bg-bone-100/[0.06]">
              <button
                type="button"
                onClick={() => {
                  setMenuOpen(false);
                  onOpenImport();
                }}
                className="wb-focus flex items-center justify-center gap-1.5 bg-zone-track py-2.5 font-mono text-[8px] tracking-[0.08em] text-bone-400 transition-colors hover:bg-white/[0.03] hover:text-bone-100"
              >
                <Upload className="h-3 w-3" /> 导入原文
              </button>
              <button
                type="button"
                onClick={() => {
                  setMenuOpen(false);
                  onCreateProject();
                }}
                className="wb-focus flex items-center justify-center gap-1.5 bg-zone-track py-2.5 font-mono text-[8px] tracking-[0.08em] text-bone-400 transition-colors hover:bg-white/[0.03] hover:text-bone-100"
              >
                <Plus className="h-3 w-3" /> 新建项目
              </button>
            </div>
            <div className="grid grid-cols-2 gap-px border-t border-white/[0.07] bg-bone-100/[0.06]">
              <button
                type="button"
                onClick={() => {
                  setMenuOpen(false);
                  onOpenLocalFolder();
                }}
                className="wb-focus flex items-center justify-center gap-1.5 bg-zone-track py-2.5 font-mono text-[8px] tracking-[0.08em] text-bone-400 transition-colors hover:bg-white/[0.03] hover:text-bone-100"
              >
                <FolderOpen className="h-3 w-3" /> 打开本地文件夹
              </button>
              <button
                type="button"
                disabled={!activeProjectId}
                onClick={() => {
                  if (!activeProjectId) return;
                  setMenuOpen(false);
                  onRemoveProject(activeProjectId);
                }}
                title="只从书架移除索引，不删除文件夹里的任何文件"
                className="wb-focus flex items-center justify-center gap-1.5 bg-zone-track py-2.5 font-mono text-[8px] tracking-[0.08em] text-bone-400 transition-colors hover:bg-white/[0.03] hover:text-rust-300 disabled:cursor-not-allowed disabled:opacity-40"
              >
                <Trash2 className="h-3 w-3" /> 从书架移除
              </button>
            </div>
          </div>
        )}
      </div>

      <div className="ml-auto flex shrink-0 items-center gap-1.5 sm:gap-2">
        <div className="mr-1 hidden items-center gap-2 rounded-full border border-bone-100/10 bg-white/[0.02] py-1 pl-2.5 pr-3 2xl:flex">
          <Sparkles className="h-3 w-3 text-ember-400/80" strokeWidth={1.5} />
          <span className="font-mono text-[8.5px] tracking-[0.2em] text-bone-400">PREVIS DECK</span>
          <span
            className={cx(
              'h-1 w-1 rounded-full',
              online === false ? 'bg-rust-400/80' : online ? 'bg-jade-400/80' : 'bg-bone-100/20',
            )}
          />
        </div>

        <button
          type="button"
          onClick={onOpenModels}
          title={
            config?.baseUrl
              ? `${config.activeProfile === 'private' ? '私有模型' : '公共大模型'} · ${config.baseUrl} · ${config.model}`
              : '配置文本模型'
          }
          className={cx(
            'wb-focus hidden h-8 max-w-[260px] items-center gap-2 rounded-[6px] border px-3 transition-colors md:flex',
            online === false
              ? 'border-rust-400/20 bg-rust-400/[0.035] hover:border-rust-400/35'
              : modelReady
                ? 'border-jade-400/18 bg-jade-400/[0.035] hover:border-jade-400/35'
                : 'border-ember-400/15 bg-ember-400/[0.035] hover:border-ember-400/30 hover:bg-ember-400/[0.07]',
          )}
        >
          <span
            className={cx(
              'h-1.5 w-1.5 shrink-0 rounded-full',
              online === false
                ? 'bg-rust-400/90'
                : modelReady
                  ? 'bg-jade-400/90'
                  : 'bg-ember-400/80 wb-pulse-soft',
            )}
          />
          <span
            className={cx(
              'truncate font-mono text-[9px] tracking-[0.1em]',
              online === false ? 'text-rust-300/80' : modelReady ? 'text-jade-200/80' : 'text-ember-200/80',
            )}
          >
            {modelLabel}
          </span>
        </button>

        <button
          type="button"
          onClick={onOpenPalette}
          className="wb-focus group flex h-8 items-center gap-2 rounded-[6px] border border-bone-100/10 bg-white/[0.02] px-2.5 text-bone-400 transition-colors hover:border-bone-100/20 hover:text-bone-100"
          aria-label="打开命令面板"
        >
          <Command className="h-3.5 w-3.5" strokeWidth={1.5} />
          <span className="hidden font-mono text-[9px] tracking-[0.12em] lg:inline">K</span>
        </button>

        <button
          type="button"
          onClick={onToggleInspector}
          className={cx(
            'wb-focus flex h-8 w-8 items-center justify-center rounded-[6px] border transition-colors',
            inspectorOpen
              ? 'border-ember-400/25 bg-ember-400/[0.06] text-ember-300'
              : 'border-bone-100/10 bg-white/[0.02] text-bone-500 hover:text-bone-100',
          )}
          aria-label={inspectorOpen ? '收起检视器' : '展开检视器'}
          title={inspectorOpen ? '收起检视器 [ ' : '展开检视器 [ '}
        >
          {inspectorOpen ? (
            <PanelRightClose className="h-4 w-4" strokeWidth={1.5} />
          ) : (
            <PanelRightOpen className="h-4 w-4" strokeWidth={1.5} />
          )}
        </button>
      </div>
    </header>
  );
}
