import { useState } from 'react';
import { ArrowRight, BookOpen, FileText, Fingerprint, Lock, Plus, Quote, ShieldCheck, Upload } from 'lucide-react';
import { StageFrame } from '@/components/shell/StageFrame';
import { Card, StatCard } from './shared';
import { EmptyState } from '@/components/common/bits';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Dialog } from '@/components/ui/Dialog';
import { Field, Input, Textarea } from '@/components/ui/Field';
import { cx } from '@/components/ui/utils';
import { useDramaStore } from '@/stores/useDramaStore';
import type { Chapter, DramaProject } from '@/types/drama';

function Paragraph({ text, quotes }: { text: string; quotes: string[] }) {
  const quote = quotes.find((q) => text.includes(q));
  if (!quote) return <p>{text}</p>;
  const at = text.indexOf(quote);
  return (
    <p>
      {text.slice(0, at)}
      <mark className="rounded-[3px] bg-amber-100/80 px-0.5 text-amber-900">{quote}</mark>
      {text.slice(at + quote.length)}
    </p>
  );
}

function ImportDialog({ onClose }: { onClose: () => void }) {
  const importChapter = useDramaStore((s) => s.importChapter);
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const count = body.replace(/\s/g, '').length;

  return (
    <Dialog
      onClose={onClose}
      title="导入章节"
      subtitle="框架阶段用粘贴文本演示 Canon 层写入；接入后端后支持 TXT / DOCX / EPUB。"
      icon={<Upload />}
      width="md"
      footer={
        <>
          <Button variant="ghost" size="md" onClick={onClose}>
            取消
          </Button>
          <Button
            variant="primary"
            size="md"
            icon={<Plus />}
            disabled={!body.trim()}
            onClick={() => {
              importChapter(title, body);
              onClose();
            }}
          >
            导入章节
          </Button>
        </>
      }
    >
      <div className="space-y-3">
        <Field label="章节标题" hint="留空会自动编号">
          <Input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="例如：第五章 雨停之后" />
        </Field>
        <Field label="正文" counter={`${count.toLocaleString()} 字`}>
          <Textarea
            value={body}
            onChange={(e) => setBody(e.target.value)}
            rows={10}
            placeholder="粘贴小说正文。原始文本会作为不可变 Canon 层保存，后续场景通过字符区间回溯。"
            className="font-reading text-[13px] leading-relaxed"
          />
        </Field>
        <div className="flex items-start gap-2 rounded-[10px] bg-slate-50 px-3 py-2.5 text-[11px] leading-relaxed text-slate-500">
          <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-500" />
          导入后系统会计算文本指纹。任何下游修改都不会写回原文。
        </div>
      </div>
    </Dialog>
  );
}

export function IngestStage({ project }: { project: DramaProject }) {
  const selectedChapterId = useDramaStore((s) => s.selectedChapterId);
  const selectChapter = useDramaStore((s) => s.selectChapter);
  const setStage = useDramaStore((s) => s.setStage);
  const [importOpen, setImportOpen] = useState(false);

  const chapter: Chapter | undefined =
    project.chapters.find((c) => c.id === selectedChapterId) ?? project.chapters[0];
  const chapterScenes = chapter ? project.scenes.filter((s) => s.chapterId === chapter.id) : [];
  const totalChars = project.chapters.reduce((n, c) => n + c.charCount, 0);
  const quotedScenes = project.scenes.filter((s) => s.sourceQuote.length > 0).length;

  return (
    <StageFrame
      stage="ingest"
      project={project}
      actions={
        <Button variant="secondary" size="sm" icon={<Upload />} onClick={() => setImportOpen(true)}>
          导入章节
        </Button>
      }
    >
      <div className="mb-3 grid grid-cols-2 gap-2 lg:grid-cols-4">
        <StatCard label="已导入章节" value={project.chapters.length} sub="Canon 层"
          icon={<BookOpen />} />
        <StatCard label="原文总字数" value={totalChars.toLocaleString()} sub="含标点" icon={<FileText />} />
        <StatCard label="已引用场景" value={quotedScenes} sub="可回溯到原文" icon={<Quote />} tone="brand" />
        <StatCard label="原文完整度" value="100%" sub="只读保护开启" icon={<Lock />} tone="success" />
      </div>

      {project.chapters.length === 0 ? (
        <EmptyState
          icon={<BookOpen />}
          title="还没有导入小说"
          description="先建立 Canon 层。导入后可以切分章节、查看原文，再进入结构拆解。"
          action={
            <Button variant="primary" size="sm" icon={<Upload />} className="mt-1" onClick={() => setImportOpen(true)}>
              导入第一章
            </Button>
          }
        />
      ) : (
        <div className="grid items-start gap-3 lg:grid-cols-[260px_minmax(0,1fr)]">
          <Card title="章节" subtitle="Canon · 只读" bodyClassName="p-1.5">
            <div className="space-y-0.5">
              {project.chapters.map((c) => {
                const active = c.id === chapter?.id;
                const scenes = project.scenes.filter((s) => s.chapterId === c.id).length;
                return (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => selectChapter(c.id)}
                    className={cx(
                      'w-full rounded-[9px] px-2.5 py-2 text-left transition',
                      active ? 'bg-brand-50' : 'hover:bg-slate-50',
                    )}
                  >
                    <div className="flex items-center gap-2">
                      <span className={cx('font-mono text-[10px]', active ? 'text-brand-400' : 'text-slate-300')}>
                        {String(c.index).padStart(2, '0')}
                      </span>
                      <span className={cx('min-w-0 flex-1 truncate text-[12px] font-medium', active ? 'text-brand-700' : 'text-slate-600')}>
                        {c.title}
                      </span>
                      <Lock className="h-2.5 w-2.5 shrink-0 text-slate-300" />
                    </div>
                    <div className="mt-1 flex items-center gap-2 pl-5 text-[10px] text-slate-400">
                      <span>{c.charCount.toLocaleString()} 字</span>
                      <span className="text-slate-200">·</span>
                      <span>{scenes} 场</span>
                    </div>
                  </button>
                );
              })}
            </div>
            <button
              type="button"
              onClick={() => setImportOpen(true)}
              className="mt-1 flex w-full items-center justify-center gap-1 rounded-[9px] border border-dashed border-slate-200 py-2 text-[11px] text-slate-400 transition hover:border-brand-300 hover:text-brand-600"
            >
              <Plus className="h-3 w-3" /> 添加章节
            </button>
          </Card>

          {chapter && (
            <Card>
              <div className="flex flex-wrap items-start gap-2 border-b border-slate-100 px-4 py-3">
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5">
                    <Badge tone="violet">CANON</Badge>
                    <Badge tone="neutral">第 {chapter.index} 章</Badge>
                    <span className="inline-flex items-center gap-1 text-[10px] text-slate-400">
                      <Fingerprint className="h-2.5 w-2.5" /> 4f2a…c91
                    </span>
                  </div>
                  <h2 className="mt-2 text-[18px] font-semibold tracking-tight text-slate-800">{chapter.title}</h2>
                  <p className="mt-0.5 text-[11px] text-slate-400">
                    {chapter.charCount.toLocaleString()} 字 · {chapterScenes.length} 个场景引用本章
                  </p>
                </div>
                <Button size="sm" variant="soft" icon={<ArrowRight />} onClick={() => setStage('decompose')}>
                  去拆解
                </Button>
              </div>

              <div className="bg-[#fffdf8] px-6 py-5 sm:px-10">
                <div className="reading font-reading text-[14px] leading-[2.05] text-slate-700">
                  {chapter.body.split(/\n{2,}/).map((p, i) => (
                    <Paragraph key={i} text={p} quotes={chapterScenes.map((s) => s.sourceQuote)} />
                  ))}
                </div>

                {chapterScenes.length > 0 && (
                  <div className="mt-5 border-t border-amber-100/80 pt-3">
                    <div className="mb-1.5 flex items-center gap-1.5 text-[10.5px] font-semibold uppercase tracking-[0.12em] text-slate-400">
                      <Quote className="h-3 w-3" />
                      本章拆解引用 · {chapterScenes.length}
                    </div>
                    <div className="space-y-1">
                      {chapterScenes.map((s) => (
                        <button
                          key={s.id}
                          type="button"
                          onClick={() => {
                            useDramaStore.getState().selectScene(s.id);
                            setStage('decompose');
                          }}
                          className="group flex w-full items-start gap-2 rounded-[7px] px-2 py-1.5 text-left hover:bg-amber-50/60"
                        >
                          <span className="mt-0.5 font-mono text-[9.5px] text-slate-300">
                            {String(s.index).padStart(2, '0')}
                          </span>
                          <span className="min-w-0 flex-1 text-[11.5px] leading-relaxed text-slate-500">{s.sourceQuote}</span>
                          <ArrowRight className="mt-0.5 h-3 w-3 shrink-0 text-slate-300 opacity-0 transition group-hover:opacity-100" />
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </Card>
          )}
        </div>
      )}

      {importOpen && <ImportDialog onClose={() => setImportOpen(false)} />}
    </StageFrame>
  );
}
