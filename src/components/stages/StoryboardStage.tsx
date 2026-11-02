import { useState } from 'react';
import { Clapperboard, Clock3, Film, GanttChartSquare, LayoutGrid, RefreshCw, Table2, Workflow } from 'lucide-react';
import { StageFrame } from '@/components/shell/StageFrame';
import { StatCard } from './shared';
import { EmptyState } from '@/components/common/bits';
import { Button } from '@/components/ui/Button';
import { Segmented } from '@/components/ui/Segmented';
import { StoryboardCanvas, StoryboardCards, StoryboardTable, StoryboardTimeline } from '@/components/storyboard/views';
import { useDramaStore } from '@/stores/useDramaStore';
import type { DramaProject } from '@/types/drama';

type BoardView = 'table' | 'cards' | 'timeline' | 'canvas';

const VIEWS = [
  { value: 'table' as const, label: <span className="inline-flex items-center gap-1"><Table2 className="h-3 w-3" />表格</span> },
  { value: 'cards' as const, label: <span className="inline-flex items-center gap-1"><LayoutGrid className="h-3 w-3" />卡片</span> },
  { value: 'timeline' as const, label: <span className="inline-flex items-center gap-1"><GanttChartSquare className="h-3 w-3" />时间线</span> },
  { value: 'canvas' as const, label: <span className="inline-flex items-center gap-1"><Workflow className="h-3 w-3" />画布</span> },
];

export function StoryboardStage({ project }: { project: DramaProject }) {
  const [view, setView] = useState<BoardView>('table');
  const showToast = useDramaStore((s) => s.showToast);
  const selectedShotId = useDramaStore((s) => s.selectedShotId);

  const totalSec = project.shots.reduce((n, s) => n + s.durationSec, 0);
  const done = project.shots.filter((s) => s.status === 'video_done' || s.status === 'approved').length;
  const failed = project.shots.filter((s) => s.status === 'failed').length;
  const pending = project.shots.filter((s) => s.status === 'draft' || s.status === 'ready' || s.status === 'keyframe_done').length;

  return (
    <StageFrame
      stage="storyboard"
      project={project}
      fullWidth={view === 'canvas'}
      actions={
        <>
          <Button
            variant="secondary"
            size="sm"
            icon={<RefreshCw />}
            onClick={() => showToast('已提交重新分镜任务（演示）', 'info')}
          >
            重新分镜
          </Button>
          <Button
            variant="soft"
            size="sm"
            icon={<Clapperboard />}
            onClick={() => showToast('已提交待生成镜头的关键帧批次（演示）', 'info')}
          >
            批量出图
          </Button>
        </>
      }
    >
      <div className="mb-3 grid grid-cols-2 gap-2 lg:grid-cols-4">
        <StatCard label="镜头" value={project.shots.length} sub={`${new Set(project.shots.map((s) => s.sceneId)).size} 个场景`} icon={<Film />} />
        <StatCard label="总时长" value={`${totalSec}s`} sub={`${project.episodes.length} 集已分镜`} icon={<Clock3 />} />
        <StatCard label="已出片" value={`${done}/${project.shots.length}`} sub="已选定或已出片" icon={<Clapperboard />} tone="success" />
        <StatCard label="待处理" value={pending} sub={failed ? `${failed} 个失败` : '无失败任务'} icon={<Workflow />} tone={failed ? 'warn' : 'brand'} />
      </div>

      <div className="mb-3 flex flex-wrap items-center gap-2">
        <Segmented value={view} options={VIEWS} onChange={setView} />
        <span className="text-[10.5px] text-slate-400">
          {selectedShotId ? '已选中镜头，右侧检查器可改景别、运镜与提示词' : '选择任意镜头开始检查'}
        </span>
        <span className="flex-1" />
        <span className="hidden text-[10.5px] text-slate-400 md:inline">视图共享同一份镜头数据</span>
      </div>

      {project.shots.length === 0 ? (
        <EmptyState
          icon={<Clapperboard />}
          title="还没有镜头"
          description="剧本批准后，按场景生成镜头表。每个镜头会绑定人物锚点、场景参考和上一帧。"
        />
      ) : view === 'table' ? (
        <StoryboardTable project={project} />
      ) : view === 'cards' ? (
        <StoryboardCards project={project} />
      ) : view === 'timeline' ? (
        <StoryboardTimeline project={project} />
      ) : (
        <StoryboardCanvas project={project} />
      )}
    </StageFrame>
  );
}
