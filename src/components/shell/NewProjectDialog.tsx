import { useState } from 'react';
import { Clapperboard, Film, Plus, Sparkles } from 'lucide-react';
import { Dialog } from '@/components/ui/Dialog';
import { Button } from '@/components/ui/Button';
import { Field, Input, Select, Textarea } from '@/components/ui/Field';
import { Segmented } from '@/components/ui/Segmented';
import { cx } from '@/components/ui/utils';
import { useDramaStore } from '@/stores/useDramaStore';
import { FORMAT_LABEL, type AspectRatio, type ProjectFormat } from '@/types/drama';

const FORMAT_HINT: Record<ProjectFormat, string> = {
  'short-drama': '竖屏强节奏，单集 60–120 秒',
  anime: '横屏番剧，强调设定与作画',
  'comic-video': '动态漫，漫画分格驱动',
  narrated: '小说解说，旁白为主',
};

export function NewProjectDialog({ onClose }: { onClose: () => void }) {
  const createProject = useDramaStore((s) => s.createProject);
  const [title, setTitle] = useState('');
  const [logline, setLogline] = useState('');
  const [genre, setGenre] = useState('');
  const [format, setFormat] = useState<ProjectFormat>('short-drama');
  const [aspectRatio, setAspectRatio] = useState<AspectRatio>('9:16');
  const [episodeCount, setEpisodeCount] = useState(12);
  const [error, setError] = useState('');

  const submit = () => {
    if (!title.trim()) {
      setError('给项目起一个名字');
      return;
    }
    createProject({ title, logline, genre, format, aspectRatio, episodeCount });
    onClose();
  };

  return (
    <Dialog
      onClose={onClose}
      title="新建项目"
      subtitle="先建立 Canon 入口；导入小说后，拆解、分析、设计等阶段会依次解锁。"
      icon={<Clapperboard />}
      width="md"
      footer={
        <>
          <Button variant="ghost" size="md" onClick={onClose}>
            取消
          </Button>
          <Button variant="primary" size="md" icon={<Plus />} onClick={submit}>
            创建项目
          </Button>
        </>
      }
    >
      <div className="space-y-3.5">
        <Field label="项目名" hint={error || undefined}>
          <Input
            autoFocus
            value={title}
            onChange={(e) => {
              setTitle(e.target.value);
              if (error) setError('');
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter') submit();
            }}
            placeholder="例如：雨夜急诊"
            className={error ? 'border-rose-300 focus:border-rose-400' : undefined}
          />
        </Field>

        <Field label="一句话简介" counter={`${logline.length}/80`}>
          <Textarea
            value={logline}
            onChange={(e) => setLogline(e.target.value.slice(0, 80))}
            rows={2}
            placeholder="一句话说清主角、困境和钩子"
          />
        </Field>

        <div className="grid grid-cols-2 gap-3">
          <Field label="类型">
            <Input value={genre} onChange={(e) => setGenre(e.target.value)} placeholder="都市悬疑 / 古装权谋…" />
          </Field>
          <Field label="计划集数">
            <Input
              type="number"
              min={1}
              max={200}
              value={episodeCount}
              onChange={(e) => setEpisodeCount(Math.max(1, Math.min(200, Number(e.target.value) || 1)))}
            />
          </Field>
        </div>

        <div>
          <div className="mb-1.5 text-[12px] font-medium text-slate-500">呈现形态</div>
          <div className="grid grid-cols-2 gap-1.5">
            {(Object.keys(FORMAT_LABEL) as ProjectFormat[]).map((f) => (
              <button
                key={f}
                type="button"
                onClick={() => setFormat(f)}
                className={cx(
                  'rounded-[10px] border px-3 py-2 text-left transition',
                  format === f
                    ? 'border-brand-300 bg-brand-50/70 ring-2 ring-brand-500/10'
                    : 'border-slate-200 bg-white hover:border-slate-300',
                )}
              >
                <div className={cx('text-[12.5px] font-medium', format === f ? 'text-brand-700' : 'text-slate-600')}>
                  {FORMAT_LABEL[f]}
                </div>
                <div className="mt-0.5 text-[10.5px] leading-snug text-slate-400">{FORMAT_HINT[f]}</div>
              </button>
            ))}
          </div>
        </div>

        <div className="flex items-center justify-between gap-3">
          <div className="text-[12px] font-medium text-slate-500">画幅</div>
          <Segmented
            value={aspectRatio}
            onChange={setAspectRatio}
            options={[
              { value: '9:16', label: '9:16 竖屏' },
              { value: '16:9', label: '16:9 横屏' },
              { value: '1:1', label: '1:1 方形' },
            ]}
          />
        </div>

        <div className="flex items-start gap-2 rounded-[10px] bg-slate-50 px-3 py-2.5 text-[11px] leading-relaxed text-slate-500">
          <Sparkles className="mt-0.5 h-3.5 w-3.5 shrink-0 text-brand-400" />
          框架阶段使用本地演示数据。接入后端后，同样的流程会写入服务端项目目录，并保留 revision 与原文指纹。
        </div>
      </div>
    </Dialog>
  );
}
