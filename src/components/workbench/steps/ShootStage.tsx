/** 拍摄阶段：按场次标签页逐镜拍摄。
 *
 *  视频生成的厂商契约还没定（`vendorContract: null`，非 dryRun 返回 501），
 *  所以这里的「生成视频」只做任务装配与参考帧校验，并如实记录为「契约待定」，
 *  不会伪造视频文件或进度。契约定下来后，只需把装配换成真实调用。 */
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import {
  AlertTriangle,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clapperboard,
  Clock3,
  Film,
  Loader2,
  PlayCircle,
  RefreshCw,
  ShieldCheck,
  Square,
  Video,
} from 'lucide-react';
import { cx } from '@/components/ui/utils';
import {
  KEYFRAME_ROLE_LABELS,
  keyframeRolesOf,
  type KeyframeRole,
  type ScreenplayData,
  type ScreenplayScene,
  type ShootData,
  type ShootTake,
  type StoryboardData,
  type StoryboardShot,
  type VideoTaskResult,
} from '@/services/dramaApi';
import { STEP_MAP } from '../pipeline';
import { ActionButton, EmptyCallout, Panel, StageHeader, Tag } from '../ui';
import {
  advanceShootTask,
  beginShootTask,
  finishShootTask,
  getShootTask,
  requestShootCancel,
  subscribeShootTasks,
} from '@/services/shootTasks';

function emptyShoot(projectId: string): ShootData {
  return { version: 'shoot-v1', projectId, updatedAt: Date.now(), takes: {} };
}

function buildTake(shot: StoryboardShot, result: VideoTaskResult): ShootTake {
  return {
    shotId: shot.id,
    sceneId: shot.sceneId,
    index: shot.index,
    status: 'contract-pending',
    contractVersion: result.task.contractVersion,
    durationSec: result.task.durationSec,
    promptLength: result.task.promptLength,
    referenceCount: result.task.referenceCount,
    verifiedReferenceCount: result.task.verifiedReferenceCount,
    warnings: result.warnings,
    assembledAt: Date.now(),
  };
}

export function ShootStage({
  projectId,
  screenplay,
  onReadStoryboard,
  onAssemble,
  onReadKeyframe,
  onSaveShoot,
  onReadShoot,
  onRequestFolder,
  onGoStoryboard,
  onNotify,
}: {
  projectId: string | null;
  screenplay: ScreenplayData | null;
  onReadStoryboard: () => Promise<StoryboardData | null>;
  onAssemble: (shot: StoryboardShot) => Promise<VideoTaskResult>;
  onReadKeyframe: (shotId: string, role: KeyframeRole) => Promise<Blob | null>;
  onSaveShoot: (data: ShootData) => Promise<void>;
  onReadShoot: () => Promise<ShootData | null>;
  onRequestFolder: () => Promise<unknown>;
  onGoStoryboard: () => void;
  onNotify: (message: string) => void;
}) {
  const step = STEP_MAP.shoot;
  const [storyboard, setStoryboard] = useState<StoryboardData | null>(null);
  const [shoot, setShoot] = useState<ShootData | null>(null);
  // 装配任务挂在模块级 store 上：切阶段卸载后批量继续跑，回来还能看到进度、也还能中止。
  const taskKey = projectId ?? '';
  const task = useSyncExternalStore(
    subscribeShootTasks,
    () => getShootTask(taskKey),
    () => undefined,
  );
  const busyShot = task?.shotId ?? null;
  // 单镜装配不算「批量在跑」：只有 shotId 为空的批量任务才显示横幅与中止按钮。
  const running = Boolean(task?.running && !task?.shotId);
  const progress = { done: task?.done ?? 0, total: task?.total ?? 0 };
  const [failures, setFailures] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const [board, saves] = await Promise.all([
        onReadStoryboard().catch(() => null),
        onReadShoot().catch(() => null),
      ]);
      if (cancelled) return;
      if (board && board.projectId === projectId) setStoryboard(board);
      if (saves && saves.projectId === projectId) setShoot(saves);
    })();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [projectId, screenplay?.updatedAt]);

  const allShots = storyboard?.shots ?? [];

  /** 与「剧本」一致：所有场次都列出，没有分镜的场给出提示，便于发现缺口。 */
  const scenes = screenplay?.scenes ?? [];

  const shotsByScene = useMemo(() => {
    const map = new Map<string, StoryboardShot[]>();
    for (const shot of allShots) {
      const list = map.get(shot.sceneId) ?? [];
      list.push(shot);
      map.set(shot.sceneId, list);
    }
    return map;
  }, [allShots]);

  const [activeSceneId, setActiveSceneId] = useState<string | null>(null);
  const tabRefs = useRef<Record<string, HTMLButtonElement | null>>({});

  useEffect(() => {
    if (!scenes.length) {
      if (activeSceneId !== null) setActiveSceneId(null);
      return;
    }
    if (activeSceneId && scenes.some((scene) => scene.id === activeSceneId)) return;
    setActiveSceneId(scenes[0].id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scenes, activeSceneId]);

  const activeIndex = Math.max(0, scenes.findIndex((scene) => scene.id === activeSceneId));
  const activeScene = scenes[activeIndex] ?? scenes[0];
  const activeShots = activeScene ? shotsByScene.get(activeScene.id) ?? [] : [];
  const takes = shoot?.takes ?? {};

  useEffect(() => {
    if (activeSceneId) tabRefs.current[activeSceneId]?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }, [activeSceneId]);

  const moveScene = (delta: number) => {
    const next = scenes[activeIndex + delta];
    if (next) setActiveSceneId(next.id);
  };

  /** 单镜装配：先申请文件夹权限，再装配、落盘。 */
  const takeOne = useCallback(
    async (shot: StoryboardShot, base: ShootData): Promise<ShootData> => {
      try {
        const result = await onAssemble(shot);
        const take = buildTake(shot, result);
        const next: ShootData = {
          ...base,
          updatedAt: Date.now(),
          takes: { ...base.takes, [shot.id]: take },
        };
        await onSaveShoot(next);
        setShoot(next);
        return next;
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        const failed: ShootTake = {
          shotId: shot.id,
          sceneId: shot.sceneId,
          index: shot.index,
          status: 'failed',
          contractVersion: '',
          durationSec: shot.durationSec,
          promptLength: shot.videoPrompt.length,
          referenceCount: 0,
          verifiedReferenceCount: 0,
          warnings: [],
          assembledAt: Date.now(),
          error: message,
        };
        const next: ShootData = {
          ...base,
          updatedAt: Date.now(),
          takes: { ...base.takes, [shot.id]: failed },
        };
        await onSaveShoot(next).catch(() => undefined);
        setShoot(next);
        throw err;
      }
    },
    [onAssemble, onSaveShoot],
  );

  const shootSingle = useCallback(
    async (shot: StoryboardShot) => {
      if (busyShot || running || !projectId) return;
      setError(null);
      beginShootTask(projectId, shot.id, 1);
      try {
        await onRequestFolder();
        await takeOne(shot, shoot ?? emptyShoot(projectId));
        onNotify(`SHOT ${String(shot.index).padStart(2, '0')} · 任务已装配（视频契约待定）`);
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        setError(message);
        onNotify(message);
      } finally {
        finishShootTask(projectId);
      }
    },
    [busyShot, onNotify, onRequestFolder, projectId, running, shoot, takeOne],
  );

  const runBatch = useCallback(
    async (targets: StoryboardShot[]) => {
      if (running || busyShot || !projectId || !targets.length) return;
      setError(null);
      setFailures([]);
      beginShootTask(projectId, null, targets.length);
      try {
        await onRequestFolder();
      } catch (err) {
        finishShootTask(projectId);
        const message = err instanceof Error ? err.message : '本地文件夹不可用';
        setError(message);
        onNotify(message);
        return;
      }
      // 关键帧是视频生成的输入：这一镜计划几帧就要求几帧，缺了拍了也没意义。
      const ready: StoryboardShot[] = [];
      for (const shot of targets) {
        let complete = true;
        for (const role of keyframeRolesOf(shot)) {
          if (!(await onReadKeyframe(shot.id, role).catch(() => null))) {
            complete = false;
            break;
          }
        }
        if (complete) ready.push(shot);
      }
      if (!ready.length) {
        finishShootTask(projectId);
        onNotify('这些镜头的关键帧还没齐，请先在分镜里补齐');
        return;
      }
      if (ready.length < targets.length) {
        onNotify(`已跳过 ${targets.length - ready.length} 条关键帧未齐的镜头`);
        advanceShootTask(projectId, 0, ready.length);
      }
      let working = shoot ?? emptyShoot(projectId);
      let done = 0;
      const failed: string[] = [];
      for (const shot of ready) {
        // 中止请求也在 store 上：切页回来点中止照样有效。
        if (getShootTask(projectId)?.cancelRequested) break;
        try {
          working = await takeOne(shot, working);
        } catch (err) {
          const message = err instanceof Error ? err.message : String(err);
          failed.push(`SHOT ${String(shot.index).padStart(2, '0')}：${message}`);
        }
        done += 1;
        advanceShootTask(projectId, done, ready.length);
      }
      const cancelled = Boolean(getShootTask(projectId)?.cancelRequested);
      finishShootTask(projectId);
      setFailures(failed);
      onNotify(
        cancelled
          ? `已中止：完成 ${done - failed.length} 条`
          : failed.length
            ? `装配完成 ${done - failed.length} 条，失败 ${failed.length} 条`
            : `已装配 ${done} 条镜头任务（视频契约待定）`,
      );
    },
    [busyShot, onNotify, onReadKeyframe, onRequestFolder, projectId, running, shoot, takeOne],
  );

  const takenCount = Object.values(takes).filter((take) => take.status === 'contract-pending').length;
  const takenSeconds = Object.values(takes)
    .filter((take) => take.status === 'contract-pending')
    .reduce((sum, take) => sum + take.durationSec, 0);
  const sceneTaken = activeShots.filter((shot) => takes[shot.id]?.status === 'contract-pending').length;

  /** 每镜的关键帧是否按计划齐了：决定「生成视频」是否可点，也决定批量时能不能排进队列。 */
  const [frameReady, setFrameReady] = useState<Record<string, boolean>>({});
  const reportFrames = useCallback((shotId: string, ready: boolean) => {
    setFrameReady((previous) => (previous[shotId] === ready ? previous : { ...previous, [shotId]: ready }));
  }, []);

  const startAll = () => {
    if (!allShots.length) {
      onNotify('还没有分镜，请先在分镜阶段完成拆分');
      return;
    }
    const pending = allShots.filter((shot) => takes[shot.id]?.status !== 'contract-pending');
    const targets = pending.length ? pending : allShots;
    if (!pending.length && !window.confirm(`这 ${allShots.length} 条镜头都已装配，要全部重新装配吗？`)) return;
    void runBatch(targets);
  };

  return (
    <div className="wb-fade-up">
      <StageHeader
        step={step}
        stats={[
          { value: String(allShots.length), label: '待拍镜头' },
          { value: `${takenCount}`, label: '已装配' },
          { value: `${takenSeconds}s`, label: '已装配时长' },
        ]}
        action={
          running ? (
            <ActionButton
              variant="ghost"
              onClick={() => {
                if (projectId) requestShootCancel(projectId);
                onNotify('将在当前这条完成之后中止');
              }}
            >
              <Square className="h-3 w-3" /> 中止
            </ActionButton>
          ) : (
            <ActionButton variant="primary" onClick={startAll} disabled={!allShots.length}>
              <Film className="h-3 w-3" /> 生成全剧视频
            </ActionButton>
          )
        }
      />

      <div className="mt-4 flex flex-wrap items-start gap-2 rounded-[6px] border border-ember-400/25 bg-ember-400/[0.05] px-3 py-2">
        <Video className="mt-0.5 h-3 w-3 shrink-0 text-ember-300" strokeWidth={1.5} />
        <div className="min-w-0 flex-1">
          <p className="text-[10.5px] leading-4 text-ember-100">
            视频契约待定：点击「生成视频」只会按 <span className="font-mono text-[9.5px]">video-task-v1</span>{' '}
            装配任务（提示词 + 时长 + 关键帧参考帧）并校验参考帧，不会生成视频文件。
          </p>
          <p className="mt-0.5 text-[9.5px] leading-4 text-bone-500">
            厂商请求格式确认后接上即可，上游分镜与关键帧都不用改。
          </p>
        </div>
      </div>

      {running && (
        <div className="mt-3 rounded-[6px] border border-ember-400/25 bg-ember-400/[0.05] px-3 py-2">
          <div className="flex items-center gap-2 text-[10.5px] text-ember-100">
            <Loader2 className="h-3 w-3 animate-spin" />
            已装配 {progress.done}/{progress.total}
          </div>
          <div className="mt-1.5 h-1 overflow-hidden rounded-full bg-ink-950/60">
            <div
              className="h-full bg-ember-400 transition-[width] duration-300"
              style={{ width: `${progress.total ? (progress.done / progress.total) * 100 : 0}%` }}
            />
          </div>
        </div>
      )}

      {failures.length > 0 && (
        <div className="mt-3 rounded-[6px] border border-rust-400/25 bg-rust-400/[0.05] px-3 py-2 text-[10px] leading-4 text-rust-200">
          <div className="flex items-center gap-1.5 font-mono text-[8px] tracking-[0.12em] text-rust-300/80">
            <AlertTriangle className="h-3 w-3" /> FAILED · {failures.length}
          </div>
          <ul className="mt-1 space-y-0.5">
            {failures.slice(0, 4).map((row) => (
              <li key={row} className="break-words">
                {row}
              </li>
            ))}
          </ul>
        </div>
      )}

      {!allShots.length ? (
        <Panel className="mt-5 p-5">
          <EmptyCallout
            title="还没有分镜"
            body="拍摄按场次逐镜进行；先在分镜阶段把每一幕拆成 ≤15 秒的镜头。"
            actions={
              <ActionButton variant="ghost" onClick={onGoStoryboard}>
                去分镜
              </ActionButton>
            }
          />
        </Panel>
      ) : (
        <div className="mt-4">
          <div className="flex flex-wrap items-center justify-end gap-2">
            <span className="mr-auto font-mono text-[8px] tracking-[0.14em] text-bone-500/70">
              SCENE TABS · {scenes.length} 场
            </span>
            <button
              type="button"
              onClick={() => moveScene(-1)}
              disabled={activeIndex <= 0}
              aria-label="上一场"
              className="wb-focus flex h-7 w-7 items-center justify-center rounded-[5px] border border-bone-100/10 text-bone-400 transition-colors hover:border-ember-400/30 hover:text-ember-200 disabled:cursor-not-allowed disabled:opacity-30"
            >
              <ChevronLeft className="h-3.5 w-3.5" />
            </button>
            <span className="min-w-[52px] text-center font-mono text-[10px] text-bone-400">
              {activeScene ? activeIndex + 1 : 0} / {scenes.length}
            </span>
            <button
              type="button"
              onClick={() => moveScene(1)}
              disabled={activeIndex >= scenes.length - 1}
              aria-label="下一场"
              className="wb-focus flex h-7 w-7 items-center justify-center rounded-[5px] border border-bone-100/10 text-bone-400 transition-colors hover:border-ember-400/30 hover:text-ember-200 disabled:cursor-not-allowed disabled:opacity-30"
            >
              <ChevronRight className="h-3.5 w-3.5" />
            </button>
          </div>

          <div
            role="tablist"
            aria-label="拍摄场次"
            className="mt-2 flex gap-1.5 overflow-x-auto rounded-[8px] border border-bone-100/[0.07] bg-ink-950/30 p-1.5"
          >
            {scenes.map((scene) => {
              const selected = scene.id === activeScene?.id;
              const shots = shotsByScene.get(scene.id) ?? [];
              const done = shots.filter((shot) => takes[shot.id]?.status === 'contract-pending').length;
              return (
                <button
                  key={scene.id}
                  ref={(element) => {
                    tabRefs.current[scene.id] = element;
                  }}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  onClick={() => setActiveSceneId(scene.id)}
                  className={cx(
                    'wb-focus flex shrink-0 items-center gap-2 rounded-[6px] border px-2.5 py-1.5 text-left transition-colors',
                    selected
                      ? 'border-ember-400/35 bg-ember-400/[0.09]'
                      : 'border-transparent hover:border-bone-100/10 hover:bg-white/[0.02]',
                  )}
                >
                  <span
                    className={cx(
                      'font-mono text-[8px] tracking-[0.12em]',
                      selected ? 'text-ember-300' : 'text-bone-500',
                    )}
                  >
                    {String(scene.index).padStart(2, '0')}
                  </span>
                  <span
                    className={cx(
                      'max-w-[140px] truncate text-[11px]',
                      selected ? 'text-bone-100' : 'text-bone-400',
                    )}
                  >
                    {scene.title}
                  </span>
                  <span
                    className={cx(
                      'shrink-0 rounded-[3px] border px-1 font-mono text-[7.5px]',
                      done === shots.length && shots.length > 0
                        ? 'border-jade-400/30 text-jade-200'
                        : 'border-bone-100/15 text-bone-500',
                    )}
                    title="已装配 / 本场镜头"
                  >
                    {done}/{shots.length}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="mt-3" role="tabpanel">
            {activeScene ? (
              <SceneShootPanel
                scene={activeScene}
                shots={activeShots}
                takes={takes}
                busyShot={busyShot}
                running={running}
                onReadKeyframe={onReadKeyframe}
                onShootOne={shootSingle}
                onShootScene={() =>
                  void runBatch(
                    activeShots.filter((shot) => takes[shot.id]?.status !== 'contract-pending').length
                      ? activeShots.filter((shot) => takes[shot.id]?.status !== 'contract-pending')
                      : activeShots,
                  )
                }
                sceneTaken={sceneTaken}
                frameReady={frameReady}
                projectKey={projectId}
                onReportFrames={reportFrames}
                onGoStoryboard={onGoStoryboard}
              />
            ) : (
              <Panel className="px-6 py-16 text-center text-[11px] text-bone-500">没有可拍摄的场次。</Panel>
            )}
          </div>
        </div>
      )}

      {error && <p className="mt-2 break-words text-[9.5px] text-rust-300/90">{error}</p>}
    </div>
  );
}

function SceneShootPanel({
  scene,
  shots,
  takes,
  busyShot,
  running,
  sceneTaken,
  frameReady,
  projectKey,
  onShootOne,
  onShootScene,
  onReadKeyframe,
  onReportFrames,
  onGoStoryboard,
}: {
  scene: ScreenplayScene;
  shots: StoryboardShot[];
  takes: Record<string, ShootTake>;
  busyShot: string | null;
  running: boolean;
  sceneTaken: number;
  frameReady: Record<string, boolean>;
  projectKey: string | null;
  onShootOne: (shot: StoryboardShot) => void;
  onShootScene: () => void;
  onReadKeyframe: (shotId: string, role: KeyframeRole) => Promise<Blob | null>;
  onReportFrames: (shotId: string, ready: boolean) => void;
  onGoStoryboard: () => void;
}) {
  const seconds = shots.reduce((sum, shot) => sum + shot.durationSec, 0);
  // 只统计关键帧按计划齐了的镜头：缺参考帧的镜头拍不了。
  const readyShots = shots.filter((shot) => frameReady[shot.id]);
  const pending = readyShots.filter((shot) => takes[shot.id]?.status !== 'contract-pending').length;

  return (
    <Panel className="overflow-hidden">
      <div className="flex flex-wrap items-center gap-2 border-b border-bone-100/[0.06] px-4 py-2.5">
        <span className="font-mono text-[8px] tracking-[0.16em] text-bone-500">
          SCENE {String(scene.index).padStart(2, '0')}
        </span>
        <span className="text-[11.5px] text-bone-100">《{scene.title}》</span>
        {scene.status !== 'approved' && <Tag tone="ember">剧本未批准</Tag>}
        <span className="ml-auto flex items-center gap-3 font-mono text-[8.5px] text-bone-500">
          <span className="flex items-center gap-1">
            <Clapperboard className="h-2.5 w-2.5" />
            {shots.length} 镜
          </span>
          <span className="flex items-center gap-1">
            <Clock3 className="h-2.5 w-2.5" />
            {seconds}s
          </span>
          <span>
            {sceneTaken}/{shots.length} 已装配
          </span>
          <button
            type="button"
            onClick={onShootScene}
            disabled={running || Boolean(busyShot) || !readyShots.length}
            className="wb-focus inline-flex h-6 items-center gap-1 rounded-[4px] border border-ember-400/25 px-2 text-[9.5px] text-ember-200 transition-colors hover:border-ember-400/50 disabled:cursor-not-allowed disabled:opacity-40"
            title={
              readyShots.length
                ? pending
                  ? `本场还有 ${pending} 条可装配`
                  : '全部重新装配'
                : '本场还没有镜头生成关键帧，请先去分镜'
            }
          >
            {running ? <Loader2 className="h-2.5 w-2.5 animate-spin" /> : <Film className="h-2.5 w-2.5" />}
            {readyShots.length
              ? pending
                ? `生成本场（${pending}）`
                : '重新装配本场'
              : '待关键帧'}
          </button>
        </span>
      </div>

      {shots.length === 0 && (
        <div className="flex flex-wrap items-center gap-2 px-4 py-6 text-[10px] text-bone-500/80">
          <span>本场还没有分镜，先把这一场拆成镜头再来拍摄。</span>
          <button
            type="button"
            onClick={onGoStoryboard}
            className="wb-focus font-mono text-[8px] tracking-[0.1em] text-ember-400/80 transition-colors hover:text-ember-200"
          >
            去分镜 →
          </button>
        </div>
      )}

      <div className="divide-y divide-bone-100/[0.05]">
        {shots.map((shot) => (
          <ShotTakeRow
            key={shot.id}
            shot={shot}
            take={takes[shot.id]}
            busy={busyShot === shot.id}
            disabled={running || Boolean(busyShot)}
            onShoot={() => onShootOne(shot)}
            onReadKeyframe={onReadKeyframe}
            onReportFrames={onReportFrames}
            projectKey={projectKey}
          />
        ))}
      </div>
    </Panel>
  );
}

function ShotTakeRow({
  shot,
  take,
  busy,
  disabled,
  onShoot,
  onReadKeyframe,
  onReportFrames,
  projectKey,
}: {
  shot: StoryboardShot;
  take?: ShootTake;
  busy: boolean;
  disabled: boolean;
  onShoot: () => void;
  onReadKeyframe: (shotId: string, role: KeyframeRole) => Promise<Blob | null>;
  onReportFrames: (shotId: string, ready: boolean) => void;
  projectKey: string | null;
}) {
  const taken = take?.status === 'contract-pending';
  const failed = take?.status === 'failed';

  // 这一镜计划要几帧就只读几帧：单帧镜头不该等一场三帧的图。
  const roles = useMemo(() => keyframeRolesOf(shot), [shot]);
  const [frames, setFrames] = useState<Partial<Record<KeyframeRole, string>> | null>(null);
  const urlsRef = useRef<string[]>([]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const loaded: Partial<Record<KeyframeRole, string>> = {};
      for (const role of roles) {
        const blob = await onReadKeyframe(shot.id, role).catch(() => null);
        if (cancelled) return;
        if (blob) {
          const url = URL.createObjectURL(blob);
          urlsRef.current.push(url);
          loaded[role] = url;
        }
      }
      if (!cancelled) setFrames(loaded);
    })().catch(() => undefined);
    return () => {
      cancelled = true;
      urlsRef.current.forEach((url) => URL.revokeObjectURL(url));
      urlsRef.current = [];
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shot.id, projectKey]);

  /** 还缺哪几帧：关键帧按计划齐了才能拍，缺一帧就是「应付生成」。 */
  const missingRoles = frames === null ? [] : roles.filter((role) => !frames[role]);
  useEffect(() => {
    if (frames) onReportFrames(shot.id, missingRoles.length === 0);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [frames, shot.id, missingRoles.length]);

  const noFrames = frames !== null && roles.every((role) => !frames[role]);
  const blocked = disabled || frames === null || missingRoles.length > 0;
  const missingLabel = missingRoles.map((role) => KEYFRAME_ROLE_LABELS[role]).join('、');

  return (
    <div className="flex flex-wrap items-start gap-3 px-3 py-2.5">
      <KeyframeStrip frames={frames} roles={roles} />

      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-mono text-[8px] tracking-[0.14em] text-ember-400/80">
            SHOT {String(shot.index).padStart(2, '0')}
          </span>
          <span className="rounded-[3px] border border-jade-400/30 px-1 font-mono text-[8.5px] text-jade-200">
            {shot.durationSec}s
          </span>
          <span className="font-mono text-[8.5px] text-bone-400">{shot.shotSize}</span>
          <span className="text-[9.5px] text-bone-500">
            {shot.cameraAngle} · {shot.cameraMove}
          </span>
          {missingRoles.length > 0 ? (
            <span
              className="rounded-[3px] border border-bone-100/15 px-1 font-mono text-[8px] text-bone-500"
              title={shot.keyframeReason || '这一镜需要的关键帧'}
            >
              {noFrames ? `缺 ${roles.length} 帧` : `还差 ${missingLabel}`}
            </span>
          ) : taken ? (
            <span className="rounded-[3px] border border-ember-400/30 px-1 font-mono text-[8px] text-ember-200">
              已装配 · 契约待定
            </span>
          ) : failed ? (
            <span className="rounded-[3px] border border-rust-400/40 px-1 font-mono text-[8px] text-rust-200">
              失败
            </span>
          ) : (
            <span className="rounded-[3px] border border-bone-100/15 px-1 font-mono text-[8px] text-bone-500">
              未拍摄
            </span>
          )}
        </div>

        {shot.description && (
          <p className="mt-1 truncate font-reading text-[10.5px] leading-4 text-bone-300">{shot.description}</p>
        )}

        <details className="group mt-1">
          <summary className="flex cursor-pointer list-none items-center gap-1 font-mono text-[7.5px] tracking-[0.1em] text-bone-500 transition-colors hover:text-bone-300 [&::-webkit-details-marker]:hidden">
            <ChevronDown className="h-2.5 w-2.5 transition-transform group-open:rotate-180" />
            运镜提示词 · {shot.videoPrompt.length} 字符
          </summary>
          <p className="mt-1 rounded-[4px] border border-bone-100/[0.06] bg-white/[0.012] px-2 py-1.5 font-mono text-[9px] leading-4 text-bone-300">
            {shot.videoPrompt}
          </p>
        </details>

        {take && (
          <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5 font-mono text-[8px] text-bone-500">
            <span className="flex items-center gap-0.5">
              <ShieldCheck className="h-2.5 w-2.5 text-jade-400/70" />
              参考帧 {take.referenceCount}（校验 {take.verifiedReferenceCount}）
            </span>
            <span>{take.contractVersion || '—'}</span>
            <span>提示词 {take.promptLength}</span>
            {take.warnings.slice(0, 1).map((row) => (
              <span key={row} className="text-ember-200/80">
                {row}
              </span>
            ))}
            {take.error && <span className="text-rust-300/90">{take.error}</span>}
          </div>
        )}
      </div>

      <button
        type="button"
        onClick={onShoot}
        disabled={blocked}
        title={
          frames === null
            ? '正在读取关键帧'
            : missingRoles.length
              ? `本镜还差${missingLabel}：先去分镜补齐这几帧，再拍`
              : taken
                ? '重新装配这一条'
                : '用分镜提示词 + 关键帧参考帧装配视频任务'
        }
        className="wb-focus inline-flex h-7 shrink-0 items-center gap-1 rounded-[5px] border border-ember-400/30 bg-ember-400/[0.08] px-2.5 text-[10px] text-ember-100 transition-colors hover:border-ember-400/60 disabled:cursor-not-allowed disabled:opacity-30"
      >
        {busy ? (
          <Loader2 className="h-3 w-3 animate-spin" />
        ) : taken ? (
          <RefreshCw className="h-3 w-3" />
        ) : (
          <PlayCircle className="h-3 w-3" />
        )}
        {missingRoles.length > 0 ? '待关键帧' : taken ? '重新装配' : '生成视频'}
      </button>
    </div>
  );
}

/** 关键帧缩略图：这一镜计划几帧就显示几格，单帧镜头不再留两个空格子。 */
function KeyframeStrip({
  frames,
  roles,
}: {
  frames: Partial<Record<KeyframeRole, string>> | null;
  roles: KeyframeRole[];
}) {
  const missing = frames ? roles.filter((role) => !frames[role]).length : roles.length;

  return (
    <div
      title={
        frames === null
          ? '正在读取关键帧'
          : missing
            ? `还差 ${missing} 帧关键帧；到分镜阶段补齐`
            : `${roles.length} 帧关键帧齐全`
      }
      className="flex shrink-0 gap-1"
    >
      {roles.map((role) => (
        <span
          key={role}
          className={cx(
            'flex h-[38px] w-[68px] items-center justify-center overflow-hidden rounded-[3px] border',
            frames?.[role] ? 'border-bone-100/15' : 'border-dashed border-bone-100/10 bg-white/[0.015]',
          )}
        >
          {frames?.[role] ? (
            <img src={frames[role]} alt={KEYFRAME_ROLE_LABELS[role]} className="h-full w-full object-cover" />
          ) : (
            <span className="font-mono text-[7px] text-bone-500/50">
              {frames === null ? '···' : KEYFRAME_ROLE_LABELS[role]}
            </span>
          )}
        </span>
      ))}
    </div>
  );
}
