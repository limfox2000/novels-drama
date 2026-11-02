import { Aperture, Focus, Plus, ScanLine } from 'lucide-react';
import { STEP_MAP } from '../pipeline';
import { ActionButton, EmptyCallout, FrameMarks, HudLabel, Panel, StageHeader, Tag } from '../ui';
import { cx } from '@/components/ui/utils';

const GRAMMAR = [
  { label: '景别', values: ['ELS', 'LS', 'MS', 'MCU', 'CU', 'ECU'] },
  { label: '机位', values: ['平视', '俯拍', '仰拍', '斜角', '过肩', '主观'] },
  { label: '运镜', values: ['固定', '摇镜', '俯仰', '推拉', '跟拍', '手持', '升降'] },
];

export function CameraStage({ onNotify }: { onNotify: (message: string) => void }) {
  const step = STEP_MAP.camera;

  return (
    <div className="wb-fade-up">
      <StageHeader
        step={step}
        stats={[
          { value: '0', label: '镜头' },
          { value: '0', label: '运镜提示' },
          { value: '0', label: '连续性冲突' },
        ]}
        action={
          <ActionButton
            variant="primary"
            locked
            onClick={() => onNotify('需先批准逐幕剧本')}
          >
            生成镜头表
          </ActionButton>
        }
      />

      <div className="mt-6 grid gap-5 xl:grid-cols-[minmax(0,1.55fr)_minmax(300px,0.85fr)]">
        <Panel active className="p-5">
          <div className="flex items-start justify-between">
            <div>
              <HudLabel>SHOT BOARD</HudLabel>
              <h2 className="mt-1.5 font-display text-[17px] text-bone-100">镜头板</h2>
            </div>
            <div className="flex items-center gap-1.5 font-mono text-[8px] tracking-[0.12em] text-bone-500">
              <Aperture className="h-3 w-3" />
              0 SHOTS · 0 REFS
            </div>
          </div>

          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            {[1, 2, 3, 4].map((n) => (
              <GhostShot key={n} index={String(n).padStart(2, '0')} movement={n % 2 === 0} />
            ))}
            <button
              type="button"
              onClick={() => onNotify('镜头表生成后才能追加镜头')}
              className="wb-focus group flex min-h-[164px] flex-col items-center justify-center gap-2 rounded-[8px] border border-dashed border-bone-100/10 bg-white/[0.008] text-bone-500 transition-colors hover:border-ember-400/25 hover:text-ember-300"
            >
              <span className="flex h-8 w-8 items-center justify-center rounded-full border border-bone-100/10 transition-colors group-hover:border-ember-400/25">
                <Plus className="h-3.5 w-3.5" strokeWidth={1.4} />
              </span>
              <span className="font-mono text-[8px] tracking-[0.12em]">ADD SHOT</span>
            </button>
          </div>

          <EmptyCallout
            className="mt-5"
            title="还没有镜头"
            body="摄影指导会把批准后的剧本场次拆成镜头，确定景别、机位、运动与时长，并写出可执行的运镜提示词。"
            actions={
              <ActionButton variant="ghost" onClick={() => onNotify('运镜规则说明将在帮助面板中提供')}>
                查看运镜规则
              </ActionButton>
            }
          />
        </Panel>

        <div className="flex flex-col gap-5">
          <Panel className="p-5">
            <div className="flex items-center justify-between">
              <div>
                <HudLabel>CAMERA GRAMMAR</HudLabel>
                <h2 className="mt-1.5 font-display text-[16px] text-bone-100">镜头语法</h2>
              </div>
              <Focus className="h-4 w-4 text-bone-500" strokeWidth={1.2} />
            </div>

            <div className="mt-4 space-y-3.5">
              {GRAMMAR.map((group) => (
                <div key={group.label}>
                  <div className="mb-1.5 font-mono text-[7.5px] tracking-[0.16em] text-bone-500/80">
                    {group.label}
                  </div>
                  <div className="flex flex-wrap gap-1">
                    {group.values.map((value) => (
                      <span
                        key={value}
                        className="rounded-[3px] border border-bone-100/[0.08] bg-white/[0.015] px-1.5 py-0.5 font-mono text-[8px] tracking-[0.04em] text-bone-400"
                      >
                        {value}
                      </span>
                    ))}
                  </div>
                </div>
              ))}
            </div>

            <div className="mt-4 border-t border-bone-100/[0.06] pt-3">
              <div className="mb-2 flex items-center justify-between font-mono text-[7.5px] tracking-[0.14em] text-bone-500">
                <span>REFERENCE SLOTS</span>
                <span>1–9</span>
              </div>
              <div className="grid grid-cols-9 gap-1">
                {Array.from({ length: 9 }).map((_, i) => (
                  <span
                    key={i}
                    className="flex aspect-square items-center justify-center rounded-[2px] border border-dashed border-bone-100/10 font-mono text-[7px] text-bone-500/50"
                  >
                    {i + 1}
                  </span>
                ))}
              </div>
            </div>
          </Panel>

          <Panel className="p-5">
            <div className="flex items-center justify-between">
              <div>
                <HudLabel>CAMERA PROMPT</HudLabel>
                <h2 className="mt-1.5 font-display text-[16px] text-bone-100">运镜提示词</h2>
              </div>
              <ScanLine className="h-4 w-4 text-ember-400/50" strokeWidth={1.2} />
            </div>

            <div className="mt-4 flex flex-wrap items-center gap-1.5">
              {['景别', '主体', '起始状态', '运动', '结束状态', '镜头', '时长'].map((item, i) => (
                <span key={item} className="flex items-center gap-1.5">
                  <span className="rounded-[3px] border border-bone-100/[0.08] px-1.5 py-0.5 font-mono text-[8px] text-bone-400">
                    {item}
                  </span>
                  {i < 6 && <span className="font-mono text-[8px] text-bone-500/40">→</span>}
                </span>
              ))}
            </div>

            <p className="mt-3 text-[9.5px] leading-4 text-bone-500">
              运镜提示词只描述画面如何运动，不重写剧情。参考图与文字提示词分开传入视频模型。
            </p>

            <div className="mt-3 flex flex-wrap gap-1.5">
              <Tag tone="jade">轴线</Tag>
              <Tag tone="jade">屏幕方向</Tag>
              <Tag tone="jade">服装状态</Tag>
              <Tag tone="jade">道具连续</Tag>
            </div>
          </Panel>
        </div>
      </div>
    </div>
  );
}

function GhostShot({ index, movement }: { index: string; movement: boolean }) {
  return (
    <div className="group overflow-hidden rounded-[8px] border border-bone-100/10 bg-ink-950/40 transition-colors hover:border-bone-100/20">
      <div className="relative aspect-[16/9]">
        <div className="absolute inset-0 bg-gradient-to-br from-white/[0.03] via-transparent to-ember-400/[0.025]" />
        <FrameMarks />
        <span className="absolute left-3 top-3 font-mono text-[7.5px] tracking-[0.16em] text-bone-400/60">
          TAKE 00 · UNFRAMED
        </span>
        <span className="absolute right-3 top-3 font-mono text-[7px] tracking-[0.12em] text-bone-500/60">
          0.0s
        </span>

        {movement ? (
          <svg
            className="absolute left-1/2 top-1/2 h-12 w-28 -translate-x-1/2 -translate-y-1/2 text-bone-100/[0.12]"
            viewBox="0 0 120 50"
            fill="none"
          >
            <path d="M12 34c26-20 62-20 92-2" stroke="currentColor" strokeWidth="0.8" strokeDasharray="2 4" />
            <path d="M104 26l8 6-9 4" stroke="currentColor" strokeWidth="0.8" />
            <path d="M8 24v20M8 34h12" stroke="currentColor" strokeWidth="0.6" opacity="0.6" />
          </svg>
        ) : (
          <div className="absolute left-1/2 top-1/2 h-5 w-5 -translate-x-1/2 -translate-y-1/2 rounded-full border border-bone-100/[0.12]">
            <span className="absolute left-1/2 top-1/2 h-1 w-1 -translate-x-1/2 -translate-y-1/2 rounded-full bg-bone-100/20" />
          </div>
        )}

        <div className="absolute inset-x-3 bottom-3 flex items-end justify-between gap-2">
          <div>
            <div className="font-mono text-[7.5px] tracking-[0.12em] text-bone-500/70">
              {movement ? 'MOVEMENT —' : 'STATIC —'}
            </div>
            <div className="mt-0.5 font-mono text-[8.5px] text-bone-300/70">未命名镜头</div>
          </div>
          <Tag>EMPTY</Tag>
        </div>
      </div>
      <div className="flex items-center gap-2 border-t border-bone-100/[0.06] px-3 py-2 font-mono text-[7.5px] tracking-[0.06em] text-bone-500/80">
        <span>景别 —</span>
        <span className="text-bone-100/10">/</span>
        <span>机位 —</span>
        <span className="text-bone-100/10">/</span>
        <span>时长 —</span>
        <span className="ml-auto text-bone-500/50">REFS 0</span>
      </div>
    </div>
  );
}
