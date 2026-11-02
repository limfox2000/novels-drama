import { Command, HardDrive } from 'lucide-react';
import { StatusDot } from '@/components/ui/Badge';
import { formatClock } from '@/components/common/bits';
import { useDramaStore } from '@/stores/useDramaStore';
import { STAGE_META, type DramaProject } from '@/types/drama';
import { API_MODE } from '@/services/apiBase';

export function StatusBar({ project }: { project: DramaProject }) {
  const stage = useDramaStore((s) => s.activeStage);
  const selectedSceneId = useDramaStore((s) => s.selectedSceneId);
  const selectedCharacterId = useDramaStore((s) => s.selectedCharacterId);
  const selectedShotId = useDramaStore((s) => s.selectedShotId);
  const saveStatus = useDramaStore((s) => s.saveStatus);
  const lastSavedAt = useDramaStore((s) => s.lastSavedAt);

  const scene = project.scenes.find((s) => s.id === selectedSceneId);
  const character = project.characters.find((c) => c.id === selectedCharacterId);
  const shot = project.shots.find((s) => s.id === selectedShotId);

  const context =
    stage === 'design' && character
      ? `人物 · ${character.name}`
      : stage === 'storyboard' && shot
        ? `镜头 · ${shot.number}`
        : scene
          ? `场景 · ${scene.title}`
          : '未选择对象';

  return (
    <footer
      className="flex flex-shrink-0 items-center gap-3 border-t border-slate-200/80 bg-white px-3 text-[11px] text-slate-500"
      style={{ height: 'var(--statusbar-h)' }}
    >
      <span className="inline-flex items-center gap-1.5">
        <StatusDot tone={API_MODE === 'server' ? 'ok' : 'warn'} />
        {API_MODE === 'server' ? '已连接后端' : '本地演示数据'}
      </span>
      <span className="h-3 w-px bg-slate-200" />
      <span className="inline-flex items-center gap-1.5">
        <HardDrive className="h-3 w-3 text-slate-400" />
        {STAGE_META[stage].label}
      </span>
      <span className="h-3 w-px bg-slate-200" />
      <span className="truncate text-slate-400">{context}</span>

      <span className="flex-1" />

      <span className="hidden text-slate-400 md:inline">
        {saveStatus === 'dirty' ? '有未保存修改' : saveStatus === 'saving' ? '保存中…' : lastSavedAt ? `保存于 ${formatClock(lastSavedAt)}` : '已保存'}
      </span>
      <span className="hidden h-3 w-px bg-slate-200 sm:block" />
      <span className="font-mono text-slate-400">rev.{project.revision}</span>
      <span className="hidden items-center gap-1 text-slate-400 lg:inline-flex">
        <Command className="h-3 w-3" />K 命令
      </span>
    </footer>
  );
}
