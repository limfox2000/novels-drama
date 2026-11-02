/** 全局工作台状态：项目、阶段门禁、选中对象、保存状态、任务队列。
 *  框架阶段以内存 + mock 数据运行；save() 将来替换为 dramaApi.saveProject。 */
import { create } from 'zustand';
import { MOCK_PROJECTS, makeNewProject } from '@/data/mock';
import {
  STAGE_META,
  STAGE_ORDER,
  type Beat,
  type DramaCharacter,
  type DramaProject,
  type JobKind,
  type NewProjectInput,
  type OutputSettings,
  type RenderJob,
  type Shot,
  type StageId,
  type StageStatus,
} from '@/types/drama';
import { uid } from '@/utils/id';

export type SaveStatus = 'saved' | 'dirty' | 'saving' | 'error';
export type ToastTone = 'ok' | 'warn' | 'info' | 'error';

export interface ToastMessage {
  id: number;
  text: string;
  tone: ToastTone;
}

const nextStage = (stage: StageId): StageId | null => {
  const i = STAGE_ORDER.indexOf(stage);
  return i >= 0 && i < STAGE_ORDER.length - 1 ? STAGE_ORDER[i + 1] : null;
};

const firstOpenStage = (project: DramaProject): StageId => {
  const pending = STAGE_ORDER.find((id) => project.stages[id].status !== 'approved' && project.stages[id].status !== 'locked');
  return pending ?? 'ingest';
};

const touch = (project: DramaProject): DramaProject => ({
  ...project,
  updatedAt: Date.now(),
  revision: project.revision + 1,
});

let saveTimer: ReturnType<typeof setTimeout> | null = null;
let toastTimer: ReturnType<typeof setTimeout> | null = null;
let toastSeq = 0;

export interface DramaState {
  projects: DramaProject[];
  activeProjectId: string | null;
  activeStage: StageId;
  selectedChapterId: string | null;
  selectedSceneId: string | null;
  selectedCharacterId: string | null;
  selectedShotId: string | null;
  saveStatus: SaveStatus;
  lastSavedAt: number | null;
  toast: ToastMessage | null;

  openProject: (id: string) => void;
  closeProject: () => void;
  createProject: (input: NewProjectInput) => void;
  importChapter: (title: string, body: string) => void;
  setStage: (stage: StageId) => void;
  approveStage: (stage: StageId) => void;
  setStageStatus: (stage: StageId, status: StageStatus) => void;
  selectChapter: (id: string | null) => void;
  selectScene: (id: string | null) => void;
  selectCharacter: (id: string | null) => void;
  selectShot: (id: string | null) => void;
  updateShot: (shotId: string, patch: Partial<Shot>) => void;
  updateBeat: (sceneId: string, beatId: string, patch: Partial<Beat>) => void;
  updateCharacter: (characterId: string, patch: Partial<DramaCharacter>) => void;
  updateOutput: (patch: Partial<OutputSettings>) => void;
  toggleWorldFact: (factId: string) => void;
  markDirty: () => void;
  save: () => void;
  startRender: (target: string) => void;
  tickJobs: () => void;
  retryJob: (jobId: string) => void;
  cancelJob: (jobId: string) => void;
  showToast: (text: string, tone?: ToastTone) => void;
  clearToast: () => void;
}

export const useDramaStore = create<DramaState>((set, get) => {
  const patchProject = (updater: (project: DramaProject) => DramaProject) => {
    const { activeProjectId } = get();
    if (!activeProjectId) return;
    set((s) => ({
      projects: s.projects.map((p) => (p.id === activeProjectId ? updater(p) : p)),
    }));
  };

  const armSave = () => {
    if (saveTimer) clearTimeout(saveTimer);
    saveTimer = setTimeout(() => {
      saveTimer = null;
      get().save();
    }, 700);
  };

  return {
    projects: MOCK_PROJECTS,
    activeProjectId: MOCK_PROJECTS[0]?.id ?? null,
    activeStage: firstOpenStage(MOCK_PROJECTS[0]),
    selectedChapterId: MOCK_PROJECTS[0]?.chapters[0]?.id ?? null,
    selectedSceneId: MOCK_PROJECTS[0]?.scenes[0]?.id ?? null,
    selectedCharacterId: MOCK_PROJECTS[0]?.characters[0]?.id ?? null,
    selectedShotId: MOCK_PROJECTS[0]?.shots[0]?.id ?? null,
    saveStatus: 'saved',
    lastSavedAt: Date.now() - 12 * 60_000,
    toast: null,

    openProject: (id) => {
      const project = get().projects.find((p) => p.id === id);
      if (!project) return;
      set({
        activeProjectId: id,
        activeStage: firstOpenStage(project),
        selectedChapterId: project.chapters[0]?.id ?? null,
        selectedSceneId: project.scenes[0]?.id ?? null,
        selectedCharacterId: project.characters[0]?.id ?? null,
        selectedShotId: project.shots[0]?.id ?? null,
        saveStatus: 'saved',
      });
    },

    closeProject: () => set({ activeProjectId: null, toast: null }),

    createProject: (input) => {
      const project = makeNewProject(input);
      set((s) => ({
        projects: [project, ...s.projects],
        activeProjectId: project.id,
        activeStage: 'ingest',
        selectedChapterId: null,
        selectedSceneId: null,
        selectedCharacterId: null,
        selectedShotId: null,
        saveStatus: 'saved',
        lastSavedAt: Date.now(),
      }));
      get().showToast(`已创建《${project.title}》`, 'ok');
    },

    importChapter: (title, body) => {
      const text = body.trim();
      if (!text) return;
      const chapterId = uid('ch');
      patchProject((p) => {
        const index = p.chapters.length + 1;
        const chapter = {
          id: chapterId,
          index,
          title: title.trim() || `第${index}章 未命名`,
          charCount: text.replace(/\s/g, '').length,
          body: text,
        };
        return touch({
          ...p,
          chapters: [...p.chapters, chapter],
          stages: {
            ...p.stages,
            ingest: { ...p.stages.ingest, status: 'reviewing', updatedAt: Date.now() },
          },
          activity: [
            { id: uid('ac'), at: Date.now(), kind: 'import', text: `导入「${chapter.title}」，${chapter.charCount.toLocaleString()} 字` },
            ...p.activity,
          ],
        });
      });
      set({ selectedChapterId: chapterId, saveStatus: 'dirty' });
      armSave();
      get().showToast('章节已导入，原文层保持只读', 'ok');
    },

    setStage: (stage) => set({ activeStage: stage }),

    approveStage: (stage) => {
      const { activeProjectId, projects } = get();
      const project = projects.find((p) => p.id === activeProjectId);
      if (!project) return;
      const current = project.stages[stage];
      if (current.status === 'locked') {
        get().showToast('该阶段尚未解锁，请先完成上一阶段', 'warn');
        return;
      }

      const now = Date.now();
      const following = nextStage(stage);
      patchProject((p) => ({
        ...touch(p),
        stages: {
          ...p.stages,
          [stage]: { ...p.stages[stage], status: 'approved', updatedAt: now },
          ...(following
            ? {
                [following]:
                  p.stages[following].status === 'locked'
                    ? { ...p.stages[following], status: 'draft' as StageStatus, updatedAt: now }
                    : p.stages[following],
              }
            : {}),
        },
      }));
      set({ saveStatus: 'dirty', activeStage: following ?? stage });
      armSave();
      get().showToast(`已批准「${STAGE_META[stage].label}」${following ? `，${STAGE_META[following].label}已解锁` : ''}`, 'ok');
    },

    setStageStatus: (stage, status) => {
      patchProject((p) => ({
        ...touch(p),
        stages: { ...p.stages, [stage]: { ...p.stages[stage], status, updatedAt: Date.now() } },
      }));
      set({ saveStatus: 'dirty' });
      armSave();
    },

    selectChapter: (id) => set({ selectedChapterId: id }),

    selectScene: (id) => set({ selectedSceneId: id }),

    selectCharacter: (id) => set({ selectedCharacterId: id }),

    selectShot: (id) => {
      const project = get().projects.find((p) => p.id === get().activeProjectId);
      const shot = project?.shots.find((s) => s.id === id);
      set({ selectedShotId: id, ...(shot ? { selectedSceneId: shot.sceneId } : {}) });
    },

    updateShot: (shotId, patch) => {
      patchProject((p) =>
        touch({ ...p, shots: p.shots.map((s) => (s.id === shotId ? { ...s, ...patch } : s)) }),
      );
      set({ saveStatus: 'dirty' });
      armSave();
    },

    updateBeat: (sceneId, beatId, patch) => {
      patchProject((p) =>
        touch({
          ...p,
          scenes: p.scenes.map((sc) =>
            sc.id === sceneId
              ? { ...sc, beats: sc.beats.map((b) => (b.id === beatId ? { ...b, ...patch } : b)) }
              : sc,
          ),
        }),
      );
      set({ saveStatus: 'dirty' });
      armSave();
    },

    updateCharacter: (characterId, patch) => {
      patchProject((p) =>
        touch({
          ...p,
          characters: p.characters.map((c) => (c.id === characterId ? { ...c, ...patch } : c)),
        }),
      );
      set({ saveStatus: 'dirty' });
      armSave();
    },

    updateOutput: (patch) => {
      patchProject((p) => touch({ ...p, output: { ...p.output, ...patch } }));
      set({ saveStatus: 'dirty' });
      armSave();
    },

    toggleWorldFact: (factId) => {
      patchProject((p) => ({
        ...touch(p),
        worldFacts: p.worldFacts.map((f) => (f.id === factId ? { ...f, locked: !f.locked } : f)),
      }));
      set({ saveStatus: 'dirty' });
      armSave();
    },

    markDirty: () => {
      set({ saveStatus: 'dirty' });
      armSave();
    },

    save: () => {
      if (saveTimer) {
        clearTimeout(saveTimer);
        saveTimer = null;
      }
      set({ saveStatus: 'saving' });
      setTimeout(() => {
        set({ saveStatus: 'saved', lastSavedAt: Date.now() });
      }, 380);
    },

    startRender: (target) => {
      const job: RenderJob = {
        id: uid('job'),
        label: `${target} 视频批次`,
        kind: 'video' as JobKind,
        target,
        status: 'queued',
        progress: 0,
        stage: '等待调度',
        cost: 0,
      };
      patchProject((p) => ({
        ...touch(p),
        jobs: [job, ...p.jobs],
        stages: { ...p.stages, render: { ...p.stages.render, status: 'reviewing', updatedAt: Date.now() } },
      }));
      set({ saveStatus: 'dirty', activeStage: 'render' });
      armSave();
      get().showToast(`已提交 ${target} 渲染任务`, 'info');
    },

    tickJobs: () => {
      const project = get().projects.find((p) => p.id === get().activeProjectId);
      if (!project) return;
      if (!project.jobs.some((j) => j.status === 'running' || j.status === 'queued')) return;

      let completed: string | null = null;
      const jobs = project.jobs.map((job, i, all) => {
        if (job.status === 'running') {
          const next = Math.min(100, job.progress + 3 + Math.round(Math.random() * 6));
          if (next >= 100) {
            completed = job.label;
            return { ...job, progress: 100, status: 'succeeded' as const, stage: '已完成', elapsedSec: (job.elapsedSec ?? 0) + 3 };
          }
          return { ...job, progress: next, stage: `生成中 · ${Math.round(next)}%` };
        }
        if (job.status === 'queued' && !all.some((j) => j.status === 'running') && i === all.findIndex((j) => j.status === 'queued')) {
          return { ...job, status: 'running' as const, stage: '生成中 · 0%' };
        }
        return job;
      });

      patchProject((p) => ({ ...p, jobs }));
      if (completed) get().showToast(`「${completed}」已完成`, 'ok');
    },

    retryJob: (jobId) => {
      patchProject((p) => ({
        ...touch(p),
        jobs: p.jobs.map((j) =>
          j.id === jobId ? { ...j, status: 'queued', progress: 0, stage: '等待重试', cost: 0 } : j,
        ),
      }));
      set({ saveStatus: 'dirty' });
      armSave();
      get().showToast('任务已重新排队', 'info');
    },

    cancelJob: (jobId) => {
      patchProject((p) => ({
        ...touch(p),
        jobs: p.jobs.map((j) =>
          j.id === jobId && (j.status === 'running' || j.status === 'queued')
            ? { ...j, status: 'cancelled', stage: '已取消' }
            : j,
        ),
      }));
      set({ saveStatus: 'dirty' });
      armSave();
      get().showToast('任务已取消', 'info');
    },

    showToast: (text, tone = 'info') => {
      toastSeq += 1;
      set({ toast: { id: toastSeq, text, tone } });
      if (toastTimer) clearTimeout(toastTimer);
      toastTimer = setTimeout(() => set({ toast: null }), 3200);
    },

    clearToast: () => {
      if (toastTimer) clearTimeout(toastTimer);
      set({ toast: null });
    },
  };
});

export function activeProjectOf(state: Pick<DramaState, 'projects' | 'activeProjectId'>): DramaProject | null {
  return state.projects.find((p) => p.id === state.activeProjectId) ?? null;
}

export function useActiveProject(): DramaProject | null {
  return useDramaStore((s) => activeProjectOf(s));
}
