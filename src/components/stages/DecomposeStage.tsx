import { useState } from 'react';
import { ArrowRight, Clock, Layers, MapPin, Quote, RefreshCw, Users } from 'lucide-react';
import { StageFrame } from '@/components/shell/StageFrame';
import { Card, StatCard } from './shared';
import { Avatar, EmptyState } from '@/components/common/bits';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { cx } from '@/components/ui/utils';
import { useDramaStore } from '@/stores/useDramaStore';
import type { DramaProject } from '@/types/drama';

const confidenceTone = (v: number) => (v >= 0.9 ? 'success' : v >= 0.8 ? 'brand' : 'warn') as 'success' | 'brand' | 'warn';
const confidenceBar = (v: number) => (v >= 0.9 ? 'bg-emerald-400' : v >= 0.8 ? 'bg-brand-400' : 'bg-amber-400');

export function DecomposeStage({ project }: { project: DramaProject }) {
  const selectedSceneId = useDramaStore((s) => s.selectedSceneId);
  const selectScene = useDramaStore((s) => s.selectScene);
  const selectChapter = useDramaStore((s) => s.selectChapter);
  const setStage = useDramaStore((s) => s.setStage);
  const showToast = useDramaStore((s) => s.showToast);
  const [chapterFilter, setChapterFilter] = useState<string | null>(null);

  const filteredScenes = chapterFilter ? project.scenes.filter((s) => s.chapterId === chapterFilter) : project.scenes;
  const selected = project.scenes.find((s) => s.id === selectedSceneId) ?? filteredScenes[0];
  const beatCount = project.scenes.reduce((n, s) => n + s.beats.length, 0);
  const avgConfidence = project.scenes.length
    ? project.scenes.reduce((n, s) => n + s.confidence, 0) / project.scenes.length
    : 0;

  return (
    <StageFrame
      stage="decompose"
      project={project}
      actions={
        <Button
          variant="secondary"
          size="sm"
          icon={<RefreshCw />}
          onClick={() => showToast('已提交重新拆解任务（演示），完成后旧版本会保留为快照', 'info')}
        >
          重新拆解
        </Button>
      }
    >
      <div className="mb-3 grid grid-cols-2 gap-2 lg:grid-cols-4">
        <StatCard label="场景" value={project.scenes.length} sub={`覆盖 ${new Set(project.scenes.map((s) => s.chapterId)).size} 章`} icon={<Layers />} />
        <StatCard label="节拍" value={beatCount} sub="动作 / 对白 / 旁白" icon={<Quote />} />
        <StatCard
          label="平均置信度"
          value={`${Math.round(avgConfidence * 100)}%`}
          sub="低于 80% 需人工复核"
          icon={<ArrowRight />}
          tone={avgConfidence >= 0.85 ? 'success' : 'warn'}
        />
        <StatCard label="引用覆盖" value="100%" sub="每条场景都有原文依据" icon={<Layers />} tone="brand" />
      </div>

      <div className="grid items-start gap-3 lg:grid-cols-[200px_minmax(0,1fr)]">
        <Card title="按章节筛选" subtitle="点击场景可回看引用" bodyClassName="p-1.5">
          <button
            type="button"
            onClick={() => setChapterFilter(null)}
            className={cx(
              'flex w-full items-center justify-between rounded-[9px] px-2.5 py-2 text-left text-[12px] transition',
              chapterFilter === null ? 'bg-brand-50 font-medium text-brand-700' : 'text-slate-600 hover:bg-slate-50',
            )}
          >
            <span>全部章节</span>
            <span className="font-mono text-[10px] text-slate-400">{project.scenes.length}</span>
          </button>
          {project.chapters.map((c) => {
            const count = project.scenes.filter((s) => s.chapterId === c.id).length;
            return (
              <button
                key={c.id}
                type="button"
                onClick={() => {
                  setChapterFilter(c.id);
                  selectChapter(c.id);
                }}
                className={cx(
                  'flex w-full items-center gap-2 rounded-[9px] px-2.5 py-2 text-left transition',
                  chapterFilter === c.id ? 'bg-brand-50' : 'hover:bg-slate-50',
                )}
              >
                <span className={cx('font-mono text-[9.5px]', chapterFilter === c.id ? 'text-brand-400' : 'text-slate-300')}>
                  {String(c.index).padStart(2, '0')}
                </span>
                <span className={cx('min-w-0 flex-1 truncate text-[11.5px]', chapterFilter === c.id ? 'font-medium text-brand-700' : 'text-slate-600')}>
                  {c.title.replace(/^第.+?章\s*/, '')}
                </span>
                <span className="font-mono text-[9.5px] text-slate-400">{count}</span>
              </button>
            );
          })}
        </Card>

        <div className="space-y-3">
          {filteredScenes.length === 0 ? (
            <EmptyState
              icon={<Layers />}
              title="还没有拆出场景"
              description="从导入的小说中切分章节，再运行结构拆解。每条场景都必须带原文引用。"
              action={
                <Button size="sm" className="mt-1" onClick={() => setStage('ingest')}>
                  返回导入
                </Button>
              }
            />
          ) : (
            <>
              <div className="rounded-[12px] border border-slate-200/80 bg-white px-3 py-2.5 shadow-sm">
                <div className="mb-2 flex items-center justify-between">
                  <span className="text-[10.5px] font-semibold uppercase tracking-[0.14em] text-slate-400">场景序列</span>
                  <span className="text-[10px] text-slate-400">颜色 = 拆解置信度</span>
                </div>
                <div className="flex items-stretch gap-1">
                  {filteredScenes.map((s) => (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => selectScene(s.id)}
                      title={`${s.title} · ${Math.round(s.confidence * 100)}%`}
                      className={cx(
                        'group relative h-7 min-w-0 flex-1 overflow-hidden rounded-[5px] transition',
                        s.id === selected?.id ? 'ring-2 ring-brand-400 ring-offset-1' : 'opacity-80 hover:opacity-100',
                      )}
                    >
                      <span className={cx('block h-full w-full', confidenceBar(s.confidence))} />
                      <span className="absolute inset-0 flex items-center justify-center text-[9px] font-semibold text-white/90">
                        {String(s.index).padStart(2, '0')}
                      </span>
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-2">
                {filteredScenes.map((scene) => {
                  const active = scene.id === selected?.id;
                  const chars = scene.characterIds
                    .map((id) => project.characters.find((c) => c.id === id))
                    .filter(Boolean);
                  return (
                    <button
                      key={scene.id}
                      type="button"
                      onClick={() => selectScene(scene.id)}
                      className={cx(
                        'block w-full rounded-[12px] border bg-white p-3 text-left shadow-sm transition',
                        active ? 'border-brand-300 ring-2 ring-brand-500/10' : 'border-slate-200/80 hover:border-slate-300',
                      )}
                    >
                      <div className="flex items-start gap-2.5">
                        <span className={cx('mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-[7px] font-mono text-[10px]', active ? 'bg-brand-100 text-brand-600' : 'bg-slate-100 text-slate-400')}>
                          {String(scene.index).padStart(2, '0')}
                        </span>
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="text-[13px] font-semibold text-slate-700">{scene.title}</span>
                            <Badge tone={confidenceTone(scene.confidence)}>{Math.round(scene.confidence * 100)}%</Badge>
                            <span className="text-[10px] text-slate-400">{scene.beats.length} 节拍</span>
                          </div>
                          <div className="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[10.5px] text-slate-400">
                            <span className="inline-flex items-center gap-0.5"><MapPin className="h-2.5 w-2.5" />{scene.location}</span>
                            <span className="inline-flex items-center gap-0.5"><Clock className="h-2.5 w-2.5" />{scene.timeOfDay} · {scene.indoor ? '内景' : '外景'}</span>
                            <span className="inline-flex items-center gap-0.5"><Users className="h-2.5 w-2.5" />{chars.length} 人</span>
                          </div>
                          <p className="mt-1.5 line-clamp-2 text-[11.5px] leading-relaxed text-slate-500">{scene.summary}</p>
                          <div className="mt-2 flex items-center gap-2 rounded-[7px] bg-amber-50/60 px-2 py-1">
                            <Quote className="h-2.5 w-2.5 shrink-0 text-amber-400" />
                            <span className="truncate text-[10.5px] text-amber-900/70">{scene.sourceQuote}</span>
                          </div>
                        </div>
                        <div className="flex shrink-0 -space-x-1.5">
                          {chars.slice(0, 3).map((c) => c && <Avatar key={c.id} character={c} size={20} />)}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </>
          )}
        </div>
      </div>
    </StageFrame>
  );
}
