import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Aperture,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clapperboard,
  Clock3,
  Loader2,
  RefreshCw,
  Sparkles,
  Square,
} from 'lucide-react';
import { cx } from '@/components/ui/utils';
import { keyframeRolesOf, settingSignature } from '@/services/dramaApi';
import type {
  CastingReport,
  GeneratedKeyframe,
  KeyframeReference,
  KeyframeReferenceStatus,
  KeyframeRole,
  ScreenplayData,
  ScreenplayScene,
  StoryboardData,
  StoryboardSceneResult,
  StoryboardSkillInfo,
  StoryboardShot,
} from '@/services/dramaApi';
import { ShotKeyframeBoard } from '../ShotKeyframeBoard';
import { RegenerateReasonDialog } from '../dialogs/RegenerateReasonDialog';
import { STEP_MAP } from '../pipeline';
import { ActionButton, EmptyCallout, Panel, StageHeader, Tag } from '../ui';

const MAX_SHOT_SEC = 15;
const MIN_SHOT_SEC = 4;

const SHOT_SIZE_LABEL: Record<string, string> = {
  ELS: '大远景',
  LS: '远景',
  MS: '中景',
  MCU: '近景',
  CU: '特写',
  ECU: '大特写',
};

const EMPTY_STATS: StoryboardData['stats'] = {
  shots: 0,
  scenes: 0,
  acts: 0,
  totalDurationSec: 0,
  maxShotSec: 0,
};

function emptyStoryboard(projectId: string, sourceHash: string, settingSig: string): StoryboardData {
  const now = Date.now();
  return {
    version: 'storyboard-v2',
    projectId,
    sourceHash,
    createdAt: now,
    updatedAt: now,
    model: '',
    skill: { name: '', version: '' },
    settingSignature: settingSig,
    stats: EMPTY_STATS,
    shots: [],
    scenes: {},
    warnings: [],
  };
}

/** 把一场的分镜合并进整份分镜表：别的场保持不动，全局序号重排。 */
function mergeScene(
  current: StoryboardData,
  result: StoryboardSceneResult,
  scene: ScreenplayScene,
  settingSig: string,
): StoryboardData {
  const kept = current.shots.filter((shot) => shot.sceneId !== scene.id);
  const shots = [...kept, ...result.shots].sort(
    (a, b) => a.sceneIndex - b.sceneIndex || a.actIndex - b.actIndex || a.part - b.part,
  );
  const renumbered = shots.map((shot, index) => ({ ...shot, index: index + 1 }));
  const totalDurationSec = renumbered.reduce((sum, shot) => sum + shot.durationSec, 0);
  return {
    ...current,
    updatedAt: Date.now(),
    model: result.model || current.model,
    skill: { name: result.skill.name, version: result.skill.version },
    settingSignature: settingSig,
    shots: renumbered,
    stats: {
      shots: renumbered.length,
      scenes: new Set(renumbered.map((shot) => shot.sceneId)).size,
      acts: new Set(renumbered.map((shot) => `${shot.sceneId}:${shot.actIndex}`)).size,
      totalDurationSec,
      maxShotSec: renumbered.reduce((max, shot) => Math.max(max, shot.durationSec), 0),
    },
    scenes: {
      ...current.scenes,
      [scene.id]: {
        sceneId: scene.id,
        status: 'done',
        updatedAt: Date.now(),
        shots: result.shots.length,
        totalDurationSec: result.stats.totalDurationSec,
        warnings: result.warnings,
      },
    },
    warnings: [
      ...current.warnings.filter((row) => !row.startsWith(`第 ${scene.index} 场`)),
      ...result.warnings.map((row) => `第 ${scene.index} 场：${row}`),
    ],
  };
}

export function StoryboardStage({
  projectId,
  screenplay,
  report,
  overallSetting,
  onGenerateScene,
  onSave,
  onRead,
  onSkill,
  onGenerateKeyframe,
  onSaveKeyframe,
  onReadKeyframe,
  onListKeyframeRoles,
  onReadKeyframeReferences,
  onKeyframeReferenceStatus,
  onRequestFolder,
  onGoScreenplay,
  onNotify,
}: {
  projectId: string | null;
  screenplay: ScreenplayData | null;
  report: CastingReport | null;
  /** 项目整体设定：分镜与角色、剧本吃同一份改编方向 */
  overallSetting: string;
  onGenerateScene: (sceneId: string, revisionNote?: string) => Promise<StoryboardSceneResult>;
  onSave: (data: StoryboardData) => Promise<void>;
  onRead: () => Promise<StoryboardData | null>;
  onSkill: () => Promise<StoryboardSkillInfo>;
  onGenerateKeyframe: (
    shot: StoryboardShot,
    role: KeyframeRole,
    anchor?: Blob,
    references?: KeyframeReference[],
    revisionNote?: string,
  ) => Promise<GeneratedKeyframe>;
  onSaveKeyframe: (shotId: string, role: KeyframeRole, blob: Blob) => Promise<void>;
  onReadKeyframe: (shotId: string, role: KeyframeRole) => Promise<Blob | null>;
  onListKeyframeRoles: (shotId: string) => Promise<KeyframeRole[]>;
  onReadKeyframeReferences: (
    shot: StoryboardShot,
    characterIds: string[],
  ) => Promise<KeyframeReference[]>;
  onKeyframeReferenceStatus: (
    shot: StoryboardShot,
    characterIds: string[],
  ) => Promise<KeyframeReferenceStatus>;
  onRequestFolder: () => Promise<unknown>;
  onGoScreenplay: () => void;
  onNotify: (message: string) => void;
}) {
  const step = STEP_MAP.storyboard;
  const [data, setData] = useState<StoryboardData | null>(null);
  const [skill, setSkill] = useState<StoryboardSkillInfo | null>(null);
  const [running, setRunning] = useState(false);
  const [progress, setProgress] = useState({ done: 0, total: 0, current: '' });
  const [failures, setFailures] = useState<{ sceneId: string; title: string; message: string }[]>([]);
  const [errors, setErrors] = useState<string[]>([]);
  const [copied, setCopied] = useState<string | null>(null);
  const cancelRef = useRef(false);

  const scenes = screenplay?.scenes ?? [];
  const approved = useMemo(() => scenes.filter((scene) => scene.status === 'approved'), [scenes]);
  // 项目设定的指纹：分镜生成时记下，设定改了就能发现旧分镜是按老方向拆的。
  const settingSig = useMemo(() => settingSignature(overallSetting), [overallSetting]);
  const settingStale = Boolean(
    data &&
      data.shots.length &&
      (data.settingSignature
        ? data.settingSignature !== settingSig
        : Boolean(overallSetting.trim())),
  );

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const [saved, info] = await Promise.all([
        onRead().catch(() => null),
        onSkill().catch(() => null),
      ]);
      if (cancelled) return;
      if (saved && saved.projectId === projectId) setData(saved);
      if (info) setSkill(info);
    })();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [projectId, screenplay?.updatedAt]);

  /* 分镜里记的是角色名；提取图要的是角色 id，这里按总表（含别名）翻译一次。 */
  const characterIdsFor = useCallback(
    (shot: StoryboardShot): string[] => {
      const byName = new Map<string, string>();
      for (const character of report?.characters ?? []) {
        byName.set(character.name.trim(), character.id);
        for (const alias of character.aliases ?? []) byName.set(alias.trim(), character.id);
      }
      const ids: string[] = [];
      for (const name of shot.characters) {
        const id = byName.get(name.trim());
        if (id && !ids.includes(id)) ids.push(id);
      }
      return ids;
    },
    [report],
  );

  /** 一镜的参考图：本镜出场人物的设定图 + 本场场景空镜。 */
  const readKeyframeReferences = useCallback(
    (shot: StoryboardShot) => onReadKeyframeReferences(shot, characterIdsFor(shot)),
    [characterIdsFor, onReadKeyframeReferences],
  );

  /** 只查参考图在不在：有角色缺设定图时，关键帧按钮要直接禁掉。 */
  const readKeyframeReferenceStatus = useCallback(
    (shot: StoryboardShot) => onKeyframeReferenceStatus(shot, characterIdsFor(shot)),
    [characterIdsFor, onKeyframeReferenceStatus],
  );

  const copyPrompt = useCallback(
    async (shot: StoryboardShot) => {
      try {
        await navigator.clipboard.writeText(shot.videoPrompt);
        setCopied(shot.id);
        window.setTimeout(() => setCopied(null), 1600);
      } catch {
        onNotify('复制失败：浏览器拒绝了剪贴板访问');
      }
    },
    [onNotify],
  );

  const runScenes = useCallback(
    async (targets: ScreenplayScene[], revisionNote?: string) => {
      if (running || !targets.length || !projectId) return;
      cancelRef.current = false;
      setErrors([]);
      setFailures([]);
      setRunning(true);
      setProgress({ done: 0, total: targets.length, current: '' });
      try {
        // 文件夹权限必须在点击手势内申请；失败时不静默丢弃结果。
        await onRequestFolder();
      } catch (error) {
        setRunning(false);
        const message = error instanceof Error ? error.message : '本地文件夹不可用';
        setErrors([`本地文件夹不可用：${message}`]);
        onNotify(message);
        return;
      }
      let working = data ?? emptyStoryboard(projectId, screenplay?.sourceHash ?? '', settingSig);
      let done = 0;
      const failed: { sceneId: string; title: string; message: string }[] = [];
      for (const scene of targets) {
        if (cancelRef.current) break;
        setProgress({ done, total: targets.length, current: `第 ${scene.index} 场《${scene.title}》` });
        try {
          const result = await onGenerateScene(scene.id, revisionNote);
          working = mergeScene(working, result, scene, settingSig);
          await onSave(working);
          setData(working);
        } catch (error) {
          const message = error instanceof Error ? error.message : String(error);
          failed.push({ sceneId: scene.id, title: `第 ${scene.index} 场《${scene.title}》`, message });
        }
        done += 1;
        setProgress({ done, total: targets.length, current: '' });
      }
      setRunning(false);
      setFailures(failed);
      const cancelled = cancelRef.current;
      onNotify(
        cancelled
          ? `已中止：完成 ${done - failed.length} 场`
          : failed.length
            ? `分镜完成 ${done - failed.length} 场，失败 ${failed.length} 场`
            : `分镜已生成：${done} 场`,
      );
    },
    [data, onGenerateScene, onNotify, onRequestFolder, onSave, projectId, running, screenplay?.sourceHash, settingSig],
  );

  const startAll = () => {
    const targets = approved.length ? approved : scenes.filter((scene) => (scene.acts?.length ?? 0) > 0);
    if (!targets.length) {
      onNotify('还没有可拆分的场次，请先在剧本阶段完成改编');
      return;
    }
    const existing = targets.filter((scene) => (data?.scenes?.[scene.id]?.shots ?? 0) > 0);
    const fresh = targets.filter((scene) => !(data?.scenes?.[scene.id]?.shots ?? 0));
    if (fresh.length === 0 && existing.length > 0) {
      // 全部都是重拆：先过理由对话框（理由可空），不再用 confirm 一句话问过。
      setRegenAll(true);
      return;
    }
    void runScenes(fresh);
  };

  /* 重做的理由对话框：单场重拆 / 全部重拆共用一个；理由可空，填了作为修改方向。 */
  const [regenScene, setRegenScene] = useState<ScreenplayScene | null>(null);
  const [regenAll, setRegenAll] = useState(false);

  const shotsByScene = useMemo(() => {
    const map = new Map<string, StoryboardShot[]>();
    for (const shot of data?.shots ?? []) {
      const list = map.get(shot.sceneId) ?? [];
      list.push(shot);
      map.set(shot.sceneId, list);
    }
    return map;
  }, [data]);

  const totalShots = data?.stats.shots ?? 0;
  const totalDuration = data?.stats.totalDurationSec ?? 0;
  const doneScenes = Object.values(data?.scenes ?? {}).filter((row) => row.status === 'done').length;
  // 关键帧不是固定三帧：这里按每镜自己的 plan 汇总，别让用户以为还差一倍的图。
  const allShots = data?.shots ?? [];
  const totalKeyframes = allShots.reduce((sum, shot) => sum + keyframeRolesOf(shot).length, 0);
  const singleFrameShots = allShots.filter((shot) => keyframeRolesOf(shot).length === 1).length;

  /* 场次标签页：与「剧本」阶段同一套交互，避免两页来回切时认知负担。 */
  const [activeSceneId, setActiveSceneId] = useState<string | null>(null);
  const tabRefs = useRef<Record<string, HTMLButtonElement | null>>({});

  useEffect(() => {
    if (!scenes.length) {
      if (activeSceneId !== null) setActiveSceneId(null);
      return;
    }
    if (activeSceneId && scenes.some((scene) => scene.id === activeSceneId)) return;
    const withShots = scenes.find((scene) => (shotsByScene.get(scene.id)?.length ?? 0) > 0);
    setActiveSceneId((withShots ?? scenes[0]).id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scenes, shotsByScene, activeSceneId]);

  const activeIndex = Math.max(0, scenes.findIndex((scene) => scene.id === activeSceneId));
  const activeScene = scenes[activeIndex] ?? scenes[0];
  const activeShots = activeScene ? shotsByScene.get(activeScene.id) ?? [] : [];

  useEffect(() => {
    if (activeSceneId) tabRefs.current[activeSceneId]?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }, [activeSceneId]);

  const moveScene = (delta: number) => {
    const next = scenes[activeIndex + delta];
    if (next) setActiveSceneId(next.id);
  };

  return (
    <div className="wb-fade-up">
      <StageHeader
        step={step}
        stats={[
          { value: String(totalShots), label: '分镜' },
          { value: `${totalDuration}s`, label: '总时长' },
          { value: `${doneScenes}/${scenes.length}`, label: '已拆场次' },
        ]}
        action={
          running ? (
            <ActionButton
              variant="ghost"
              onClick={() => {
                cancelRef.current = true;
                onNotify('将在当前场完成之后中止');
              }}
            >
              <Square className="h-3 w-3" /> 中止
            </ActionButton>
          ) : (
            <ActionButton variant="primary" onClick={startAll} disabled={!scenes.length}>
              <Sparkles className="h-3 w-3" /> {totalShots ? '继续拆分镜' : '生成全剧分镜'}
            </ActionButton>
          )
        }
      />

      <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-1 rounded-[6px] border border-bone-100/[0.09] bg-white/[0.02] px-3 py-2 font-mono text-[8.5px] text-bone-500">
        <span className="flex items-center gap-1.5 text-ember-400/80">
          <Clapperboard className="h-3 w-3" strokeWidth={1.5} />
          SKILL · {skill?.name ?? 'minimax-h3-storyboard'}
        </span>
        <span>
          {skill ? (skill.loaded ? `已加载 v${skill.skillVersion}` : '技能文件缺失 · 走内置兜底') : '读取中…'}
        </span>
        <span>单镜 {MIN_SHOT_SEC}–{MAX_SHOT_SEC}s</span>
        <span>提示词 ≤{skill?.limits.promptLimit ?? 7000} 字符</span>
        <span>MiniMax H3 · 9:16</span>
        {totalShots > 0 && (
          <span title="按每镜实际需要汇总，不是镜数 × 3">
            关键帧 {totalKeyframes} 帧 · {singleFrameShots} 镜只需 1 帧
          </span>
        )}
        {skill?.fingerprint && <span className="text-bone-500/60">fp {skill.fingerprint}</span>}
      </div>

      {settingStale && (
        <div className="mt-3 rounded-[6px] border border-ember-400/25 bg-ember-400/[0.05] px-3 py-2 text-[10px] leading-4 text-ember-100">
          项目设定改过了，这份分镜还是按上一版方向拆的 —— 重新拆分镜，角色气质、节奏与尺度才跟设定一致。
        </div>
      )}

      {running && (
        <div className="mt-3 rounded-[6px] border border-ember-400/25 bg-ember-400/[0.05] px-3 py-2">
          <div className="flex items-center gap-2 text-[10.5px] text-ember-100">
            <Loader2 className="h-3 w-3 animate-spin" />
            <span>
              已处理 {progress.done}/{progress.total}
              {progress.current ? ` · 正在拆分 ${progress.current}` : ''}
            </span>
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
              <li key={row.sceneId} className="break-words">
                {row.title}：{row.message}
              </li>
            ))}
          </ul>
        </div>
      )}

      {!scenes.length ? (
        <Panel className="mt-5 p-5">
          <EmptyCallout
            title="还没有剧本场次"
            body="分镜以场为单位、以幕为最小单元拆分；先把章节改编成逐幕剧本。"
            actions={
              <ActionButton variant="ghost" onClick={onGoScreenplay}>
                回到剧本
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
            aria-label="分镜场次"
            className="mt-2 flex gap-1.5 overflow-x-auto rounded-[8px] border border-bone-100/[0.07] bg-ink-950/30 p-1.5"
          >
            {scenes.map((scene) => {
              const selected = scene.id === activeScene?.id;
              const shotCount = shotsByScene.get(scene.id)?.length ?? 0;
              const sceneState = data?.scenes?.[scene.id];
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
                  {sceneState?.warnings?.length ? (
                    <AlertTriangle className="h-2.5 w-2.5 shrink-0 text-ember-300" />
                  ) : shotCount ? (
                    <span className="shrink-0 rounded-[3px] border border-jade-400/25 px-1 font-mono text-[7.5px] text-jade-200">
                      {shotCount}
                    </span>
                  ) : (
                    <span className="h-1 w-1 shrink-0 rounded-full bg-bone-500/40" />
                  )}
                </button>
              );
            })}
          </div>

          <div className="mt-3" role="tabpanel">
            {activeScene ? (
              <SceneShotsPanel
                projectKey={projectId}
                scene={activeScene}
                shots={activeShots}
                sceneState={data?.scenes?.[activeScene.id]}
                running={running}
                copied={copied}
                onCopy={copyPrompt}
                onRunScene={() => {
                  if ((data?.scenes?.[activeScene.id]?.shots ?? 0) > 0) setRegenScene(activeScene);
                  else void runScenes([activeScene]);
                }}
                onGenerateKeyframe={onGenerateKeyframe}
                onSaveKeyframe={onSaveKeyframe}
                onReadKeyframe={onReadKeyframe}
                onListKeyframeRoles={onListKeyframeRoles}
                onReadKeyframeReferences={readKeyframeReferences}
                onReferenceStatus={readKeyframeReferenceStatus}
                onRequestFolder={onRequestFolder}
                onNotify={onNotify}
              />
            ) : (
              <Panel className="px-6 py-16 text-center text-[11px] text-bone-500">
                还没有场次；重新改编后会按场生成标签页。
              </Panel>
            )}
          </div>
        </div>
      )}

      {data?.warnings?.length ? (
        <div className="mt-4 rounded-[6px] border border-ember-400/20 bg-ember-400/[0.03] px-3 py-2 text-[9.5px] leading-4 text-ember-200/80">
          <div className="flex items-center gap-1.5 font-mono text-[8px] tracking-[0.12em] text-ember-400/70">
            <AlertTriangle className="h-3 w-3" /> NOTES · {data.warnings.length}
          </div>
          <ul className="mt-1 space-y-0.5">
            {data.warnings.slice(0, 6).map((row) => (
              <li key={row} className="break-words">
                · {row}
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      {errors.length > 0 && <p className="mt-2 text-[9.5px] text-rust-300/90">{errors.join(' · ')}</p>}

      {report && !approved.length && scenes.length > 0 && (
        <p className="mt-3 flex items-center gap-1.5 text-[9.5px] text-bone-500/80">
          <Check className="h-3 w-3" /> 剧本尚未全部批准，本次按现有场次拆分；批准后可重新生成。
        </p>
      )}

      {regenScene && (
        <RegenerateReasonDialog
          title={`重新拆分 · 第 ${regenScene.index} 场《${regenScene.title}》`}
          description="会覆盖本场已有的全部分镜与关键帧挂接；已生成的关键帧图片保留在本地但不再被引用。"
          onConfirm={(reason) => {
            setRegenScene(null);
            void runScenes([regenScene], reason);
          }}
          onClose={() => setRegenScene(null)}
        />
      )}

      {regenAll && (
        <RegenerateReasonDialog
          title="重新拆分全部分镜"
          description="所选场次都已有分镜：全部重拆会覆盖它们。修改方向会应用到每一场。"
          onConfirm={(reason) => {
            setRegenAll(false);
            const targets = approved.length ? approved : scenes.filter((scene) => (scene.acts?.length ?? 0) > 0);
            void runScenes(targets, reason);
          }}
          onClose={() => setRegenAll(false)}
        />
      )}
    </div>
  );
}

/** 单场分镜面板：场头 + 该场的所有镜头（标签页只渲染当前场）。 */
function SceneShotsPanel({
  projectKey,
  scene,
  shots,
  sceneState,
  running,
  copied,
  onCopy,
  onRunScene,
  onGenerateKeyframe,
  onSaveKeyframe,
  onReadKeyframe,
  onListKeyframeRoles,
  onReadKeyframeReferences,
  onReferenceStatus,
  onRequestFolder,
  onNotify,
}: {
  projectKey: string | null;
  scene: ScreenplayScene;
  shots: StoryboardShot[];
  sceneState?: StoryboardData['scenes'][string];
  running: boolean;
  copied: string | null;
  onCopy: (shot: StoryboardShot) => Promise<void>;
  onRunScene: () => void;
  onGenerateKeyframe: (
    shot: StoryboardShot,
    role: KeyframeRole,
    anchor?: Blob,
    references?: KeyframeReference[],
    revisionNote?: string,
  ) => Promise<GeneratedKeyframe>;
  onSaveKeyframe: (shotId: string, role: KeyframeRole, blob: Blob) => Promise<void>;
  onReadKeyframe: (shotId: string, role: KeyframeRole) => Promise<Blob | null>;
  onListKeyframeRoles: (shotId: string) => Promise<KeyframeRole[]>;
  onReadKeyframeReferences: (shot: StoryboardShot) => Promise<KeyframeReference[]>;
  onReferenceStatus: (shot: StoryboardShot) => Promise<KeyframeReferenceStatus>;
  onRequestFolder: () => Promise<unknown>;
  onNotify: (message: string) => void;
}) {
  const sceneSeconds = shots.reduce((sum, shot) => sum + shot.durationSec, 0);

  return (
    <Panel className="overflow-hidden">
      <div className="flex flex-wrap items-center gap-2 border-b border-bone-100/[0.06] px-4 py-2.5">
        <span className="font-mono text-[8px] tracking-[0.16em] text-bone-500">
          SCENE {String(scene.index).padStart(2, '0')}
        </span>
        <span className="text-[11.5px] text-bone-100">《{scene.title}》</span>
        <span className="font-mono text-[8.5px] text-bone-500/80">{scene.slug}</span>
        {scene.status !== 'approved' && <Tag tone="ember">未批准</Tag>}
        <span className="ml-auto flex items-center gap-3 font-mono text-[8.5px] text-bone-500">
          <span>{shots.length} 镜</span>
          <span className="flex items-center gap-1">
            <Clock3 className="h-2.5 w-2.5" />
            {sceneSeconds}s
          </span>
          <button
            type="button"
            onClick={onRunScene}
            disabled={running || !scene.acts?.length}
            className="wb-focus inline-flex h-6 items-center gap-1 rounded-[4px] border border-bone-100/15 px-2 text-[9.5px] text-bone-300 transition-colors hover:border-ember-400/40 hover:text-ember-200 disabled:cursor-not-allowed disabled:opacity-40"
          >
            {shots.length ? <RefreshCw className="h-2.5 w-2.5" /> : <Sparkles className="h-2.5 w-2.5" />}
            {shots.length ? '重新拆分' : '拆分镜'}
          </button>
        </span>
      </div>

      {sceneState?.warnings?.length ? (
        <ul className="border-b border-bone-100/[0.05] bg-ember-400/[0.02] px-4 py-1.5 text-[9.5px] leading-4 text-ember-200/80">
          {sceneState.warnings.slice(0, 3).map((row) => (
            <li key={row}>· {row}</li>
          ))}
        </ul>
      ) : null}

      {shots.length === 0 ? (
        <p className="px-4 py-6 text-[10px] text-bone-500/70">
          {scene.acts?.length ? `本场 ${scene.acts.length} 幕尚未拆分镜。` : '本场还没有幕，请先在剧本阶段重写。'}
        </p>
      ) : (
        <div className="grid gap-2.5 p-3 xl:grid-cols-2">
          {shots.map((shot) => (
            <ShotCard
              key={shot.id}
              shot={shot}
              projectKey={projectKey}
              copied={copied}
              onCopy={onCopy}
              onGenerateKeyframe={onGenerateKeyframe}
              onSaveKeyframe={onSaveKeyframe}
              onReadKeyframe={onReadKeyframe}
              onListKeyframeRoles={onListKeyframeRoles}
              onReadKeyframeReferences={onReadKeyframeReferences}
              onReferenceStatus={onReferenceStatus}
              onRequestFolder={onRequestFolder}
              onNotify={onNotify}
            />
          ))}
        </div>
      )}
    </Panel>
  );
}

function ShotCard({
  shot,
  projectKey,
  copied,
  onCopy,
  onGenerateKeyframe,
  onSaveKeyframe,
  onReadKeyframe,
  onListKeyframeRoles,
  onReadKeyframeReferences,
  onReferenceStatus,
  onRequestFolder,
  onNotify,
}: {
  shot: StoryboardShot;
  projectKey: string | null;
  copied: string | null;
  onCopy: (shot: StoryboardShot) => Promise<void>;
  onGenerateKeyframe: (
    shot: StoryboardShot,
    role: KeyframeRole,
    anchor?: Blob,
    references?: KeyframeReference[],
    revisionNote?: string,
  ) => Promise<GeneratedKeyframe>;
  onSaveKeyframe: (shotId: string, role: KeyframeRole, blob: Blob) => Promise<void>;
  onReadKeyframe: (shotId: string, role: KeyframeRole) => Promise<Blob | null>;
  onListKeyframeRoles: (shotId: string) => Promise<KeyframeRole[]>;
  onReadKeyframeReferences: (shot: StoryboardShot) => Promise<KeyframeReference[]>;
  onReferenceStatus: (shot: StoryboardShot) => Promise<KeyframeReferenceStatus>;
  onRequestFolder: () => Promise<unknown>;
  onNotify: (message: string) => void;
}) {
  const overLimit = shot.durationSec > MAX_SHOT_SEC;

  return (
    <article className="rounded-[7px] border border-bone-100/[0.08] bg-white/[0.012] px-3 py-2.5">
      <div className="flex flex-wrap items-center gap-2">
        <span className="font-mono text-[8px] tracking-[0.14em] text-ember-400/80">
          SHOT {String(shot.index).padStart(2, '0')}
        </span>
        <span
          className={cx(
            'rounded-[3px] border px-1 py-0.5 font-mono text-[8.5px]',
            overLimit ? 'border-rust-400/40 text-rust-200' : 'border-jade-400/30 text-jade-200',
          )}
          title={`MiniMax H3 单段 ${MIN_SHOT_SEC}–${MAX_SHOT_SEC} 秒`}
        >
          {shot.durationSec}s
        </span>
        <span className="font-mono text-[8.5px] text-bone-400">
          {shot.shotSize} · {SHOT_SIZE_LABEL[shot.shotSize] ?? shot.shotSize}
        </span>
        <span className="text-[9.5px] text-bone-500">
          {shot.cameraAngle} · {shot.cameraMove}
        </span>
        {shot.parts > 1 && (
          <span className="rounded-[3px] border border-bone-100/15 px-1 font-mono text-[8px] text-bone-400">
            第 {shot.actIndex} 幕 · {shot.part}/{shot.parts}
          </span>
        )}
        <button
          type="button"
          onClick={() => void onCopy(shot)}
          className="wb-focus ml-auto font-mono text-[8px] text-bone-500 transition-colors hover:text-bone-200"
          title="复制 H3 视频提示词"
        >
          {copied === shot.id ? '已复制' : 'COPY'}
        </button>
      </div>

      {shot.description && (
        <p className="mt-1.5 font-reading text-[11px] leading-5 text-bone-300">{shot.description}</p>
      )}

      {shot.characters.length > 0 && (
        <div className="mt-1.5 flex flex-wrap gap-1">
          {shot.characters.map((name) => (
            <span
              key={name}
              className="rounded-[3px] border border-bone-100/10 px-1 py-0.5 text-[8.5px] text-bone-400"
            >
              {name}
            </span>
          ))}
        </div>
      )}

      {shot.dialogue.length > 0 && (
        <ul className="mt-1.5 space-y-0.5 border-l-2 border-ember-400/25 pl-2">
          {shot.dialogue.map((line, index) => (
            <li key={`${line.line}-${index}`} className="text-[10.5px] leading-4 text-bone-300">
              {line.character && <span className="text-bone-500">{line.character}：</span>}「{line.line}」
            </li>
          ))}
        </ul>
      )}

      {/* 运镜提示词默认折叠：长段落会把镜头卡撑散，需要时再展开或直接复制。 */}
      <details className="group mt-2 rounded-[5px] border border-ember-400/15 bg-ember-400/[0.025] px-2 py-1.5">
        <summary className="flex cursor-pointer list-none items-center gap-1 font-mono text-[7.5px] tracking-[0.12em] text-ember-400/70 [&::-webkit-details-marker]:hidden">
          <Aperture className="h-2.5 w-2.5" /> H3 PROMPT
          <span className="text-bone-500/60">{shot.videoPrompt.length}</span>
          <ChevronDown className="ml-auto h-2.5 w-2.5 transition-transform group-open:rotate-180" />
        </summary>
        <p className="mt-1 font-mono text-[9px] leading-4 text-bone-300">{shot.videoPrompt}</p>
      </details>

      {shot.continuity && <p className="mt-1.5 text-[9px] text-bone-500/80">衔接：{shot.continuity}</p>}

      <ShotKeyframeBoard
        shot={shot}
        projectKey={projectKey}
        onGenerate={async (target, role, anchor, references, revisionNote) => {
          // 关键帧要写到本地文件夹：权限必须在点击手势里申请。
          await onRequestFolder();
          return onGenerateKeyframe(target, role, anchor, references, revisionNote);
        }}
        onSave={onSaveKeyframe}
        onRead={onReadKeyframe}
        onListRoles={onListKeyframeRoles}
        onReadReferences={onReadKeyframeReferences}
        onReferenceStatus={onReferenceStatus}
        onNotify={onNotify}
      />
    </article>
  );
}
