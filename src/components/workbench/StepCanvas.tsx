import { ChevronRight, Lock } from 'lucide-react';
import type { CastingCharacter } from '@/services/dramaApi';
import type { DramaServer } from '@/hooks/useDramaServer';
import type { StepId } from './pipeline';
import { SetupStage } from './steps/SetupStage';
import { CastingStage } from './steps/CastingStage';
import { ScreenplayStage } from './steps/ScreenplayStage';
import { StoryboardStage } from './steps/StoryboardStage';
import { ShootStage } from './steps/ShootStage';
import { AssembleStage } from './steps/AssembleStage';
import { STEP_MAP } from './pipeline';

const DEPENDENCY: Partial<Record<StepId, { label: string; step: StepId }>> = {
  casting: { label: '项目设定', step: 'setup' },
  screenplay: { label: '角色', step: 'casting' },
  storyboard: { label: '逐幕剧本', step: 'screenplay' },
  shoot: { label: '分镜表', step: 'storyboard' },
  assemble: { label: '已拍摄片段', step: 'shoot' },
};

export function StepCanvas({
  step,
  server,
  onNotify,
  onSelect,
  onOpenImport,
  onOpenCharacter,
  imageVersion,
  onImagesGenerated,
}: {
  step: StepId;
  server: DramaServer;
  onNotify: (message: string) => void;
  onSelect: (id: StepId) => void;
  onOpenImport: () => void;
  onOpenCharacter: (character: CastingCharacter) => void;
  imageVersion: number;
  /** 批量生图完成后递增图片版本，触发各卡片重新读取本地文件 */
  onImagesGenerated: () => void;
}) {
  const dependency = DEPENDENCY[step];
  const dependencyReady =
    (step === 'casting' || step === 'screenplay') && Boolean(server.report);
  const showDependency = dependency && !dependencyReady;

  return (
    <div className="h-full min-w-0 overflow-y-auto overflow-x-hidden">
      <div className="mx-auto w-full min-w-0 max-w-[1440px] px-4 py-5 sm:px-6 sm:py-6">
        {showDependency && (
          <div className="mb-5 flex flex-wrap items-center gap-2.5 rounded-[6px] border border-ember-400/[0.12] bg-ember-400/[0.025] px-3 py-2">
            <Lock className="h-3 w-3 shrink-0 text-ember-400/60" strokeWidth={1.5} />
            <span className="font-mono text-[7.5px] tracking-[0.18em] text-ember-400/70">
              WAITING UPSTREAM
            </span>
            <span className="text-[10px] text-bone-500">
              上游「{dependency.label}」尚未完成，本页暂不产生内容。
            </span>
            <button
              type="button"
              onClick={() => onSelect(dependency.step)}
              className="wb-focus ml-auto flex items-center gap-1 font-mono text-[8px] tracking-[0.1em] text-bone-400 transition-colors hover:text-ember-300"
            >
              回到{STEP_MAP[dependency.step].label}
              <ChevronRight className="h-2.5 w-2.5" />
            </button>
          </div>
        )}

        {!showDependency && step === 'assemble' && (
          <div className="mb-5 flex flex-wrap items-center gap-2.5 rounded-[6px] border border-bone-100/[0.09] bg-white/[0.02] px-3 py-2">
            <span className="h-1 w-1 rounded-full bg-bone-500" />
            <span className="font-mono text-[7.5px] tracking-[0.18em] text-bone-500">NOT WIRED YET</span>
            <span className="text-[10px] text-bone-500">
              「{STEP_MAP[step].label}」阶段尚未接入；分镜与拍摄已可用，成片合成为后续步骤。
            </span>
          </div>
        )}

        {step === 'setup' && (
          <SetupStage
            project={server.project}
            source={server.source}
            job={server.job}
            report={server.report}
            config={server.config}
            online={server.online}
            loading={server.loading}
            busy={server.busy}
            onOpenImport={onOpenImport}
            onStartAnalysis={server.startAnalysis}
            onCancelAnalysis={server.cancelAnalysis}
            onReconnect={server.refresh}
            onNotify={onNotify}
            onSaveStyle={server.saveProjectSettings}
            onSaveSettings={server.saveProjectSettings}
            onAnalyzeStyle={server.analyzeStyle}
          />
        )}
        {step === 'casting' && (
          <CastingStage
            projectId={server.project?.id}
            imageVersion={imageVersion}
            report={server.report}
            onGoSetup={() => onSelect('setup')}
            onOpenCharacter={onOpenCharacter}
            onRequestFolder={server.ensureCurrentFolder}
            onGenerateCharacterImage={server.generateCharacterImage}
            onImagesGenerated={onImagesGenerated}
            onNotify={onNotify}
          />
        )}
        {step === 'screenplay' && (
          <ScreenplayStage
            projectId={server.project?.id ?? null}
            report={server.report}
            screenplay={server.screenplay}
            screenplayJob={server.screenplayJob}
            config={server.config}
            online={server.online}
            busy={server.busy}
            onGoSetup={() => onSelect('setup')}
            onGoCasting={() => onSelect('casting')}
            onNotify={onNotify}
            onRequestFolder={server.ensureCurrentFolder}
            onGenerateSceneImage={server.generateSceneImage}
            onReviewSceneImage={server.reviewSceneImage}
            onEditSceneImage={server.editSceneImage}
            onStart={(revisionNote) => server.startScreenplay(undefined, revisionNote)}
            onCancel={server.cancelScreenplay}
            onApproveScene={server.approveScreenplayScene}
            onApproveAll={server.approveScreenplayAll}
            onRegenerateScene={server.regenerateScreenplayScene}
          />
        )}
        {step === 'storyboard' && (
          <StoryboardStage
            projectId={server.project?.id ?? null}
            screenplay={server.screenplay}
            report={server.report}
            overallSetting={server.project?.overallSetting ?? ''}
            onGenerateScene={server.generateStoryboardScene}
            onSave={server.saveStoryboard}
            onRead={server.readStoryboard}
            onSkill={server.storyboardSkill}
            onGenerateKeyframe={server.generateKeyframe}
            onSaveKeyframe={server.saveKeyframe}
            onReadKeyframe={server.readKeyframe}
            onListKeyframeRoles={server.keyframeRoles}
            onReadKeyframeReferences={server.keyframeReferences}
            onKeyframeReferenceStatus={server.keyframeReferenceStatus}
            onRequestFolder={server.ensureCurrentFolder}
            onGoScreenplay={() => onSelect('screenplay')}
            onNotify={onNotify}
          />
        )}
        {step === 'shoot' && (
          <ShootStage
            projectId={server.project?.id ?? null}
            screenplay={server.screenplay}
            onReadStoryboard={server.readStoryboard}
            onAssemble={server.assembleShotVideoTask}
            onReadKeyframe={server.readKeyframe}
            onSaveShoot={server.saveShoot}
            onReadShoot={server.readShoot}
            onRequestFolder={server.ensureCurrentFolder}
            onGoStoryboard={() => onSelect('storyboard')}
            onNotify={onNotify}
          />
        )}
        {step === 'assemble' && <AssembleStage onNotify={onNotify} />}
      </div>
    </div>
  );
}
