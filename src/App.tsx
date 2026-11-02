import { useEffect, useRef, useState } from 'react';
import { ProjectShelf } from '@/components/shell/ProjectShelf';
import { TopBar } from '@/components/shell/TopBar';
import { StageRail } from '@/components/shell/StageRail';
import { StageRouter } from '@/components/shell/StageRouter';
import { RightPanel, type RightTab } from '@/components/shell/RightPanel';
import { StatusBar } from '@/components/shell/StatusBar';
import { ToastHost } from '@/components/shell/ToastHost';
import { CommandPalette } from '@/components/shell/CommandPalette';
import { NewProjectDialog } from '@/components/shell/NewProjectDialog';
import { useActiveProject, useDramaStore } from '@/stores/useDramaStore';
import { STAGE_ORDER, type StageId } from '@/types/drama';

export default function App() {
  const project = useActiveProject();
  const stage = useDramaStore((s) => s.activeStage);
  const closeProject = useDramaStore((s) => s.closeProject);
  const setStage = useDramaStore((s) => s.setStage);
  const save = useDramaStore((s) => s.save);

  const [paletteOpen, setPaletteOpen] = useState(false);
  const [rightOpen, setRightOpen] = useState(true);
  const [rightTab, setRightTab] = useState<RightTab>('inspector');
  const [newOpen, setNewOpen] = useState(false);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setPaletteOpen((v) => !v);
        return;
      }
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 's') {
        e.preventDefault();
        save();
        return;
      }
      if (e.metaKey || e.ctrlKey || e.altKey) return;

      const el = e.target as HTMLElement | null;
      const typing =
        el &&
        (el.tagName === 'INPUT' ||
          el.tagName === 'TEXTAREA' ||
          el.tagName === 'SELECT' ||
          el.isContentEditable);
      if (typing) return;

      const n = Number(e.key);
      if (Number.isInteger(n) && n >= 1 && n <= STAGE_ORDER.length) {
        setStage(STAGE_ORDER[n - 1]);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [save, setStage]);

  useEffect(() => {
    const timer = window.setInterval(() => useDramaStore.getState().tickJobs(), 1700);
    return () => window.clearInterval(timer);
  }, []);

  const initialLinkRef = useRef(false);

  useEffect(() => {
    if (initialLinkRef.current) return;
    initialLinkRef.current = true;

    const hashRaw = window.location.hash.replace(/^#/, '');
    const id = (new URLSearchParams(hashRaw).get('stage') ??
      new URLSearchParams(window.location.search).get('stage')) as StageId | null;
    if (!id || !STAGE_ORDER.includes(id)) return;

    setStage(id);
    const url = new URL(window.location.href);
    url.searchParams.delete('stage');
    url.hash = `stage=${id}`;
    window.history.replaceState(null, '', `${url.pathname}${url.search}${url.hash}`);
  }, [setStage]);

  useEffect(() => {
    const applyHash = () => {
      const raw = window.location.hash.replace(/^#/, '');
      const id = new URLSearchParams(raw).get('stage') as StageId | null;
      if (id && STAGE_ORDER.includes(id)) setStage(id);
    };
    window.addEventListener('hashchange', applyHash);
    return () => window.removeEventListener('hashchange', applyHash);
  }, [setStage]);

  useEffect(() => {
    const url = new URL(window.location.href);
    url.searchParams.delete('stage');
    url.hash = `stage=${stage}`;
    const next = `${url.pathname}${url.search}${url.hash}`;
    if (`${window.location.pathname}${window.location.search}${window.location.hash}` !== next) {
      window.history.replaceState(null, '', next);
    }
  }, [stage]);

  if (!project) {
    return (
      <>
        <ProjectShelf />
        <ToastHost />
      </>
    );
  }

  const openAgent = () => {
    setRightOpen(true);
    setRightTab('agent');
  };

  return (
    <div className="flex h-full flex-col bg-slate-50">
      <TopBar
        project={project}
        rightOpen={rightOpen}
        onBack={closeProject}
        onOpenPalette={() => setPaletteOpen(true)}
        onToggleAgent={() => {
          if (rightOpen && rightTab === 'agent') setRightOpen(false);
          else openAgent();
        }}
        onToggleRight={() => setRightOpen((v) => !v)}
      />

      <div className="flex min-h-0 flex-1">
        <StageRail project={project} />
        <main className="flex min-w-0 flex-1 flex-col bg-slate-50">
          <StageRouter project={project} stage={stage} />
        </main>
        {rightOpen && (
          <RightPanel
            project={project}
            stage={stage}
            tab={rightTab}
            onTab={setRightTab}
            onClose={() => setRightOpen(false)}
          />
        )}
      </div>

      <StatusBar project={project} />
      <ToastHost />

      {paletteOpen && (
        <CommandPalette
          project={project}
          onClose={() => setPaletteOpen(false)}
          onOpenShelf={closeProject}
          onNewProject={() => setNewOpen(true)}
          onOpenAgent={openAgent}
        />
      )}
      {newOpen && <NewProjectDialog onClose={() => setNewOpen(false)} />}
    </div>
  );
}
