import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AlertTriangle, FolderOpen, Loader2, RotateCcw } from 'lucide-react';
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
  const [importMode, setImportMode] = useState<'import' | 'new'>('import');
  const [selectedCharacter, setSelectedCharacter] = useState<CastingCharacter | null>(null);
  const [imageVersion, setImageVersion] = useState(0);
  const [toast, setToast] = useState<ToastState | null>(null);
  const [folderBusy, setFolderBusy] = useState(false);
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
          server.needsPermission
            ? '本地文件夹待授权'
            : server.folderMissing
              ? '本地文件夹已断开'
              : server.online === false
                ? '分析服务未连接 · 本地可浏览'
                : server.loading
                  ? '正在读取本地项目'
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
          : server.needsPermission
            ? '本地文件夹待授权'
            : server.folderMissing
              ? '本地文件夹已断开'
              : server.online === false
                ? '分析服务未连接 · 本地可浏览'
                : '草稿 · 等待导入原文',
      chapters: source?.chapters.length ?? project.source?.chapterCount ?? 0,
      revision: project.revision,
      approvedSteps: report ? 1 : 0,
    };
  }, [
    server.folderMissing,
    server.job,
    server.loading,
    server.needsPermission,
    server.online,
    server.project,
    server.report,
    server.source,
  ]);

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

  const newProject = useCallback(() => {
    // 项目在原文写入本地文件夹成功后才真正创建；新建必须使用新的空文件夹。
    setImportMode('new');
    setImportOpen(true);
  }, []);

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
    setImportMode('import');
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
          onOpenLocalFolder={() => {
            void server
              .openFolder()
              .then((opened) => {
                if (!opened) notify('所选文件夹不是 novels-drama 项目');
                else notify(`已打开本地项目「${opened.title}」`);
              })
              .catch((error) => notifyError(error, '打开本地文件夹失败'));
          }}
          onRemoveProject={(projectId) => {
            if (!window.confirm('从书架移除该项目？本地文件夹与所有文件会保留，可随时重新打开。')) return;
            void server
              .removeProject(projectId)
              .then(() => notify('已从书架移除，文件夹内容未改动'))
              .catch((error) => notifyError(error, '移除失败'));
          }}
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
          createNew={importMode === 'new'}
          maxChars={server.health?.limits.sourceMaxChars ?? 5_000_000}
          currentProjectId={server.project?.id ?? null}
          currentFolderName={server.folderName}
          onRequestCurrentFolder={server.ensureCurrentFolder}
          onImport={server.importSource}
          onOpenExisting={async (handle) => {
            const opened = await server.openFolderHandle(handle);
            if (!opened) throw new Error('文件夹里没有 project.json');
            setImportOpen(false);
            notify(`已打开本地项目「${opened.title}」`);
          }}
          onClose={() => setImportOpen(false)}
          onNotify={notify}
        />
      )}

      {selectedCharacter && (
        <CharacterDialog
          character={selectedCharacter}
          projectId={server.project?.id ?? ''}
          folderName={server.folderName}
          needsPermission={server.needsPermission}
          onRequestFolder={server.ensureCurrentFolder}
          onGenerateImage={server.generateCharacterImage}
          onGenerated={() => setImageVersion((value) => value + 1)}
          onClose={() => setSelectedCharacter(null)}
          onNotify={notify}
        />
      )}

      {(server.needsPermission || server.folderMissing || server.resultPending) && (
        <div className="fixed bottom-12 left-1/2 z-[70] flex w-[min(560px,calc(100vw-2rem))] -translate-x-1/2 items-start gap-3 rounded-[9px] border border-ember-400/30 bg-zone-deck/95 px-4 py-3 shadow-[0_24px_70px_-24px_rgba(0,0,0,.95)] backdrop-blur">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-ember-300" />
          <div className="min-w-0 flex-1">
            <div className="text-[11px] text-bone-100">
              {server.resultPending
                ? '任务结果尚未写入本地'
                : server.folderMissing
                  ? '本地项目文件夹已断开'
                  : '本地文件夹需要重新授权'}
            </div>
            <p className="mt-1 text-[9.5px] leading-4 text-bone-500">
              {server.resultPending
                ? server.error ?? '结果暂存在服务器内存中，请立即重试保存。'
                : server.folderMissing
                  ? 'IndexedDB 中的文件夹句柄已丢失。请重新打开原文件夹，文件没有被删除。'
                  : server.error ?? '浏览器需要你再次确认读写权限。'}
            </p>
          </div>
          <button
            type="button"
            disabled={folderBusy}
            onClick={() => {
              if (server.resultPending) {
                setFolderBusy(true);
                void server
                  .retrySaveResult()
                  .then(() => notify('结果已写入本地'))
                  .catch((error) => notifyError(error, '保存失败'))
                  .finally(() => setFolderBusy(false));
                return;
              }
              setFolderBusy(true);
              const task = server.folderMissing
                ? server.openFolder()
                : server.reauthorizeFolder();
              void Promise.resolve(task)
                .then((opened) => {
                  if (opened === null) notify('所选文件夹不是 novels-drama 项目');
                  else if (!server.folderMissing) notify('已重新授权本地文件夹');
                })
                .catch((error) => notifyError(error, '文件夹操作失败'))
                .finally(() => setFolderBusy(false));
            }}
            className="wb-focus inline-flex h-8 shrink-0 items-center gap-1.5 rounded-[6px] border border-ember-400/35 px-3 text-[10px] text-ember-200 transition-colors hover:bg-ember-400/10 disabled:opacity-50"
          >
            {folderBusy ? (
              <Loader2 className="h-3 w-3 animate-spin" />
            ) : server.resultPending ? (
              <RotateCcw className="h-3 w-3" />
            ) : (
              <FolderOpen className="h-3 w-3" />
            )}
            {server.resultPending ? '重试保存' : server.folderMissing ? '打开文件夹' : '重新授权'}
          </button>
        </div>
      )}

      <Toast toast={toast} onClose={() => setToast(null)} />
    </div>
  );
}
