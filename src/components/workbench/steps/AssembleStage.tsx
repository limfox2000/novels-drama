import { Captions, Download, Film, Music, Scissors, Video } from 'lucide-react';
import { STEP_MAP } from '../pipeline';
import { ActionButton, EmptyCallout, FrameMarks, HudLabel, Panel, StageHeader, Tag } from '../ui';
import { cx } from '@/components/ui/utils';

const TRACKS = [
  { id: 'video', label: '画面', icon: Video, tone: 'ember' },
  { id: 'subtitle', label: '字幕', icon: Captions, tone: 'jade' },
  { id: 'music', label: '音乐', icon: Music, tone: 'muted' },
] as const;

const EXPORT_SETTINGS = [
  { label: '画幅', value: '9:16' },
  { label: '帧率', value: '30 fps' },
  { label: '字幕', value: '开启' },
  { label: '音乐', value: '关闭' },
  { label: '水印', value: '关闭' },
];

export function AssembleStage({ onNotify }: { onNotify: (message: string) => void }) {
  const step = STEP_MAP.assemble;

  return (
    <div className="wb-fade-up">
      <StageHeader
        step={step}
        stats={[
          { value: '0', label: '片段' },
          { value: '0', label: '时长', suffix: 's' },
          { value: '0', label: '导出' },
        ]}
        action={
          <ActionButton
            variant="primary"
            locked
            onClick={() => onNotify('需先选中至少一个视频 Take')}
          >
            导出成片
          </ActionButton>
        }
      />

      <div className="mt-6 grid gap-5 xl:grid-cols-[minmax(0,1.55fr)_minmax(290px,0.8fr)]">
        <Panel active className="overflow-hidden">
          <div className="flex items-center justify-between border-b border-bone-100/[0.07] px-5 py-3.5">
            <div className="flex items-center gap-2.5">
              <Film className="h-3.5 w-3.5 text-ember-400/70" strokeWidth={1.4} />
              <HudLabel className="!text-bone-300">EDIT TIMELINE</HudLabel>
              <Tag tone="rust">OPTIONAL</Tag>
            </div>
            <span className="font-mono text-[8px] tracking-[0.14em] text-bone-500">00:00:00</span>
          </div>

          <div className="p-4">
            <div className="relative aspect-[16/7] overflow-hidden rounded-[7px] border border-bone-100/[0.08] bg-[#030507]">
              <div className="wb-scanlines absolute inset-0 opacity-40" />
              <FrameMarks />
              <div className="absolute inset-x-4 top-4 flex items-center justify-between font-mono text-[7.5px] tracking-[0.16em] text-bone-500/60">
                <span>NO TAKES</span>
                <span>9:16 · 30 FPS</span>
              </div>
              <div className="absolute inset-0 flex flex-col items-center justify-center gap-2">
                <span className="flex h-11 w-11 items-center justify-center rounded-full border border-bone-100/12 bg-ink-900/50 text-bone-500/60">
                  <Film className="h-4 w-4" strokeWidth={1.2} />
                </span>
                <span className="font-mono text-[8px] tracking-[0.18em] text-bone-500/60">
                  AWAITING SELECTED TAKES
                </span>
              </div>
              <div className="absolute inset-x-4 bottom-4 flex items-center justify-between font-mono text-[7.5px] tracking-[0.12em] text-bone-500/50">
                <span>00:00 / 00:00</span>
                <span>0 CLIPS</span>
              </div>
            </div>

            <div className="mt-4 overflow-hidden rounded-[6px] border border-bone-100/[0.07] bg-ink-950/35">
              <div className="flex h-6 items-center border-b border-bone-100/[0.06]">
                <span className="w-[74px] shrink-0 border-r border-bone-100/[0.06] px-3 font-mono text-[7px] tracking-[0.12em] text-bone-500/60">
                  TIMECODE
                </span>
                <div className="relative flex-1">
                  {[0, 5, 10, 15, 20, 25, 30].map((sec) => (
                    <span
                      key={sec}
                      className="absolute top-0 h-full border-l border-bone-100/[0.07] pl-1.5 font-mono text-[6.5px] leading-6 text-bone-500/50"
                      style={{ left: `${(sec / 30) * 100}%` }}
                    >
                      0:{String(sec).padStart(2, '0')}
                    </span>
                  ))}
                </div>
              </div>

              {TRACKS.map((track) => {
                const Icon = track.icon;
                return (
                  <div key={track.id} className="flex border-b border-bone-100/[0.04] last:border-b-0">
                    <span className="flex w-[74px] shrink-0 items-center gap-1.5 border-r border-bone-100/[0.06] px-2.5 py-3 font-mono text-[7.5px] tracking-[0.08em] text-bone-500/80">
                      <Icon className="h-2.5 w-2.5" strokeWidth={1.4} />
                      {track.label}
                    </span>
                    <div className="relative flex h-[42px] flex-1 items-center px-2">
                      <div
                        className={cx(
                          'flex h-6 w-1/2 items-center justify-center rounded-[3px] border border-dashed',
                          track.tone === 'ember' && 'border-ember-400/15 bg-ember-400/[0.025]',
                          track.tone === 'jade' && 'border-jade-400/15 bg-jade-400/[0.02]',
                          track.tone === 'muted' && 'border-bone-100/[0.08] bg-white/[0.008]',
                        )}
                      >
                        <span className="font-mono text-[6.5px] tracking-[0.14em] text-bone-500/50">
                          EMPTY
                        </span>
                      </div>
                    </div>
                  </div>
                );
              })}

              <div className="relative flex h-4 border-t border-bone-100/[0.05]">
                <span className="w-[74px] shrink-0" />
                <span className="relative flex-1">
                  <span className="absolute left-0 top-0 h-full w-px bg-ember-400/60" />
                  <span className="absolute -top-1 left-0 h-1.5 w-1.5 -translate-x-1/2 rotate-45 bg-ember-400/80" />
                </span>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 border-t border-bone-100/[0.06] px-5 py-3.5">
            <ActionButton
              variant="primary"
              locked
              onClick={() => onNotify('需先选中至少一个视频 Take')}
            >
              导出成片
            </ActionButton>
            <ActionButton variant="ghost" onClick={() => onNotify('合成是可选后处理，可跳过')}>
              跳过合成
            </ActionButton>
            <span className="ml-auto font-mono text-[8px] tracking-[0.1em] text-bone-500/70">
              只使用已选中的 Take
            </span>
          </div>
        </Panel>

        <div className="flex flex-col gap-5">
          <Panel className="p-5">
            <div className="flex items-center justify-between">
              <div>
                <HudLabel>EXPORT</HudLabel>
                <h2 className="mt-1.5 font-display text-[16px] text-bone-100">导出设置</h2>
              </div>
              <Download className="h-4 w-4 text-bone-500" strokeWidth={1.2} />
            </div>

            <div className="mt-4 divide-y divide-bone-100/[0.05]">
              {EXPORT_SETTINGS.map((item) => (
                <div key={item.label} className="flex items-center justify-between py-2">
                  <span className="text-[10px] text-bone-400">{item.label}</span>
                  <span className="font-mono text-[9px] tracking-[0.06em] text-bone-300">{item.value}</span>
                </div>
              ))}
            </div>

            <div className="mt-3 flex items-center gap-2 rounded-[5px] bg-ink-950/40 px-2.5 py-2">
              <Scissors className="h-3 w-3 text-bone-500" strokeWidth={1.3} />
              <span className="font-mono text-[8px] tracking-[0.04em] text-bone-500">
                缺少片段时阻止导出，不用冻结帧补位
              </span>
            </div>
          </Panel>

          <Panel className="p-5">
            <div className="flex items-center justify-between">
              <div>
                <HudLabel>DELIVERABLES</HudLabel>
                <h2 className="mt-1.5 font-display text-[16px] text-bone-100">交付物</h2>
              </div>
              <Tag tone="rust">NO EXPORT</Tag>
            </div>

            <div className="mt-4 space-y-2">
              {[
                ['MP4 成片', 'H.264 · 9:16'],
                ['SRT 字幕', '来自已批准对白'],
                ['manifest.json', '片段 / 哈希 / 设置'],
              ].map(([name, detail]) => (
                <div
                  key={name}
                  className="flex items-center gap-3 rounded-[5px] border border-dashed border-bone-100/[0.08] px-3 py-2.5"
                >
                  <span className="flex h-6 w-6 items-center justify-center rounded-[3px] bg-white/[0.025] text-bone-500/70">
                    <Download className="h-3 w-3" strokeWidth={1.3} />
                  </span>
                  <span className="min-w-0">
                    <span className="block text-[10px] text-bone-400">{name}</span>
                    <span className="mt-0.5 block font-mono text-[7.5px] text-bone-500/70">{detail}</span>
                  </span>
                  <span className="ml-auto font-mono text-[7px] tracking-[0.12em] text-bone-500/50">
                    PENDING
                  </span>
                </div>
              ))}
            </div>
          </Panel>

          <EmptyCallout
            title="合成不是主流程"
            body="第 1–5 步批准后即可交付视频片段；合成只负责拼接、字幕、音乐与导出。"
          />
        </div>
      </div>
    </div>
  );
}
