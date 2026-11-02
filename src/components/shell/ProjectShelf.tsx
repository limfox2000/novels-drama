import { useState } from 'react';
import { ArrowRight, Clapperboard, Film, Plus, Sparkles } from 'lucide-react';
import { Badge, StatusDot } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { timeAgo } from '@/components/common/bits';
import { cx } from '@/components/ui/utils';
import { useDramaStore } from '@/stores/useDramaStore';
import { ASPECT_LABEL, FORMAT_LABEL, STAGES, STAGE_STATUS_LABEL, type DramaProject, type StageStatus } from '@/types/drama';
import { NewProjectDialog } from './NewProjectDialog';

const STAGE_BAR: Record<StageStatus, string> = {
  locked: 'bg-slate-200',
  draft: 'bg-brand-300',
  reviewing: 'bg-amber-400',
  approved: 'bg-emerald-400',
  stale: 'bg-rose-400',
};

function ProjectCard({ project, onOpen }: { project: DramaProject; onOpen: () => void }) {
  const approved = STAGES.filter((s) => project.stages[s.id].status === 'approved').length;
  return (
    <button
      type="button"
      onClick={onOpen}
      className="nv-in group flex flex-col overflow-hidden rounded-[16px] border border-slate-200/80 bg-white text-left shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:border-slate-300 hover:shadow-float focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-brand-500/20"
    >
      <div
        className="relative aspect-[16/9] w-full overflow-hidden"
        style={{ background: `linear-gradient(140deg, ${project.cover[0]}, ${project.cover[1]})` }}
      >
        <div
          aria-hidden
          className="absolute inset-0 opacity-25"
          style={{ backgroundImage: 'repeating-linear-gradient(115deg, rgba(255,255,255,.22) 0 1px, transparent 1px 18px)' }}
        />
        <div aria-hidden className="absolute -right-8 -top-10 h-32 w-32 rounded-full bg-white/30 blur-2xl" />
        <div className="absolute inset-x-0 top-0 flex items-center justify-between p-3">
          <span className="rounded-full bg-black/20 px-2 py-0.5 text-[10.5px] font-medium text-white/90 backdrop-blur-sm">
            {FORMAT_LABEL[project.format]}
          </span>
          {project.demo && (
            <span className="inline-flex items-center gap-1 rounded-full bg-white/15 px-2 py-0.5 text-[10px] text-white/80 backdrop-blur-sm">
              <Sparkles className="h-2.5 w-2.5" /> 演示
            </span>
          )}
        </div>
        <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/45 to-transparent px-3 pb-2.5 pt-8">
          <div className="text-[18px] font-semibold tracking-wide text-white">{project.title}</div>
          <div className="mt-0.5 text-[10.5px] text-white/70">
            {project.genre} · {ASPECT_LABEL[project.aspectRatio]} · {project.episodeCount} 集
          </div>
        </div>
      </div>

      <div className="flex flex-1 flex-col px-3.5 pb-3.5 pt-3">
        <p className="line-clamp-2 min-h-[34px] text-[12px] leading-relaxed text-slate-500">
          {project.logline || '还没有简介。'}
        </p>

        <div className="mt-3 flex items-center gap-1">
          {STAGES.map((stage) => (
            <span
              key={stage.id}
              title={`${stage.label} · ${STAGE_STATUS_LABEL[project.stages[stage.id].status]}`}
              className={cx('h-1 flex-1 rounded-full', STAGE_BAR[project.stages[stage.id].status])}
            />
          ))}
        </div>

        <div className="mt-2 flex items-center justify-between text-[10.5px] text-slate-400">
          <span>
            {approved}/{STAGES.length} 阶段 · {project.scenes.length} 场 · {project.characters.length} 人
          </span>
          <span>{timeAgo(project.updatedAt)}</span>
        </div>

        <div className="mt-3 flex items-center justify-between border-t border-slate-100 pt-2.5">
          <span className="font-mono text-[10px] text-slate-300">rev.{project.revision}</span>
          <span className="inline-flex items-center gap-1 text-[11.5px] font-medium text-brand-600 opacity-0 transition-opacity group-hover:opacity-100">
            打开工作台 <ArrowRight className="h-3 w-3" />
          </span>
        </div>
      </div>
    </button>
  );
}

export function ProjectShelf() {
  const projects = useDramaStore((s) => s.projects);
  const openProject = useDramaStore((s) => s.openProject);
  const [newOpen, setNewOpen] = useState(false);

  return (
    <div className="h-full overflow-y-auto bg-slate-50">
      <header className="sticky top-0 z-10 flex h-14 items-center gap-2 border-b border-slate-200/80 bg-white/85 px-4 backdrop-blur">
        <span className="flex h-7 w-7 items-center justify-center rounded-[9px] bg-gradient-to-br from-brand-500 to-violet-600 text-white shadow-sm">
          <Film className="h-4 w-4" />
        </span>
        <span className="text-[13px] font-semibold tracking-tight text-slate-800">novels-drama</span>
        <span className="hidden text-[11px] text-slate-400 sm:inline">小说 → 剧本 → 分镜 → 成片</span>
        <span className="flex-1" />
        <span className="hidden items-center gap-1.5 rounded-full border border-slate-200 bg-white px-2 py-1 text-[10.5px] text-slate-400 sm:inline-flex">
          <StatusDot tone="warn" />
          本地演示数据
        </span>
        <Button variant="primary" size="sm" icon={<Plus />} onClick={() => setNewOpen(true)}>
          新建项目
        </Button>
      </header>

      <div className="mx-auto max-w-6xl px-4 pb-16 pt-10 sm:px-6">
        <div className="flex flex-wrap items-end justify-between gap-6">
          <div className="max-w-xl">
            <div className="inline-flex items-center gap-1.5 rounded-full border border-brand-100 bg-brand-50 px-2.5 py-1 text-[10px] font-semibold uppercase tracking-[0.16em] text-brand-600">
              <Clapperboard className="h-3 w-3" />
              Novel to motion
            </div>
            <h1 className="mt-3 text-[30px] font-semibold leading-[1.2] tracking-tight text-slate-800 sm:text-[34px]">
              把小说，拆成可拍的镜头。
            </h1>
            <p className="mt-2.5 max-w-lg text-[13px] leading-relaxed text-slate-500">
              原文作为不可变 Canon 层，逐级拆出场景、人物、剧本与分镜。每一步都可回溯、可审核、可重跑。
            </p>
            <div className="mt-4 flex flex-wrap items-center gap-2">
              <Button variant="primary" size="md" icon={<Plus />} onClick={() => setNewOpen(true)}>
                从一本小说开始
              </Button>
              {projects[0] && (
                <Button variant="secondary" size="md" icon={<Sparkles />} onClick={() => openProject(projects[0].id)}>
                  打开演示项目
                </Button>
              )}
            </div>
          </div>

          <div className="grid grid-cols-3 gap-2 text-center">
            {[
              { value: projects.length, label: '项目' },
              { value: STAGES.length, label: '制作阶段' },
              { value: projects.reduce((n, p) => n + p.scenes.length, 0), label: '已拆场景' },
            ].map((s) => (
              <div key={s.label} className="min-w-[76px] rounded-[12px] border border-slate-200/80 bg-white px-3 py-2.5">
                <div className="text-[20px] font-semibold tabular-nums text-slate-700">{s.value}</div>
                <div className="mt-0.5 text-[10.5px] text-slate-400">{s.label}</div>
              </div>
            ))}
          </div>
        </div>

        <div className="mt-9 flex items-center justify-between">
          <h2 className="text-[13px] font-semibold text-slate-700">项目库</h2>
          <span className="text-[11px] text-slate-400">{projects.length} 个项目 · 按最近更新</span>
        </div>

        <div className="mt-3 grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {projects.map((p) => (
            <ProjectCard key={p.id} project={p} onOpen={() => openProject(p.id)} />
          ))}

          <button
            type="button"
            onClick={() => setNewOpen(true)}
            className="flex min-h-[260px] flex-col items-center justify-center gap-2 rounded-[16px] border border-dashed border-slate-300 bg-white/50 text-slate-400 transition hover:border-brand-300 hover:bg-brand-50/40 hover:text-brand-500"
          >
            <span className="flex h-9 w-9 items-center justify-center rounded-full border border-slate-200 bg-white">
              <Plus className="h-4 w-4" />
            </span>
            <span className="text-[12.5px] font-medium">新建项目</span>
            <span className="text-[10.5px] text-slate-400">导入小说，建立 Canon 层</span>
          </button>
        </div>

        <div className="mt-10 flex flex-wrap items-center justify-between gap-2 border-t border-slate-200/80 pt-4 text-[11px] text-slate-400">
          <span className="inline-flex items-center gap-1.5">
            <Badge tone="neutral">框架阶段</Badge>
            数据为本地演示，交互与阶段门禁已可完整走通
          </span>
          <span>novels-drama · HCI framework</span>
        </div>
      </div>

      {newOpen && <NewProjectDialog onClose={() => setNewOpen(false)} />}
    </div>
  );
}
