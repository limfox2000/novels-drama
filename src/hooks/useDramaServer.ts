import { useCallback, useEffect, useRef, useState } from 'react';
import {
  dramaApi,
  type CastingReport,
  type DramaJob,
  type DramaProject,
  type Health,
  type ModelConfig,
  type ModelConfigPatch,
  type ModelTestResult,
  type SourceData,
} from '@/services/dramaApi';

const SELECTED_PROJECT_KEY = 'novels-drama:selected-project';

export interface DramaServerState {
  loading: boolean;
  online: boolean | null;
  health: Health | null;
  config: ModelConfig | null;
  projects: DramaProject[];
  project: DramaProject | null;
  source: SourceData | null;
  job: DramaJob | null;
  report: CastingReport | null;
  busy: string | null;
  error: string | null;
}

export function useDramaServer() {
  const [state, setState] = useState<DramaServerState>({
    loading: true,
    online: null,
    health: null,
    config: null,
    projects: [],
    project: null,
    source: null,
    job: null,
    report: null,
    busy: null,
    error: null,
  });
  const mounted = useRef(true);
  const projectRef = useRef<string | null>(null);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  const patch = useCallback((next: Partial<DramaServerState>) => {
    if (!mounted.current) return;
    setState((previous) => ({ ...previous, ...next }));
  }, []);

  const hydrateProject = useCallback(
    async (projectId: string) => {
      const [project, source, job, report] = await Promise.all([
        dramaApi.getProject(projectId),
        dramaApi.getSource(projectId).catch(() => null),
        dramaApi.getLatestJob(projectId).catch(() => null),
        dramaApi.getReport(projectId).catch(() => null),
      ]);
      projectRef.current = project.id;
      try {
        window.localStorage.setItem(SELECTED_PROJECT_KEY, project.id);
      } catch {
        /* 隐私模式下忽略 */
      }
      patch({ project, source, job, report });
    },
    [patch],
  );

  const bootstrap = useCallback(async () => {
    patch({ loading: true, error: null });
    let health: Health;
    try {
      health = await dramaApi.health();
    } catch (error) {
      if (!mounted.current) return;
      setState((previous) => ({
        ...previous,
        loading: false,
        online: false,
        health: null,
        error: error instanceof Error ? error.message : '无法连接分析服务',
      }));
      return;
    }

    patch({ online: true, health });
    try {
      const [config, projects] = await Promise.all([
        dramaApi.getModelConfig(),
        dramaApi.listProjects(),
      ]);
      if (!mounted.current) return;
      let preferred: string | null = null;
      try {
        preferred = window.localStorage.getItem(SELECTED_PROJECT_KEY);
      } catch {
        preferred = null;
      }
      const initial = projects.find((project) => project.id === preferred) ?? projects[0] ?? null;
      setState((previous) => ({
        ...previous,
        loading: false,
        online: true,
        health,
        config,
        projects,
        project: initial,
        source: null,
        job: null,
        report: null,
        error: null,
      }));
      if (initial) {
        await hydrateProject(initial.id);
      }
    } catch (error) {
      if (!mounted.current) return;
      setState((previous) => ({
        ...previous,
        loading: false,
        online: false,
        health: null,
        error: error instanceof Error ? error.message : '无法连接分析服务',
      }));
    }
  }, [hydrateProject, patch]);

  useEffect(() => {
    void bootstrap();
  }, [bootstrap]);

  /* 运行中的任务：真实轮询；结束的那一刻补拉报告与项目状态。 */
  useEffect(() => {
    if (!state.job || (state.job.status !== 'queued' && state.job.status !== 'running')) return;
    const jobId = state.job.id;
    const projectId = state.job.projectId;
    let active = true;

    const tick = async () => {
      try {
        const job = await dramaApi.getJob(jobId);
        if (!active || !mounted.current) return;
        setState((previous) => ({ ...previous, job }));
        if (job.status !== 'queued' && job.status !== 'running') {
          const [project, report] = await Promise.all([
            dramaApi.getProject(projectId).catch(() => null),
            job.status === 'succeeded' ? dramaApi.getReport(projectId).catch(() => null) : Promise.resolve(null),
          ]);
          if (!active || !mounted.current) return;
          setState((previous) => ({
            ...previous,
            project: project ?? previous.project,
            report: report ?? (job.status === 'succeeded' ? previous.report : null),
            projects: project
              ? previous.projects.map((row) => (row.id === project.id ? project : row))
              : previous.projects,
          }));
        }
      } catch {
        /* 单次轮询失败不中断：下一拍继续 */
      }
    };

    const timer = window.setInterval(() => void tick(), 1600);
    void tick();
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, [state.job?.id, state.job?.status]);

  const refresh = useCallback(async () => {
    await bootstrap();
  }, [bootstrap]);

  const selectProject = useCallback(
    async (projectId: string) => {
      if (projectId === projectRef.current) return;
      patch({ busy: 'project' });
      try {
        await hydrateProject(projectId);
      } finally {
        patch({ busy: null });
      }
    },
    [hydrateProject, patch],
  );

  const createProject = useCallback(
    async (title: string) => {
      const project = await dramaApi.createProject(title.trim() || '未命名改编');
      projectRef.current = project.id;
      try {
        window.localStorage.setItem(SELECTED_PROJECT_KEY, project.id);
      } catch {
        /* ignore */
      }
      setState((previous) => ({
        ...previous,
        projects: [project, ...previous.projects],
        project,
        source: null,
        job: null,
        report: null,
        error: null,
      }));
      return project;
    },
    [],
  );

  const importSource = useCallback(
    async (title: string, text: string) => {
      let target = state.project;
      if (!target) {
        target = await dramaApi.createProject(title.trim() || '未命名改编');
        setState((previous) => ({ ...previous, projects: [target!, ...previous.projects] }));
      }
      const result = await dramaApi.importSource(target.id, {
        title: title.trim() || target.title,
        text,
      });
      projectRef.current = result.project.id;
      try {
        window.localStorage.setItem(SELECTED_PROJECT_KEY, result.project.id);
      } catch {
        /* ignore */
      }
      setState((previous) => ({
        ...previous,
        projects: previous.projects.some((row) => row.id === result.project.id)
          ? previous.projects.map((row) => (row.id === result.project.id ? result.project : row))
          : [result.project, ...previous.projects],
        project: result.project,
        source: {
          source: result.source,
          chapters: result.chapters,
          charCount: result.source.charCount,
          preview: result.preview,
        },
        job: null,
        report: null,
        error: null,
      }));
      return result;
    },
    [state.project],
  );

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

  const startAnalysis = useCallback(async () => {
    if (!state.project) throw new Error('请先导入原文');
    patch({ busy: 'analysis' });
    try {
      const job = await dramaApi.startAnalysis(state.project.id);
      setState((previous) => ({
        ...previous,
        job,
        report: null,
        project: previous.project
          ? {
              ...previous.project,
              analysis: {
                status: 'running',
                jobId: job.id,
                startedAt: job.createdAt,
                model: job.model,
              },
            }
          : previous.project,
      }));
      return job;
    } finally {
      patch({ busy: null });
    }
  }, [patch, state.project]);

  const cancelAnalysis = useCallback(async () => {
    if (!state.job) return;
    const job = await dramaApi.cancelJob(state.job.id);
    patch({ job });
  }, [patch, state.job]);

  return {
    ...state,
    refresh,
    selectProject,
    createProject,
    importSource,
    saveModelConfig,
    testModelConfig,
    startAnalysis,
    cancelAnalysis,
  };
}

export type DramaServer = ReturnType<typeof useDramaServer>;
