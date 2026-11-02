/** 故事板的四种阅读方式：表格、卡片、时间线、画布。
 *  同一份 Shot 数据，不复制状态；所有视图共享选中与检查器。 */
import { useMemo } from 'react';
import {
  Background,
  Controls,
  Handle,
  MiniMap,
  Position,
  ReactFlow,
  type Edge,
  type Node,
  type NodeProps,
} from '@xyflow/react';
import { Clock } from 'lucide-react';
import { ShotStatusBadge } from '@/components/common/bits';
import { cx } from '@/components/ui/utils';
import { useDramaStore } from '@/stores/useDramaStore';
import {
  SHOT_ANGLE_LABEL,
  SHOT_MOVE_LABEL,
  SHOT_SIZE_LABEL,
  type DramaProject,
  type Shot,
  type ShotStatus,
} from '@/types/drama';

const GRADIENTS: Array<[string, string]> = [
  ['#0f172a', '#334155'],
  ['#1e1b4b', '#4338ca'],
  ['#134e4a', '#0f766e'],
  ['#3f1d1d', '#7f1d1d'],
  ['#172554', '#1d4ed8'],
  ['#292524', '#57534e'],
];

export const STATUS_COLOR: Record<ShotStatus, string> = {
  draft: '#cbd5e1',
  ready: '#818cf8',
  keyframe_done: '#a78bfa',
  video_done: '#34d399',
  failed: '#fb7185',
  approved: '#10b981',
};

export function ShotThumb({
  shot,
  index,
  className,
  compact,
}: {
  shot: Shot;
  index: number;
  className?: string;
  compact?: boolean;
}) {
  const g = GRADIENTS[index % GRADIENTS.length];
  return (
    <div
      className={cx('relative overflow-hidden rounded-[8px]', className)}
      style={{ background: `linear-gradient(140deg, ${g[0]}, ${g[1]})` }}
    >
      <div
        aria-hidden
        className="absolute inset-0 opacity-25"
        style={{
          backgroundImage:
            'linear-gradient(to right, rgba(255,255,255,.35) 1px, transparent 1px), linear-gradient(to bottom, rgba(255,255,255,.35) 1px, transparent 1px)',
          backgroundSize: '33.33% 33.33%',
        }}
      />
      <div
        aria-hidden
        className="absolute inset-0 opacity-30"
        style={{ backgroundImage: 'repeating-linear-gradient(120deg, rgba(0,0,0,.35) 0 1px, transparent 1px 9px)' }}
      />
      <span className={cx('absolute bottom-1.5 left-2 font-mono text-white/70', compact ? 'text-[8px]' : 'text-[9.5px]')}>
        {shot.number}
      </span>
      <span
        className="absolute right-1.5 top-1.5 h-1.5 w-1.5 rounded-full ring-2 ring-black/20"
        style={{ background: STATUS_COLOR[shot.status] }}
        title={shot.status}
      />
      <span className="absolute inset-0 flex items-center justify-center text-[26px] font-semibold text-white/[0.09]">
        {String(shot.index).padStart(2, '0')}
      </span>
    </div>
  );
}

function sceneTitle(project: DramaProject, shot: Shot): string {
  return project.scenes.find((s) => s.id === shot.sceneId)?.title ?? '未分场';
}

/* ---------------- 表格 ---------------- */
export function StoryboardTable({ project }: { project: DramaProject }) {
  const selectedShotId = useDramaStore((s) => s.selectedShotId);
  const selectShot = useDramaStore((s) => s.selectShot);
  const shots = project.shots;

  return (
    <div className="overflow-x-auto rounded-[12px] border border-slate-200/80 bg-white shadow-sm">
      <table className="w-full min-w-[900px] border-collapse text-left">
        <thead>
          <tr className="border-b border-slate-100 bg-slate-50/80 text-[10.5px] uppercase tracking-[0.1em] text-slate-400">
            <th className="w-10 px-2 py-2 font-medium">#</th>
            <th className="w-[84px] px-2 py-2 font-medium">缩略</th>
            <th className="px-2 py-2 font-medium">镜号 / 场景</th>
            <th className="w-[92px] px-2 py-2 font-medium">景别</th>
            <th className="w-[84px] px-2 py-2 font-medium">机位</th>
            <th className="w-[84px] px-2 py-2 font-medium">运镜</th>
            <th className="w-14 px-2 py-2 font-medium">时长</th>
            <th className="px-2 py-2 font-medium">画面动作</th>
            <th className="w-[88px] px-2 py-2 font-medium">状态</th>
          </tr>
        </thead>
        <tbody>
          {shots.map((shot, i) => {
            const active = shot.id === selectedShotId;
            return (
              <tr
                key={shot.id}
                onClick={() => selectShot(shot.id)}
                className={cx(
                  'cursor-pointer border-b border-slate-50 text-[12px] transition last:border-0',
                  active ? 'bg-brand-50/60' : 'hover:bg-slate-50/70',
                )}
              >
                <td className="px-2 py-1.5 font-mono text-[10px] text-slate-300">{String(shot.index).padStart(2, '0')}</td>
                <td className="px-2 py-1.5">
                  <ShotThumb shot={shot} index={i} compact className="aspect-video w-[68px]" />
                </td>
                <td className="px-2 py-1.5">
                  <div className="font-medium text-slate-700">{shot.number}</div>
                  <div className="mt-0.5 truncate text-[10.5px] text-slate-400">{sceneTitle(project, shot)}</div>
                </td>
                <td className="px-2 py-1.5 text-slate-600">
                  {shot.shotSize} <span className="text-[10px] text-slate-400">{SHOT_SIZE_LABEL[shot.shotSize]}</span>
                </td>
                <td className="px-2 py-1.5 text-slate-600">{SHOT_ANGLE_LABEL[shot.angle]}</td>
                <td className="px-2 py-1.5 text-slate-600">{SHOT_MOVE_LABEL[shot.movement]}</td>
                <td className="px-2 py-1.5 font-mono text-[11px] text-slate-500">{shot.durationSec}s</td>
                <td className="max-w-[260px] px-2 py-1.5">
                  <div className="truncate text-slate-600">{shot.action}</div>
                  {shot.dialogue.length > 0 && (
                    <div className="mt-0.5 truncate text-[10.5px] text-slate-400">对白 · {shot.dialogue[0].text}</div>
                  )}
                </td>
                <td className="px-2 py-1.5">
                  <ShotStatusBadge status={shot.status} />
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
      {shots.length === 0 && <div className="py-12 text-center text-[12px] text-slate-400">还没有镜头。</div>}
    </div>
  );
}

/* ---------------- 卡片 ---------------- */
export function StoryboardCards({ project }: { project: DramaProject }) {
  const selectedShotId = useDramaStore((s) => s.selectedShotId);
  const selectShot = useDramaStore((s) => s.selectShot);

  return (
    <div className="grid gap-2.5 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
      {project.shots.map((shot, i) => {
        const active = shot.id === selectedShotId;
        return (
          <button
            key={shot.id}
            type="button"
            onClick={() => selectShot(shot.id)}
            className={cx(
              'overflow-hidden rounded-[12px] border bg-white text-left shadow-sm transition',
              active ? 'border-brand-300 ring-2 ring-brand-500/10' : 'border-slate-200/80 hover:-translate-y-0.5 hover:shadow-md',
            )}
          >
            <div className="relative">
              <ShotThumb shot={shot} index={i} className="aspect-video w-full rounded-none" />
              <div className="absolute left-2 top-2">
                <span className="rounded bg-black/30 px-1.5 py-0.5 font-mono text-[9px] text-white/90 backdrop-blur-sm">
                  {shot.number}
                </span>
              </div>
              <div className="absolute right-2 top-2">
                <ShotStatusBadge status={shot.status} />
              </div>
            </div>
            <div className="px-2.5 py-2">
              <div className="flex items-center gap-1.5 text-[11px] text-slate-400">
                <span className="font-medium text-slate-600">{SHOT_SIZE_LABEL[shot.shotSize]}</span>
                <span>·</span>
                <span>{SHOT_ANGLE_LABEL[shot.angle]}</span>
                <span>·</span>
                <span>{SHOT_MOVE_LABEL[shot.movement]}</span>
                <span className="ml-auto inline-flex items-center gap-0.5 font-mono">
                  <Clock className="h-2.5 w-2.5" />
                  {shot.durationSec}s
                </span>
              </div>
              <p className="mt-1 line-clamp-2 min-h-[32px] text-[11.5px] leading-relaxed text-slate-600">{shot.action}</p>
              <div className="mt-1 flex flex-wrap gap-1">
                {shot.anchors.slice(0, 3).map((a) => (
                  <span key={a} className="rounded bg-slate-100 px-1.5 py-0.5 text-[9px] text-slate-500">
                    {a}
                  </span>
                ))}
              </div>
            </div>
          </button>
        );
      })}
      {project.shots.length === 0 && (
        <div className="col-span-full rounded-[12px] border border-dashed border-slate-200 py-12 text-center text-[12px] text-slate-400">
          还没有镜头。
        </div>
      )}
    </div>
  );
}

/* ---------------- 时间线 ---------------- */
export function StoryboardTimeline({ project }: { project: DramaProject }) {
  const selectedShotId = useDramaStore((s) => s.selectedShotId);
  const selectShot = useDramaStore((s) => s.selectShot);
  const total = project.shots.reduce((n, s) => n + s.durationSec, 0);

  const byScene = project.scenes
    .map((scene) => ({ scene, shots: project.shots.filter((s) => s.sceneId === scene.id) }))
    .filter((x) => x.shots.length > 0);

  return (
    <div className="rounded-[12px] border border-slate-200/80 bg-white p-3 shadow-sm">
      <div className="mb-2 flex items-center justify-between">
        <span className="text-[10.5px] text-slate-400">按场景分组 · 宽度与镜头时长成正比</span>
        <span className="font-mono text-[10.5px] text-slate-500">总时长 {total}s</span>
      </div>

      <div className="mb-1.5 flex items-center gap-2 pl-[136px]">
        <div className="relative h-3 flex-1 border-b border-slate-100">
          {Array.from({ length: Math.floor(total / 10) + 1 }).map((_, i) => (
            <span
              key={i}
              className="absolute bottom-0 -translate-x-1/2 text-[8.5px] text-slate-300"
              style={{ left: `${Math.min(100, ((i * 10) / Math.max(1, total)) * 100)}%` }}
            >
              {i * 10}s
            </span>
          ))}
        </div>
      </div>

      <div className="space-y-1.5">
        {byScene.map(({ scene, shots }) => (
          <div key={scene.id} className="flex items-center gap-2">
            <div className="w-[128px] shrink-0">
              <div className="truncate text-[11.5px] font-medium text-slate-600">{scene.title}</div>
              <div className="truncate text-[9.5px] text-slate-400">{scene.location}</div>
            </div>
            <div className="flex h-9 flex-1 gap-0.5">
              {shots.map((shot, i) => {
                const active = shot.id === selectedShotId;
                return (
                  <button
                    key={shot.id}
                    type="button"
                    onClick={() => selectShot(shot.id)}
                    style={{ flexGrow: shot.durationSec, flexBasis: 0 }}
                    title={`${shot.number} · ${shot.durationSec}s · ${shot.action}`}
                    className={cx(
                      'group relative min-w-[28px] overflow-hidden rounded-[5px] border px-1.5 text-left transition',
                      active
                        ? 'border-brand-400 ring-2 ring-brand-500/15'
                        : 'border-transparent hover:border-white/50',
                    )}
                  >
                    <span
                      className="absolute inset-0 opacity-90"
                      style={{
                        background: `linear-gradient(120deg, ${GRADIENTS[i % GRADIENTS.length][0]}, ${GRADIENTS[i % GRADIENTS.length][1]})`,
                      }}
                    />
                    <span className="absolute inset-y-0 left-0 w-0.5" style={{ background: STATUS_COLOR[shot.status] }} />
                    <span className="relative block truncate font-mono text-[9px] text-white/80">
                      {shot.number.split('-').slice(-1)[0]}
                    </span>
                    <span className="relative block truncate text-[8.5px] text-white/50">{shot.durationSec}s</span>
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </div>
      {byScene.length === 0 && <div className="py-10 text-center text-[12px] text-slate-400">还没有可排布的镜头。</div>}
    </div>
  );
}

/* ---------------- 画布 ---------------- */
type ShotNodeData = {
  shot: Shot;
  sceneName: string;
  index: number;
};

function ShotNodeView({ data, selected }: NodeProps) {
  const d = data as unknown as ShotNodeData;
  return (
    <div
      className={cx(
        'w-[190px] overflow-hidden rounded-[10px] border bg-white shadow-sm transition',
        selected ? 'border-brand-400 ring-4 ring-brand-500/10' : 'border-slate-200',
      )}
    >
      <Handle type="target" position={Position.Left} className="!h-2 !w-2 !bg-slate-300" />
      <ShotThumb shot={d.shot} index={d.index} className="h-[74px] w-full rounded-none" compact />
      <div className="px-2 py-1.5">
        <div className="flex items-center gap-1">
          <span className="font-mono text-[9px] text-slate-400">{d.shot.number}</span>
          <span className="ml-auto text-[8.5px] text-slate-400">{d.shot.durationSec}s</span>
        </div>
        <div className="mt-0.5 line-clamp-2 text-[10.5px] leading-snug text-slate-600">{d.shot.action}</div>
        <div className="mt-1 flex items-center justify-between">
          <span className="text-[8.5px] text-slate-400">{d.sceneName}</span>
          <span className="h-1.5 w-1.5 rounded-full" style={{ background: STATUS_COLOR[d.shot.status] }} />
        </div>
      </div>
      <Handle type="source" position={Position.Right} className="!h-2 !w-2 !bg-slate-300" />
    </div>
  );
}

const nodeTypes = { shot: ShotNodeView };

export function StoryboardCanvas({ project }: { project: DramaProject }) {
  const selectShot = useDramaStore((s) => s.selectShot);
  const selectedShotId = useDramaStore((s) => s.selectedShotId);

  const { nodes, edges } = useMemo(() => {
    const nextNodes: Node[] = [];
    const nextEdges: Edge[] = [];
    project.scenes.forEach((scene, sceneIndex) => {
      const shots = project.shots.filter((s) => s.sceneId === scene.id);
      shots.forEach((shot, shotIndex) => {
        nextNodes.push({
          id: shot.id,
          type: 'shot',
          position: { x: shotIndex * 220, y: sceneIndex * 180 },
          data: { shot, sceneName: scene.title, index: shotIndex },
          selected: shot.id === selectedShotId,
        });
        if (shotIndex > 0) {
          nextEdges.push({
            id: `e-${scene.id}-${shotIndex}`,
            source: shots[shotIndex - 1].id,
            target: shot.id,
            animated: true,
            type: 'smoothstep',
            style: { stroke: '#c7d2fe', strokeWidth: 1.5 },
          });
        }
      });
    });
    return { nodes: nextNodes, edges: nextEdges };
  }, [project.scenes, project.shots, selectedShotId]);

  return (
    <div className="h-[min(640px,calc(100vh-280px))] min-h-[420px] overflow-hidden rounded-[12px] border border-slate-200/80 bg-slate-50">
      <ReactFlow
        nodes={nodes}
        edges={edges}
        nodeTypes={nodeTypes}
        fitView
        fitViewOptions={{ padding: 0.2 }}
        minZoom={0.35}
        maxZoom={1.4}
        onNodeClick={(_, node) => selectShot(node.id)}
        nodesDraggable
        proOptions={{ hideAttribution: true }}
      >
        <Background gap={22} size={1} color="#e2e8f0" />
        <Controls showInteractive={false} />
        <MiniMap
          pannable
          zoomable
          nodeColor={(node) => {
            const d = node.data as unknown as ShotNodeData;
            return STATUS_COLOR[d.shot?.status ?? 'draft'] ?? '#cbd5e1';
          }}
          maskColor="rgb(248 250 252 / 0.7)"
          className="!bg-white"
        />
      </ReactFlow>
    </div>
  );
}
