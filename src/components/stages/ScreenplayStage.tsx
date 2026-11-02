import { useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Clock,
  Download,
  FileText,
  MessageSquare,
  Pencil,
  Quote,
  Wand2,
} from 'lucide-react';
import { StageFrame } from '@/components/shell/StageFrame';
import { Card, EpisodeTabs, StatCard } from './shared';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { cx } from '@/components/ui/utils';
import { useDramaStore } from '@/stores/useDramaStore';
import type { DramaProject, Scene } from '@/types/drama';

function EditableLine({
  text,
  onCommit,
  className,
}: {
  text: string;
  onCommit: (next: string) => void;
  className?: string;
}) {
  return (
    <div
      role="textbox"
      aria-label="剧本内容"
      contentEditable
      suppressContentEditableWarning
      className={cx('editable whitespace-pre-wrap px-1 py-0.5', className)}
      onBlur={(e) => {
        const next = e.currentTarget.textContent?.trim() ?? '';
        if (next && next !== text) onCommit(next);
      }}
    >
      {text}
    </div>
  );
}

function ScriptPage({ project, scene, index, total }: { project: DramaProject; scene: Scene; index: number; total: number }) {
  const updateBeat = useDramaStore((s) => s.updateBeat);
  const showToast = useDramaStore((s) => s.showToast);
  const episode = project.episodes.find((e) => e.id === scene.episodeId);
  const dialogueCount = scene.beats.filter((b) => b.type === 'dialogue' || b.type === 'voiceover').length;

  return (
    <div className="rounded-[14px] border border-slate-200/80 bg-white shadow-sm">
      <div className="flex flex-wrap items-center gap-2 border-b border-slate-100 px-5 py-2.5">
        <span className="inline-flex items-center gap-1 text-[11px] text-slate-400">
          <FileText className="h-3 w-3" />
          《{project.title}》 · {episode ? `E${String(episode.index).padStart(2, '0')} ${episode.title}` : '未分集'}
        </span>
        <Badge tone="neutral">{scene.indoor ? '内景' : '外景'} · {scene.timeOfDay}</Badge>
        <span className="ml-auto inline-flex items-center gap-1 text-[10px] text-slate-400">
          <Pencil className="h-2.5 w-2.5" /> 点击正文可直接修改
        </span>
      </div>

      <div className="bg-[#fffdfb] px-6 py-7 sm:px-12 sm:py-9">
        <div className="script-page mx-auto max-w-[620px] text-slate-700">
          <div className="border-b border-slate-200 pb-3">
            <div className="text-[10px] font-semibold uppercase tracking-[0.18em] text-slate-400">
              SCENE {String(scene.index).padStart(2, '0')} · {index + 1} / {total}
            </div>
            <div className="mt-1.5 text-[15px] font-semibold tracking-wide text-slate-800">
              {scene.indoor ? '内景' : '外景'} · {scene.location} · {scene.timeOfDay}
            </div>
          </div>

          <div className="mt-5 space-y-2">
            {scene.beats.map((beat) => {
              const speaker = beat.characterId ? project.characters.find((c) => c.id === beat.characterId) : null;
              if (beat.type === 'dialogue' || beat.type === 'voiceover') {
                return (
                  <div key={beat.id} className="py-1.5">
                    <div className="mb-0.5 text-center text-[11px] font-semibold uppercase tracking-[0.16em] text-slate-500">
                      {beat.type === 'voiceover' ? '旁白' : speaker?.name ?? '未知'}
                    </div>
                    <EditableLine
                      text={beat.text}
                      className="mx-auto max-w-[78%] text-center text-[14.5px] leading-[1.9] text-slate-700"
                      onCommit={(next) => updateBeat(scene.id, beat.id, { text: next })}
                    />
                  </div>
                );
              }
              return (
                <EditableLine
                  key={beat.id}
                  text={beat.text}
                  className="text-[13.5px] leading-[1.95] text-slate-600"
                  onCommit={(next) => updateBeat(scene.id, beat.id, { text: next })}
                />
              );
            })}
          </div>

          <div className="mt-8 flex items-center gap-2 text-[10px] uppercase tracking-[0.22em] text-slate-300">
            <span className="h-px flex-1 bg-slate-200" />
            END OF SCENE
            <span className="h-px flex-1 bg-slate-200" />
          </div>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2 border-t border-slate-100 px-5 py-2.5">
        <span className="inline-flex items-center gap-1 text-[10.5px] text-slate-400">
          <MessageSquare className="h-3 w-3" /> {dialogueCount} 条对白
        </span>
        <span className="inline-flex items-center gap-1 text-[10.5px] text-slate-400">
          <Clock className="h-3 w-3" /> 约 {Math.max(15, scene.beats.length * 7)} 秒
        </span>
        <span className="flex-1" />
        <button
          type="button"
          onClick={() => showToast('已复制场景文本（演示）', 'ok')}
          className="text-[11px] text-slate-400 hover:text-slate-600"
        >
          复制场景
        </button>
        <Button size="sm" variant="soft" icon={<Wand2 />} onClick={() => showToast('已请求助手润色本场对白（演示）', 'info')}>
          润色对白
        </Button>
      </div>

      <div className="mx-5 mb-4 mt-1 rounded-[9px] border border-amber-100 bg-amber-50/50 px-2.5 py-2">
        <div className="flex items-start gap-1.5 text-[10.5px] leading-relaxed text-amber-900/70">
          <Quote className="mt-0.5 h-2.5 w-2.5 shrink-0 text-amber-400" />
          原文依据：{scene.sourceQuote}
        </div>
      </div>
    </div>
  );
}

export function ScreenplayStage({ project }: { project: DramaProject }) {
  const selectedSceneId = useDramaStore((s) => s.selectedSceneId);
  const selectScene = useDramaStore((s) => s.selectScene);
  const setStage = useDramaStore((s) => s.setStage);
  const showToast = useDramaStore((s) => s.showToast);
  const [episodeOverride, setEpisodeOverride] = useState<string | null>(null);

  const selectedScene = project.scenes.find((s) => s.id === selectedSceneId);
  const episodeId = episodeOverride ?? selectedScene?.episodeId ?? project.episodes[0]?.id ?? null;
  const episode = project.episodes.find((e) => e.id === episodeId);
  const episodeScenes = project.scenes.filter((s) => s.episodeId === episodeId);
  const scene = episodeScenes.find((s) => s.id === selectedSceneId) ?? episodeScenes[0];
  const sceneIndex = scene ? episodeScenes.findIndex((s) => s.id === scene.id) : -1;

  const dialogueCount = episodeScenes.reduce(
    (n, s) => n + s.beats.filter((b) => b.type === 'dialogue' || b.type === 'voiceover').length,
    0,
  );
  const estimated = episodeScenes.reduce((n, s) => n + Math.max(15, s.beats.length * 7), 0);

  const jumpScene = (delta: number) => {
    const next = episodeScenes[sceneIndex + delta];
    if (next) selectScene(next.id);
  };

  return (
    <StageFrame
      stage="screenplay"
      project={project}
      actions={
        <>
          <Button
            variant="secondary"
            size="sm"
            icon={<Download />}
            onClick={() => showToast('已导出当前分集剧本（演示）', 'info')}
          >
            导出
          </Button>
          <Button variant="soft" size="sm" icon={<Wand2 />} onClick={() => setStage('storyboard')}>
            转分镜
          </Button>
        </>
      }
    >
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <EpisodeTabs
          project={project}
          value={episodeId}
          onChange={(id) => {
            setEpisodeOverride(id);
            const first = project.scenes.find((s) => s.episodeId === id);
            if (first) selectScene(first.id);
          }}
        />
        <span className="flex-1" />
        {episode && (
          <span className="rounded-full bg-amber-50 px-2.5 py-1 text-[10.5px] text-amber-700">
            钩子 · {episode.hook}
          </span>
        )}
      </div>

      <div className="mb-3 grid grid-cols-2 gap-2 lg:grid-cols-4">
        <StatCard label="本集场景" value={episodeScenes.length} sub={episode?.title ?? '—'} icon={<FileText />} />
        <StatCard label="对白 / 旁白" value={dialogueCount} sub="可逐条编辑" icon={<MessageSquare />} tone="brand" />
        <StatCard label="预计时长" value={`${estimated}s`} sub={`目标 ${episode?.targetSec ?? 90}s`} icon={<Clock />} tone={estimated > (episode?.targetSec ?? 90) ? 'warn' : 'success'} />
        <StatCard label="原文引用" value={`${episodeScenes.filter((s) => s.sourceQuote).length}/${episodeScenes.length}`} sub="每场均可回溯" icon={<Quote />} />
      </div>

      <div className="grid items-start gap-3 lg:grid-cols-[220px_minmax(0,1fr)]">
        <Card title="场景大纲" subtitle={episode ? `E${String(episode.index).padStart(2, '0')} · ${episode.title}` : '未分集'} bodyClassName="p-1.5">
          {episodeScenes.map((s) => {
            const active = s.id === scene?.id;
            return (
              <button
                key={s.id}
                type="button"
                onClick={() => selectScene(s.id)}
                className={cx(
                  'w-full rounded-[9px] px-2.5 py-2 text-left transition',
                  active ? 'bg-brand-50' : 'hover:bg-slate-50',
                )}
              >
                <div className="flex items-center gap-2">
                  <span className={cx('font-mono text-[9.5px]', active ? 'text-brand-400' : 'text-slate-300')}>
                    {String(s.index).padStart(2, '0')}
                  </span>
                  <span className={cx('min-w-0 flex-1 truncate text-[11.5px] font-medium', active ? 'text-brand-700' : 'text-slate-600')}>
                    {s.title}
                  </span>
                </div>
                <div className="mt-0.5 pl-[22px] text-[9.5px] text-slate-400">
                  {s.timeOfDay} · {s.beats.length} 节拍
                </div>
              </button>
            );
          })}
          {episodeScenes.length === 0 && (
            <div className="px-2 py-6 text-center text-[11px] text-slate-400">本集还没有场景。</div>
          )}
          <button
            type="button"
            onClick={() => showToast('场景拆分在「结构拆解」阶段完成', 'info')}
            className="mt-1 w-full rounded-[9px] border border-dashed border-slate-200 py-2 text-[10.5px] text-slate-400 transition hover:border-brand-300 hover:text-brand-600"
          >
            + 添加场景
          </button>
        </Card>

        {scene ? (
          <div className="space-y-2">
            <ScriptPage project={project} scene={scene} index={sceneIndex} total={episodeScenes.length} />
            <div className="flex items-center justify-between px-1">
              <Button size="sm" variant="ghost" icon={<ChevronLeft />} disabled={sceneIndex <= 0} onClick={() => jumpScene(-1)}>
                上一场
              </Button>
              <span className="text-[10.5px] text-slate-400">
                {sceneIndex + 1} / {episodeScenes.length}
              </span>
              <Button
                size="sm"
                variant="ghost"
                disabled={sceneIndex >= episodeScenes.length - 1}
                onClick={() => jumpScene(1)}
              >
                下一场 <ChevronRight className="h-4 w-4" />
              </Button>
            </div>
          </div>
        ) : (
          <div className="rounded-[14px] border border-dashed border-slate-200 py-16 text-center text-[12px] text-slate-400">
            选择左侧场景开始编辑剧本。
          </div>
        )}
      </div>
    </StageFrame>
  );
}
