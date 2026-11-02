import type { ReactNode } from 'react';
import { Clock3, FileText, Layers, Plus, Quote, ScrollText } from 'lucide-react';
import { STEP_MAP } from '../pipeline';
import { ActionButton, EmptyCallout, HudLabel, Panel, StageHeader, Tag } from '../ui';
import { cx } from '@/components/ui/utils';

export function ScreenplayStage({ onNotify }: { onNotify: (message: string) => void }) {
  const step = STEP_MAP.screenplay;

  return (
    <div className="wb-fade-up">
      <StageHeader
        step={step}
        stats={[
          { value: '0', label: '幕' },
          { value: '0', label: '场' },
          { value: '0', label: '页' },
        ]}
        action={
          <ActionButton
            variant="primary"
            locked
            onClick={() => onNotify('需先完成重点场景并批准')}
          >
            生成第一幕
          </ActionButton>
        }
      />

      <div className="mt-6 grid gap-5 xl:grid-cols-[minmax(0,1.5fr)_minmax(290px,0.8fr)]">
        <Panel active className="overflow-hidden">
          <div className="flex items-center justify-between border-b border-bone-100/[0.07] px-5 py-3.5">
            <div className="flex items-center gap-2.5">
              <ScrollText className="h-3.5 w-3.5 text-ember-400/70" strokeWidth={1.4} />
              <HudLabel className="!text-bone-300">SCRIPT PAPER</HudLabel>
              <Tag tone="ember">按章节分组</Tag>
            </div>
            <span className="font-mono text-[8px] tracking-[0.14em] text-bone-500">0 页 · 未生成</span>
          </div>

          <div className="flex gap-2 border-b border-bone-100/[0.05] px-5 py-2.5">
            {['01 第一幕', '02 第二幕', '03 第三幕'].map((act, i) => (
              <button
                key={act}
                type="button"
                onClick={() => onNotify('幕划分将在剧本生成后建立')}
                className={cx(
                  'wb-focus rounded-[4px] border px-2.5 py-1 font-mono text-[8px] tracking-[0.1em] transition-colors',
                  i === 0
                    ? 'border-ember-400/25 bg-ember-400/[0.05] text-ember-300/80'
                    : 'border-bone-100/[0.07] text-bone-500 hover:border-bone-100/15',
                )}
              >
                {act}
              </button>
            ))}
            <button
              type="button"
              onClick={() => onNotify('幕结构将在剧本步骤中自动规划')}
              className="wb-focus ml-auto flex h-6 items-center gap-1 rounded-[4px] px-1.5 font-mono text-[8px] text-bone-500 transition-colors hover:text-bone-200"
            >
              <Plus className="h-2.5 w-2.5" /> 幕
            </button>
          </div>

          <div className="relative min-h-[430px] overflow-hidden bg-[#090c11] px-6 py-7">
            <div className="pointer-events-none absolute inset-y-0 left-[42px] w-px bg-ember-400/[0.12]" />
            <span className="pointer-events-none absolute -right-3 -top-8 select-none font-display text-[190px] leading-none text-bone-100/[0.022]">
              I
            </span>

            <div className="relative mx-auto max-w-[560px]">
              <div className="flex items-center justify-between font-mono text-[8px] tracking-[0.18em] text-bone-500/70">
                <span>ACT I · 未生成</span>
                <span>0 / 0 SCENES</span>
              </div>
              <h2 className="wb-title mt-3 text-[26px] text-bone-300/50">第一幕</h2>
              <div className="mt-4 h-px w-full bg-bone-100/[0.06]" />

              <div className="mt-6 space-y-3">
                <div className="font-mono text-[9px] tracking-[0.12em] text-ember-400/35">
                  INT. 未命名场景 — 夜
                </div>
                <SkeletonLine width="88%" />
                <SkeletonLine width="63%" />
                <SkeletonLine width="94%" />
                <div className="pt-3">
                  <div className="mb-2 font-mono text-[9px] tracking-[0.16em] text-bone-500/40">
                    人物 —
                  </div>
                  <SkeletonLine width="52%" />
                  <SkeletonLine width="76%" className="mt-2.5" />
                </div>
                <div className="pt-2">
                  <div className="mb-2 font-mono text-[9px] tracking-[0.16em] text-bone-500/40">
                    对白
                  </div>
                  <SkeletonLine width="69%" />
                  <SkeletonLine width="41%" className="mt-2.5" />
                </div>
                <div className="mt-6 font-mono text-[8.5px] tracking-[0.14em] text-ember-400/30">
                  CUT TO: —
                </div>
              </div>

              <div className="mt-8 border-l border-bone-100/[0.08] pl-3">
                <div className="font-mono text-[8px] tracking-[0.18em] text-bone-500/50">STANDBY</div>
                <p className="mt-1 text-[10px] leading-5 text-bone-500/60">
                  剧本纸为空。生成后将按幕展示场景头、动作、对白、旁白与转场。
                </p>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 border-t border-bone-100/[0.06] px-5 py-3.5">
            <ActionButton
              variant="primary"
              locked
              onClick={() => onNotify('需先完成重点场景并批准')}
            >
              生成第一幕
            </ActionButton>
            <ActionButton variant="ghost" onClick={() => onNotify('剧本流程说明将在帮助面板中提供')}>
              查看剧本规则
            </ActionButton>
            <span className="ml-auto font-mono text-[8px] tracking-[0.1em] text-bone-500/70">
              一次一幕 · 保留原文引用
            </span>
          </div>
        </Panel>

        <div className="flex flex-col gap-5">
          <Panel className="p-5">
            <div className="flex items-center justify-between">
              <div>
                <HudLabel>ACT PLAN</HudLabel>
                <h2 className="mt-1.5 font-display text-[16px] text-bone-100">幕计划</h2>
              </div>
              <Tag tone="ember">0 ACTS</Tag>
            </div>

            <div className="mt-4 space-y-2">
              {[1, 2, 3].map((n) => (
                <div
                  key={n}
                  className="flex items-center gap-3 rounded-[6px] border border-dashed border-bone-100/[0.08] bg-white/[0.008] px-3 py-2.5"
                >
                  <span className="font-mono text-[9px] text-bone-500/60">0{n}</span>
                  <span className="flex-1">
                    <span className="block text-[10.5px] text-bone-400/60">未命名幕</span>
                    <span className="mt-0.5 block font-mono text-[7.5px] text-bone-500/50">
                      0 场 · 0 页
                    </span>
                  </span>
                  <span className="h-1 w-1 rounded-full bg-bone-100/10" />
                </div>
              ))}
            </div>

            <div className="mt-4 grid grid-cols-2 gap-2 border-t border-bone-100/[0.06] pt-3">
              <MiniFact icon={<Layers className="h-3 w-3" />} label="策略" value="章节分组" />
              <MiniFact icon={<Clock3 className="h-3 w-3" />} label="预算" value="60–120s" />
            </div>
          </Panel>

          <Panel className="p-5">
            <div className="flex items-center justify-between">
              <div>
                <HudLabel>FIDELITY</HudLabel>
                <h2 className="mt-1.5 font-display text-[16px] text-bone-100">改编保真</h2>
              </div>
              <FileText className="h-4 w-4 text-bone-500" strokeWidth={1.2} />
            </div>

            <ul className="mt-4 space-y-3">
              {[
                '每一场都必须回链原文段落',
                '不得出现未登记的有名人物',
                '按因果转折划幕，而非平均切章',
                '改一幕，只让后续幕过期',
              ].map((item, i) => (
                <li key={item} className="flex items-start gap-2.5">
                  <span className="mt-0.5 font-mono text-[7.5px] text-ember-400/60">0{i + 1}</span>
                  <span className="text-[10px] leading-4 text-bone-400">{item}</span>
                </li>
              ))}
            </ul>

            <div className="mt-4 flex items-start gap-2 border-t border-bone-100/[0.06] pt-3">
              <Quote className="mt-0.5 h-3 w-3 shrink-0 text-bone-500/70" strokeWidth={1.3} />
              <p className="text-[9px] leading-4 text-bone-500/80">
                原著是事实，剧本是改编。任何新增都要可解释、可追踪。
              </p>
            </div>
          </Panel>
        </div>
      </div>
    </div>
  );
}

function SkeletonLine({ width, className }: { width: string; className?: string }) {
  return (
    <div
      className={cx('h-[5px] rounded-full bg-bone-100/[0.055]', className)}
      style={{ width }}
    />
  );
}

function MiniFact({ icon, label, value }: { icon: ReactNode; label: string; value: string }) {
  return (
    <div className="flex items-center gap-2 rounded-[5px] bg-white/[0.015] px-2.5 py-2">
      <span className="text-bone-500">{icon}</span>
      <span>
        <span className="block font-mono text-[7px] tracking-[0.12em] text-bone-500/70">{label}</span>
        <span className="mt-0.5 block text-[9.5px] text-bone-300">{value}</span>
      </span>
    </div>
  );
}
