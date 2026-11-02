import {
  CheckCircle2,
  Clapperboard,
  Download,
  Film,
  Music,
  Play,
  Subtitles,
  Volume2,
  XCircle,
} from 'lucide-react';
import { StageFrame } from '@/components/shell/StageFrame';
import { Card, KeyValue, StatCard } from './shared';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Select } from '@/components/ui/Field';
import { Switch } from '@/components/ui/Switch';
import { cx } from '@/components/ui/utils';
import { useDramaStore } from '@/stores/useDramaStore';
import { ASPECT_LABEL, type DramaProject } from '@/types/drama';

export function AssembleStage({ project }: { project: DramaProject }) {
  const showToast = useDramaStore((s) => s.showToast);
  const updateOutput = useDramaStore((s) => s.updateOutput);
  const output = project.output;

  const totalSec = project.shots.reduce((n, s) => n + s.durationSec, 0);
  const readyShots = project.shots.filter((s) => s.status === 'video_done' || s.status === 'approved').length;
  const readyEpisodes = project.episodes.filter((ep) => {
    const shots = project.shots.filter((s) => s.episodeId === ep.id);
    return shots.length > 0 && shots.every((s) => s.status === 'video_done' || s.status === 'approved');
  }).length;
  const ttsDone = project.jobs.some((j) => j.kind === 'tts' && j.status === 'succeeded');

  const checks = [
    { label: `镜头出片 ${readyShots}/${project.shots.length}`, ok: project.shots.length > 0 && readyShots === project.shots.length },
    { label: '对白配音已完成', ok: ttsDone },
    { label: '字幕轨已启用', ok: output.subtitles },
    { label: '音乐轨已启用', ok: output.music },
  ];
  const allOk = checks.every((c) => c.ok);

  const previewScenes = project.scenes.filter((s) => project.shots.some((shot) => shot.sceneId === s.id));

  return (
    <StageFrame
      stage="assemble"
      project={project}
      actions={
        <Button
          variant="secondary"
          size="sm"
          icon={<Download />}
          onClick={() =>
            showToast(
              allOk ? '已创建导出任务（演示）' : '还有检查项未完成，已创建草稿导出任务（演示）',
              allOk ? 'ok' : 'warn',
            )
          }
        >
          导出预览
        </Button>
      }
    >
      <div className="mb-3 grid grid-cols-2 gap-2 lg:grid-cols-4">
        <StatCard label="可合成分集" value={`${readyEpisodes}/${project.episodes.length}`} sub="需每集镜头全部出片" icon={<Clapperboard />} tone={readyEpisodes === project.episodes.length ? 'success' : 'warn'} />
        <StatCard label="已出片镜头" value={`${readyShots}/${project.shots.length}`} sub="含已选定" icon={<Film />} />
        <StatCard label="成片时长" value={`${totalSec}s`} sub="按镜头时长累计" icon={<Play />} />
        <StatCard label="输出规格" value={ASPECT_LABEL[output.aspectRatio].split(' ')[0]} sub={`${output.fps} fps · H.264`} icon={<Download />} tone="brand" />
      </div>

      <div className="grid items-start gap-3 xl:grid-cols-[minmax(0,1fr)_330px]">
        <div className="space-y-3">
          <Card title="成片预览" subtitle="合成后在此播放" bodyClassName="p-3">
            <div className="grid-paper flex items-center justify-center rounded-[10px] px-3 py-4">
              <div
                className={cx(
                  'relative mx-auto w-full overflow-hidden rounded-[12px] shadow-float',
                  output.aspectRatio === '9:16' ? 'aspect-[9/16] max-w-[240px]' : output.aspectRatio === '16:9' ? 'aspect-video max-w-[560px]' : 'aspect-square max-w-[360px]',
                )}
                style={{ background: `linear-gradient(150deg, ${project.cover[0]}, ${project.cover[1]})` }}
              >
                <div
                  aria-hidden
                  className="absolute inset-0 opacity-20"
                  style={{ backgroundImage: 'repeating-linear-gradient(120deg, rgba(255,255,255,.4) 0 1px, transparent 1px 14px)' }}
                />
                <div className="absolute left-2.5 top-2.5 flex items-center gap-1">
                  <span className="rounded bg-black/25 px-1.5 py-0.5 text-[9px] text-white/80 backdrop-blur-sm">
                    {output.aspectRatio}
                  </span>
                  <span className="rounded bg-black/25 px-1.5 py-0.5 text-[9px] text-white/80 backdrop-blur-sm">草稿</span>
                </div>
                <div className="absolute inset-0 flex flex-col items-center justify-center px-5 text-center">
                  <div className="text-[9px] uppercase tracking-[0.24em] text-white/55">
                    {project.episodes[0] ? `EP ${String(project.episodes[0].index).padStart(2, '0')}` : 'PREVIEW'}
                  </div>
                  <div className="mt-1.5 text-[20px] font-semibold tracking-wide text-white/95">{project.title}</div>
                  <div className="mt-1 line-clamp-3 text-[9.5px] leading-relaxed text-white/60">{project.logline}</div>
                  <button
                    type="button"
                    onClick={() => showToast('成片播放将在合成完成后可用', 'info')}
                    className="mt-4 flex h-9 w-9 items-center justify-center rounded-full bg-white/15 text-white/90 ring-1 ring-white/30 backdrop-blur-sm transition hover:bg-white/25"
                    aria-label="播放预览"
                  >
                    <Play className="h-3.5 w-3.5" />
                  </button>
                </div>
                <div className="absolute inset-x-2.5 bottom-2.5">
                  <div className="h-0.5 w-full overflow-hidden rounded-full bg-white/20">
                    <div className="h-full w-[42%] rounded-full bg-white/80" />
                  </div>
                  <div className="mt-1 flex justify-between font-mono text-[8px] text-white/50">
                    <span>00:00</span>
                    <span>{totalSec || 90}s</span>
                  </div>
                </div>
              </div>
            </div>
            <div className="mt-2 flex gap-0.5 overflow-hidden rounded-full">
              {previewScenes.map((scene, i) => {
                const duration = project.shots.filter((s) => s.sceneId === scene.id).reduce((n, s) => n + s.durationSec, 0);
                return (
                  <span
                    key={scene.id}
                    title={`${scene.title} · ${duration}s`}
                    className={cx('h-1.5 rounded-full', i % 3 === 0 ? 'bg-brand-400' : i % 3 === 1 ? 'bg-violet-400' : 'bg-slate-300')}
                    style={{ flexGrow: Math.max(1, duration), flexBasis: 0 }}
                  />
                );
              })}
            </div>
            <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-[10px] text-slate-400">
              <span>{previewScenes.length} 个场景</span>
              <span>{project.shots.length} 个镜头</span>
              <span>{totalSec}s 正片</span>
              {project.episodes[0] && <span>目标 {project.episodes[0].targetSec}s / 集</span>}
            </div>
          </Card>

          <Card title="分集合成" subtitle="逐集合成，保留可重跑的中间产物" bodyClassName="p-2">
            <div className="space-y-1.5">
              {project.episodes.map((ep) => {
                const shots = project.shots.filter((s) => s.episodeId === ep.id);
                const ready = shots.filter((s) => s.status === 'video_done' || s.status === 'approved').length;
                const ok = shots.length > 0 && ready === shots.length;
                return (
                  <div key={ep.id} className="flex items-center gap-2 rounded-[9px] border border-slate-100 px-2.5 py-2">
                    <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-[7px] bg-slate-100 font-mono text-[9.5px] text-slate-500">
                      E{String(ep.index).padStart(2, '0')}
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <span className="truncate text-[12px] font-medium text-slate-600">{ep.title}</span>
                        <Badge tone={ok ? 'success' : 'warn'}>{ok ? '可合成' : '待补齐'}</Badge>
                      </div>
                      <div className="mt-0.5 text-[10px] text-slate-400">
                        {ready}/{shots.length} 镜 · {ep.targetSec}s · {ep.logline}
                      </div>
                    </div>
                    <Button
                      size="sm"
                      variant={ok ? 'primary' : 'secondary'}
                      onClick={() => showToast(ok ? `已创建 E${String(ep.index).padStart(2, '0')} 合成任务（演示）` : `E${String(ep.index).padStart(2, '0')} 还有 ${shots.length - ready} 个镜头未出片`, ok ? 'ok' : 'warn')}
                    >
                      {ok ? '合成' : '查看缺口'}
                    </Button>
                  </div>
                );
              })}
              {project.episodes.length === 0 && <div className="py-8 text-center text-[12px] text-slate-400">暂无分集。</div>}
            </div>
          </Card>
        </div>

        <div className="space-y-3">
          <Card title="输出设置" bodyClassName="px-3.5 py-3">
            <label className="block text-[10.5px] text-slate-400">
              画幅
              <Select
                className="mt-1 h-8 text-[12px]"
                value={output.aspectRatio}
                onChange={(e) => updateOutput({ aspectRatio: e.target.value as typeof output.aspectRatio })}
              >
                <option value="9:16">竖屏 9:16</option>
                <option value="16:9">横屏 16:9</option>
                <option value="1:1">方形 1:1</option>
              </Select>
            </label>
            <label className="mt-2 block text-[10.5px] text-slate-400">
              帧率
              <Select
                className="mt-1 h-8 text-[12px]"
                value={output.fps}
                onChange={(e) => updateOutput({ fps: Number(e.target.value) as typeof output.fps })}
              >
                <option value="24">24 fps</option>
                <option value="30">30 fps</option>
                <option value="60">60 fps</option>
              </Select>
            </label>
            <div className="mt-3 space-y-2 border-t border-slate-100 pt-2">
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-1.5 text-[11.5px] text-slate-500"><Subtitles className="h-3 w-3" /> 字幕</span>
                <Switch checked={output.subtitles} onChange={(v) => updateOutput({ subtitles: v })} />
              </div>
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-1.5 text-[11.5px] text-slate-500"><Music className="h-3 w-3" /> 背景音乐</span>
                <Switch checked={output.music} onChange={(v) => updateOutput({ music: v })} />
              </div>
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-1.5 text-[11.5px] text-slate-500"><Volume2 className="h-3 w-3" /> 片尾水印</span>
                <Switch checked={output.watermark} onChange={(v) => updateOutput({ watermark: v })} />
              </div>
            </div>
          </Card>

          <Card title="合成检查" subtitle={`${checks.filter((c) => c.ok).length}/${checks.length} 项通过`} bodyClassName="px-3.5 py-3">
            <div className="space-y-1.5">
              {checks.map((c) => (
                <div key={c.label} className="flex items-center gap-2 text-[11.5px]">
                  {c.ok ? <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500" /> : <XCircle className="h-3.5 w-3.5 text-slate-300" />}
                  <span className={c.ok ? 'text-slate-600' : 'text-slate-400'}>{c.label}</span>
                </div>
              ))}
            </div>
            <Button
              variant={allOk ? 'primary' : 'secondary'}
              size="sm"
              icon={<Download />}
              className="mt-3 w-full"
              onClick={() => showToast(allOk ? '已提交整片导出（演示）' : '仍有检查项未完成，导出将标记为草稿', allOk ? 'ok' : 'warn')}
            >
              {allOk ? '导出整片' : '导出草稿'}
            </Button>
            <p className="mt-1.5 text-[10px] leading-relaxed text-slate-400">
              合成使用 ffmpeg：拼接 → 转场 → 混音 → 烧字幕 → 导出。中间产物可单独重跑。
            </p>
          </Card>

          <Card title="版本" bodyClassName="px-3.5 py-3">
            <KeyValue label="当前版本">v{project.revision}</KeyValue>
            <KeyValue label="镜头">E01 · E02</KeyValue>
            <KeyValue label="最近修改">{new Date(project.updatedAt).toLocaleDateString('zh-CN')}</KeyValue>
            <KeyValue label="输出">MP4 · H.264</KeyValue>
          </Card>
        </div>
      </div>
    </StageFrame>
  );
}
