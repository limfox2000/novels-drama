import { useMemo, useRef, useState, type DragEvent } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  FileText,
  FolderOpen,
  Loader2,
  ScrollText,
  Upload,
  UploadCloud,
  X,
} from 'lucide-react';
import { cx } from '@/components/ui/utils';
import type { ImportResponse } from '@/services/dramaApi';
import {
  bindProjectDir,
  fsSupported,
  PROJECT_FOLDER_LAYOUT,
  pickProjectDir,
  saveFileToDir,
  type ProjectDirHandle,
} from '@/services/localImageStore';
import { Modal } from '../Modal';
import { HudLabel, Tag } from '../ui';

const MAX_CHARS = 5_000_000;
const MAX_BYTES = 30 * 1024 * 1024;

const CHAPTER_PATTERNS = [
  /^\s{0,3}(第\s*[0-9零〇一二三四五六七八九十百千万两]+\s*[章回节卷部篇])(?:\s*[：:、.\-—·]?\s*.*)?$/,
  /^\s{0,3}(?:Chapter|CHAPTER)\s+[0-9IVXLCivxlc]+\b.*$/,
  /^\s{0,3}(?:序章|楔子|引子|序幕|尾声|终章|后记|番外(?:\s*[0-9一二三四五六七八九十]+)?)\s*.*$/,
  /^\s{0,3}#{1,3}\s+\S.{0,60}$/,
];

function decodeSource(buffer: ArrayBuffer): { text: string; encoding: string } {
  const bytes = new Uint8Array(buffer);
  let nul = 0;
  for (let i = 0; i < bytes.length; i += 1) {
    if (bytes[i] === 0) nul += 1;
  }
  if (bytes.length > 0 && nul / bytes.length > 0.01) {
    throw new Error('文件看起来包含二进制内容，不是纯文本小说');
  }
  try {
    return { text: new TextDecoder('utf-8', { fatal: true }).decode(buffer), encoding: 'UTF-8' };
  } catch {
    /* 继续尝试中文字符集 */
  }
  try {
    return { text: new TextDecoder('gb18030').decode(buffer), encoding: 'GB18030' };
  } catch {
    return { text: new TextDecoder('gbk').decode(buffer), encoding: 'GBK' };
  }
}

function previewChapters(text: string): string[] {
  const titles: string[] = [];
  for (const line of text.split(/\r?\n/)) {
    const candidate = line.trim();
    if (!candidate || candidate.length > 80) continue;
    if (CHAPTER_PATTERNS.some((pattern) => pattern.test(candidate))) {
      titles.push(candidate.replace(/^#{1,3}\s*/, ''));
      if (titles.length >= 40) break;
    }
  }
  return titles;
}

function countChars(text: string): number {
  return text.replace(/\s/g, '').length;
}

function formatNumber(value: number): string {
  return new Intl.NumberFormat('zh-CN').format(value);
}

export function ImportDialog({
  hasSource,
  maxChars,
  onClose,
  onImport,
  onNotify,
}: {
  hasSource: boolean;
  maxChars: number;
  onClose: () => void;
  onImport: (title: string, text: string) => Promise<ImportResponse>;
  onNotify: (message: string) => void;
}) {
  const [mode, setMode] = useState<'file' | 'paste'>('file');
  const [title, setTitle] = useState('');
  const [text, setText] = useState('');
  const [encoding, setEncoding] = useState('');
  const [fileName, setFileName] = useState('');
  const [reading, setReading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [replaceAcknowledged, setReplaceAcknowledged] = useState(!hasSource);
  const [localDir, setLocalDir] = useState<ProjectDirHandle | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const chars = useMemo(() => countChars(text), [text]);
  const chapterTitles = useMemo(() => previewChapters(text), [text]);
  const chapterCount = chapterTitles.length || (chars > 0 ? 1 : 0);
  const tooLarge = chars > maxChars;

  const loadFile = async (file: File) => {
    setError(null);
    setReading(true);
    try {
      if (file.size > MAX_BYTES) {
        throw new Error(`文件超过 ${Math.round(MAX_BYTES / 1024 / 1024)} MB 上限`);
      }
      const decoded = decodeSource(await file.arrayBuffer());
      if (!decoded.text.trim()) throw new Error('文件是空的');
      const charCount = countChars(decoded.text);
      if (charCount > maxChars) {
        throw new Error(`正文约 ${formatNumber(charCount)} 字，超过 ${formatNumber(maxChars)} 字上限`);
      }
      setText(decoded.text);
      setEncoding(decoded.encoding);
      setFileName(file.name);
      setTitle((previous) => previous || file.name.replace(/\.(txt|md|markdown)$/i, ''));
      setMode('file');
    } catch (readError) {
      setError(readError instanceof Error ? readError.message : '读取文件失败');
    } finally {
      setReading(false);
    }
  };

  const onDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setDragging(false);
    const file = event.dataTransfer.files?.[0];
    if (file) void loadFile(file);
  };

  const pickFolder = async () => {
    try {
      const handle = await pickProjectDir();
      setLocalDir(handle);
    } catch {
      /* 用户取消选择，不视为错误 */
    }
  };

  /** 导入成功后，把项目绑定到所选文件夹并立即落盘基础文件。 */
  const persistToLocalFolder = async (result: ImportResponse) => {
    if (!localDir) return;
    const projectId = result.project.id;
    await bindProjectDir(projectId, localDir);
    try {
      await saveFileToDir(localDir, PROJECT_FOLDER_LAYOUT.meta(), JSON.stringify(result.project));
      await saveFileToDir(localDir, PROJECT_FOLDER_LAYOUT.source(), text);
      await saveFileToDir(
        localDir,
        PROJECT_FOLDER_LAYOUT.chapters(),
        JSON.stringify(result.chapters ?? []),
      );
      onNotify(`已绑定本地文件夹「${localDir.name}」，报告与参考图会自动保存到这里`);
    } catch {
      onNotify(`文件夹「${localDir.name}」写入失败，可稍后在生成时重新授权`);
    }
  };

  const submit = async () => {
    if (!text.trim()) {
      setError('请先选择文件或粘贴正文');
      return;
    }
    if (tooLarge) {
      setError(`正文超过 ${formatNumber(maxChars)} 字上限`);
      return;
    }
    if (hasSource && !replaceAcknowledged) {
      setError('请先确认替换现有原文与旧分析');
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      const result = await onImport(title, text);
      await persistToLocalFolder(result);
      onNotify(
        `原文已导入 · ${result.chapters.length} 章 · ${formatNumber(result.source.charCount)} 字`,
      );
      onClose();
    } catch (submitError) {
      setError(submitError instanceof Error ? submitError.message : '导入失败');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      kicker="CANON · SOURCE IMPORT"
      title={hasSource ? '替换原文' : '导入小说原文'}
      description="原文会按章节建立字符偏移；分析时只把单段送入模型。替换原文会清除该项目已有的分析结果与断点。"
      onClose={onClose}
      width="max-w-[900px]"
      footer={
        <div className="flex flex-wrap items-center gap-3">
          <div className="min-w-0 flex-1 font-mono text-[8.5px] leading-4 text-bone-500">
            {chars > 0 ? (
              <>
                {formatNumber(chars)} 字 · {chapterCount} 章
                {encoding && <span className="ml-2 text-bone-500/70">编码 {encoding}</span>}
              </>
            ) : (
              '未读取正文'
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="wb-focus h-9 rounded-[7px] border border-bone-100/10 px-4 text-[11px] text-bone-400 transition-colors hover:border-bone-100/20 hover:text-bone-100"
          >
            取消
          </button>
          <button
            type="button"
            onClick={() => void submit()}
            disabled={submitting || reading || !text.trim() || tooLarge || (hasSource && !replaceAcknowledged)}
            className="wb-focus inline-flex h-9 items-center gap-2 rounded-[7px] bg-ember-400 px-4 text-[11px] font-medium text-ink-950 transition-colors hover:bg-ember-300 disabled:cursor-not-allowed disabled:opacity-45"
          >
            {submitting ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Upload className="h-3.5 w-3.5" />}
            {hasSource ? '确认替换并导入' : '导入原文'}
          </button>
        </div>
      }
    >
      <div className="grid gap-0 lg:grid-cols-[minmax(0,1fr)_280px]">
        <div className="border-b border-white/[0.06] px-5 py-5 lg:border-b-0 lg:border-r">
          <div className="flex items-center gap-1 rounded-[6px] border border-bone-100/[0.08] bg-ink-950/40 p-0.5">
            {(
              [
                { id: 'file', label: '上传文件', icon: UploadCloud },
                { id: 'paste', label: '粘贴文本', icon: ScrollText },
              ] as const
            ).map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setMode(item.id)}
                  className={cx(
                    'wb-focus flex flex-1 items-center justify-center gap-2 rounded-[4px] py-2 text-[10.5px] transition-colors',
                    mode === item.id
                      ? 'bg-white/[0.055] text-bone-100 shadow-[inset_0_1px_0_rgba(255,255,255,.04)]'
                      : 'text-bone-500 hover:text-bone-300',
                  )}
                >
                  <Icon className="h-3.5 w-3.5" strokeWidth={1.5} />
                  {item.label}
                </button>
              );
            })}
          </div>

          <label className="mt-4 block">
            <span className="font-mono text-[8px] tracking-[0.14em] text-bone-500">项目 / 原文标题</span>
            <input
              value={title}
              onChange={(event) => setTitle(event.target.value)}
              placeholder="例如：雪落长街（可留空）"
              className="wb-focus mt-1.5 h-9 w-full rounded-[6px] border border-bone-100/12 bg-ink-950/55 px-2.5 text-[11px] text-bone-100 outline-none transition-colors placeholder:text-bone-500/50 hover:border-bone-100/20 focus:border-ember-400/35"
            />
          </label>

          {fsSupported() && (
            <div className="mt-3">
              <span className="font-mono text-[8px] tracking-[0.14em] text-bone-500">
                本地保存文件夹（可选，推荐）
              </span>
              {localDir ? (
                <div className="mt-1.5 flex items-center gap-2 rounded-[6px] border border-jade-400/25 bg-jade-400/[0.04] px-3 py-2">
                  <FolderOpen className="h-3.5 w-3.5 shrink-0 text-jade-300" />
                  <span className="min-w-0 flex-1 truncate text-[10.5px] text-bone-200">
                    {localDir.name}
                    <span className="ml-2 text-[9px] text-bone-500">报告与参考图将自动保存到这里</span>
                  </span>
                  <button
                    type="button"
                    onClick={() => setLocalDir(null)}
                    title="取消绑定"
                    className="wb-focus shrink-0 rounded-[4px] p-1 text-bone-500 transition-colors hover:text-bone-200"
                  >
                    <X className="h-3 w-3" />
                  </button>
                </div>
              ) : (
                <div className="mt-1.5 flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => void pickFolder()}
                    className="wb-focus inline-flex h-8 items-center gap-2 rounded-[6px] border border-bone-100/12 px-3 text-[10.5px] text-bone-300 transition-colors hover:border-ember-400/35 hover:text-ember-200"
                  >
                    <FolderOpen className="h-3.5 w-3.5" /> 选择本地文件夹
                  </button>
                  <span className="min-w-0 text-[9px] leading-4 text-bone-500/80">
                    选一次即可：之后分析报告、人物参考图自动落盘此文件夹，不经服务器存储
                  </span>
                </div>
              )}
            </div>
          )}

          {mode === 'file' ? (
            <div
              onDragOver={(event) => {
                event.preventDefault();
                setDragging(true);
              }}
              onDragLeave={() => setDragging(false)}
              onDrop={onDrop}
              className={cx(
                'mt-4 rounded-[9px] border border-dashed px-5 py-9 text-center transition-colors',
                dragging
                  ? 'border-ember-400/60 bg-ember-400/[0.055]'
                  : 'border-bone-100/12 bg-ink-950/30 hover:border-ember-400/30',
              )}
            >
              <input
                ref={inputRef}
                type="file"
                accept=".txt,.md,.markdown,text/plain,text/markdown"
                className="hidden"
                onChange={(event) => {
                  const file = event.target.files?.[0];
                  if (file) void loadFile(file);
                  event.target.value = '';
                }}
              />
              <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-full border border-bone-100/10 bg-white/[0.02] text-bone-400">
                {reading ? (
                  <Loader2 className="h-5 w-5 animate-spin" />
                ) : (
                  <UploadCloud className="h-5 w-5" strokeWidth={1.3} />
                )}
              </span>
              <h3 className="mt-3 text-[12px] text-bone-200">
                {reading ? '正在读取…' : '拖入小说文件，或点击选择'}
              </h3>
              <p className="mt-1.5 font-mono text-[8.5px] tracking-[0.08em] text-bone-500">
                .TXT / .MD · UTF-8 / GB18030 自动识别 · 单文件 ≤ 30 MB
              </p>
              <button
                type="button"
                onClick={() => inputRef.current?.click()}
                className="wb-focus mt-3 rounded-[5px] border border-bone-100/12 px-3 py-1.5 text-[10px] text-bone-300 transition-colors hover:border-ember-400/30 hover:text-ember-200"
              >
                选择文件
              </button>

              {fileName && (
                <div className="mx-auto mt-4 flex max-w-[420px] items-center gap-2 rounded-[6px] border border-jade-400/20 bg-jade-400/[0.035] px-3 py-2 text-left">
                  <FileText className="h-3.5 w-3.5 shrink-0 text-jade-300" />
                  <span className="min-w-0 flex-1 truncate text-[10px] text-bone-200">{fileName}</span>
                  <span className="shrink-0 font-mono text-[7.5px] text-jade-300/80">{encoding}</span>
                </div>
              )}
            </div>
          ) : (
            <textarea
              value={text}
              onChange={(event) => setText(event.target.value)}
              placeholder="在这里粘贴小说全文，章节标题可以保留「第一章」「Chapter 1」等格式。"
              spellCheck={false}
              className="wb-focus mt-4 min-h-[260px] w-full resize-y rounded-[8px] border border-bone-100/12 bg-ink-950/55 p-3 font-reading text-[12px] leading-6 text-bone-200 outline-none transition-colors placeholder:text-bone-500/50 focus:border-ember-400/35"
            />
          )}

          {error && (
            <div className="mt-3 flex items-start gap-2 rounded-[6px] border border-rust-400/25 bg-rust-400/[0.05] px-3 py-2 text-[10px] leading-4 text-rust-300">
              <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {tooLarge && !error && (
            <div className="mt-3 rounded-[6px] border border-rust-400/25 bg-rust-400/[0.05] px-3 py-2 text-[10px] text-rust-300">
              正文 {formatNumber(chars)} 字，超过服务端 {formatNumber(maxChars)} 字上限。
            </div>
          )}

          {hasSource && (
            <label className="mt-4 flex cursor-pointer items-start gap-2.5 rounded-[7px] border border-ember-400/20 bg-ember-400/[0.035] px-3 py-2.5">
              <input
                type="checkbox"
                checked={replaceAcknowledged}
                onChange={(event) => setReplaceAcknowledged(event.target.checked)}
                className="mt-0.5 h-3.5 w-3.5 accent-[#e6b35e]"
              />
              <span className="min-w-0">
                <span className="block text-[10px] text-ember-200">我了解这会替换现有原文</span>
                <span className="mt-0.5 block text-[9px] leading-4 text-bone-500">
                  现有分析报告、分段断点与人物档案将失效；新原文需要重新分析。
                </span>
              </span>
            </label>
          )}
        </div>

        <aside className="bg-ink-950/35 px-5 py-5">
          <HudLabel>LOCAL PREVIEW</HudLabel>
          <div className="mt-3 grid grid-cols-2 gap-2">
            <PreviewStat value={formatNumber(chars)} label="正文字符" />
            <PreviewStat value={String(chapterCount)} label="识别章节" />
          </div>

          <div className="mt-4 rounded-[7px] border border-bone-100/[0.08] bg-white/[0.016] p-3">
            <div className="flex items-center justify-between">
              <span className="font-mono text-[7.5px] tracking-[0.14em] text-bone-500">CHAPTERS</span>
              <Tag tone={chapterTitles.length ? 'jade' : 'muted'}>
                {chapterTitles.length ? `${chapterTitles.length} 节` : '全文单节'}
              </Tag>
            </div>
            {chapterTitles.length ? (
              <ol className="mt-2.5 max-h-[180px] space-y-1.5 overflow-y-auto pr-1">
                {chapterTitles.slice(0, 20).map((chapter, index) => (
                  <li key={`${chapter}-${index}`} className="flex items-center gap-2">
                    <span className="w-5 shrink-0 text-right font-mono text-[7px] text-bone-500/70">
                      {String(index + 1).padStart(2, '0')}
                    </span>
                    <span className="truncate text-[9.5px] text-bone-300">{chapter}</span>
                  </li>
                ))}
              </ol>
            ) : (
              <p className="mt-2 text-[9px] leading-4 text-bone-500">
                未识别到章节标题，将作为「全文」导入。仍然可以在分析时按上下文预算切段。
              </p>
            )}
            <p className="mt-2 border-t border-bone-100/[0.06] pt-2 font-mono text-[7px] leading-3.5 text-bone-500/70">
              本地预览为近似结果；导入时以服务端的章节与偏移为准。
            </p>
          </div>

          <div className="mt-4">
            <HudLabel>HEAD</HudLabel>
            <div className="mt-2 max-h-[190px] overflow-y-auto rounded-[6px] border border-bone-100/[0.07] bg-ink-950/45 p-2.5">
              {text.trim() ? (
                <p className="whitespace-pre-wrap font-reading text-[9.5px] leading-5 text-bone-400">
                  {text.slice(0, 900)}
                  {text.length > 900 ? '…' : ''}
                </p>
              ) : (
                <p className="text-[9px] leading-4 text-bone-500/70">导入后在这里预览正文开头。</p>
              )}
            </div>
          </div>

          <div className="mt-4 flex items-start gap-2 border-t border-bone-100/[0.06] pt-3 text-[9px] leading-4 text-bone-500/80">
            <CheckCircle2 className="mt-0.5 h-3 w-3 shrink-0 text-jade-400/60" />
            <span>原文只保存在服务端项目目录；不会发送到任何模型，直到你开始分析。</span>
          </div>
        </aside>
      </div>
    </Modal>
  );
}

function PreviewStat({ value, label }: { value: string; label: string }) {
  return (
    <div className="rounded-[6px] border border-bone-100/[0.08] bg-white/[0.016] px-2.5 py-2">
      <div className="truncate font-mono text-[15px] leading-none text-bone-100">{value}</div>
      <div className="mt-1.5 font-mono text-[7.5px] tracking-[0.12em] text-bone-500">{label}</div>
    </div>
  );
}
