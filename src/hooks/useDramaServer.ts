import { useCallback, useEffect, useRef, useState } from 'react';
import {
  dramaApi,
  keyframeRolesOf,
  type ApiError,
  type CastingReport,
  type DramaJob,
  type DramaProject,
  type GeneratedCharacterImage,
  type GeneratedImageEdit,
  type GeneratedKeyframe,
  type GeneratedSceneImage,
  type Health,
  type ImageReview,
  type StyleAnalysisResult,
  type ImageConfigPatch,
  type ImageTestResult,
  type JobStatus,
  type KeyframeReference,
  type KeyframeReferenceStatus,
  type KeyframeRole,
  type ModelConfig,
  type ModelConfigPatch,
  type ModelTestResult,
  type ScreenplayData,
  type ScreenplayJob,
  type ShootData,
  type SourceData,
  type StoryboardData,
  type StoryboardSceneResult,
  type StoryboardShot,
  type VideoTaskReference,
  type VideoTaskResult,
} from '@/services/dramaApi';
import { bindProjectDir, type ProjectDirHandle } from '@/services/localImageStore';
import { blobToDataUrl } from '@/services/imageUtils';
import {
  clearLocalDerived,
  getLocalFolderPermission,
  getLocalProjectHandle,
  inspectFolder,
  listLocalProjects,
  LocalStoreError,
  newJobId,
  newProjectId,
  openLocalFolder as openFolderFromHandle,
  pickLocalProjectFolder,
  readLocalProjectMeta,
  readLocalProjectSnapshot,
  readLocalScreenplay,
  removeLocalProjectFromShelf,
  requestLocalFolderPermission,
  requireFsa,
  saveLocalCharacterImage,
  saveLocalReport,
  saveLocalScreenplay,
  saveLocalStoryboard,
  readLocalStoryboard,
  saveLocalKeyframe,
  readLocalKeyframe,
  listLocalKeyframeRoles,
  readLocalCharacterImage,
  readLocalSceneImage,
  localCharacterImageExists,
  localSceneImageExists,
  saveLocalShoot,
  readLocalShoot,
  upsertLocalProject,
  writeLocalProjectMeta,
  writeLocalSource,
  type LocalProjectIndex,
  type LocalProjectSnapshot,
} from '@/services/localProjectStore';

const SELECTED_PROJECT_KEY = 'novels-drama:selected-project';
const POLL_INTERVAL_MS = 1600;
const POLL_RETRY_MS = 2800;

const TERMINAL: JobStatus[] = ['succeeded', 'failed', 'cancelled', 'interrupted'];

export interface DramaServerState {
  loading: boolean;
  localReady: boolean;
  online: boolean | null;
  health: Health | null;
  config: ModelConfig | null;
  projects: LocalProjectIndex[];
  project: DramaProject | null;
  source: SourceData | null;
  job: DramaJob | null;
  report: CastingReport | null;
  screenplay: ScreenplayData | null;
  screenplayJob: ScreenplayJob | null;
  busy: string | null;
  error: string | null;
  /** 浏览器需要用户手势重新授权本地文件夹。 */
  needsPermission: boolean;
  /** IndexedDB 中已没有该项目的文件夹句柄。 */
  folderMissing: boolean;
  folderName: string | null;
  /** 结果已生成但写入本地失败，可手动重试。 */
  resultPending: boolean;
}

export interface ImportSourceResult {
  project: DramaProject;
  source: SourceData;
}

const INITIAL_STATE: DramaServerState = {
  loading: true,
  localReady: false,
  online: null,
  health: null,
  config: null,
  projects: [],
  project: null,
  source: null,
  job: null,
  report: null,
  screenplay: null,
  screenplayJob: null,
  busy: null,
  error: null,
  needsPermission: false,
  folderMissing: false,
  folderName: null,
  resultPending: false,
};

function errorMessage(error: unknown, fallback: string): string {
  return error instanceof Error ? error.message : fallback;
}

/** 把「评价建议」的英文短语并入原提示词；两端为空时不产生多余逗号。 */
function joinPrompt(base: string | undefined, extra: string | undefined): string {
  return [base?.trim(), extra?.trim()].filter(Boolean).join(', ');
}

function isApiError(error: unknown, status: number): boolean {
  return Boolean(error && typeof error === 'object' && (error as ApiError).status === status);
}

function isOfflineError(error: unknown): boolean {
  return !(error as ApiError | null)?.status;
}

function sourceFromSnapshot(snapshot: LocalProjectSnapshot): SourceData | null {
  if (!snapshot.project.source) return null;
  return {
    source: snapshot.project.source,
    chapters: snapshot.chapters,
    charCount: snapshot.project.source.charCount,
    preview: snapshot.text.slice(0, 600),
  };
}

function withLocalStamp(project: DramaProject): DramaProject {
  return { ...project, updatedAt: Date.now(), revision: (Number(project.revision) || 0) + 1 };
}

/** 书架索引与 project.json 都兼容 DramaProject；写盘前只保留项目字段，避免索引字段混入文件。 */
function pickProject(project: DramaProject): DramaProject {
  return {
    id: project.id,
    title: project.title,
    imageStyle: project.imageStyle,
    overallSetting: project.overallSetting,
    createdAt: project.createdAt,
    updatedAt: project.updatedAt,
    revision: project.revision,
    source: project.source,
    analysis: project.analysis,
    screenplay: project.screenplay,
  };
}

/**
 * 合并任务返回的项目状态：只采纳分析/剧本运行状态，保留运行期间用户对
 * 标题、画风、整体设定等本地字段的修改，避免被任务启动时的快照覆盖。
 */
function mergeJobProject(
  local: DramaProject,
  remote: DramaProject | undefined,
  kind: 'analysis' | 'screenplay',
  fallback: DramaProject['analysis'] | NonNullable<DramaProject['screenplay']>,
): DramaProject {
  const next: DramaProject = { ...local, source: local.source, revision: local.revision };
  if (kind === 'analysis') {
    next.analysis = remote?.analysis ?? (fallback as DramaProject['analysis']);
  } else {
    next.screenplay =
      remote?.screenplay ?? (fallback as NonNullable<DramaProject['screenplay']>);
  }
  return withLocalStamp(next);
}

export function useDramaServer() {
  const [state, setState] = useState<DramaServerState>(INITIAL_STATE);
  const [analysisPollId, setAnalysisPollId] = useState<string | null>(null);
  const [screenplayPollId, setScreenplayPollId] = useState<string | null>(null);
  const analysisPollProjectRef = useRef<string | null>(null);
  const screenplayPollProjectRef = useRef<string | null>(null);

  const mounted = useRef(true);
  const stateRef = useRef(state);
  const projectRef = useRef<DramaProject | null>(null);
  const reportRef = useRef<CastingReport | null>(null);
  const screenplayRef = useRef<ScreenplayData | null>(null);
  const projectsRef = useRef<LocalProjectIndex[]>([]);
  const pendingSaveRef = useRef<(() => Promise<void>) | null>(null);

  useEffect(() => {
    stateRef.current = state;
  }, [state]);

  const patch = useCallback((next: Partial<DramaServerState>) => {
    if (!mounted.current) return;
    setState((previous) => ({ ...previous, ...next }));
  }, []);

  const rememberSelected = useCallback((projectId: string | null) => {
    try {
      if (projectId) window.localStorage.setItem(SELECTED_PROJECT_KEY, projectId);
      else window.localStorage.removeItem(SELECTED_PROJECT_KEY);
    } catch {
      /* 隐私模式下忽略 */
    }
  }, []);

  const setProjectState = useCallback((project: DramaProject | null) => {
    projectRef.current = project;
    if (mounted.current) {
      setState((previous) => ({ ...previous, project }));
    }
  }, []);

  const setReportState = useCallback((report: CastingReport | null) => {
    reportRef.current = report;
    if (mounted.current) setState((previous) => ({ ...previous, report }));
  }, []);

  const setScreenplayState = useCallback((screenplay: ScreenplayData | null) => {
    screenplayRef.current = screenplay;
    if (mounted.current) setState((previous) => ({ ...previous, screenplay }));
  }, []);

  const applyProjects = useCallback((projects: LocalProjectIndex[]) => {
    projectsRef.current = projects;
    if (!mounted.current) return;
    setState((previous) => {
      if (previous.project && projects.some((row) => row.id === previous.project?.id)) {
        return { ...previous, projects, project: pickProject(previous.project) };
      }
      return { ...previous, projects, project: projects[0] ? pickProject(projects[0]) : null };
    });
  }, []);

  /** 写 project.json + 刷新书架；失败必须冒泡，不能静默。 */
  const persistProject = useCallback(
    async (project: DramaProject, options: { refreshList?: boolean } = {}) => {
      await writeLocalProjectMeta(project);
      projectRef.current = project;
      if (mounted.current) {
        setState((previous) => ({
          ...previous,
          project: previous.project?.id === project.id ? project : previous.project,
        }));
      }
      if (options.refreshList !== false) {
        const rows = await listLocalProjects();
        applyProjects(rows);
      }
    },
    [applyProjects],
  );

  const loadProjectLocal = useCallback(
    async (projectId: string, hint?: LocalProjectIndex | null) => {
      const index =
        hint ?? projectsRef.current.find((row) => row.id === projectId) ?? null;
      const handle = await getLocalProjectHandle(projectId);
      const base = index
        ? {
            project: pickProject(index),
            folderName: index.folderName,
          }
        : {
            project: projectRef.current?.id === projectId ? stateRef.current.project : null,
            folderName: null,
          };

      setAnalysisPollId(null);
      setScreenplayPollId(null);
      pendingSaveRef.current = null;
      setState((previous) => ({
        ...previous,
        project: base.project,
        source: null,
        job: null,
        report: null,
        screenplay: null,
        screenplayJob: null,
        needsPermission: false,
        folderMissing: false,
        folderName: base.folderName,
        resultPending: false,
        error: null,
      }));
      projectRef.current = base.project;
      reportRef.current = null;
      screenplayRef.current = null;

      if (!handle) {
        patch({ folderMissing: true, needsPermission: false });
        return;
      }
      const permission = await getLocalFolderPermission(handle);
      if (permission !== 'granted') {
        patch({
          needsPermission: true,
          folderName: handle.name,
          error: `需要重新授权文件夹「${handle.name}」后才能读取项目文件`,
        });
        return;
      }
      await loadProjectFiles(projectId, handle, true);
    },
    [patch],
  );

  const loadProjectFiles = useCallback(
    async (projectId: string, handle: ProjectDirHandle, resumePolls: boolean) => {
      try {
        const { snapshot } = await readLocalProjectSnapshot(projectId);
        if (!mounted.current || projectRef.current?.id !== projectId) return;
        const project = snapshot.project;
        projectRef.current = project;
        reportRef.current = snapshot.report;
        screenplayRef.current = snapshot.screenplay;
        setState((previous) => ({
          ...previous,
          project,
          source: sourceFromSnapshot(snapshot),
          report: snapshot.report,
          screenplay: snapshot.screenplay,
          needsPermission: false,
          folderMissing: false,
          folderName: handle.name,
          error: null,
        }));
        if (!resumePolls) return;
        const analysisJobId = project.analysis?.jobId;
        if (project.analysis?.status === 'running' && analysisJobId) {
          analysisPollProjectRef.current = project.id;
          setAnalysisPollId(analysisJobId);
        }
        const screenplayJobId = project.screenplay?.jobId;
        if (project.screenplay?.status === 'running' && screenplayJobId) {
          screenplayPollProjectRef.current = project.id;
          setScreenplayPollId(screenplayJobId);
        }
      } catch (error) {
        patch({
          error: errorMessage(error, '读取本地项目失败'),
          needsPermission:
            error instanceof LocalStoreError && error.code === 'permission' ? true : undefined,
        });
      }
    },
    [patch],
  );

  const bootstrap = useCallback(async () => {
    patch({ loading: true, error: null });
    let projects: LocalProjectIndex[] = [];
    try {
      projects = await listLocalProjects();
      projectsRef.current = projects;
    } catch {
      projects = [];
    }

    let preferred: string | null = null;
    try {
      preferred = window.localStorage.getItem(SELECTED_PROJECT_KEY);
    } catch {
      preferred = null;
    }
    const initial = projects.find((row) => row.id === preferred) ?? projects[0] ?? null;

    if (!mounted.current) return;
    setState((previous) => ({
      ...previous,
      loading: false,
      localReady: true,
      projects,
      project: initial ? pickProject(initial) : null,
    }));
    projectRef.current = initial ? pickProject(initial) : null;
    if (initial) {
      await loadProjectLocal(initial.id, initial);
    }

    void dramaApi
      .health()
      .then((health) => {
        patch({ health, online: true });
        void dramaApi
          .getModelConfig()
          .then((config) => patch({ config }))
          .catch(() => undefined);
      })
      .catch((error) => {
        patch({
          online: false,
          health: null,
          error: errorMessage(error, '无法连接分析服务，当前仅可浏览本地项目'),
        });
      });
  }, [loadProjectLocal, patch]);

  useEffect(() => {
    mounted.current = true;
    void bootstrap();
    return () => {
      mounted.current = false;
    };
  }, [bootstrap]);

  /* ───────────────────────── 任务轮询与结果落盘 ───────────────────────── */

  const applyProjectAfterJob = useCallback(
    async (projectId: string, job: DramaJob) => {
      const local = await readLocalProjectMeta(projectId);
      const kind = job.kind === 'screenplay' ? 'screenplay' : 'analysis';
      const localState = (kind === 'analysis' ? local.analysis : local.screenplay) as
        | { jobId?: string }
        | undefined;
      if (!localState?.jobId || localState.jobId !== job.id) {
        // 本地已换成新任务（或其他标签页启动的任务），旧结果不得覆盖。
        return local;
      }
      const remote = job.projectState;
      const fallbackStatus =
        job.status === 'cancelled'
          ? ('cancelled' as const)
          : job.status === 'interrupted'
            ? ('interrupted' as const)
            : ('failed' as const);
      const fallbackState = {
        ...(kind === 'analysis'
          ? local.analysis ?? { status: 'none' as const }
          : local.screenplay ?? { status: 'none' as const }),
        status: fallbackStatus,
        jobId: job.id,
        finishedAt: job.finishedAt ?? Date.now(),
        error: job.error ?? undefined,
      };
      const next = mergeJobProject(local, remote, kind, fallbackState);
      await persistProject(next);
      return next;
    },
    [persistProject],
  );

  const saveTerminalProjectState = useCallback(
    async (job: DramaJob) => {
      try {
        const project = await applyProjectAfterJob(job.projectId, job);
        if (projectRef.current?.id === job.projectId) {
          projectRef.current = project;
          setState((previous) => ({ ...previous, project }));
        }
      } catch (error) {
        patch({ error: `任务已结束，但本地 project.json 写入失败：${errorMessage(error, '未知错误')}` });
      }
    },
    [applyProjectAfterJob, patch],
  );

  const markJobLost = useCallback(
    async (projectId: string, kind: 'analysis' | 'screenplay', jobId: string) => {
      try {
        const local = await readLocalProjectMeta(projectId);
        const stateForKind =
          kind === 'analysis' ? local.analysis : local.screenplay ?? { status: 'none' as const };
        if (stateForKind?.jobId !== jobId) return;
        const nextState = {
          ...stateForKind,
          status: 'interrupted' as const,
          error: '服务器已重启或任务结果已过期；本地已有产出不受影响，重跑将从零开始。',
        };
        const next = withLocalStamp({
          ...local,
          analysis: kind === 'analysis' ? nextState : local.analysis,
          screenplay: kind === 'screenplay' ? nextState : local.screenplay,
        });
        await persistProject(next);
        if (projectRef.current?.id === projectId) {
          setState((previous) => ({
            ...previous,
            project: next,
            job:
              kind === 'analysis' && previous.job?.id === jobId
                ? { ...previous.job, status: 'interrupted', error: nextState.error }
                : previous.job,
            screenplayJob:
              kind === 'screenplay' && previous.screenplayJob?.id === jobId
                ? { ...previous.screenplayJob, status: 'interrupted', error: nextState.error }
                : previous.screenplayJob,
          }));
        }
      } catch {
        patch({ error: '任务已丢失，且本地状态写入失败，请重新打开项目确认。' });
      }
    },
    [patch, persistProject],
  );

  const applyAnalysisResult = useCallback(
    async (job: DramaJob) => {
      const result = await dramaApi.getAnalysisJobResult(job.id);
      const local = await readLocalProjectMeta(job.projectId);
      if (local.analysis?.jobId !== job.id) return local;
      await saveLocalReport(job.projectId, result.report);
      const remote = result.job.projectState ?? result.projectState;
      const next = mergeJobProject(local, remote, 'analysis', remote?.analysis ?? local.analysis);
      await persistProject(next);
      reportRef.current = result.report;
      if (projectRef.current?.id === job.projectId) {
        setReportState(result.report);
        setProjectState(next);
      }
      return next;
    },
    [persistProject, setProjectState, setReportState],
  );

  const applyScreenplayResult = useCallback(
    async (job: ScreenplayJob, onlySceneId?: string | null) => {
      const result = await dramaApi.getScreenplayJobResult(job.id);
      const local = await readLocalProjectMeta(job.projectId);
      if (local.screenplay?.jobId !== job.id) return local;
      // 从该项目自己的文件读取最新剧本，避免切换项目后误用另一个项目的内存副本。
      const current = onlySceneId ? await readLocalScreenplay(job.projectId) : null;
      let screenplay = result.screenplay;
      if (onlySceneId && current && current.sourceHash === result.screenplay.sourceHash) {
        const replacement = result.screenplay.scenes.find((scene) => scene.id === onlySceneId);
        if (replacement) {
          const scenes = current.scenes.map((scene) =>
            scene.id === onlySceneId ? { ...replacement, status: scene.status, approvedAt: scene.approvedAt } : scene,
          );
          screenplay = {
            ...result.screenplay,
            scenes,
            stats: {
              ...result.screenplay.stats,
              approvedScenes: scenes.filter((scene) => scene.status === 'approved').length,
            },
            updatedAt: Date.now(),
          };
        }
      }
      await saveLocalScreenplay(job.projectId, screenplay);
      const remote = result.job.projectState ?? result.projectState;
      const next = mergeJobProject(
        local,
        remote,
        'screenplay',
        remote?.screenplay ?? local.screenplay ?? { status: 'none' },
      );
      await persistProject(next);
      screenplayRef.current = screenplay;
      if (projectRef.current?.id === job.projectId) {
        setScreenplayState(screenplay);
        setProjectState(next);
      }
      return next;
    },
    [persistProject, setProjectState, setScreenplayState],
  );

  const registerPendingSave = useCallback(
    (task: () => Promise<void>) => {
      pendingSaveRef.current = task;
      patch({ resultPending: true });
    },
    [patch],
  );

  const retrySaveResult = useCallback(async () => {
    const task = pendingSaveRef.current;
    if (!task) return;
    await task();
    pendingSaveRef.current = null;
    patch({ resultPending: false });
  }, [patch]);

  const finalizeJob = useCallback(
    async (job: DramaJob, kind: 'analysis' | 'screenplay', onlySceneId?: string | null) => {
      if (job.status !== 'succeeded') {
        await saveTerminalProjectState(job);
        return;
      }
      const save = async () => {
        if (kind === 'analysis') {
          await applyAnalysisResult(job);
        } else {
          await applyScreenplayResult(job as unknown as ScreenplayJob, onlySceneId);
        }
      };
      try {
        await save();
        pendingSaveRef.current = null;
        patch({ resultPending: false });
      } catch (error) {
        if (isApiError(error, 404)) {
          await markJobLost(job.projectId, kind, job.id);
          patch({ resultPending: false });
          return;
        }
        // 网络抖动或本地写盘失败：保留任务与内存结果，允许重试。
        registerPendingSave(save);
        patch({
          error: `任务已完成，但结果未能写入本地：${errorMessage(error, '未知错误')}。请点击重试保存。`,
        });
      }
    },
    [
      applyAnalysisResult,
      applyScreenplayResult,
      markJobLost,
      patch,
      registerPendingSave,
      saveTerminalProjectState,
    ],
  );

  const pollOnce = useCallback(
    async (
      jobId: string,
      projectId: string,
      kind: 'analysis' | 'screenplay',
      onlySceneId: string | null,
      stillActive: () => boolean,
    ): Promise<'continue' | 'retry' | 'done'> => {
      try {
        const job = await dramaApi.getJob(jobId);
        if (!mounted.current || !stillActive()) return 'done';
        patch({ online: true });
        if (kind === 'analysis' && projectRef.current?.id === job.projectId) {
          patch({ job });
        } else if (kind === 'screenplay' && projectRef.current?.id === job.projectId) {
          patch({ screenplayJob: job as unknown as ScreenplayJob });
        }
        if (!TERMINAL.includes(job.status)) return 'continue';
        await finalizeJob(job, kind, onlySceneId);
        return 'done';
      } catch (error) {
        if (!mounted.current || !stillActive()) return 'done';
        if (isApiError(error, 404)) {
          await markJobLost(projectId, kind, jobId);
          return 'done';
        }
        if (isOfflineError(error)) {
          patch({ online: false });
          return 'retry';
        }
        patch({ error: errorMessage(error, '任务状态读取失败') });
        return 'retry';
      }
    },
    [finalizeJob, markJobLost, patch],
  );

  useEffect(() => {
    if (!analysisPollId) return;
    let active = true;
    let timer: number | undefined;
    const tick = async () => {
      if (!active) return;
      const projectId = analysisPollProjectRef.current;
      if (!projectId) return;
      const status = await pollOnce(analysisPollId, projectId, 'analysis', null, () => active);
      if (!active || status === 'done') return;
      timer = window.setTimeout(() => void tick(), status === 'retry' ? POLL_RETRY_MS : POLL_INTERVAL_MS);
    };
    void tick();
    return () => {
      active = false;
      if (timer) window.clearTimeout(timer);
    };
  }, [analysisPollId, pollOnce]);

  const screenplayOnlySceneRef = useRef<string | null>(null);

  useEffect(() => {
    if (!screenplayPollId) return;
    let active = true;
    let timer: number | undefined;
    const tick = async () => {
      if (!active) return;
      const projectId = screenplayPollProjectRef.current;
      if (!projectId) return;
      const status = await pollOnce(
        screenplayPollId,
        projectId,
        'screenplay',
        screenplayOnlySceneRef.current,
        () => active,
      );
      if (!active || status === 'done') return;
      timer = window.setTimeout(() => void tick(), status === 'retry' ? POLL_RETRY_MS : POLL_INTERVAL_MS);
    };
    void tick();
    return () => {
      active = false;
      if (timer) window.clearTimeout(timer);
    };
  }, [screenplayPollId, pollOnce]);

  /* ───────────────────────── 项目操作 ───────────────────────── */

  const refresh = useCallback(async () => {
    await bootstrap();
  }, [bootstrap]);

  const selectProject = useCallback(
    async (projectId: string) => {
      const index = projectsRef.current.find((row) => row.id === projectId);
      if (!index) throw new Error('项目不在本地书架中，请重新打开文件夹');
      rememberSelected(projectId);
      patch({ busy: 'project' });
      try {
        await loadProjectLocal(projectId, index);
      } finally {
        patch({ busy: null });
      }
    },
    [loadProjectLocal, patch, rememberSelected],
  );

  const importSource = useCallback(
    async (
      title: string,
      text: string,
      handle: ProjectDirHandle,
      options: { newProject?: boolean } = {},
    ): Promise<ImportSourceResult> => {
      requireFsa();
      patch({ busy: 'import', error: null });
      // 替换原文会丢弃所有派生产物；旧任务的轮询和待保存结果必须一起作废。
      setAnalysisPollId(null);
      setScreenplayPollId(null);
      pendingSaveRef.current = null;
      try {
        const existing = options.newProject ? null : stateRef.current.project;
        // 新建只能写空文件夹；替换只能写当前项目自己的文件夹，绝不覆盖别的项目。
        const inspection = await inspectFolder(handle);
        if (existing) {
          if (inspection.kind !== 'project' || inspection.project?.id !== existing.id) {
            throw new LocalStoreError('invalid-project', '所选文件夹不是当前项目，无法替换原文');
          }
        } else if (inspection.kind !== 'empty') {
          throw new LocalStoreError(
            'invalid-project',
            '新建项目请选择一个空文件夹；已有项目请使用「打开本地文件夹」',
          );
        }
        const prepared = await dramaApi.prepareSource({ text, title: title.trim() || undefined });
        const projectId = existing?.id ?? newProjectId();
        const projectTitle = title.trim() || existing?.title || prepared.source.title || '未命名改编';
        const source = { ...prepared.source, title: projectTitle };
        const now = Date.now();
        const project: DramaProject = {
          id: projectId,
          title: projectTitle,
          imageStyle: existing?.imageStyle ?? '',
          overallSetting: existing?.overallSetting ?? '',
          createdAt: existing?.createdAt ?? now,
          updatedAt: now,
          revision: (existing?.revision ?? 0) + 1,
          source,
          analysis: { status: 'none' },
          screenplay: { status: 'none' },
        };

        // 新项目在第一次导入时还没有句柄；先绑定，后续严格写入才能找到文件夹。
        await bindProjectDir(projectId, handle);
        // 先写新原文并提交 project.json，再清旧派生物：中途失败时旧项目仍保持一致。
        await writeLocalSource(projectId, prepared.text, prepared.chapters);
        await writeLocalProjectMeta(project);
        await clearLocalDerived(projectId);
        await upsertLocalProject(project, handle, { hasReport: false, hasScreenplay: false, permission: 'granted' });

        rememberSelected(projectId);
        const rows = await listLocalProjects();
        applyProjects(rows);
        projectRef.current = project;
        reportRef.current = null;
        screenplayRef.current = null;
        setState((previous) => ({
          ...previous,
          project,
          source: {
            source,
            chapters: prepared.chapters,
            charCount: source.charCount,
            preview: prepared.preview,
          },
          job: null,
          report: null,
          screenplay: null,
          screenplayJob: null,
          folderName: handle.name,
          folderMissing: false,
          needsPermission: false,
          resultPending: false,
          online: true,
          error: null,
        }));
        return {
          project,
          source: {
            source,
            chapters: prepared.chapters,
            charCount: source.charCount,
            preview: prepared.preview,
          },
        };
      } finally {
        patch({ busy: null });
      }
    },
    [applyProjects, patch, rememberSelected],
  );

  const openFolderHandle = useCallback(
    async (handle: ProjectDirHandle): Promise<LocalProjectIndex | null> => {
      const index = await openFolderFromHandle(handle);
      if (!index) return null;
      rememberSelected(index.id);
      // 新打开的文件夹刚刚登记进 IndexedDB，先刷新内存书架再走统一选中流程。
      applyProjects(await listLocalProjects());
      await selectProject(index.id);
      return index;
    },
    [applyProjects, rememberSelected, selectProject],
  );

  const openFolder = useCallback(async (): Promise<LocalProjectIndex | null> => {
    const handle = await pickLocalProjectFolder();
    return openFolderHandle(handle);
  }, [openFolderHandle]);

  /** 在当前用户手势中取回并确认当前项目文件夹的读写权限。 */
  const ensureCurrentFolder = useCallback(async (): Promise<ProjectDirHandle> => {
    const project = projectRef.current;
    if (!project) throw new Error('请先打开本地项目');
    const handle = await getLocalProjectHandle(project.id);
    if (!handle) {
      patch({ folderMissing: true });
      throw new Error('本地项目文件夹句柄已丢失，请重新选择文件夹');
    }
    const granted = await requestLocalFolderPermission(handle);
    if (!granted) throw new Error(`未获得文件夹「${handle.name}」的读写权限`);
    return handle;
  }, [patch]);

  const reauthorizeFolder = useCallback(async () => {
    const project = projectRef.current;
    if (!project) throw new Error('请先打开本地项目');
    const handle = await getLocalProjectHandle(project.id);
    if (!handle) {
      patch({ folderMissing: true, needsPermission: false });
      throw new Error('本地项目文件夹句柄已丢失，请使用「打开本地文件夹」重新打开');
    }
    const granted = await requestLocalFolderPermission(handle);
    if (!granted) throw new Error(`未获得文件夹「${handle.name}」的读写权限`);
    patch({ needsPermission: false, error: null });
    await loadProjectFiles(project.id, handle, true);
  }, [loadProjectFiles, patch]);

  const removeProject = useCallback(
    async (projectId: string) => {
      await removeLocalProjectFromShelf(projectId);
      const rows = await listLocalProjects();
      applyProjects(rows);
      setAnalysisPollId(null);
      setScreenplayPollId(null);
      if (projectRef.current?.id === projectId) {
        projectRef.current = null;
        reportRef.current = null;
        screenplayRef.current = null;
        setState((previous) => ({
          ...previous,
          project: null,
          source: null,
          job: null,
          report: null,
          screenplay: null,
          screenplayJob: null,
          folderName: null,
          needsPermission: false,
          folderMissing: false,
          resultPending: false,
        }));
        rememberSelected(null);
      }
    },
    [applyProjects, rememberSelected],
  );

  /* ───────────────────────── 模型 / 生图配置 ───────────────────────── */

  const saveModelConfig = useCallback(
    async (configPatch: ModelConfigPatch) => {
      const config = await dramaApi.saveModelConfig(configPatch);
      patch({ config });
      dramaApi
        .health()
        .then((health) => patch({ health, online: true }))
        .catch(() => undefined);
      return config;
    },
    [patch],
  );

  const testModelConfig = useCallback(
    async (configPatch: ModelConfigPatch): Promise<ModelTestResult> => dramaApi.testModelConfig(configPatch),
    [],
  );

  const saveImageConfig = useCallback(
    async (imagePatch: ImageConfigPatch) => {
      const config = await dramaApi.saveImageConfig(imagePatch);
      patch({ config });
      return config;
    },
    [patch],
  );

  const testImageConfig = useCallback(
    async (imagePatch: ImageConfigPatch): Promise<ImageTestResult> => dramaApi.testImageConfig(imagePatch),
    [],
  );

  const generateCharacterImage = useCallback(
    async (
      characterId: string,
      patch?: { promptAdd?: string; negativeAdd?: string },
    ): Promise<GeneratedCharacterImage> => {
      const project = projectRef.current;
      const character = reportRef.current?.characters.find((row) => row.id === characterId);
      if (!project) throw new Error('请先打开本地项目');
      const base = character?.visual?.imagePrompt?.trim();
      if (!base) throw new Error('该人物还没有形象定稿，请先完成人物分析');
      const prompt = joinPrompt(base, patch?.promptAdd);
      return dramaApi.generateCharacterImage({
        characterId,
        prompt,
        negativePrompt: joinPrompt(character?.visual?.negativePrompt, patch?.negativeAdd),
        style: project.imageStyle ?? '',
        // 人种守门：新档案带 visual.ethnicity；旧档案缺省时服务端默认补东亚人种。
        ethnicity: character?.visual?.ethnicity ?? '',
        requestId: `${project.id}:${characterId}:${Date.now()}`,
      });
    },
    [],
  );

  const saveCharacterImage = useCallback(
    async (characterId: string, blob: Blob) => {
      const project = projectRef.current;
      if (!project) throw new Error('请先打开本地项目');
      await saveLocalCharacterImage(project.id, characterId, blob);
    },
    [],
  );

  const generateSceneImage = useCallback(
    async (
      sceneId: string,
      patch?: { promptAdd?: string; negativeAdd?: string },
    ): Promise<GeneratedSceneImage> => {
      const project = projectRef.current;
      const scene = screenplayRef.current?.scenes.find((row) => row.id === sceneId);
      if (!project) throw new Error('请先打开本地项目');
      if (!scene) throw new Error('找不到该场次，请刷新后重试');
      const base = scene.imagePrompt?.trim();
      if (!base) throw new Error('该场次还没有空镜提示词，请重新改编本场');
      return dramaApi.generateSceneImage({
        sceneId,
        prompt: joinPrompt(base, patch?.promptAdd),
        negativePrompt: joinPrompt(scene.negativePrompt, patch?.negativeAdd),
        size: '1216x832',
        requestId: `${project.id}:${sceneId}:${Date.now()}`,
      });
    },
    [],
  );

  /** 修图：在原图上按指令修改。渠道与生图分开——工作流渠道走独立的修图 workflow。 */
  const editCharacterImage = useCallback(
    async (characterId: string, blob: Blob, instruction: string): Promise<GeneratedImageEdit> => {
      const project = projectRef.current;
      const character = reportRef.current?.characters.find((row) => row.id === characterId);
      if (!project) throw new Error('请先打开本地项目');
      if (!character) throw new Error('找不到该人物，请刷新后重试');
      const text = instruction.trim();
      if (!text) throw new Error('请先给出要改的地方');
      return dramaApi.editImage({
        kind: 'character',
        targetId: characterId,
        image: await blobToDataUrl(blob),
        instruction: text,
        negativePrompt: character.visual?.negativePrompt ?? '',
        requestId: `${project.id}:${characterId}:edit:${Date.now()}`,
      });
    },
    [],
  );

  const editSceneImage = useCallback(
    async (sceneId: string, blob: Blob, instruction: string): Promise<GeneratedImageEdit> => {
      const project = projectRef.current;
      const scene = screenplayRef.current?.scenes.find((row) => row.id === sceneId);
      if (!project) throw new Error('请先打开本地项目');
      if (!scene) throw new Error('找不到该场次，请刷新后重试');
      const text = instruction.trim();
      if (!text) throw new Error('请先给出要改的地方');
      return dramaApi.editImage({
        kind: 'scene',
        targetId: sceneId,
        image: await blobToDataUrl(blob),
        instruction: text,
        negativePrompt: scene.negativePrompt ?? '',
        requestId: `${project.id}:${sceneId}:edit:${Date.now()}`,
      });
    },
    [],
  );

  /** 把生成结果交给带视觉能力的文本模型评价；风格与提示词从本地项目取，避免前端各处拼装。 */
  const reviewCharacterImage = useCallback(
    async (characterId: string, blob: Blob): Promise<ImageReview> => {
      const project = projectRef.current;
      const character = reportRef.current?.characters.find((row) => row.id === characterId);
      if (!project) throw new Error('请先打开本地项目');
      if (!character) throw new Error('找不到该人物，请刷新后重试');
      return dramaApi.reviewImage({
        kind: 'character',
        image: await blobToDataUrl(blob),
        name: character.name,
        prompt: character.visual?.imagePrompt ?? '',
        negativePrompt: character.visual?.negativePrompt ?? '',
        style: project.imageStyle ?? '',
        description: character.visual?.description ?? '',
      });
    },
    [],
  );

  const reviewSceneImage = useCallback(
    async (sceneId: string, blob: Blob): Promise<ImageReview> => {
      const project = projectRef.current;
      const scene = screenplayRef.current?.scenes.find((row) => row.id === sceneId);
      if (!project) throw new Error('请先打开本地项目');
      if (!scene) throw new Error('找不到该场次，请刷新后重试');
      return dramaApi.reviewImage({
        kind: 'scene',
        image: await blobToDataUrl(blob),
        name: `第 ${scene.index} 场《${scene.title}》`,
        prompt: scene.imagePrompt ?? '',
        negativePrompt: scene.negativePrompt ?? '',
        style: project.imageStyle ?? '',
        description: [scene.slug, scene.description].filter(Boolean).join(' · '),
      });
    },
    [],
  );

  /** 画风反推：1-4 张参考图 → 四维画风组合 + 自由画风补充 + 人物设计偏好。 */
  const analyzeStyle = useCallback(async (images: string[]): Promise<StyleAnalysisResult> => {
    if (stateRef.current.online === false) throw new Error('分析服务未连接，请先恢复服务器连接');
    const ready = images.map((item) => item.trim()).filter(Boolean);
    if (!ready.length) throw new Error('请先选择 1-4 张参考图');
    return dramaApi.analyzeStyle(ready);
  }, []);

  /* ───────────────────────── 分镜：按场生成，逐场可续跑 ───────────────────────── */

  /**
   * 一场戏 → 分镜表。技能与时长上限在服务端，前端只负责把场次、人物表与
   * 项目整体设定送过去——设定是这部戏的改编方向，角色、剧本、分镜必须同一套。
   */
  const generateStoryboardScene = useCallback(
    async (sceneId: string, revisionNote?: string): Promise<StoryboardSceneResult> => {
      const project = projectRef.current;
      const scene = screenplayRef.current?.scenes.find((row) => row.id === sceneId);
      if (!project) throw new Error('请先打开本地项目');
      if (!scene) throw new Error('找不到该场次，请刷新后重试');
      if (!scene.acts?.length) throw new Error('该场次还没有幕，请先完成剧本改编');
      return dramaApi.storyboardScene({
        scene,
        characters: (reportRef.current?.characters ?? []).map((row) => ({
          name: row.name,
          identity: row.identity,
        })),
        style: project.imageStyle ?? '',
        overallSetting: project.overallSetting ?? '',
        // 重拆方向可空：用户在重做对话框里填了就送，服务端并入用户提示词。
        revisionNote: revisionNote?.trim() || undefined,
      });
    },
    [],
  );

  const saveStoryboard = useCallback(async (data: StoryboardData) => {
    const project = projectRef.current;
    if (!project) throw new Error('请先打开本地项目');
    await saveLocalStoryboard(project.id, data);
  }, []);

  const storyboardSkill = useCallback(() => dramaApi.storyboardSkill(), []);

  const readStoryboard = useCallback(async (): Promise<StoryboardData | null> => {
    const project = projectRef.current;
    if (!project) return null;
    return readLocalStoryboard(project.id);
  }, []);

  /* ───────────────────────── 关键帧 / 视频任务装配 ───────────────────────── */

  /**
   * 收集一镜的参考图：本镜出场人物的设定图 + 本场场景空镜。
   * 没有参考图就退回文生图——模型只能凭空造人，画面必然跟角色设定脱节。
   */
  const keyframeReferences = useCallback(
    async (shot: StoryboardShot, characterIds: string[] = []): Promise<KeyframeReference[]> => {
      const project = projectRef.current;
      if (!project) return [];
      const references: KeyframeReference[] = [];
      // 人物参考最多 2 张：再多会挤掉场景图，也容易让模型把几张脸糊在一起。
      for (const id of characterIds.filter(Boolean).slice(0, 2)) {
        const blob = await readLocalCharacterImage(project.id, id).catch(() => null);
        if (blob) references.push({ role: 'character', id, image: await blobToDataUrl(blob) });
      }
      const scene = await readLocalSceneImage(project.id, shot.sceneId).catch(() => null);
      if (scene) references.push({ role: 'scene', id: shot.sceneId, image: await blobToDataUrl(scene) });
      return references;
    },
    [],
  );

  /**
   * 只查参考图在不在（不读图）：本镜有角色却没有设定图时，关键帧按钮要直接禁掉。
   */
  const keyframeReferenceStatus = useCallback(
    async (shot: StoryboardShot, characterIds: string[] = []): Promise<KeyframeReferenceStatus> => {
      const project = projectRef.current;
      const requested = shot.characters.length;
      if (!project) return { requested, characters: 0, scene: false };
      let characters = 0;
      for (const id of characterIds.filter(Boolean).slice(0, 2)) {
        if (await localCharacterImageExists(project.id, id).catch(() => false)) characters += 1;
      }
      const scene = await localSceneImageExists(project.id, shot.sceneId).catch(() => false);
      return { requested, characters, scene };
    },
    [],
  );

  /**
   * 生成一帧关键帧。带 anchor 时服务端走修图通道，在锚图上推进动作——
   * 三帧分开文生图会换来三个人，参考帧就白做了。
   */
  const generateKeyframe = useCallback(
    async (
      shot: StoryboardShot,
      role: KeyframeRole,
      anchor?: Blob,
      references?: KeyframeReference[],
      revisionNote?: string,
    ): Promise<GeneratedKeyframe> => {
      const project = projectRef.current;
      if (!project) throw new Error('请先打开本地项目');
      return dramaApi.shotKeyframe({
        shot,
        shotId: shot.id,
        role,
        style: project.imageStyle ?? '',
        anchorImage: anchor ? await blobToDataUrl(anchor) : undefined,
        // 有锚图时不再传参考图：锚图才是这一镜唯一的主体来源。
        references: anchor ? undefined : references,
        // 有角色的镜头不许降级成纯文字：服务端也会按这条拒绝。
        requireReferences: shot.characters.length > 0,
        // 重做方向可空：填了就让模型沿方向改这一帧，而不是随机换一批。
        revisionNote: revisionNote?.trim() || undefined,
        size: '1216x832',
        requestId: `${project.id}:${shot.id}:${role}:${Date.now()}`,
      });
    },
    [],
  );

  const saveKeyframe = useCallback(async (shotId: string, role: KeyframeRole, blob: Blob) => {
    const project = projectRef.current;
    if (!project) throw new Error('请先打开本地项目');
    await saveLocalKeyframe(project.id, shotId, role, blob);
  }, []);

  const keyframeRoles = useCallback(async (shotId: string): Promise<KeyframeRole[]> => {
    const project = projectRef.current;
    if (!project) return [];
    return (await listLocalKeyframeRoles(project.id, shotId)) as KeyframeRole[];
  }, []);

  const readKeyframe = useCallback(async (shotId: string, role: KeyframeRole): Promise<Blob | null> => {
    const project = projectRef.current;
    if (!project) return null;
    return readLocalKeyframe(project.id, shotId, role);
  }, []);

  /**
   * 装配一个分镜的视频任务：把已有参考帧读出来、连同提示词与时长一起交给服务端校验。
   * 只做装配（dryRun），不生成视频——厂商契约还没定。
   */
  const assembleShotVideoTask = useCallback(async (shot: StoryboardShot): Promise<VideoTaskResult> => {
    const project = projectRef.current;
    if (!project) throw new Error('请先打开本地项目');
    const references: VideoTaskReference[] = [];
    // 只挂这一镜计划内的帧：单帧镜头不必去找不存在的中段/落幅。
    for (const role of keyframeRolesOf(shot)) {
      const blob = await readLocalKeyframe(project.id, shot.id, role);
      if (!blob) continue;
      references.push({
        role,
        image: await blobToDataUrl(blob),
        bytes: blob.size,
        mime: blob.type || 'image/png',
      });
    }
    return dramaApi.assembleVideoTask({
      shotId: shot.id,
      prompt: shot.videoPrompt,
      durationSec: shot.durationSec,
      references,
      dryRun: true,
    });
  }, []);

  const saveShoot = useCallback(async (data: ShootData) => {
    const project = projectRef.current;
    if (!project) throw new Error('请先打开本地项目');
    await saveLocalShoot(project.id, data);
  }, []);

  const readShoot = useCallback(async (): Promise<ShootData | null> => {
    const project = projectRef.current;
    if (!project) return null;
    return readLocalShoot(project.id);
  }, []);

  /* ───────────────────────── 本地项目设置 / 剧本审批 ───────────────────────── */

  const saveProjectSettings = useCallback(
    async (_projectId: string, settings: { imageStyle?: string; overallSetting?: string }) => {
      const current = projectRef.current;
      if (!current) throw new Error('请先打开本地项目');
      const next = withLocalStamp({
        ...current,
        imageStyle:
          settings.imageStyle !== undefined ? settings.imageStyle.trim().slice(0, 200) : current.imageStyle,
        overallSetting:
          settings.overallSetting !== undefined
            ? settings.overallSetting.trim().slice(0, 4000)
            : current.overallSetting,
      });
      await persistProject(next);
      projectRef.current = next;
      setState((previous) => ({ ...previous, project: next }));
      return next;
    },
    [persistProject],
  );

  const updateScreenplayLocal = useCallback(
    async (updater: (current: ScreenplayData) => ScreenplayData) => {
      const current = screenplayRef.current;
      const project = projectRef.current;
      if (!current || !project) throw new Error('剧本尚未生成');
      const next = updater(current);
      await saveLocalScreenplay(project.id, next);
      screenplayRef.current = next;
      setScreenplayState(next);
      return next;
    },
    [saveLocalScreenplay, setScreenplayState],
  );

  const approveScreenplayScene = useCallback(
    async (sceneId: string, approved: boolean) =>
      updateScreenplayLocal((current) => {
        const scenes = current.scenes.map((scene) =>
          scene.id === sceneId
            ? { ...scene, status: approved ? ('approved' as const) : ('draft' as const), approvedAt: approved ? Date.now() : null }
            : scene,
        );
        return {
          ...current,
          scenes,
          stats: { ...current.stats, approvedScenes: scenes.filter((scene) => scene.status === 'approved').length },
          updatedAt: Date.now(),
        };
      }),
    [updateScreenplayLocal],
  );

  const approveScreenplayAll = useCallback(
    async (approved: boolean) =>
      updateScreenplayLocal((current) => {
        const scenes = current.scenes.map((scene) => ({
          ...scene,
          status: approved ? ('approved' as const) : ('draft' as const),
          approvedAt: approved ? Date.now() : null,
        }));
        return {
          ...current,
          scenes,
          stats: { ...current.stats, approvedScenes: approved ? scenes.length : 0 },
          updatedAt: Date.now(),
        };
      }),
    [updateScreenplayLocal],
  );

  /* ───────────────────────── 启动任务 ───────────────────────── */

  /** 启动前的公共准备：读本地全文快照，生成 jobId，先把 running 状态落盘。 */
  const prepareJob = useCallback(
    async (kind: 'analysis' | 'screenplay') => {
      const project = projectRef.current;
      if (!project) throw new Error('请先导入原文');
      if (!project.source) throw new Error('请先导入原文');
      const { snapshot } = await readLocalProjectSnapshot(project.id);
      if (!snapshot.text.trim()) throw new Error('本地 source.txt 为空，请重新导入原文');
      const jobId = newJobId();
      const startedAt = Date.now();
      const now = Date.now();
      const runningProject: DramaProject = withLocalStamp({
        ...snapshot.project,
        analysis:
          kind === 'analysis'
            ? { status: 'running', jobId, startedAt, model: stateRef.current.config?.model ?? '' }
            : snapshot.project.analysis,
        screenplay:
          kind === 'screenplay'
            ? { status: 'running', jobId, startedAt, model: stateRef.current.config?.model ?? '' }
            : snapshot.project.screenplay,
        updatedAt: now,
      });
      await persistProject(runningProject);
      projectRef.current = runningProject;
      setState((previous) => ({ ...previous, project: runningProject }));
      return { project: runningProject, snapshot, jobId };
    },
    [persistProject],
  );

  const rollbackJobState = useCallback(
    async (projectId: string, previous: DramaProject) => {
      try {
        const restore = withLocalStamp(previous);
        await persistProject(restore);
        projectRef.current = restore;
        if (projectRef.current?.id === projectId) {
          setState((current) => ({ ...current, project: restore }));
        }
      } catch {
        patch({ error: '任务提交失败，且本地运行状态回滚失败，请重新打开项目确认。' });
      }
    },
    [patch, persistProject],
  );

  const startAnalysis = useCallback(async (): Promise<DramaJob | null> => {
    if (stateRef.current.online === false) throw new Error('分析服务未连接，请先恢复服务器连接');
    patch({ busy: 'analysis', error: null });
    const before = projectRef.current;
    try {
      if (!before) throw new Error('请先导入原文');
      const { project, snapshot, jobId } = await prepareJob('analysis');
      const previousProject = before;
      try {
        const job = await dramaApi.startAnalysisJob({
          jobId,
          project,
          source: {
            title: snapshot.project.source?.title ?? project.title,
            text: snapshot.text,
            hash: snapshot.project.source?.hash ?? '',
            importedAt: snapshot.project.source?.importedAt,
          },
        });
        setState((stateNow) => ({ ...stateNow, job, online: true }));
        analysisPollProjectRef.current = project.id;
        setAnalysisPollId(job.id);
        return job;
      } catch (error) {
        if (isOfflineError(error)) {
          // 网络中断可能已受理：保留 jobId，继续向服务器确认。
          analysisPollProjectRef.current = project.id;
          setAnalysisPollId(jobId);
          patch({ error: '请求响应中断，正在向服务器确认任务是否已启动…' });
          return null;
        }
        await rollbackJobState(previousProject.id, previousProject);
        throw error;
      }
    } finally {
      patch({ busy: null });
    }
  }, [patch, prepareJob, rollbackJobState]);

  const startScreenplay = useCallback(
    async (onlySceneId?: string, revisionNote?: string): Promise<ScreenplayJob | null> => {
      if (stateRef.current.online === false) throw new Error('分析服务未连接，请先恢复服务器连接');
      patch({ busy: onlySceneId ? `scene:${onlySceneId}` : 'screenplay', error: null });
      const before = projectRef.current;
      try {
        if (!before) throw new Error('请先导入原文');
        const report = reportRef.current;
        if (!report?.characters.length) throw new Error('请先在「角色」阶段完成人物分析');
        const screenplay = screenplayRef.current;
        if (onlySceneId && !screenplay) throw new Error('剧本尚未生成，无法单独重写某一场');
        const { project, snapshot, jobId } = await prepareJob('screenplay');
        const previousProject = before;
        try {
          const job = await dramaApi.startScreenplayJob({
            jobId,
            project,
            source: {
              title: snapshot.project.source?.title ?? project.title,
              text: snapshot.text,
              hash: snapshot.project.source?.hash ?? '',
              importedAt: snapshot.project.source?.importedAt,
            },
            report,
            screenplay: onlySceneId ? screenplay ?? undefined : undefined,
            onlySceneId,
            // 重写方向可空：重新改编/重写本场时用户可给一句修改方向。
            revisionNote: revisionNote?.trim() || undefined,
          });
          screenplayOnlySceneRef.current = onlySceneId ?? null;
          setState((stateNow) => ({ ...stateNow, screenplayJob: job, online: true }));
          screenplayPollProjectRef.current = project.id;
          setScreenplayPollId(job.id);
          return job;
        } catch (error) {
          if (isOfflineError(error)) {
            screenplayOnlySceneRef.current = onlySceneId ?? null;
            screenplayPollProjectRef.current = project.id;
            setScreenplayPollId(jobId);
            patch({ error: '请求响应中断，正在向服务器确认任务是否已启动…' });
            return null;
          }
          await rollbackJobState(previousProject.id, previousProject);
          throw error;
        }
      } finally {
        patch({ busy: null });
      }
    },
    [patch, prepareJob, rollbackJobState],
  );

  const regenerateScreenplayScene = useCallback(
    async (sceneId: string, revisionNote?: string) => startScreenplay(sceneId, revisionNote),
    [startScreenplay],
  );

  const cancelAnalysis = useCallback(async () => {
    const job = stateRef.current.job;
    if (!job) return;
    const next = await dramaApi.cancelJob(job.id);
    patch({ job: next });
    if (TERMINAL.includes(next.status)) {
      await saveTerminalProjectState(next);
      setAnalysisPollId(null);
    }
  }, [patch, saveTerminalProjectState]);

  const cancelScreenplay = useCallback(async () => {
    const job = stateRef.current.screenplayJob;
    if (!job) return;
    const next = await dramaApi.cancelJob(job.id);
    patch({ screenplayJob: next as unknown as ScreenplayJob });
    if (TERMINAL.includes(next.status)) {
      await saveTerminalProjectState(next);
      setScreenplayPollId(null);
    }
  }, [patch, saveTerminalProjectState]);

  return {
    ...state,
    refresh,
    selectProject,
    importSource,
    openFolder,
    openFolderHandle,
    ensureCurrentFolder,
    reauthorizeFolder,
    removeProject,
    saveModelConfig,
    testModelConfig,
    saveImageConfig,
    testImageConfig,
    generateCharacterImage,
    saveCharacterImage,
    generateSceneImage,
    editCharacterImage,
    editSceneImage,
    reviewCharacterImage,
    reviewSceneImage,
    analyzeStyle,
    generateStoryboardScene,
    saveStoryboard,
    readStoryboard,
    storyboardSkill,
    generateKeyframe,
    keyframeReferences,
    keyframeReferenceStatus,
    saveKeyframe,
    keyframeRoles,
    readKeyframe,
    assembleShotVideoTask,
    saveShoot,
    readShoot,
    saveProjectSettings,
    startAnalysis,
    cancelAnalysis,
    startScreenplay,
    cancelScreenplay,
    approveScreenplayScene,
    approveScreenplayAll,
    regenerateScreenplayScene,
    retrySaveResult,
  };
}

export type DramaServer = ReturnType<typeof useDramaServer>;
