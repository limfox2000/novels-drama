import { LockedStage } from './StageFrame';
import { IngestStage } from '@/components/stages/IngestStage';
import { DecomposeStage } from '@/components/stages/DecomposeStage';
import { AnalyzeStage } from '@/components/stages/AnalyzeStage';
import { DesignStage } from '@/components/stages/DesignStage';
import { ScreenplayStage } from '@/components/stages/ScreenplayStage';
import { StoryboardStage } from '@/components/stages/StoryboardStage';
import { RenderStage } from '@/components/stages/RenderStage';
import { AssembleStage } from '@/components/stages/AssembleStage';
import type { DramaProject, StageId } from '@/types/drama';

export function StageRouter({ project, stage }: { project: DramaProject; stage: StageId }) {
  if (project.stages[stage].status === 'locked') return <LockedStage stage={stage} />;

  switch (stage) {
    case 'ingest':
      return <IngestStage project={project} />;
    case 'decompose':
      return <DecomposeStage project={project} />;
    case 'analyze':
      return <AnalyzeStage project={project} />;
    case 'design':
      return <DesignStage project={project} />;
    case 'screenplay':
      return <ScreenplayStage project={project} />;
    case 'storyboard':
      return <StoryboardStage project={project} />;
    case 'render':
      return <RenderStage project={project} />;
    case 'assemble':
      return <AssembleStage project={project} />;
    default:
      return null;
  }
}
