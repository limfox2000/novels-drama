import { useState } from 'react';
import {
  Ban,
  Clapperboard,
  Film,
  Image as ImageIcon,
  Layers,
  RefreshCw,
  Send,
  Volume2,
  Wallet,
} from 'lucide-react';
import { StageFrame } from '@/components/shell/StageFrame';
import { Card, KeyValue, StatCard } from './shared';
import { JobStatusBadge, ProgressBar, ShotStatusBadge, formatDuration } from '@/components/common/bits';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Select } from '@/components/ui/Field';
import { cx } from '@/components/ui/utils';
import { useDramaStore } from '@/stores/useDramaStore';
import {
  SHOT_STATUS_LABEL,
  type DramaProject,
  type JobKind,
  type ShotStatus,
} from '@/types/drama';

const KIND_META: Record<JobKind, { label: string; icon: typeof Film }> = {
  image: { label: '关键帧', icon: ImageIcon },
  video: { label: '视频', icon: Film },
  tts: { label: '配音', icon: Volume2 },
  assemble: { label: '合成', icon: Clapperboard },
};

const SHOT_STATUSES: ShotStatus[] = ['draft', 'ready', 'keyframe_done', 'video_done', 'failed', 'approved'];

export function RenderStage({ project }: { project: DramaProject }) {
  const startRender = useDramaStore((s) => s.startRender);
  const retryJob = useDramaStore((s) => s.retryJob);
  const cancelJob = useDramaStore((s) => s.cancelJob);
  const [target, setTarget] = useState(project.episodes[0]?.id ?? '');

  const running = project.jobs.filter((j) => j.status === 'running').length;
  const queued = project.jobs.filter((j) => j.status === 'queued').length;
  const succeeded = project.jobs.filter((j) => j.status === 'succeeded').length;
  const cost = project.jobs.reduce((n, j) => n + j.cost, 0);
  const episode = project.episodes.find((e) => e.id === target);
  const episodeShots = project.shots.filter((s) => s.episodeId === target);
  const estimate = Math.max(0.12, episodeShots.length * 0.09);

  return (
    <StageFrame
      stage="render"
      project={project}
      actions={
        <Button
          variant="secondary"
          size="sm"
          icon={<RefreshCw />}
          onClick={() => useDramaStore.getState().tickJobs()}
        >
          刷新进度
        </Button>
      }
    >
      <div className="mb-3 grid grid-cols-2 gap-2 lg:grid-cols-4">
        <StatCard label="运行中" value={running} sub="自动轮询进度" icon={<Film />} tone={running ? 'brand' : 'neutral'} />
        <StatCard label="排队" value={queued} sub="依赖前置批次" icon={<Layers />} />
        <StatCard label="已完成" value={succeeded} sub={`共 ${project.jobs.length} 个任务`} icon={<Clapperboard />} tone="success" />
        <StatCard label="累计花费" value={`¥${cost.toFixed(2)}`} sub="演示价格" icon={<Wallet />} />
      </div>

      <div className="grid items-start gap-3 xl:grid-cols-[minmax(0,1fr)_320px]">
        <div className="space-y-3">
          <Card
            title="任务队列"
            subtitle="submit → poll → localize；失败可重试，排队可取消"
            bodyClassName="p-2"
            actions={<Badge tone={running ? 'brand' : 'neutral'}>{running ? '队列运行中' : '空闲'}</Badge>}
          >
            <div className="space-y-1.5">
              {project.jobs.map((job) => {
                const meta = KIND_META[job.kind];
                const Icon = meta.icon;
                return (
                  <div
                    key={job.id}
                    className={cx(
                      'rounded-[10px] border px-2.5 py-2',
                      job.status === 'failed'
                        ? 'border-rose-100 bg-rose-50/40'
                        : job.status === 'running'
                          ? 'border-brand-100 bg-brand-50/30'
                          : 'border-slate-100 bg-white',
                    )}
                  >
                    <div className="flex items-center gap-2">
                      <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-[7px] bg-white text-slate-400 shadow-sm ring-1 ring-slate-100">
                        <Icon className="h-3.5 w-3.5" />
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5">
                          <span className="truncate text-[12px] font-medium text-slate-700">{job.label}</span>
                          <span className="shrink-0 rounded bg-slate-100 px-1 py-px text-[9px] text-slate-500">{meta.label}</span>
                        </div>
                        <div className="mt-0.5 flex items-center gap-1.5 text-[10px] text-slate-400">
                          <span>{job.target}</span>
                          <span className="text-slate-200">·</span>
                          <span className="truncate">{job.stage}</span>
                          {job.elapsedSec != null && (
                            <>
                              <span className="text-slate-200">·</span>
                              <span>{formatDuration(job.elapsedSec)}</span>
                            </>
                          )}
                        </div>
                      </div>
                      <JobStatusBadge status={job.status} />
                      <span className="hidden w-14 text-right font-mono text-[10.5px] text-slate-500 sm:block">¥{job.cost.toFixed(2)}</span>
                      <div className="flex shrink-0">
                        {job.status === 'failed' && (
                          <Button size="sm" variant="secondary" icon={<RefreshCw />} onClick={() => retryJob(job.id)}>
                            重试
                          </Button>
                        )}
                        {(job.status === 'running' || job.status === 'queued') && (
                          <Button size="sm" variant="ghost" icon={<Ban />} onClick={() => cancelJob(job.id)}>
                            取消
                          </Button>
                        )}
                      </div>
                    </div>
                    {(job.status === 'running' || job.status === 'queued') && (
                      <div className="mt-1.5 flex items-center gap-2 pl-8">
                        <ProgressBar value={job.progress} className="h-1.5" tone={job.status === 'queued' ? 'warn' : 'brand'} />
                        <span className="w-8 text-right font-mono text-[9.5px] text-slate-400">{Math.round(job.progress)}%</span>
                      </div>
                    )}
                  </div>
                );
              })}
              {project.jobs.length === 0 && <div className="py-8 text-center text-[12px] text-slate-400">队列为空。</div>}
            </div>
          </Card>

          <Card title="镜头就绪度" subtitle={`${project.shots.length} 个镜头`} bodyClassName="px-3.5 py-3">
            <div className="grid gap-x-6 gap-y-2 sm:grid-cols-2">
              {SHOT_STATUSES.map((status) => {
                const count = project.shots.filter((s) => s.status === status).length;
                return (
                  <div key={status} className="flex items-center gap-2">
                    <span className="w-[62px] shrink-0">
                      <ShotStatusBadge status={status} />
                    </span>
                    <ProgressBar
                      value={project.shots.length ? (count / project.shots.length) * 100 : 0}
                      tone={status === 'failed' ? 'danger' : status === 'video_done' || status === 'approved' ? 'success' : 'brand'}
                      className="h-1.5"
                    />
                    <span className="w-5 text-right font-mono text-[10px] text-slate-400">{count}</span>
                  </div>
                );
              })}
            </div>
          </Card>
        </div>

        <div className="space-y-3">
          <Card title="提交新批次" subtitle="按分集提交视频生成" bodyClassName="px-3.5 py-3">
            <label className="block text-[10.5px] text-slate-400">
              目标分集
              <Select className="mt-1 h-8 text-[12px]" value={target} onChange={(e) => setTarget(e.target.value)}>
                {project.episodes.map((ep) => (
                  <option key={ep.id} value={ep.id}>
                    E{String(ep.index).padStart(2, '0')} · {ep.title}
                  </option>
                ))}
                {project.episodes.length === 0 && <option value="">暂无分集</option>}
              </Select>
            </label>
            <div className="mt-2 space-y-1 rounded-[9px] bg-slate-50 px-2.5 py-2">
              <KeyValue label="镜头数">{episodeShots.length}</KeyValue>
              <KeyValue label="预计时长">{episodeShots.reduce((n, s) => n + s.durationSec, 0)}s</KeyValue>
              <KeyValue label="预估花费">¥{estimate.toFixed(2)}</KeyValue>
            </div>
            <Button
              variant="primary"
              size="sm"
              icon={<Send />}
              className="mt-2 w-full"
              disabled={!episode}
              onClick={() => episode && startRender(`E${String(episode.index).padStart(2, '0')} ${episode.title}`)}
            >
              提交视频批次
            </Button>
            <p className="mt-1.5 text-[10px] leading-relaxed text-slate-400">
              提交后进入队列；关键帧未完成的镜头会自动跳过并在日志中标记。
            </p>
          </Card>

          <Card title="模型与资源" subtitle="只读 · 服务端配置" bodyClassName="px-3.5 py-3">
            <KeyValue label="关键帧模型">
              <span className="font-mono text-[10.5px]">服务端 config</span>
            </KeyValue>
            <KeyValue label="视频模型">
              <span className="font-mono text-[10.5px]">服务端 config</span>
            </KeyValue>
            <KeyValue label="画幅">{project.aspectRatio}</KeyValue>
            <KeyValue label="并发">2</KeyValue>
            <KeyValue label="种子策略">角色固定</KeyValue>
            <div className="mt-2 rounded-[8px] border border-emerald-100 bg-emerald-50/60 px-2 py-1.5 text-[10px] leading-relaxed text-emerald-700">
              前端不持有密钥。所有模型调用由 server.py 代理，密钥只存在服务端 config JSON。
            </div>
          </Card>

          <Card title="任务协议" bodyClassName="px-3.5 py-3">
            <ol className="space-y-1.5 text-[10.5px] leading-relaxed text-slate-500">
              <li><span className="font-mono text-[9.5px] text-brand-500">01</span> 提交任务，返回 jobId 与 inputsHash</li>
              <li><span className="font-mono text-[9.5px] text-brand-500">02</span> 轮询状态，指数退避</li>
              <li><span className="font-mono text-[9.5px] text-brand-500">03</span> 下载产物并落盘，写入镜头记录</li>
              <li><span className="font-mono text-[9.5px] text-brand-500">04</span> 失败保留检查点，可断点重试</li>
            </ol>
          </Card>
        </div>
      </div>
    </StageFrame>
  );
}
