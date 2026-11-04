import { useState, useRef } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  Fingerprint,
  ImagePlus,
  Loader2,
  Quote,
  UserRound,
  Users,
} from 'lucide-react';
import { cx } from '@/components/ui/utils';
import {
  type CastingCharacter,
  type CastingReport,
  type GeneratedCharacterImage,
} from '@/services/dramaApi';
import { PROJECT_FOLDER_LAYOUT, type ProjectDirHandle } from '@/services/localImageStore';
import { useCharacterImage } from '@/hooks/useCharacterImage';
import { useBatchImages } from '@/hooks/useBatchImages';
import { BatchImageBar } from '../BatchImageBar';
import { ImageLightbox } from '../dialogs/ImageLightbox';
import { RegenerateReasonDialog } from '../dialogs/RegenerateReasonDialog';
import { ActionButton, FrameMarks, Panel, Silhouette, StageHeader, Tag } from '../ui';
import {
  confidenceLabel,
  formatChars,
  formatDateTime,
  formatDuration,
  GENDER_LABEL,
  ROLE_META,
} from '../characterMeta';
import { STEP_MAP } from '../pipeline';

export function CastingStage({
  projectId,
  imageVersion,
  report,
  onGoSetup,
  onOpenCharacter,
  onRequestFolder,
  onGenerateCharacterImage,
  onImagesGenerated,
  onNotify,
}: {
  projectId: string | undefined;
  imageVersion: number;
  report: CastingReport | null;
  onGoSetup: () => void;
  onOpenCharacter: (character: CastingCharacter) => void;
  onRequestFolder: () => Promise<ProjectDirHandle>;
  onGenerateCharacterImage: (
    characterId: string,
    patch?: { promptAdd?: string; negativeAdd?: string },
  ) => Promise<GeneratedCharacterImage>;
  onImagesGenerated: () => void;
  onNotify: (message: string) => void;
}) {
  const step = STEP_MAP.casting;
  const [showAllWarnings, setShowAllWarnings] = useState(false);

  const characters = report?.characters ?? [];
  const visualCount = characters.filter((character) => character.visual).length;
  const generatable = characters.filter((character) => character.visual?.imagePrompt?.trim());

  const batch = useBatchImages({
    onRequestFolder,
    // 整批重画时把用户填的修改方向并入每张图的提示词；ref 保证取到最新值。
    generateImage: (characterId) =>
      onGenerateCharacterImage(
        characterId,
        batchReasonRef.current
          ? { promptAdd: `follow the user's revision direction: ${batchReasonRef.current}` }
          : undefined,
      ),
    segmentsFor: (characterId) => PROJECT_FOLDER_LAYOUT.characterImage(characterId),
  });

  // 整批重做的理由对话框：理由可空，填了作为这一批的统一修改方向。
  const [regenBatchOpen, setRegenBatchOpen] = useState(false);
  const batchReasonRef = useRef('');

  const runBatch = async () => {
    if (!generatable.length) {
      onNotify('没有可生成的角色图：人物形象定稿里缺少生图提示词');
      return;
    }
    const targets = generatable.map((character) => ({ id: character.id, label: character.name }));
    try {
      let result = await batch.start(targets);
      if (result.done === 0 && result.skipped === targets.length) {
        // 全部已存在：默认不重复计费，改为理由对话框确认后才整批重画。
        batchReasonRef.current = '';
        setRegenBatchOpen(true);
        return;
      }
      if (result.done > 0) onImagesGenerated();
      onNotify(
        `角色图批量生成${result.cancelled ? '已中止' : '完成'}：新增 ${result.done} · 跳过 ${result.skipped}${
          result.failed ? ` · 失败 ${result.failed}` : ''
        }`,
      );
    } catch (error) {
      onNotify(error instanceof Error ? error.message : '批量生成角色图失败');
    }
  };

  const runBatchRegen = (reason: string) => {
    batchReasonRef.current = reason;
    const targets = generatable.map((character) => ({ id: character.id, label: character.name }));
    void batch
      .start(targets, { skipExisting: false })
      .then((result) => {
        if (result.done > 0) onImagesGenerated();
        onNotify(
          `角色图整批重画${result.cancelled ? '已中止' : '完成'}：新增 ${result.done} · 跳过 ${result.skipped}${
            result.failed ? ` · 失败 ${result.failed}` : ''
          }`,
        );
      })
      .catch((error) => onNotify(error instanceof Error ? error.message : '批量重画角色图失败'));
  };

  return (
    <div className="wb-fade-up">
      <StageHeader
        step={step}
        stats={[
          { value: String(characters.length), label: '人物' },
          { value: String(visualCount), label: '形象定稿' },
        ]}
        action={
          <div className="flex flex-wrap items-center gap-2">
            <ActionButton
              variant="ghost"
              onClick={() => void runBatch()}
              disabled={batch.state.running || generatable.length === 0}
            >
              {batch.state.running ? (
                <Loader2 className="h-3 w-3 animate-spin" />
              ) : (
                <ImagePlus className="h-3 w-3" strokeWidth={1.5} />
              )}
              批量生成角色图
            </ActionButton>
            <ActionButton variant="ghost" onClick={onGoSetup}>
              返回项目设定
            </ActionButton>
          </div>
        }
      />

      <BatchImageBar
        state={batch.state}
        noun="角色图"
        onCancel={batch.cancel}
        onDismiss={batch.reset}
      />

      {report && (
        <p className="mt-2 font-mono text-[8.5px] leading-4 text-bone-500/60">
          批量生成会逐个调用生图通道，已有图片自动跳过；共 {generatable.length} / {characters.length} 个人物具备生图提示词。
        </p>
      )}

      {!report && (
        <Panel className="mt-6 flex flex-col items-center gap-3 px-6 py-16 text-center">
          <div className="flex h-14 w-14 items-center justify-center rounded-full border border-ember-400/20 bg-ember-400/[0.045] text-ember-400/70">
            <UserRound className="h-6 w-6" strokeWidth={1.1} />
          </div>
          <div className="font-display text-[18px] text-bone-100">还没有人物档案</div>
          <p className="max-w-[420px] text-[10.5px] leading-5 text-bone-500">
            先在「项目设定」里导入原文并启动人物分析；分析完成后，
            人物档案与形象定稿会出现在这里。
          </p>
          <ActionButton variant="primary" onClick={onGoSetup} className="mt-1">
            去项目设定
          </ActionButton>
        </Panel>
      )}

      {report && (
        <ReportBoard
          report={report}
          projectId={projectId}
          imageVersion={imageVersion}
          showAllWarnings={showAllWarnings}
          onToggleWarnings={() => setShowAllWarnings((value) => !value)}
          onOpenCharacter={onOpenCharacter}
        />
      )}

      {regenBatchOpen && (
        <RegenerateReasonDialog
          title="整批重画全部角色图"
          description={`全部 ${generatable.length} 张角色图都已生成：整批重画会覆盖本地文件并产生新的生图费用。`}
          onConfirm={(reason) => {
            setRegenBatchOpen(false);
            runBatchRegen(reason);
          }}
          onClose={() => setRegenBatchOpen(false)}
        />
      )}
    </div>
  );
}

/* ───────────────────────── 报告 ───────────────────────── */

function ReportBoard({
  report,
  projectId,
  imageVersion,
  showAllWarnings,
  onToggleWarnings,
  onOpenCharacter,
}: {
  report: CastingReport;
  projectId: string | undefined;
  imageVersion: number;
  showAllWarnings: boolean;
  onToggleWarnings: () => void;
  onOpenCharacter: (character: CastingCharacter) => void;
}) {
  const visible = report.characters;

  const warnings = report.warnings;
  const shownWarnings = showAllWarnings ? warnings : warnings.slice(0, 4);

  return (
    <div className="mt-6 space-y-5">
      <Panel className="p-4">
        <div className="flex flex-wrap items-center gap-x-5 gap-y-3">
          <div className="flex items-center gap-2.5">
            <span className="flex h-8 w-8 items-center justify-center rounded-full border border-jade-400/25 bg-jade-400/[0.05] text-jade-300">
              <CheckCircle2 className="h-4 w-4" strokeWidth={1.4} />
            </span>
            <div>
              <div className="font-mono text-[9px] tracking-[0.18em] text-jade-300/80">ANALYSIS COMPLETE</div>
              <div className="mt-0.5 text-[13px] text-bone-200">
                {report.characters.length} 个人物 · {report.stats.units} 个分段
              </div>
            </div>
          </div>

          <div className="hidden h-8 w-px bg-bone-100/10 md:block" />

          <div className="flex flex-wrap items-center gap-x-5 gap-y-2 font-mono text-[10.5px] text-bone-500">
            <span>模型 <span className="text-bone-300">{report.model.model || '—'}</span></span>
            <span>调用 <span className="text-bone-300">{report.stats.calls}</span></span>
            <span>Tokens <span className="text-bone-300">{formatChars(report.stats.promptTokens + report.stats.completionTokens)}</span></span>
            <span>用时 <span className="text-bone-300">{formatDuration(report.stats.elapsedMs)}</span></span>
            <span>本次缓存 <span className="text-bone-300">{report.stats.cachedUnits}</span></span>
            <span>完成 <span className="text-bone-300">{formatDateTime(report.createdAt)}</span></span>
          </div>

          <div className="ml-auto flex items-center gap-2">
            <Tag tone={report.stats.unitsFailed ? 'rust' : 'jade'}>
              {report.stats.unitsFailed ? `${report.stats.unitsFailed} 段失败` : 'ALL UNITS OK'}
            </Tag>
            <Tag>{report.characters.filter((character) => character.visual).length} 形象</Tag>
          </div>
        </div>

        {warnings.length > 0 && (
          <div className="mt-3 border-t border-bone-100/[0.06] pt-3">
            <div className="flex flex-wrap items-center gap-2">
              <AlertTriangle className="h-3.5 w-3.5 text-ember-400/70" />
              <span className="font-mono text-[9.5px] tracking-[0.12em] text-bone-500">
                警告 {warnings.length} 条
              </span>
              {warnings.length > 4 && (
                <button
                  type="button"
                  onClick={onToggleWarnings}
                  className="wb-focus ml-auto flex items-center gap-1 font-mono text-[9.5px] text-bone-500 transition-colors hover:text-bone-200"
                >
                  {showAllWarnings ? '收起' : '全部展开'}
                  <ChevronDown className={cx('h-2.5 w-2.5 transition-transform', showAllWarnings && 'rotate-180')} />
                </button>
              )}
            </div>
            <ul className="mt-2 grid gap-1 sm:grid-cols-2">
              {shownWarnings.map((warning, index) => (
                <li key={`${warning}-${index}`} className="flex items-start gap-1.5 text-[11.5px] leading-5 text-bone-400">
                  <span className="mt-[6px] h-1 w-1 shrink-0 rounded-full bg-ember-400/60" />
                  {warning}
                </li>
              ))}
            </ul>
          </div>
        )}
      </Panel>

      {visible.length > 0 ? (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
          {visible.map((character) => (
            <CharacterCard
              key={character.id}
              character={character}
              projectId={projectId}
              imageVersion={imageVersion}
              onOpen={() => onOpenCharacter(character)}
            />
          ))}
        </div>
      ) : (
        <Panel className="px-5 py-12 text-center">
          <Users className="mx-auto h-6 w-6 text-bone-500/50" strokeWidth={1.2} />
          <p className="mt-2 text-[12px] text-bone-400">报告里没有人物</p>
        </Panel>
      )}
    </div>
  );
}

function CharacterCard({
  character,
  projectId,
  imageVersion,
  onOpen,
}: {
  character: CastingCharacter;
  projectId: string | undefined;
  imageVersion: number;
  onOpen: () => void;
}) {
  const role = ROLE_META[character.role];
  const imageUrl = useCharacterImage(projectId, character.id, imageVersion);
  const [lightboxOpen, setLightboxOpen] = useState(false);
  return (
    <>
      <div
        role="button"
        tabIndex={0}
        onClick={onOpen}
        onKeyDown={(event) => {
          if (event.key === 'Enter' || event.key === ' ') {
            event.preventDefault();
            onOpen();
          }
        }}
        className="wb-focus group relative cursor-pointer overflow-hidden rounded-[10px] wb-panel text-left transition-all duration-300 hover:-translate-y-0.5 hover:border-ember-400/30 hover:shadow-[0_24px_50px_-34px_rgba(0,0,0,.95),0_0_40px_-24px_rgba(230,179,94,.4)]"
      >
        <div className="relative aspect-[16/8] overflow-hidden border-b border-bone-100/[0.07] bg-gradient-to-br from-white/[0.03] via-transparent to-ember-400/[0.045]">
          <FrameMarks label={`CAST · ${character.id.replace('char-', '')}`} />
          {imageUrl ? (
            <button
              type="button"
              onClick={(event) => {
                event.stopPropagation();
                setLightboxOpen(true);
              }}
              title="点击查看原图"
              className="wb-focus absolute inset-0 h-full w-full cursor-zoom-in overflow-hidden"
            >
              <img
                src={imageUrl}
                alt={`${character.name} 参考图`}
                className="absolute inset-0 h-full w-full object-cover object-top transition-transform duration-500 group-hover:scale-[1.03]"
              />
              <span className="pointer-events-none absolute right-2 top-2 rounded-[3px] bg-ink-950/75 px-1.5 py-0.5 font-mono text-[7.5px] tracking-[0.1em] text-bone-100 opacity-0 transition-opacity group-hover:opacity-100">
                原图
              </span>
            </button>
          ) : (
            <div className="absolute inset-x-[28%] bottom-0 top-3 text-bone-100/[0.13] transition-colors group-hover:text-bone-100/[0.19]">
              <Silhouette />
            </div>
          )}
          <div className="absolute left-2.5 top-2.5 flex items-center gap-1.5">
            <Tag tone={role.tone}>{role.label}</Tag>
            {!character.visual && <Tag tone="rust">形象待补</Tag>}
          </div>
          <div className="absolute bottom-2.5 right-2.5 font-mono text-[7px] tracking-[0.1em] text-bone-400/70">
            {confidenceLabel(character.confidence)} CONF
          </div>
        </div>

        <div className="p-3.5">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <div className="truncate font-display text-[18px] text-bone-50">{character.name}</div>
              <div className="mt-0.5 truncate font-mono text-[9.5px] tracking-[0.06em] text-bone-500">
                {character.aliases.slice(0, 3).join(' · ') || '无别名'}
              </div>
            </div>
            <ArrowGlyph />
          </div>

          <div className="mt-2 line-clamp-1 text-[12px] text-bone-300">
            {character.identity || '身份未明确'}
            {character.age ? ` · ${character.age}` : ''}
            {` · ${GENDER_LABEL[character.gender] ?? '未注明'}`}
          </div>

          {character.personality.length > 0 && (
            <div className="mt-2 flex flex-wrap gap-1">
              {character.personality.slice(0, 3).map((trait) => (
                <span
                  key={trait}
                  className="rounded-[3px] border border-bone-100/[0.08] px-1.5 py-0.5 text-[10px] text-bone-300"
                >
                  {trait}
                </span>
              ))}
            </div>
          )}

          <div className="mt-2.5 flex items-center gap-1.5 border-t border-bone-100/[0.06] pt-2 font-mono text-[9.5px] text-bone-500">
            <Fingerprint className="h-3 w-3 text-ember-400/60" />
            {character.visual
              ? `${character.visual.dimensionCount ?? 0} 视觉维度 · ${character.visual.anchors.length} 锚点`
              : '未获得形象定稿'}
            {character.stages?.length ? ` · ${character.stages.length} 阶段演变` : ''}
            <span className="ml-auto">{character.mentions} 段采证</span>
          </div>

          {character.quotes[0] && (
            <div className="mt-2 flex items-start gap-1.5">
              <Quote className="mt-0.5 h-3 w-3 shrink-0 text-bone-500/50" />
              <p className="line-clamp-1 font-reading text-[11.5px] leading-5 text-bone-400">{character.quotes[0]}</p>
            </div>
          )}
        </div>
      </div>
      {lightboxOpen && imageUrl && (
        <ImageLightbox
          src={imageUrl}
          title={`${character.name} · 参考图原图`}
          subtitle={`images/${character.id}.png`}
          meta={[`${character.visual?.dimensionCount ?? 0} 视觉维度 · 设定图为多视图拼合`]}
          onClose={() => setLightboxOpen(false)}
        />
      )}
    </>
  );
}

function ArrowGlyph() {
  return (
    <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full border border-bone-100/10 text-bone-500 transition-all group-hover:border-ember-400/30 group-hover:text-ember-300">
      <svg viewBox="0 0 12 12" className="h-2.5 w-2.5" fill="none" aria-hidden>
        <path d="M3 9 9 3M4 3h5v5" stroke="currentColor" strokeWidth="1.1" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    </span>
  );
}
