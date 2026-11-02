export function Ambient() {
  return (
    <div aria-hidden className="pointer-events-none fixed inset-0 z-0 overflow-hidden">
      <div className="absolute inset-0 bg-zone-stage" />
      <div className="wb-grid absolute inset-0" />

      {/* 主光：左上琥珀，右下青玉 */}
      <div className="absolute -left-[12%] -top-[28%] h-[72vh] w-[64vw] rounded-full bg-ember-500/[0.085] blur-[130px]" />
      <div className="absolute -bottom-[36%] right-[-8%] h-[62vh] w-[52vw] rounded-full bg-jade-500/[0.05] blur-[140px]" />
      <div className="absolute left-[42%] top-[8%] h-[36vh] w-[36vw] rounded-full bg-ember-300/[0.025] blur-[110px] wb-drift" />

      {/* 大型光圈刻度 */}
      <svg
        className="absolute -right-24 top-20 h-[560px] w-[560px] opacity-[0.075]"
        viewBox="0 0 560 560"
        fill="none"
      >
        <circle cx="280" cy="280" r="238" stroke="#e6b35e" strokeWidth="0.6" />
        <circle cx="280" cy="280" r="196" stroke="#e6b35e" strokeWidth="0.4" strokeDasharray="2 9" />
        <circle cx="280" cy="280" r="120" stroke="#ece6d9" strokeWidth="0.4" opacity="0.6" />
        <path d="M280 8v34M280 518v34M8 280h34M518 280h34" stroke="#e6b35e" strokeWidth="0.8" />
        <path
          d="M280 42a238 238 0 0 1 168 70"
          stroke="#e6b35e"
          strokeWidth="1.4"
          strokeLinecap="round"
        />
      </svg>

      {/* 角落坐标刻度 */}
      <div className="absolute bottom-14 left-6 h-16 w-px bg-gradient-to-b from-transparent via-bone-100/15 to-transparent" />
      <div className="absolute bottom-14 left-3 font-mono text-[7px] tracking-[0.2em] text-bone-100/15 [writing-mode:vertical-rl]">
        SIGNAL / 00.00
      </div>
      <div className="absolute right-6 top-28 h-16 w-px bg-gradient-to-b from-transparent via-bone-100/15 to-transparent" />
      <div className="absolute right-3 top-28 font-mono text-[7px] tracking-[0.2em] text-bone-100/15 [writing-mode:vertical-rl]">
        PREVIS DECK / V2
      </div>

      <div className="wb-scanlines absolute inset-0 opacity-60" />
      <div className="wb-grain absolute inset-0" />
      <div className="wb-vignette absolute inset-0" />
      <div className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-ember-400/25 to-transparent" />
    </div>
  );
}
