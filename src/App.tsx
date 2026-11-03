import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Ambient } from '@/components/workbench/Ambient';
import { TopBar } from '@/components/workbench/TopBar';
import { StepTrack } from '@/components/workbench/StepTrack';
import { StepCanvas } from '@/components/workbench/StepCanvas';
import { Inspector } from '@/components/workbench/Inspector';
import { StatusBar } from '@/components/workbench/StatusBar';
import { CommandPalette } from '@/components/workbench/CommandPalette';
import { Toast, type ToastState } from '@/components/workbench/Toast';
import { ModelConfigDialog } from '@/components/workbench/dialogs/ModelConfigDialog';
import { ImportDialog } from '@/components/workbench/dialogs/ImportDialog';
import { CharacterDialog } from '@/components/workbench/dialogs/CharacterDialog';
import { EMPTY_PROJECT, STEPS, type ProjectBrief, type StepId } from '@/components/workbench/pipeline';
import { formatChars } from '@/components/workbench/characterMeta';
import { useDramaServer } from '@/hooks/useDramaServer';
import type { CastingCharacter } from '@/services/dramaApi';

function readStepFromUrl(): StepId {
  if (typeof window === 'undefined') return 'setup';
  const search = new URLSearchParams(window.location.search);
  const hash = new URLSearchParams(window.location.hash.replace(/^#/, ''));
  const raw = search.get('step') ?? hash.get('step');
  return STEPS.some((step) => step.id === raw) ? (raw as StepId) : 'setup';
}

export default function App() {
  const [step, setStep] = useState<StepId>(readStepFromUrl);
  const [inspectorOpen, setInspectorOpen] = useState(
    () => typeof window === 'undefined' || window.innerWidth >= 1440,
  );
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [modelOpen, setModelOpen] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [selectedCharacter, setSelectedCharacter] = useState<CastingCharacter | null>(null);
  const [imageVersion, setImageVersion] = useState(0);
  const [toast, setToast] = useState<ToastState | null>(null);
  const toastSeq = useRef(0);
  const toastTimer = useRef<number | undefined>(undefined);
  const server = useDramaServer();

  const notify = useCallback((message: string) => {
    toastSeq.current += 1;
    setToast({ id: toastSeq.current, message });
    if (toastTimer.current) window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(null), 3800);
  }, []);

  const notifyError = useCallback(
    (error: unknown, fallback = '操作失败') => {
      notify(error instanceof Error ? error.message : fallback);
    },
    [notify],
  );

  useEffect(() => {
    return () => {
      if (toastTimer.current) window.clearTimeout(toastTimer.current);
    };
  }, []);

  const overlayOpen = modelOpen || importOpen || selectedCharacter !== null;
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (overlayOpen) return;
      const mod = event.metaKey || event.ctrlKey;

      if (mod && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        setPaletteOpen((value) => !value);
        return;
      }
      if (event.key === 'Escape') {
        setPaletteOpen(false);
        return;
      }
      if (mod || event.altKey) return;

      const target = event.target as HTMLElement | null;
      const typing =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable);
      if (typing) return;

      if (event.key === '[') {
        event.preventDefault();
        setInspectorOpen((value) => !value);
        return;
      }

      const digit = Number(event.key);
      if (Number.isInteger(digit) && digit >= 1 && digit <= STEPS.length) {
        setStep(STEPS[digit - 1].id);
      }
    };

    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [overlayOpen]);

  useEffect(() => {
    const url = new URL(window.location.href);
    url.searchParams.set('step', step);
    url.hash = '';
    const next = `${url.pathname}${url.search}`;
    if (`${window.location.pathname}${window.location.search}` !== next) {
      window.history.replaceState(null, '', next);
    }
  }, [step]);

  const projectBrief = useMemo<ProjectBrief>(() => {
    const project = server.project;
    if (!project) {
      return {
        ...EMPTY_PROJECT,
        subtitle:
          server.online === false
            ? '分析服务未连接'
            : server.loading
              ? '正在连接分析服务'
              : '草稿 · 等待导入原文',
      };
    }
    const source = server.source;
    const report = server.report;
    const running = server.job?.status === 'queued' || server.job?.status === 'running';
    return {
      ...EMPTY_PROJECT,
      title: project.title,
      subtitle: running
        ? `分析中 · ${server.job?.progress ?? 0}%`
        : source
          ? `${source.chapters.length} 章 · ${formatChars(source.charCount)} 字${report ? ' · 已分析' : ''}`
          : server.online === false
            ? '分析服务未连接'
            : '草稿 · 等待导入原文',
      chapters: source?.chapters.length ?? project.source?.chapterCount ?? 0,
      revision: project.revision,
      approvedSteps: report ? 1 : 0,
    };
  }, [server.job, server.loading, server.online, server.project, server.report, server.source]);

  const activeStep = STEPS.find((item) => item.id === step) ?? STEPS[0];
  const sourceChars =
    server.source?.charCount ?? server.project?.source?.charCount ?? 0;
  const sourceChapters =
    server.source?.chapters.length ?? server.project?.source?.chapterCount ?? 0;

  const selectProject = useCallback(
    (projectId: string) => {
      setSelectedCharacter(null);
      void server.selectProject(projectId).catch((error) => notifyError(error, '切换项目失败'));
    },
    [notifyError, server.selectProject],
  );

  const newProject = useCallback(async () => {
    if (server.online === false) {
      notify('分析服务未连接，无法创建项目');
      return;
    }
    try {
      await server.createProject('未命名改编');
      setImportOpen(true);
    } catch (error) {
      notifyError(error, '创建项目失败');
    }
  }, [notify, notifyError, server.createProject, server.online]);

  const startFromPalette = useCallback(() => {
    void server
      .startAnalysis()
      .then(() => notify('分析任务已启动，进度会实时回传'))
      .catch((error) => notifyError(error, '无法启动分析'));
  }, [notify, notifyError, server.startAnalysis]);

  const cancelFromPalette = useCallback(() => {
    void server
      .cancelAnalysis()
      .then(() => notify('已请求取消分析'))
      .catch((error) => notifyError(error, '取消失败'));
  }, [notify, notifyError, server.cancelAnalysis]);

  const openModel = useCallback(() => {
    setPaletteOpen(false);
    setModelOpen(true);
  }, []);

  const openImport = useCallback(() => {
    setPaletteOpen(false);
    setImportOpen(true);
  }, []);

  return (
    <div className="relative h-full overflow-hidden bg-zone-stage text-bone-100">
      <Ambient />

      <div className="relative z-10 flex h-full min-w-0 flex-col">
        <TopBar
          project={projectBrief}
          projects={server.projects}
          activeProjectId={server.project?.id ?? null}
          config={server.config}
          online={server.online}
          inspectorOpen={inspectorOpen}
          onToggleInspector={() => setInspectorOpen((value) => !value)}
          onOpenPalette={() => setPaletteOpen(true)}
          onOpenModels={openModel}
          onOpenImport={openImport}
          onCreateProject={() => void newProject()}
          onSelectProject={selectProject}
        />

        <StepTrack active={step} approved={projectBrief.approvedSteps} onSelect={setStep} />

        <div className="relative flex min-h-0 min-w-0 flex-1">
          {inspectorOpen && (
            <button
              type="button"
              aria-label="关闭检视器"
              onClick={() => setInspectorOpen(false)}
              className="absolute inset-0 z-30 bg-ink-950/60 backdrop-blur-[1px] lg:hidden"
            />
          )}

          <main className="relative min-w-0 flex-1 shadow-[inset_0_20px_32px_-30px_rgba(0,0,0,.95)]">
            <StepCanvas
              step={step}
              server={server}
              onNotify={notify}
              onSelect={setStep}
              onOpenImport={openImport}
              onOpenModel={openModel}
              onOpenCharacter={setSelectedCharacter}
              imageVersion={imageVersion}
            />
          </main>

          <Inspector
            open={inspectorOpen}
            step={activeStep}
            project={projectBrief}
            source={server.source}
            report={server.report}
            job={server.job}
            config={server.config}
            online={server.online}
            onClose={() => setInspectorOpen(false)}
            onOpenModel={openModel}
          />
        </div>

        <StatusBar
          step={activeStep}
          project={projectBrief}
          source={server.source}
          report={server.report}
          job={server.job}
          config={server.config}
          online={server.online}
        />
      </div>

      {paletteOpen && (
        <CommandPalette
          onClose={() => setPaletteOpen(false)}
          onStep={setStep}
          onToggleInspector={() => setInspectorOpen((value) => !value)}
          onNotify={notify}
          onOpenImport={openImport}
          onOpenModel={openModel}
          onNewProject={() => void newProject()}
          onStartAnalysis={startFromPalette}
          onCancelAnalysis={cancelFromPalette}
          config={server.config}
          source={server.source}
          report={server.report}
          job={server.job}
          online={server.online}
        />
      )}

      {modelOpen && (
        <ModelConfigDialog
          config={server.config}
          online={server.online}
          sourceChars={sourceChars}
          sourceChapters={sourceChapters}
          onClose={() => setModelOpen(false)}
          onSave={server.saveModelConfig}
          onTest={server.testModelConfig}
          onSaveImage={server.saveImageConfig}
          onTestImage={server.testImageConfig}
          onNotify={notify}
        />
      )}

      {importOpen && (
        <ImportDialog
          hasSource={Boolean(server.source ?? server.project?.source)}
          maxChars={server.health?.limits.sourceMaxChars ?? 5_000_000}
          onClose={() => setImportOpen(false)}
          onImport={server.importSource}
          onNotify={notify}
        />
      )}

      {selectedCharacter && (
        <CharacterDialog
          character={selectedCharacter}
          projectId={server.project?.id ?? ''}
          onGenerateImage={server.generateCharacterImage}
          onGenerated={() => setImageVersion((value) => value + 1)}
          onClose={() => setSelectedCharacter(null)}
          onNotify={notify}
        />
      )}

      <Toast toast={toast} onClose={() => setToast(null)} />
    </div>
  );
}
