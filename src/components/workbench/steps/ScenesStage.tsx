import { MapPin, ScanEye, Sparkles } from 'lucide-react';
import { STEP_MAP } from '../pipeline';
import { ActionButton, EmptyCallout, FrameMarks, HudLabel, Panel, StageHeader, Tag } from '../ui';
import { cx } from '@/components/ui/utils';

const RUBRIC = [
  { label: '戏剧功能', weight: 30 },
  { label: '人物建立', weight: 20 },
  { label: '叙事必要性', weight: 20 },
  { label: '视觉张力', weight: 20 },
  { label: '制作可行性', weight: 10 },
];

export function ScenesStage({ onNotify }: { onNotify: (message: string) => void }) {
  const step = STEP_MAP.scenes;

  return (
    <div className="wb-fade-up">
      <StageHeader
        step={step}
        stats={[
          { value: '0', label: '重点场景' },
          { value: '0', label: '地点' },
          { value: '0', label: '覆盖章节' },
        ]}
        action={
          <ActionButton
            variant="primary"
            locked
            onClick={() => onNotify('需先完成选角并批准主要人物')}
          >
            提取重点场景
          </ActionButton>
        }
      />

      <div className="mt-6 grid gap-5 xl:grid-cols-[minmax(0,1.55fr)_minmax(300px,0.85fr)]">
        <Panel active className="p-5">
          <div className="flex items-start justify-between">
            <div>
              <HudLabel>SCENE SELECTION</HudLabel>
              <h2 className="mt-1.5 font-display text-[17px] text-bone-100">重点场景板</h2>
            </div>
            <div className="flex items-center gap-1.5 font-mono text-[8px] tracking-[0.12em] text-bone-500">
              <ScanEye className="h-3 w-3" />
              0 PLATES
            </div>
          </div>

          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            <GhostScene className="sm:col-span-2" index="01" featured />
            <GhostScene index="02" />
            <GhostScene index="03" />
          </div>

          <EmptyCallout
            className="mt-5"
            title="还没有重点场景"
            body="场景导演会从全书中选出值得拍的场景，合并重复空间，并为每个场景生成可直接生图的空间提示词。"
            actions={
              <ActionButton variant="ghost" onClick={() => onNotify('场景提取说明将在帮助面板中提供')}>
                查看场景规则
              </ActionButton>
            }
          />
        </Panel>

        <div className="flex flex-col gap-5">
          <Panel className="p-5">
            <div className="flex items-center justify-between">
              <div>
                <HudLabel>RUBRIC</HudLabel>
                <h2 className="mt-1.5 font-display text-[16px] text-bone-100">选场权重</h2>
              </div>
              <Tag tone="ember">KEY SCORE</Tag>
            </div>

            <div className="mt-4 space-y-3">
              {RUBRIC.map((item, i) => (
                <div key={item.label}>
                  <div className="flex items-center justify-between">
                    <span className="flex items-center gap-2 text-[10.5px] text-bone-300">
                      <span className="font-mono text-[7.5px] text-bone-500">0{i + 1}</span>
                      {item.label}
                    </span>
                    <span className="font-mono text-[8.5px] text-bone-500">{item.weight}%</span>
                  </div>
                  <div className="mt-1.5 h-[2px] overflow-hidden rounded-full bg-bone-100/[0.07]">
                    <div
                      className={cx(
                        'h-full rounded-full',
                        i === 0 ? 'bg-ember-400/60' : 'bg-bone-100/20',
                      )}
                      style={{ width: `${(item.weight / 30) * 100}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>

            <div className="mt-4 flex items-start gap-2 border-t border-bone-100/[0.06] pt-3">
              <Sparkles className="mt-0.5 h-3 w-3 shrink-0 text-ember-400/60" strokeWidth={1.4} />
              <p className="text-[9.5px] leading-4 text-bone-500">
                评分只是启发式。最终增删、合并与排序由人决定，并保留原文引用。
              </p>
            </div>
          </Panel>

          <Panel className="p-5">
            <div className="flex items-center justify-between">
              <div>
                <HudLabel>PROMPT SKELETON</HudLabel>
                <h2 className="mt-1.5 font-display text-[16px] text-bone-100">场景提示词</h2>
              </div>
              <Tag>PLATE</Tag>
            </div>

            <div className="mt-4 space-y-2 rounded-[8px] bg-ink-950/40 p-3 font-mono text-[8.5px] leading-[1.9] tracking-[0.02em]">
              {[
                ['空间', '内景 / 外景 · 地点 · 陈设'],
                ['时间', '黎明 / 白天 / 黄昏 / 夜晚'],
                ['天气', '晴 / 雨 / 雪 / 雾'],
                ['光线', '主光方向 · 色温 · 对比'],
                ['色调', '主色 · 辅色 · 材质'],
                ['构图', 'wide / medium · 视角高度'],
              ].map(([key, value]) => (
                <div key={key} className="flex gap-2">
                  <span className="shrink-0 text-ember-400/70">【{key}】</span>
                  <span className="text-bone-500">{value}</span>
                </div>
              ))}
            </div>

            <p className="mt-3 text-[9.5px] leading-4 text-bone-500">
              场景板只描述空间与光线，不写具体人物动作；人物由选角层的参考图提供。
            </p>
          </Panel>
        </div>
      </div>
    </div>
  );
}

function GhostScene({
  index,
  featured,
  className,
}: {
  index: string;
  featured?: boolean;
  className?: string;
}) {
  return (
    <div
      className={cx(
        'group relative overflow-hidden rounded-[8px] border border-bone-100/10 bg-ink-950/40 transition-colors hover:border-bone-100/20',
        className,
      )}
    >
      <div className={cx('relative', featured ? 'aspect-[16/7]' : 'aspect-[16/9]')}>
        <div className="absolute inset-0 bg-gradient-to-br from-white/[0.035] via-transparent to-jade-400/[0.025]" />
        <LandscapeGlyph className="absolute inset-0 h-full w-full text-bone-100/[0.09]" />
        <div className="absolute inset-0 bg-gradient-to-t from-ink-950/80 via-transparent to-transparent" />
        <FrameMarks />
        <span className="absolute left-3 top-3 font-mono text-[7.5px] tracking-[0.16em] text-bone-400/70">
          SCENE {index} · UNLOCATED
        </span>
        <span className="absolute right-3 top-3 rounded-[3px] border border-bone-100/10 px-1.5 py-0.5 font-mono text-[7px] tracking-[0.12em] text-bone-500">
          SCORE — / 100
        </span>
        <div className="absolute inset-x-3 bottom-3">
          <div className="flex items-center gap-1.5 font-mono text-[8px] tracking-[0.08em] text-bone-500">
            <MapPin className="h-2.5 w-2.5" />
            地点待提取
          </div>
          <div className="mt-1.5 flex items-center justify-between gap-3">
            <span className="font-display text-[13px] text-bone-300/70">未命名场景</span>
            <Tag>EMPTY</Tag>
          </div>
        </div>
      </div>
      <div className="flex items-center gap-2 border-t border-bone-100/[0.06] px-3 py-2">
        <Tag>功能 —</Tag>
        <Tag>时间 —</Tag>
        <Tag>人物 —</Tag>
        <span className="ml-auto font-mono text-[7px] tracking-[0.12em] text-bone-500/60">
          AWAITING SOURCE
        </span>
      </div>
    </div>
  );
}

function LandscapeGlyph({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 320 180" fill="none" preserveAspectRatio="xMidYMid slice" aria-hidden className={className}>
      <path d="M0 128h320" stroke="currentColor" strokeWidth="0.7" />
      <path d="M0 140h320" stroke="currentColor" strokeWidth="0.4" opacity="0.5" />
      <path d="M26 128V84h30v44M56 128V98h44v30M100 128V72h18v56" stroke="currentColor" strokeWidth="0.7" />
      <path d="M210 128V90h30v38M240 128V66h26v62M266 128V104h28v24" stroke="currentColor" strokeWidth="0.7" />
      <path d="M150 128V108h34v20" stroke="currentColor" strokeWidth="0.5" opacity="0.6" />
      <circle cx="196" cy="46" r="18" stroke="currentColor" strokeWidth="0.6" />
      <path d="M160 64h72" stroke="currentColor" strokeWidth="0.4" opacity="0.4" />
      <path d="M0 158c42-10 66-8 102 0s78 8 218-4" stroke="currentColor" strokeWidth="0.4" opacity="0.4" />
    </svg>
  );
}
