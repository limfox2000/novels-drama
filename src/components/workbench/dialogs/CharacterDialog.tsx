import { useEffect, useState, type ReactNode } from 'react';
import {
  ArrowUpRight,
  Copy,
  Fingerprint,
  ImagePlus,
  Loader2,
  Quote,
  ScanFace,
  UserRound,
} from 'lucide-react';
import { cx } from '@/components/ui/utils';
import type { CastingCharacter, CharacterStage, GeneratedCharacterImage, VisualProfile } from '@/services/dramaApi';
import {
  bindProjectDir,
  downloadBlob,
  ensureDirPermission,
  fsSupported,
  getProjectDir,
  pickProjectDir,
  PROJECT_FOLDER_LAYOUT,
  readFileFromDir,
  saveFileToDir,
} from '@/services/localImageStore';
import { Modal } from '../Modal';
import { FrameMarks, HudLabel, Silhouette, Tag } from '../ui';
import {
  confidenceLabel,
  formatNumber,
  GENDER_LABEL,
  PROVENANCE_LABEL,
  ROLE_META,
} from '../characterMeta';

const VISUAL_FIELDS: Array<[keyof VisualProfile & string, string]> = [
  ['face', '脸型与五官'],
  ['hair', '发型与发色'],
  ['eyes', '眼睛'],
  ['body', '体型与身高'],
  ['skin', '肤色与肤质'],
  ['wardrobe', '服装'],
  ['accessories', '配饰'],
  ['signatureProp', '标志物'],
  ['aura', '气质与神态'],
  ['palette', '主色与配色'],
  ['eraStyle', '时代 / 地域'],
];

export function CharacterDialog({
  character,
  projectId,
  onGenerateImage,
  onGenerated,
  onClose,
  onNotify,
}: {
  character: CastingCharacter;
  projectId: string;
  onGenerateImage: (
    projectId: string,
    characterId: string,
    body?: { prompt?: string; negativePrompt?: string; size?: string },
  ) => Promise<GeneratedCharacterImage>;
  onGenerated?: () => void;
  onClose: () => void;
  onNotify: (message: string) => void;
}) {
  const role = ROLE_META[character.role];
  const visual = character.visual;
  const [imageUrl, setImageUrl] = useState<string | null>(null);
  const [savedDirName, setSavedDirName] = useState<string | null>(null);
  const [generating, setGenerating] = useState(false);
  const [genError, setGenError] = useState<string | null>(null);
  const localFileName = `${character.id}.png`;

  useEffect(() => {
    let cancelled = false;
    (async () => {
      if (!projectId) return;
      const dir = await getProjectDir(projectId);
      if (!dir || !(await ensureDirPermission(dir))) return;
      const blob = await readFileFromDir(dir, PROJECT_FOLDER_LAYOUT.characterImage(character.id));
      if (!cancelled && blob) {
        setSavedDirName(dir.name);
        setImageUrl(URL.createObjectURL(blob));
      }
    })().catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [projectId, character.id]);

  const copy = async (value: string, label: string) => {
    if (!value) return;
    try {
      await navigator.clipboard.writeText(value);
      onNotify(`${label}已复制`);
    } catch {
      onNotify('复制失败：浏览器拒绝了剪贴板访问');
    }
  };

  const handleGenerate = async () => {
    if (!visual?.imagePrompt || generating || !projectId) return;
    setGenerating(true);
    setGenError(null);
    try {
      // 先确定项目绑定的本地文件夹（文件夹选择器必须在点击手势内弹出）
      let dir = await getProjectDir(projectId);
      if (fsSupported() && (!dir || !(await ensureDirPermission(dir)))) {
        try {
          dir = await pickProjectDir();
          await bindProjectDir(projectId, dir);
        } catch {
          onNotify('已取消选择本地文件夹，未生成');
          setGenerating(false);
          return;
        }
      }
      const result = await onGenerateImage(projectId, character.id);
      if (dir) {
        await saveFileToDir(dir, PROJECT_FOLDER_LAYOUT.characterImage(character.id), result.blob);
        setSavedDirName(dir.name);
      } else {
        downloadBlob(result.blob, localFileName);
      }
      setImageUrl((previous) => {
        if (previous) URL.revokeObjectURL(previous);
        return URL.createObjectURL(result.blob);
      });
      const where = dir ? `本地 ${dir.name}/images/${localFileName}` : '浏览器下载目录';
      onNotify(`参考图已保存到${where}（${Math.round(result.latencyMs / 1000)} 秒）`);
      onGenerated?.();
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      setGenError(message);
      onNotify('参考图生成失败');
    } finally {
      setGenerating(false);
    }
  };

  return (
    <Modal
      kicker="CAST FILE · CHARACTER DOSSIER"
      title={character.name}
      description={
        character.aliases.length
          ? `别名 / 称谓：${character.aliases.join(' · ')}`
          : '原文中没有记录其他别名或称谓。'
      }
      onClose={onClose}
      width="max-w-[1000px]"
      footer={
        <div className="flex flex-wrap items-center gap-2.5">
          <span className="min-w-0 flex-1 truncate font-mono text-[9.5px] tracking-[0.08em] text-bone-500">
            {visual ? `${visual.dimensionCount ?? 0} / 11 视觉维度 · ${PROVENANCE_LABEL[visual.provenance]}` : '尚未生成形象定稿'}
          </span>
          <button
            type="button"
            onClick={() => void handleGenerate()}
            disabled={!visual?.imagePrompt || generating || !projectId}
            title={!visual?.imagePrompt ? '该人物还没有生图提示词' : '调用已配置的生图通道，直接生成参考图'}
            className="wb-focus inline-flex h-8 items-center gap-2 rounded-[6px] border border-ember-400/40 bg-ember-400/[0.08] px-3 text-[11.5px] text-ember-200 transition-colors hover:border-ember-400/70 hover:text-ember-100 disabled:cursor-not-allowed disabled:opacity-40"
          >
            {generating ? (
              <>
                <Loader2 className="h-3.5 w-3.5 animate-spin" /> 生成中…
              </>
            ) : (
              <>
                <ImagePlus className="h-3.5 w-3.5" /> 生成参考图
              </>
            )}
          </button>
          <button
            type="button"
            onClick={onClose}
            className="wb-focus h-8 rounded-[6px] bg-ember-400 px-3 text-[11.5px] font-medium text-ink-950 transition-colors hover:bg-ember-300"
          >
            关闭
          </button>
        </div>
      }
    >
      <div className="grid gap-0 lg:grid-cols-[268px_minmax(0,1fr)]">
        <aside className="border-b border-white/[0.06] bg-ink-950/30 px-5 py-5 lg:border-b-0 lg:border-r">
          <div className="relative overflow-hidden rounded-[9px] border border-bone-100/12 bg-gradient-to-b from-white/[0.035] via-transparent to-ember-400/[0.035]">
            <div className="relative aspect-[4/5]">
              <FrameMarks label="REF SHEET · 00" />
              {imageUrl ? (
                <img
                  src={imageUrl}
                  alt={`${character.name} 参考图`}
                  className="absolute inset-0 h-full w-full object-cover"
                />
              ) : (
                <div className="absolute inset-x-8 bottom-8 top-6 text-bone-100/[0.16]">
                  <Silhouette />
                </div>
              )}
              <span className="absolute left-3 top-3">
                <Tag tone={role.tone}>{role.label.toUpperCase()}</Tag>
              </span>
              <div className="absolute inset-x-3 bottom-3 flex items-center justify-between">
                <span className="font-mono text-[8.5px] tracking-[0.14em] text-bone-500">REFERENCE</span>
                <span
                  className={cx(
                    'font-mono text-[8.5px] tracking-[0.14em]',
                    generating
                      ? 'text-ember-300'
                      : imageUrl
                        ? 'text-jade-300'
                        : 'text-bone-500/70',
                  )}
                >
                  {generating ? '生成中…' : imageUrl ? '已生成' : '待生成'}
                </span>
              </div>
            </div>
          </div>

          <div className="mt-4 grid grid-cols-2 gap-2">
            <MiniStat label="置信度" value={confidenceLabel(character.confidence)} />
            <MiniStat label="采证次数" value={String(character.mentions)} />
          </div>

          <div className="mt-4 space-y-2 border-t border-bone-100/[0.06] pt-3">
            <MetaRow label="定位" value={role.label} />
            <MetaRow label="性别" value={GENDER_LABEL[character.gender] ?? '未注明'} />
            <MetaRow label="年龄" value={character.age || '未注明'} />
            <MetaRow label="视觉定稿" value={visual ? `${visual.dimensionCount ?? 0} 个维度` : '缺失'} />
            <MetaRow
              label="参考图"
              value={savedDirName ? `本地 ${savedDirName}` : imageUrl ? '已保存本地' : '0（未生成）'}
            />
          </div>

          <div className="mt-4 border-t border-bone-100/[0.06] pt-3">
            <HudLabel>ALIASES</HudLabel>
            <div className="mt-2 flex flex-wrap gap-1.5">
              <Tag tone="muted">{character.name}</Tag>
              {character.aliases.map((alias) => (
                <Tag key={alias}>{alias}</Tag>
              ))}
              {character.aliases.length === 0 && (
                <span className="text-[10.5px] text-bone-500/70">无其他称谓</span>
              )}
            </div>
          </div>

          {genError && (
            <div className="mt-4 rounded-[6px] border border-rust-400/30 bg-rust-400/[0.05] p-2.5 text-[10.5px] leading-5 text-rust-200">
              <div className="font-mono text-[8.5px] tracking-[0.12em] text-rust-300/80">生成失败</div>
              <p className="mt-1 break-words">{genError}</p>
            </div>
          )}

          <div className="mt-4 flex items-start gap-2 rounded-[6px] border border-bone-100/[0.07] bg-white/[0.015] p-2.5 text-[10.5px] leading-5 text-bone-400">
            <ScanFace className="mt-0.5 h-3.5 w-3.5 shrink-0 text-ember-400/60" />
            <span>
              {imageUrl
                ? '参考图已保存在你的本地文件夹，服务器不保留图片；重新生成会覆盖同名文件。'
                : '点击底部「生成参考图」：首次会请你选择一个本地文件夹，之后生成的图直接落到该文件夹，不经过服务器存储。'}
            </span>
          </div>
        </aside>

        <div className="min-w-0 px-5 py-5">
          <section className="grid gap-3 sm:grid-cols-2">
            <InfoBlock label="身份" value={character.identity || '原文未明确'} icon={<UserRound className="h-3 w-3" />} />
            <InfoBlock label="说话风格" value={character.speechStyle || '原文未呈现'} icon={<Quote className="h-3 w-3" />} />
            <InfoBlock label="动机" value={character.motivation || '原文未明确'} wide />
            <InfoBlock label="人物弧光" value={character.arc || '尚未生成'} wide />
          </section>

          {character.personality.length > 0 && (
            <section className="mt-5">
              <SectionTitle label="性格" en="PERSONALITY" />
              <div className="mt-2 flex flex-wrap gap-1.5">
                {character.personality.map((trait) => (
                  <Tag key={trait} tone="ember">{trait}</Tag>
                ))}
              </div>
            </section>
          )}

          {character.relations.length > 0 && (
            <section className="mt-5">
              <SectionTitle label="人物关系" en="RELATIONS" />
              <div className="mt-2 grid gap-1.5 sm:grid-cols-2">
                {character.relations.map((relation, index) => (
                  <div
                    key={`${relation.target}-${relation.relation}-${index}`}
                    className="flex items-center gap-2 rounded-[6px] border border-bone-100/[0.07] bg-white/[0.015] px-2.5 py-2"
                  >
                    <span className="shrink-0 text-[12px] text-bone-100">{relation.target}</span>
                    <ArrowUpRight className="h-3 w-3 shrink-0 text-bone-500" />
                    <span className="min-w-0 truncate text-[11.5px] text-bone-300">{relation.relation}</span>
                  </div>
                ))}
              </div>
            </section>
          )}

          <section className="mt-5">
            <div className="flex items-center justify-between gap-2">
              <SectionTitle label="形象定稿" en="VISUAL BIBLE" />
              {visual && <Tag tone={visual.provenance === 'stated' ? 'jade' : 'ember'}>{PROVENANCE_LABEL[visual.provenance]}</Tag>}
            </div>

            {visual ? (
              <>
                <p className="mt-2 rounded-[7px] border border-bone-100/[0.08] bg-white/[0.018] p-3.5 font-reading text-[13.5px] leading-7 text-bone-100">
                  {visual.description || '模型未返回整体形象描述。'}
                </p>

                <div className="mt-3 grid gap-x-4 gap-y-2.5 sm:grid-cols-2">
                  {VISUAL_FIELDS.map(([key, label]) => (
                    <div key={key} className="min-w-0 border-b border-bone-100/[0.05] pb-1.5">
                      <div className="font-mono text-[9px] tracking-[0.12em] text-bone-500">{label}</div>
                      <div className="mt-0.5 text-[12.5px] leading-5 text-bone-200">
                        {(visual[key] as string) || <span className="text-bone-500/60">未定</span>}
                      </div>
                    </div>
                  ))}
                </div>

                {visual.anchors.length > 0 && (
                  <div className="mt-4">
                    <div className="flex items-center justify-between">
                      <span className="font-mono text-[9px] tracking-[0.14em] text-bone-500">CONSISTENCY ANCHORS</span>
                      <button
                        type="button"
                        onClick={() => void copy(visual.anchors.join('\n'), '一致性锚点')}
                        className="wb-focus flex items-center gap-1 font-mono text-[9px] text-bone-500 transition-colors hover:text-ember-300"
                      >
                        <Copy className="h-3 w-3" /> 复制
                      </button>
                    </div>
                    <ul className="mt-1.5 space-y-1.5">
                      {visual.anchors.map((anchor, index) => (
                        <li key={`${anchor}-${index}`} className="flex items-start gap-2">
                          <span className="mt-[7px] h-1 w-1 shrink-0 rounded-full bg-ember-400/70" />
                          <span className="text-[11.5px] leading-5 text-bone-300">{anchor}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                <PromptBox
                  label="IMAGE PROMPT"
                  value={visual.imagePrompt}
                  onCopy={() => void copy(visual.imagePrompt, '生图提示词')}
                />
                <PromptBox
                  label="NEGATIVE PROMPT"
                  value={visual.negativePrompt}
                  tone="rust"
                  onCopy={() => void copy(visual.negativePrompt, '负向提示词')}
                />
              </>
            ) : (
              <div className="mt-2 rounded-[7px] border border-dashed border-ember-400/25 bg-ember-400/[0.035] px-3 py-5 text-center">
                <Fingerprint className="mx-auto h-5 w-5 text-ember-400/60" strokeWidth={1.3} />
                <p className="mt-2 text-[10.5px] text-ember-200/90">这一轮没有获得形象定稿</p>
                <p className="mx-auto mt-1 max-w-[420px] text-[9px] leading-4 text-bone-500">
                  采证档案仍然可用；重新运行分析会复用已完成的逐段断点，只为缺失人物补齐定稿。
                </p>
              </div>
            )}
          </section>

          {(character.stages?.length ?? 0) > 0 && (
            <section className="mt-5">
              <SectionTitle label="阶段演变" en="STAGE ARC" />
              <ol className="mt-2 space-y-0">
                {character.stages!.map((item, index) => (
                  <StageRow key={item.stage} item={item} last={index === character.stages!.length - 1} />
                ))}
              </ol>
            </section>
          )}

          {character.quotes.length > 0 && (
            <section className="mt-5">
              <SectionTitle label="原文台词" en="VERBATIM QUOTES" />
              <div className="mt-2 space-y-2">
                {character.quotes.map((quote, index) => (
                  <blockquote
                    key={`${quote}-${index}`}
                    className="border-l border-bone-100/15 pl-3 font-reading text-[12.5px] leading-6 text-bone-300"
                  >
                    {quote}
                  </blockquote>
                ))}
              </div>
            </section>
          )}

          {character.evidence.length > 0 && (
            <section className="mt-5">
              <SectionTitle label="形象依据" en="VISUAL EVIDENCE" />
              <ul className="mt-2 space-y-1.5">
                {character.evidence.map((item, index) => (
                  <li key={`${item}-${index}`} className="flex items-start gap-2 text-[11.5px] leading-5 text-bone-300">
                    <span className="mt-[7px] h-1 w-1 shrink-0 rounded-full bg-jade-400/60" />
                    {item}
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>
      </div>
    </Modal>
  );
}

function SectionTitle({ label, en }: { label: string; en: string }) {
  return (
    <div className="flex items-center gap-2">
      <span className="font-mono text-[9px] tracking-[0.16em] text-bone-500">{en}</span>
      <span className="h-px flex-1 bg-bone-100/[0.07]" />
      <span className="text-[11.5px] text-bone-300">{label}</span>
    </div>
  );
}

function StageRow({ item, last }: { item: CharacterStage; last: boolean }) {
  return (
    <li className="relative flex gap-3 pb-4 last:pb-0">
      {!last && <span className="absolute left-[9px] top-5 h-full w-px bg-bone-100/10" aria-hidden />}
      <span className="relative mt-0.5 flex h-[19px] w-[19px] shrink-0 items-center justify-center rounded-full border border-ember-400/35 bg-ember-400/[0.07] font-mono text-[9px] text-ember-300">
        {item.stage}
      </span>
      <div className="min-w-0">
        <div className="text-[11.5px] text-bone-100">{item.title || `阶段 ${item.stage}`}</div>
        <p className="mt-1 text-[11.5px] leading-5 text-bone-300">{item.state}</p>
      </div>
    </li>
  );
}

function InfoBlock({
  label,
  value,
  icon,
  wide,
}: {
  label: string;
  value: string;
  icon?: ReactNode;
  wide?: boolean;
}) {
  return (
    <div
      className={cx(
        'rounded-[7px] border border-bone-100/[0.07] bg-white/[0.015] p-3',
        wide && 'sm:col-span-2',
      )}
    >
      <div className="flex items-center gap-1.5 font-mono text-[9px] tracking-[0.13em] text-bone-500">
        {icon}
        {label}
      </div>
      <p className="mt-1.5 text-[12.5px] leading-5.5 text-bone-200">{value}</p>
    </div>
  );
}

function PromptBox({
  label,
  value,
  tone,
  onCopy,
}: {
  label: string;
  value: string;
  tone?: 'rust';
  onCopy: () => void;
}) {
  return (
    <div
      className={cx(
        'mt-3 rounded-[7px] border px-3 py-2.5',
        tone === 'rust'
          ? 'border-rust-400/15 bg-rust-400/[0.025]'
          : 'border-ember-400/20 bg-ember-400/[0.035]',
      )}
    >
      <div className="flex items-center justify-between">
        <span className="font-mono text-[9px] tracking-[0.14em] text-bone-500">{label}</span>
        <button
          type="button"
          onClick={onCopy}
          disabled={!value}
          className="wb-focus flex items-center gap-1 font-mono text-[9px] text-bone-500 transition-colors hover:text-ember-300 disabled:opacity-40"
        >
          <Copy className="h-3 w-3" /> 复制
        </button>
      </div>
      <p className="mt-1.5 font-mono text-[11px] leading-5 text-bone-200">
        {value || <span className="text-bone-500/60">未生成</span>}
      </p>
    </div>
  );
}

function MiniStat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-[6px] border border-bone-100/[0.08] bg-white/[0.015] px-2.5 py-2">
      <div className="font-mono text-[14px] leading-none text-bone-100">{value}</div>
      <div className="mt-1.5 font-mono text-[8.5px] tracking-[0.12em] text-bone-500">{label}</div>
    </div>
  );
}

function MetaRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-baseline justify-between gap-2">
      <span className="font-mono text-[9px] tracking-[0.12em] text-bone-500">{label}</span>
      <span className="truncate text-[11.5px] text-bone-300">{value}</span>
    </div>
  );
}
