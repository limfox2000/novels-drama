/** 单个分镜的关键帧面板：这一镜需要几帧，由分镜自己的 plan 决定。
 *
 *  一帧也能拍：角色维持一个动作、画面几乎不变的镜头，起幅就是全部——
 *  硬塞中段和落幅，只会得到两张几乎一样的图，反而让视频参考帧互相打架。
 *  生成策略：起幅拿「角色设定图 + 场景空镜」当参考合成（多图参考生图），
 *  其余帧以起幅为锚图走修图通道——同一镜的多帧才是同一个主体、同一处场景。 */
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { ChevronDown, ImagePlus, Images, Loader2, RefreshCw } from 'lucide-react';
import { cx } from '@/components/ui/utils';
import {
  KEYFRAME_ROLES,
  KEYFRAME_ROLE_LABELS,
  keyframeRolesOf,
  type GeneratedKeyframe,
  type KeyframeReference,
  type KeyframeReferenceStatus,
  type KeyframeRole,
  type StoryboardShot,
} from '@/services/dramaApi';
import {
  advanceKeyframeTask,
  beginKeyframeTask,
  endKeyframeTask,
  getKeyframeTask,
  subscribeKeyframeTasks,
  taskKeyOf,
} from '@/services/keyframeTasks';
import { ImageLightbox } from './dialogs/ImageLightbox';
import { RegenerateReasonDialog } from './dialogs/RegenerateReasonDialog';

type FrameMap = Partial<Record<KeyframeRole, { blob: Blob; url: string }>>;

const ROLE_HINT: Record<KeyframeRole, string> = {
  first: '参考角色与场景合成，也是同镜其余帧的锚图',
  mid: '动作高点，以起幅为锚图推进',
  last: '收尾状态，决定镜头落点',
};

/** 帧数的中文说法：一句「生成三帧」比「生成 3 帧」更像人话。 */
const COUNT_LABEL: Record<number, string> = { 1: '一帧', 2: '两帧', 3: '三帧' };

/** 展开过哪些镜：模块级记录，切页回来还认得，不必再点一次。
 *  按「项目:镜头」做键，换项目不会串。 */
const EXPANDED = new Set<string>();

const expandKey = (projectKey: string | null, shotId: string) => `${projectKey ?? ''}:${shotId}`;

export function ShotKeyframeBoard({
  shot,
  projectKey,
  onGenerate,
  onSave,
  onRead,
  onListRoles,
  onReadReferences,
  onReferenceStatus,
  onNotify,
}: {
  shot: StoryboardShot;
  projectKey: string | null;
  onGenerate: (
    shot: StoryboardShot,
    role: KeyframeRole,
    anchor?: Blob,
    references?: KeyframeReference[],
    revisionNote?: string,
  ) => Promise<GeneratedKeyframe>;
  onSave: (shotId: string, role: KeyframeRole, blob: Blob) => Promise<void>;
  onRead: (shotId: string, role: KeyframeRole) => Promise<Blob | null>;
  onListRoles: (shotId: string) => Promise<KeyframeRole[]>;
  onReadReferences: (shot: StoryboardShot) => Promise<KeyframeReference[]>;
  onReferenceStatus: (shot: StoryboardShot) => Promise<KeyframeReferenceStatus>;
  onNotify: (message: string) => void;
}) {
  const key = expandKey(projectKey, shot.id);
  // 生成状态挂在模块级 store 上：切阶段卸载后任务继续跑，回来还能接着看进度。
  const taskKey = taskKeyOf(projectKey, shot.id);
  const task = useSyncExternalStore(
    subscribeKeyframeTasks,
    () => getKeyframeTask(taskKey),
    () => undefined,
  );
  const busy: KeyframeRole | null = task ? task.role : null;
  const progress = task ? { done: task.done, total: task.total } : null;
  const [frames, setFrames] = useState<FrameMap>({});
  /** 本地已有哪些帧：只列文件名，不读图；用来在收起状态下也显示 3/3。 */
  const [savedRoles, setSavedRoles] = useState<KeyframeRole[]>([]);
  const [error, setError] = useState<string | null>(null);
  /** 卸载后异步任务还会继续写盘：只有还挂着的实例才去更新缩略图，避免泄漏 object URL。 */
  const mountedRef = useRef(true);
  /** 这一镜实际吃到的参考图，生成后回显，便于判断有没有真的参考到人景。 */
  const [usedRefs, setUsedRefs] = useState<string[]>([]);
  /** 参考图就绪情况：null 表示还在查（查完之前不放行，免得点下去才发现没图）。 */
  const [refStatus, setRefStatus] = useState<KeyframeReferenceStatus | null>(null);
  // 这一镜真正需要的帧：分镜计划的 1–3 帧，顺序固定（起幅 → 中段 → 落幅）。
  const roles = useMemo(() => keyframeRolesOf(shot), [shot]);
  const derivedRoles = useMemo(() => roles.filter((role) => role !== 'first'), [roles]);
  // 正在放大查看哪一帧：与角色卡、选角页一致——点已生成的图是放大看原图，不是重新生成。
  const [lightboxRole, setLightboxRole] = useState<KeyframeRole | null>(null);
  // 待确认的重做请求：重做必须先过理由对话框（理由可空），空帧的首次生成不弹。
  const [regenTarget, setRegenTarget] = useState<{ kind: 'single'; role: KeyframeRole } | { kind: 'all' } | null>(
    null,
  );
  // 分镜可能有几十上百镜：默认收起，只读当前展开的这一镜，避免一次挂满上百张图。
  const [open, setOpen] = useState(() => EXPANDED.has(key));
  const urlsRef = useRef<string[]>([]);

  // 卸载标记：异步任务还在跑时不要再往已卸载的实例里塞 URL。
  useEffect(
    () => () => {
      mountedRef.current = false;
    },
    [],
  );

  /** 把这一镜需要的帧从本地文件夹读回来；先回收上一批 object URL，避免反复展开时堆积。 */
  const loadFrames = useCallback(async () => {
    const loaded: FrameMap = {};
    const urls: string[] = [];
    for (const role of roles) {
      const blob = await onRead(shot.id, role).catch(() => null);
      if (!mountedRef.current) return null;
      if (blob) {
        const url = URL.createObjectURL(blob);
        urls.push(url);
        loaded[role] = { blob, url };
      }
    }
    urlsRef.current.forEach((url) => URL.revokeObjectURL(url));
    urlsRef.current = urls;
    return loaded;
  }, [onRead, shot.id, roles]);

  // 挂载即查本地已有哪些帧：切页回来能自己恢复，不依赖用户再展开一次。
  // 同时查参考图在不在——有角色却没设定图时，这里就要拦住生成。
  useEffect(() => {
    let cancelled = false;
    (async () => {
      const [roles, status] = await Promise.all([
        onListRoles(shot.id).catch(() => []),
        onReferenceStatus(shot).catch(() => null),
      ]);
      if (cancelled) return;
      setSavedRoles(roles.filter((role): role is KeyframeRole => KEYFRAME_ROLES.includes(role)));
      setRefStatus(status);
      // 正在生成的那一镜也自动展开：切回来能立刻看到进度，而不是一个收起的标题。
      if (EXPANDED.has(expandKey(projectKey, shot.id)) || getKeyframeTask(taskKeyOf(projectKey, shot.id))) {
        setOpen(true);
      }
    })().catch(() => undefined);
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shot.id, projectKey]);

  // 关键帧落在本地文件夹里：展开时按 shot.id 读回。
  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    (async () => {
      const loaded = await loadFrames();
      if (cancelled || !loaded) return;
      setFrames(loaded);
      const found = roles.filter((role) => loaded[role]);
      if (found.length) setSavedRoles(found);
    })().catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [open, loadFrames, roles]);

  useEffect(
    () => () => {
      urlsRef.current.forEach((url) => URL.revokeObjectURL(url));
      urlsRef.current = [];
    },
    [],
  );

  /**
   * 任务由「在跑」变「没了」= 这一镜刚跑完（可能是在别的页面上跑完的）：
   * 重新读盘，把新生成的帧补进来。
   */
  const wasRunningRef = useRef(false);
  useEffect(() => {
    const running = Boolean(task);
    if (wasRunningRef.current && !running && mountedRef.current) {
      void (async () => {
        const [roles, loaded] = await Promise.all([
          onListRoles(shot.id).catch(() => []),
          loadFrames().catch(() => null),
        ]);
        if (!mountedRef.current) return;
        setSavedRoles(roles.filter((role): role is KeyframeRole => KEYFRAME_ROLES.includes(role)));
        if (loaded) setFrames(loaded);
      })();
    }
    wasRunningRef.current = running;
  }, [task, onListRoles, loadFrames, shot.id]);

  const toggleOpen = useCallback(() => {
    setOpen((previous) => {
      const next = !previous;
      if (next) EXPANDED.add(expandKey(projectKey, shot.id));
      else EXPANDED.delete(expandKey(projectKey, shot.id));
      return next;
    });
  }, [projectKey, shot.id]);

  const putFrame = useCallback((role: KeyframeRole, blob: Blob) => {
    // 已卸载就别再建 URL：没人会 revoke，等于漏内存。任务本身仍在继续写盘。
    if (!mountedRef.current) return;
    setFrames((previous) => {
      const old = previous[role];
      if (old) URL.revokeObjectURL(old.url);
      return { ...previous, [role]: { blob, url: URL.createObjectURL(blob) } };
    });
    setSavedRoles((previous) => (previous.includes(role) ? previous : [...previous, role]));
  }, []);

  const runOne = useCallback(
    async (role: KeyframeRole, anchor?: Blob, references?: KeyframeReference[], revisionNote?: string) => {
      const result = await onGenerate(shot, role, anchor, references, revisionNote);
      await onSave(shot.id, role, result.blob);
      putFrame(role, result.blob);
      setUsedRefs(result.referenceRoles);
      return { blob: result.blob, result };
    },
    [onGenerate, onSave, putFrame, shot],
  );

  /**
   * 起幅要参考图。本镜有角色却读不到角色设定图时**直接失败**——
   * 纯文字生成出来的脸一定不是这个角色，那种「生成了但没法用」比报错更费时间。
   */
  const loadReferences = useCallback(async () => {
    const references = await onReadReferences(shot).catch(() => []);
    const hasCharacterRef = references.some((row) => row.role === 'character');
    if (shot.characters.length > 0 && !hasCharacterRef) {
      throw new Error(
        `SHOT ${String(shot.index).padStart(2, '0')} · 本镜有角色（${shot.characters.join('、')}）但没有角色设定图，已停止生成：先在「角色」页生成设定图，否则画面里的脸不是这个角色`,
      );
    }
    return references;
  }, [onReadReferences, shot]);

  const generateSingle = useCallback(
    async (role: KeyframeRole, revisionNote?: string) => {
      // 以 store 里的任务为准：另一个实例（切页前的组件）可能已经在跑了。
      if (getKeyframeTask(taskKey)) return;
      setError(null);
      EXPANDED.add(expandKey(projectKey, shot.id));
      setOpen(true);
      beginKeyframeTask(taskKey, shot.id, role, 1);
      try {
        const anchor = role === 'first' ? undefined : frames.first?.blob;
        const references = anchor ? undefined : await loadReferences();
        await runOne(role, anchor, references, revisionNote);
        onNotify(`SHOT ${String(shot.index).padStart(2, '0')} · ${KEYFRAME_ROLE_LABELS[role]}已生成`);
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        if (mountedRef.current) setError(message);
        onNotify(message);
      } finally {
        endKeyframeTask(taskKey);
      }
    },
    [frames.first, loadReferences, onNotify, projectKey, runOne, shot.id, shot.index, taskKey],
  );

  const generateAll = useCallback(
    async (revisionNote?: string) => {
      if (getKeyframeTask(taskKey)) return;
      setError(null);
      EXPANDED.add(expandKey(projectKey, shot.id));
      setOpen(true);
      beginKeyframeTask(taskKey, shot.id, 'first', roles.length);
      try {
        const references = await loadReferences();
        const { blob: anchor } = await runOne('first', undefined, references, revisionNote);
        // 从索引 1 开始的帧都以起幅为锚图推进；done 记的是「已完成的帧数」。
        for (const [index, role] of derivedRoles.entries()) {
          advanceKeyframeTask(taskKey, role, index + 1);
          await runOne(role, anchor, undefined, revisionNote);
        }
        onNotify(
          `SHOT ${String(shot.index).padStart(2, '0')} · ${COUNT_LABEL[roles.length] ?? `${roles.length} 帧`}关键帧已生成`,
        );
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        if (mountedRef.current) setError(message);
        onNotify(message);
      } finally {
        endKeyframeTask(taskKey);
      }
    },
    [derivedRoles, loadReferences, onNotify, projectKey, roles.length, runOne, shot.id, shot.index, taskKey],
  );

  const hasFrame = (role: KeyframeRole) => Boolean(frames[role]) || savedRoles.includes(role);
  const ready = roles.filter(hasFrame).length;
  const allReady = ready === roles.length;
  const countLabel = COUNT_LABEL[roles.length] ?? `${roles.length} 帧`;
  // 有角色 → 必须有角色设定图；查不到就拦住，不允许降级成纯文字。
  const missingCharacterPlate = shot.characters.length > 0 && (refStatus === null || refStatus.characters === 0);
  // 其余帧只要有起幅可依，就不必再过参考图这一关。
  const blockedFirst = missingCharacterPlate;
  const blockedDerived = missingCharacterPlate && !frames.first;

  return (
    <div className="mt-2 rounded-[6px] border border-bone-100/[0.07] bg-ink-950/30 px-2.5 py-2">
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={toggleOpen}
          className="wb-focus flex items-center gap-1 font-mono text-[7.5px] tracking-[0.12em] text-jade-400/70 transition-colors hover:text-jade-200"
          title={`展开/收起这一镜的 ${roles.length} 帧`}
        >
          <Images className="h-2.5 w-2.5" /> KEYFRAME
          <ChevronDown className={cx('h-2.5 w-2.5 transition-transform', open && 'rotate-180')} />
        </button>
        <span
          className={cx('font-mono text-[8px]', allReady ? 'text-jade-300/80' : 'text-bone-500')}
          title="已生成的帧数：收起状态下也能看到"
        >
          {ready}/{roles.length}
        </span>
        <span
          className="rounded-[3px] border border-bone-100/15 px-1 font-mono text-[7.5px] text-bone-500"
          title={shot.keyframeReason || '这一镜需要几帧由画面变化幅度决定'}
        >
          {roles.length === 1 ? '单帧' : `${roles.length} 帧`}
        </span>
        {task && <Loader2 className="h-2.5 w-2.5 animate-spin text-jade-300" aria-hidden />}
        <button
          type="button"
          onClick={() => (allReady ? setRegenTarget({ kind: 'all' }) : void generateAll())}
          disabled={Boolean(busy) || blockedFirst}
          className="wb-focus ml-auto inline-flex h-6 items-center gap-1 rounded-[4px] border border-jade-400/25 px-2 text-[9.5px] text-jade-200 transition-colors hover:border-jade-400/50 disabled:cursor-not-allowed disabled:border-rust-400/30 disabled:text-rust-200/70 disabled:opacity-60"
          title={
            blockedFirst
              ? '本镜有角色但缺角色设定图，已禁止生成：先到「角色」页生成设定图'
              : roles.length === 1
                ? '本镜画面变化小，只需一帧：起幅参考角色设定图与场景空镜合成'
                : '起幅参考角色设定图与场景空镜合成，其余帧以起幅为锚图推进'
          }
        >
          {busy ? <Loader2 className="h-2.5 w-2.5 animate-spin" /> : <ImagePlus className="h-2.5 w-2.5" />}
          {blockedFirst
            ? '缺角色设定图'
            : allReady
              ? roles.length === 1
                ? '重做本帧'
                : `重做${countLabel}`
              : roles.length === 1
                ? '生成本帧'
                : `生成${countLabel}`}
        </button>
        <span className="font-mono text-[7.5px] text-bone-500/70">拍摄页会自动挂接这些帧</span>
      </div>

      {shot.keyframeReason && (
        <p className="mt-1 font-mono text-[7.5px] leading-3 text-bone-500/70">
          PLAN · {roles.length} 帧 · {shot.keyframeReason}
        </p>
      )}

      {blockedFirst && (
        <p className="mt-1.5 rounded-[4px] border border-rust-400/25 bg-rust-400/[0.05] px-2 py-1 text-[8.5px] leading-4 text-rust-200">
          本镜有角色（{shot.characters.join('、')}）但缺角色设定图，已禁止生成 —— 先到「角色」页生成设定图，
          否则画面里的脸不是这个角色。
        </p>
      )}

      {open && (
        <div
          className="mt-1.5 grid gap-1.5"
          style={{ gridTemplateColumns: `repeat(${roles.length}, minmax(0, 1fr))` }}
        >
          {roles.map((role) => {
            const frame = frames[role];
            const roleBusy = busy === role;
            const blockGenerate = Boolean(busy) || (role === 'first' ? blockedFirst : blockedDerived);
            return (
              <div key={role} className="group relative">
                {/* 已有图 → 点击放大看原图（与角色卡、选角页统一）；空帧 → 点击生成。 */}
                <button
                  type="button"
                  onClick={frame ? () => setLightboxRole(role) : () => void generateSingle(role)}
                  disabled={!frame && blockGenerate}
                  title={
                    frame
                      ? `${KEYFRAME_ROLE_LABELS[role]} · 点击放大查看原图`
                      : `${KEYFRAME_ROLE_LABELS[role]} · ${ROLE_HINT[role]}`
                  }
                  className={cx(
                    'wb-focus relative block w-full overflow-hidden rounded-[4px] border transition-colors',
                    hasFrame(role)
                      ? 'cursor-zoom-in border-bone-100/15 hover:border-jade-400/50'
                      : 'cursor-pointer border-dashed border-bone-100/15 hover:border-bone-100/30',
                  )}
                  style={{ aspectRatio: '16 / 9' }}
                >
                  {frame ? (
                    <img src={frame.url} alt={KEYFRAME_ROLE_LABELS[role]} className="h-full w-full object-cover" />
                  ) : (
                    <span className="flex h-full w-full flex-col items-center justify-center gap-0.5 bg-white/[0.015] text-bone-500/60">
                      <ImagePlus className="h-3 w-3" />
                      <span className="font-mono text-[7.5px]">
                        {savedRoles.includes(role) ? '读取中…' : KEYFRAME_ROLE_LABELS[role]}
                      </span>
                    </span>
                  )}
                  {roleBusy && (
                    <span className="absolute inset-0 flex items-center justify-center bg-ink-950/65">
                      <Loader2 className="h-3.5 w-3.5 animate-spin text-jade-200" />
                    </span>
                  )}
                </button>
                {/* 重新生成收进右上角悬停按钮：先过理由对话框（理由可空）。 */}
                {frame && !roleBusy && (
                  <button
                    type="button"
                    onClick={() => setRegenTarget({ kind: 'single', role })}
                    disabled={blockGenerate}
                    title={`重新生成${KEYFRAME_ROLE_LABELS[role]}（以起幅为锚图）`}
                    className="wb-focus absolute right-1 top-1 rounded-[3px] bg-ink-950/70 p-0.5 opacity-0 transition-opacity hover:bg-ink-950/90 group-hover:opacity-100 disabled:cursor-not-allowed"
                  >
                    <RefreshCw className="h-2.5 w-2.5 text-bone-200" />
                  </button>
                )}
                <span className="mt-0.5 flex items-center justify-between font-mono text-[7px] text-bone-500/70">
                  <span>{KEYFRAME_ROLE_LABELS[role]}</span>
                  <span>{hasFrame(role) ? '参考帧' : '空'}</span>
                </span>
              </div>
            );
          })}
        </div>
      )}

      {open && usedRefs.length > 0 && (
        <p className="mt-1 font-mono text-[7.5px] text-jade-300/60">
          REF · {usedRefs.map((role) => (role === 'character' ? '角色图' : role === 'scene' ? '场景图' : '参考图')).join(' + ')}
          {refStatus && !refStatus.scene && ' · 缺场景空镜，只约束了人物'}
        </p>
      )}

      {progress && progress.total > 1 && (
        <div className="mt-1.5 flex items-center gap-1.5 text-[8.5px] text-jade-200/80">
          <Loader2 className="h-2.5 w-2.5 animate-spin" />
          关键帧 {progress.done}/{progress.total} · 正在生成{' '}
          {task ? KEYFRAME_ROLE_LABELS[task.role] : ''}（切到别的阶段也会继续跑）
        </div>
      )}

      {error && <p className="mt-1.5 break-words text-[8.5px] text-rust-300/90">{error}</p>}

      {lightboxRole && frames[lightboxRole] && (
        <ImageLightbox
          src={frames[lightboxRole].url}
          title={`SHOT ${String(shot.index).padStart(2, '0')} · ${KEYFRAME_ROLE_LABELS[lightboxRole]} 原图`}
          subtitle={`${shot.characters.join('、') || '无角色'} · ${ROLE_HINT[lightboxRole]}`}
          onClose={() => setLightboxRole(null)}
        />
      )}

      {regenTarget && (
        <RegenerateReasonDialog
          title={
            regenTarget.kind === 'all'
              ? `重做${countLabel}（SHOT ${String(shot.index).padStart(2, '0')}）`
              : `重新生成${KEYFRAME_ROLE_LABELS[regenTarget.role]}（SHOT ${String(shot.index).padStart(2, '0')}）`
          }
          description={
            regenTarget.kind === 'all'
              ? '起幅参考角色设定图与场景空镜合成，其余帧以起幅为锚图推进；会覆盖本镜已有帧。'
              : `会覆盖当前${KEYFRAME_ROLE_LABELS[regenTarget.role]}。`
          }
          onConfirm={(reason) => {
            setRegenTarget(null);
            if (regenTarget.kind === 'all') void generateAll(reason);
            else void generateSingle(regenTarget.role, reason);
          }}
          onClose={() => setRegenTarget(null)}
        />
      )}
    </div>
  );
}
