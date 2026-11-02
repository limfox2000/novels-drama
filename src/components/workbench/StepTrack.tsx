import { Fragment, useCallback, useEffect, useRef, useState } from 'react';
import { Check, Lock } from 'lucide-react';
import { cx } from '@/components/ui/utils';
import { MAIN_STEPS, STEPS, STEP_STATUS_LABEL, type StepId } from './pipeline';

export function StepTrack({
  active,
  approved,
  onSelect,
}: {
  active: StepId;
  approved: number;
  onSelect: (id: StepId) => void;
}) {
  const activeIndex = STEPS.findIndex((step) => step.id === active);
  const scrollerRef = useRef<HTMLDivElement>(null);
  const activeRef = useRef<HTMLButtonElement>(null);
  const [edges, setEdges] = useState({ left: false, right: true });

  const syncEdges = useCallback(() => {
    const scroller = scrollerRef.current;
    if (!scroller) return;
    setEdges({
      left: scroller.scrollLeft > 4,
      right: scroller.scrollLeft + scroller.clientWidth < scroller.scrollWidth - 4,
    });
  }, []);

  useEffect(() => {
    const scroller = scrollerRef.current;
    const el = activeRef.current;
    if (!scroller || !el || scroller.scrollWidth <= scroller.clientWidth) return;
    const sRect = scroller.getBoundingClientRect();
    const eRect = el.getBoundingClientRect();
    const target =
      scroller.scrollLeft + (eRect.left - sRect.left) - (scroller.clientWidth - eRect.width) / 2;
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    scroller.scrollTo({ left: Math.max(0, target), behavior: reduce ? 'auto' : 'smooth' });
  }, [active]);

  useEffect(() => {
    const scroller = scrollerRef.current;
    if (!scroller) return;
    syncEdges();
    scroller.addEventListener('scroll', syncEdges, { passive: true });
    window.addEventListener('resize', syncEdges);
    return () => {
      scroller.removeEventListener('scroll', syncEdges);
      window.removeEventListener('resize', syncEdges);
    };
  }, [syncEdges]);

  return (
    <nav
      aria-label="制作流程"
      className="relative z-10 flex h-[96px] shrink-0 items-center border-b border-white/[0.09] bg-zone-track px-3 shadow-[inset_0_1px_0_rgba(255,255,255,.025),0_18px_30px_-28px_rgba(0,0,0,.95)] sm:px-5"
    >
      <div className="hidden w-[116px] shrink-0 flex-col justify-center border-r border-bone-100/[0.06] pr-5 xl:flex">
        <span className="wb-kicker">PRODUCTION</span>
        <span className="mt-1.5 font-display text-[12.5px] text-bone-300">五步主线</span>
        <span className="mt-1.5 font-mono text-[8.5px] tracking-[0.12em] text-bone-500">
          {String(approved).padStart(2, '0')} / {String(MAIN_STEPS.length).padStart(2, '0')} APPROVED
        </span>
      </div>

      <div ref={scrollerRef} className="wb-no-scrollbar min-w-0 flex-1 overflow-x-auto px-1">
        <div className="flex min-w-[760px] items-start px-2 xl:min-w-0">
          {STEPS.map((step, i) => {
            const isActive = step.id === active;
            const done = i < approved;
            const locked = step.status === 'locked' && !isActive;
            const Icon = step.icon;
            const statusText = isActive
              ? '预览中'
              : done
                ? '已批准'
                : STEP_STATUS_LABEL[step.status];

            return (
              <Fragment key={step.id}>
                <button
                  ref={isActive ? activeRef : undefined}
                  type="button"
                  onClick={() => onSelect(step.id)}
                  aria-current={isActive ? 'step' : undefined}
                  className="wb-focus group relative isolate flex w-[96px] shrink-0 flex-col items-center pt-0.5 text-center"
                >
                  {isActive && (
                    <span
                      aria-hidden
                      className="pointer-events-none absolute inset-x-1 -bottom-5 -top-3 -z-10 rounded-[9px] border-y border-ember-400/[0.09] bg-gradient-to-b from-ember-400/[0.08] via-ember-400/[0.025] to-transparent"
                    />
                  )}
                  <span
                    className={cx(
                      'relative flex h-[35px] w-[35px] items-center justify-center rounded-full border transition-all duration-300',
                      isActive &&
                        'border-ember-400/80 bg-ember-400/[0.12] text-ember-300 shadow-[0_0_24px_-4px_rgba(230,179,94,.55)]',
                      done && 'border-jade-400/50 bg-jade-400/[0.1] text-jade-300',
                      !isActive && !done && 'border-bone-100/12 bg-zone-deck/80 text-bone-500 group-hover:border-bone-100/25 group-hover:text-bone-300',
                      isActive && step.optional && 'border-ember-400/50',
                    )}
                  >
                    {done ? (
                      <Check className="h-3.5 w-3.5" strokeWidth={1.8} />
                    ) : (
                      <Icon className="h-[15px] w-[15px]" strokeWidth={1.4} />
                    )}
                    {isActive && (
                      <span className="pointer-events-none absolute inset-[-5px] rounded-full border border-ember-400/15" />
                    )}
                    {isActive && (
                      <span className="pointer-events-none absolute right-0 top-0 h-1.5 w-1.5 rounded-full bg-ember-300 shadow-[0_0_8px_2px_rgba(230,179,94,.5)]" />
                    )}
                    {locked && step.status === 'locked' && (
                      <Lock className="absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full bg-zone-track p-0.5 text-bone-500" />
                    )}
                  </span>

                  <span
                    className={cx(
                      'mt-2 font-mono text-[8px] leading-none tracking-[0.18em] transition-colors',
                      isActive ? 'text-ember-300/90' : 'text-bone-500/70',
                    )}
                  >
                    {step.index} · {step.en}
                  </span>
                  <span
                    className={cx(
                      'mt-1 text-[12px] leading-none tracking-[0.04em] transition-colors',
                      isActive ? 'text-bone-50' : 'text-bone-300 group-hover:text-bone-100',
                    )}
                  >
                    {step.label}
                  </span>
                  <span
                    className={cx(
                      'mt-1.5 font-mono text-[8px] leading-none tracking-[0.1em]',
                      isActive ? 'text-ember-400/80' : 'text-bone-500/60',
                    )}
                  >
                    {statusText}
                  </span>
                </button>

                {i < STEPS.length - 1 && (
                  <div
                    aria-hidden
                    className={cx(
                      'relative mt-[17px] h-px min-w-[10px] flex-1',
                      i === 4
                        ? 'wb-dash opacity-50'
                        : i < activeIndex
                          ? 'bg-gradient-to-r from-ember-400/50 to-ember-400/20'
                          : 'bg-bone-100/[0.09]',
                    )}
                  >
                    {i === 4 && (
                      <span className="absolute -top-3 left-1/2 -translate-x-1/2 font-mono text-[7px] tracking-[0.16em] text-bone-500/60">
                        OPT
                      </span>
                    )}
                    {i === activeIndex && (
                      <span className="absolute -top-px left-0 h-[2px] w-8 rounded-full wb-track-glow" />
                    )}
                  </div>
                )}
              </Fragment>
            );
          })}
        </div>
      </div>

      {edges.left && (
        <span
          aria-hidden
          className="pointer-events-none absolute inset-y-0 left-0 w-8 bg-gradient-to-r from-zone-track/95 to-transparent xl:hidden"
        />
      )}
      {edges.right && (
        <span
          aria-hidden
          className="pointer-events-none absolute inset-y-0 right-0 w-10 bg-gradient-to-l from-zone-track/95 to-transparent xl:hidden"
        />
      )}

      <div className="hidden shrink-0 flex-col items-end justify-center border-l border-bone-100/[0.06] pl-5 xl:flex">
        <span className="font-mono text-[8.5px] tracking-[0.18em] text-bone-500">CURRENT</span>
        <span className="mt-1 font-mono text-[11px] tracking-[0.12em] text-bone-200">
          {STEPS[activeIndex]?.index} / 06
        </span>
      </div>

      <span
        aria-hidden
        className="pointer-events-none absolute inset-x-0 bottom-0 h-px bg-gradient-to-r from-transparent via-ember-400/25 to-transparent"
      />
    </nav>
  );
}
