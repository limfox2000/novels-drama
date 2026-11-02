import { Clapperboard, Film, Play, Signal, Sparkles, Timer, Video } from 'lucide-react';
import { STEP_MAP } from '../pipeline';
import { ActionButton, EmptyCallout, FrameMarks, HudLabel, Panel, StageHeader, Tag } from '../ui';
import { cx } from '@/components/ui/utils';

const REF_SLOTS = [
  { label: '角色锚点', tone: 'ember' as const },
  { label: '角色状态', tone: 'ember' as const },
  { label: '场景参考', tone: 'jade' as const },
  { label: '上一镜', tone: 'muted' as const },
];

export function VideosStage({ onNotify }: { onNotify: (message: string) => void }) {
  const step = STEP_MAP.videos;

  return (
    <div className="wb-fade-up">
      <StageHeader
        step={step}
        stats={[
          { value: '0', label: '镜头' },
          { value: '0', label: 'Take' },
          { value: '0', label: '已选中' },
        ]}
        action={
          <ActionButton
            variant="primary"
            locked
            onClick={() => onNotify('需先批准镜头表，并配置视频模型')}
          >
            生成视频
          </ActionButton>
        }
      />

      <div className="mt-6 grid gap-5 xl:grid-cols-[minmax(0,1.55fr)_minmax(300px,0.85fr)]">
        <Panel active className="overflow-hidden">
          <div className="flex items-center justify-between border-b border-bone-100/[0.07] px-5 py-3.5">
            <div className="flex items-center gap-2.5">
              <Clapperboard className="h-3.5 w-3.5 text-ember-400/70" strokeWidth={1.4} />
              <HudLabel className="!text-bone-300">TAKE REVIEW</HudLabel>
              <Tag>0 TAKES</Tag>
            </div>
            <span className="font-mono text-[8px] tracking-[0.14em] text-bone-500">PREVIEW · 00:00</span>
          </div>

          <div className="p-4">
            <div className="relative aspect-video overflow-hidden rounded-[7px] border border-bone-100/[0.08] bg-[#030507]">
              <div className="wb-scanlines absolute inset-0 opacity-50" />
              <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_center,rgba(230,179,94,.035),transparent_65%)]" />
              <FrameMarks />

              <div className="absolute left-4 top-4 flex items-center gap-2 font-mono text-[7.5px] tracking-[0.16em] text-bone-500/70">
                <span className="h-1 w-1 rounded-full bg-rust-400/60" />
                NO SIGNAL
              </div>
              <div className="absolute right-4 top-4 font-mono text-[7.5px] tracking-[0.16em] text-bone-500/60">
                1920 × 1080
              </div>

              <button
                type="button"
                onClick={() => onNotify('还没有可播放的 Take')}
                className="wb-focus group absolute left-1/2 top-1/2 flex h-14 w-14 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border border-bone-100/15 bg-ink-900/60 text-bone-400 backdrop-blur transition-colors hover:border-ember-400/35 hover:text-ember-300"
                aria-label="播放预览"
              >
                <Play className="ml-0.5 h-4 w-4" strokeWidth={1.4} />
                <span className="absolute inset-[-7px] rounded-full border border-bone-100/[0.06]" />
              </button>

              <div className="absolute inset-x-4 bottom-4 flex items-end justify-between">
                <div>
                  <div className="font-mono text-[8px] tracking-[0.14em] text-bone-500/60">
                    SHOT — · TAKE —
                  </div>
                  <div className="mt-1 text-[10px] text-bone-500/70">未选中任何视频片段</div>
                </div>
                <span className="font-mono text-[8px] tracking-[0.12em] text-bone-500/60">00:00 / 00:00</span>
              </div>
            </div>

            <div className="mt-3 flex items-center gap-2">
              <span className="font-mono text-[7px] text-bone-500/60">00:00</span>
              <div className="relative h-[3px] flex-1 overflow-hidden rounded-full bg-bone-100/[0.07]">
                <span className="absolute left-0 top-0 h-full w-0 bg-ember-400/60" />
                {[0.25, 0.5, 0.75].map((pos) => (
                  <span
                    key={pos}
                    className="absolute top-0 h-full w-px bg-bone-100/10"
                    style={{ left: `${pos * 100}%` }}
                  />
                ))}
              </div>
              <span className="font-mono text-[7px] text-bone-500/60">00:00</span>
            </div>

            <div className="mt-4">
              <div className="mb-2 flex items-center justify-between">
                <span className="font-mono text-[7.5px] tracking-[0.16em] text-bone-500/80">FILMSTRIP</span>
                <span className="font-mono text-[7.5px] tracking-[0.12em] text-bone-500/60">
                  0 / 0 CLIPS
                </span>
              </div>
              <div className="wb-no-scrollbar flex gap-2 overflow-x-auto pb-1">
                {Array.from({ length: 5 }).map((_, i) => (
                  <button
                    key={i}
                    type="button"
                    onClick={() => onNotify('还没有生成任何视频片段')}
                    className="wb-focus group relative flex w-[118px] shrink-0 flex-col overflow-hidden rounded-[5px] border border-dashed border-bone-100/10 bg-ink-950/40 transition-colors hover:border-ember-400/25"
                  >
                    <span className="flex h-[8px] items-center justify-center gap-[5px] border-b border-bone-100/[0.05]">
                      {Array.from({ length: 6 }).map((__, dot) => (
                        <span key={dot} className="h-[2px] w-[2px] rounded-full bg-bone-100/15" />
                      ))}
                    </span>
                    <span className="relative flex aspect-video items-center justify-center">
                      <Film className="h-4 w-4 text-bone-100/15" strokeWidth={1.1} />
                      <span className="absolute bottom-1 left-1.5 font-mono text-[6.5px] tracking-[0.1em] text-bone-500/50">
                        0{i + 1}
                      </span>
                    </span>
                    <span className="flex h-[8px] items-center justify-center gap-[5px] border-t border-bone-100/[0.05]">
                      {Array.from({ length: 6 }).map((__, dot) => (
                        <span key={dot} className="h-[2px] w-[2px] rounded-full bg-bone-100/15" />
                      ))}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 border-t border-bone-100/[0.06] px-5 py-3.5">
            <ActionButton
              variant="primary"
              locked
              onClick={() => onNotify('需先批准镜头表，并配置视频模型')}
            >
              生成视频
            </ActionButton>
            <ActionButton variant="ghost" onClick={() => onNotify('视频生成说明将在帮助面板中提供')}>
              生成设置
            </ActionButton>
            <span className="ml-auto flex items-center gap-1.5 font-mono text-[8px] tracking-[0.1em] text-ember-400/60">
              <span className="h-1 w-1 rounded-full bg-ember-400/70" />
              视频模型未配置
            </span>
          </div>
        </Panel>

        <div className="flex flex-col gap-5">
          <Panel className="p-5">
            <div className="flex items-center justify-between">
              <div>
                <HudLabel>GENERATION MODE</HudLabel>
                <h2 className="mt-1.5 font-display text-[16px] text-bone-100">多参考图</h2>
              </div>
              <Tag tone="ember">DEFAULT</Tag>
            </div>

            <div className="mt-4 grid grid-cols-5 items-center gap-1.5">
              {REF_SLOTS.map((slot) => (
                <div key={slot.label} className="col-span-1">
                  <div
                    className={cx(
                      'flex aspect-square items-center justify-center rounded-[4px] border border-dashed',
                      slot.tone === 'ember' && 'border-ember-400/25 bg-ember-400/[0.035]',
                      slot.tone === 'jade' && 'border-jade-400/25 bg-jade-400/[0.03]',
                      slot.tone === 'muted' && 'border-bone-100/10 bg-white/[0.01]',
                    )}
                  >
                    <span className="font-mono text-[7px] text-bone-500/60">REF</span>
                  </div>
                  <div className="mt-1 truncate text-center font-mono text-[6.5px] tracking-[0.04em] text-bone-500/70">
                    {slot.label}
                  </div>
                </div>
              ))}
              <div className="col-span-1 flex flex-col items-center">
                <span className="font-mono text-[12px] text-bone-500/40">→</span>
                <span className="mt-1 font-mono text-[6.5px] text-bone-500/60">VIDEO</span>
              </div>
            </div>

            <div className="mt-3 rounded-[6px] bg-ink-950/40 px-3 py-2 font-mono text-[8px] leading-4 text-bone-500">
              参考图按固定槽位传入；运镜提示词单独编译，不拼进参考图。
            </div>

            <div className="mt-3 flex flex-wrap gap-1.5">
              <Tag tone="ember">multi-reference</Tag>
              <Tag>single-image</Tag>
              <Tag>first-last-frame</Tag>
            </div>
          </Panel>

          <Panel className="p-5">
            <div className="flex items-center justify-between">
              <div>
                <HudLabel>PROVIDER</HudLabel>
                <h2 className="mt-1.5 font-display text-[16px] text-bone-100">生成通道</h2>
              </div>
              <Signal className="h-4 w-4 text-bone-500" strokeWidth={1.2} />
            </div>

            <div className="mt-4 space-y-2.5">
              <ProviderRow label="视频模型" value="未配置" />
              <ProviderRow label="工作流" value="多参考图" />
              <ProviderRow label="任务队列" value="0 个任务" />
            </div>

            <div className="mt-3 flex items-start gap-2 border-t border-bone-100/[0.06] pt-3">
              <Sparkles className="mt-0.5 h-3 w-3 shrink-0 text-ember-400/60" strokeWidth={1.4} />
              <p className="text-[9px] leading-4 text-bone-500">
                未配置模型时，生成按钮保持锁定；不会创建假任务或模拟进度。
              </p>
            </div>
          </Panel>

          <Panel className="p-5">
            <div className="flex items-center justify-between">
              <div>
                <HudLabel>TAKE QC</HudLabel>
                <h2 className="mt-1.5 font-display text-[16px] text-bone-100">片段质检</h2>
              </div>
              <Timer className="h-4 w-4 text-bone-500" strokeWidth={1.2} />
            </div>

            <div className="mt-3 grid grid-cols-2 gap-2">
              {['人物一致', '场景一致', '运镜执行', '无穿帮'].map((item) => (
                <div
                  key={item}
                  className="flex items-center gap-2 rounded-[4px] border border-bone-100/[0.06] bg-white/[0.012] px-2.5 py-2 text-[9px] text-bone-500"
                >
                  <span className="h-1 w-1 rounded-full bg-bone-100/15" />
                  {item}
                </div>
              ))}
            </div>
            <p className="mt-3 text-[9px] leading-4 text-bone-500/80">
              质检只报告问题，不自动改写；最终采用由人决定。
            </p>
          </Panel>
        </div>
      </div>
    </div>
  );
}

function ProviderRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center gap-2.5">
      <Video className="h-3 w-3 text-bone-500/70" strokeWidth={1.3} />
      <span className="font-mono text-[8.5px] tracking-[0.08em] text-bone-500">{label}</span>
      <span className="ml-auto text-[9.5px] text-ember-300/70">{value}</span>
    </div>
  );
}
