import { useState } from 'react';
import {
  ArrowRight,
  Globe2,
  ListVideo,
  Lock,
  Network,
  RefreshCw,
  Sparkles,
  Target,
  Unlock,
  UserRound,
  Users,
  Zap,
} from 'lucide-react';
import { StageFrame } from '@/components/shell/StageFrame';
import { Card, StatCard } from './shared';
import { Avatar, CharacterStatusBadge, ProgressBar } from '@/components/common/bits';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { cx } from '@/components/ui/utils';
import { useDramaStore } from '@/stores/useDramaStore';
import { ROLE_LABEL, type DramaProject } from '@/types/drama';

type Tab = 'arc' | 'relations' | 'world' | 'episodes';

const TABS: Array<{ id: Tab; label: string; icon: typeof Users }> = [
  { id: 'arc', label: '人物弧光', icon: UserRound },
  { id: 'relations', label: '关系网络', icon: Network },
  { id: 'world', label: '世界规则', icon: Globe2 },
  { id: 'episodes', label: '分集规划', icon: ListVideo },
];

function RelationshipGraph({ project }: { project: DramaProject }) {
  const selectedCharacterId = useDramaStore((s) => s.selectedCharacterId);
  const selectCharacter = useDramaStore((s) => s.selectCharacter);
  const chars = project.characters;
  const cx = 320;
  const cy = 172;
  const radius = chars.length <= 3 ? 108 : 126;

  const points = chars.map((c, i) => {
    const angle = -Math.PI / 2 + (i / Math.max(1, chars.length)) * Math.PI * 2;
    return { character: c, x: cx + radius * Math.cos(angle), y: cy + radius * Math.sin(angle) };
  });

  return (
    <div className="relative rounded-[12px] border border-slate-200/80 bg-slate-50/50 p-2">
      <svg viewBox="0 0 640 344" className="w-full" role="img" aria-label="人物关系网络">
        <defs>
          {chars.map((c) => (
            <radialGradient key={c.id} id={`avatar-${c.id}`} cx="30%" cy="25%">
              <stop offset="0%" stopColor={c.color[1]} />
              <stop offset="100%" stopColor={c.color[0]} />
            </radialGradient>
          ))}
        </defs>
        {project.relationships.map((rel) => {
          const a = points.find((p) => p.character.id === rel.fromId);
          const b = points.find((p) => p.character.id === rel.toId);
          if (!a || !b) return null;
          const active = selectedCharacterId === rel.fromId || selectedCharacterId === rel.toId;
          const mx = (a.x + b.x) / 2;
          const my = (a.y + b.y) / 2;
          return (
            <g key={rel.id}>
              <line
                x1={a.x}
                y1={a.y}
                x2={b.x}
                y2={b.y}
                stroke={active ? '#6366f1' : '#cbd5e1'}
                strokeWidth={1 + rel.intensity / 40}
                strokeOpacity={active ? 0.75 : 0.55}
                strokeDasharray={rel.hidden ? '4 4' : undefined}
              />
              <rect x={mx - 21} y={my - 8} width={42} height={14} rx={7} fill="#f8fafc" stroke="#e2e8f0" />
              <text x={mx} y={my + 2} textAnchor="middle" fontSize={8.5} fill={active ? '#4f46e5' : '#94a3b8'}>
                {rel.type.length > 6 ? `${rel.type.slice(0, 6)}…` : rel.type}
              </text>
            </g>
          );
        })}
        {points.map(({ character, x, y }) => {
          const active = selectedCharacterId === character.id;
          return (
            <g key={character.id} onClick={() => selectCharacter(character.id)} className="cursor-pointer">
              <circle cx={x} cy={y} r={active ? 30 : 26} fill={`url(#avatar-${character.id})`} stroke="#fff" strokeWidth={3} />
              {active && <circle cx={x} cy={y} r={33} fill="none" stroke="#818cf8" strokeWidth={1.5} />}
              <text x={x} y={y + 4} textAnchor="middle" fontSize={12} fontWeight={600} fill="#fff">
                {character.initials}
              </text>
              <text x={x} y={y + 44} textAnchor="middle" fontSize={11} fontWeight={500} fill="#475569">
                {character.name}
              </text>
              <text x={x} y={y + 56} textAnchor="middle" fontSize={8.5} fill="#94a3b8">
                {ROLE_LABEL[character.role]}
              </text>
            </g>
          );
        })}
      </svg>
      <div className="absolute left-3 top-2.5 text-[10px] text-slate-400">实线 = 明面关系 · 虚线 = 隐藏关系</div>
    </div>
  );
}

export function AnalyzeStage({ project }: { project: DramaProject }) {
  const [tab, setTab] = useState<Tab>('arc');
  const selectedCharacterId = useDramaStore((s) => s.selectedCharacterId);
  const selectCharacter = useDramaStore((s) => s.selectCharacter);
  const toggleWorldFact = useDramaStore((s) => s.toggleWorldFact);
  const showToast = useDramaStore((s) => s.showToast);

  const character = project.characters.find((c) => c.id === selectedCharacterId) ?? project.characters[0];
  const lockedCount = project.characters.filter((c) => c.status === 'approved').length;
  const charScenes = character ? project.scenes.filter((s) => s.characterIds.includes(character.id)) : [];

  return (
    <StageFrame
      stage="analyze"
      project={project}
      actions={
        <Button
          variant="secondary"
          size="sm"
          icon={<RefreshCw />}
          onClick={() => showToast('已提交重新分析任务（演示）', 'info')}
        >
          重新分析
        </Button>
      }
    >
      <div className="mb-3 grid grid-cols-2 gap-2 lg:grid-cols-4">
        <StatCard label="人物" value={project.characters.length} sub={`${lockedCount} 人已锁定`} icon={<Users />} />
        <StatCard label="关系" value={project.relationships.length} sub="含隐藏关系" icon={<Network />} tone="brand" />
        <StatCard label="世界规则" value={project.worldFacts.length} sub={`${project.worldFacts.filter((f) => f.locked).length} 条已锁定`} icon={<Globe2 />} />
        <StatCard label="分集" value={project.episodes.length} sub={`计划 ${project.episodeCount} 集`} icon={<ListVideo />} tone="success" />
      </div>

      <div className="mb-3 flex gap-1 border-b border-slate-200/80">
        {TABS.map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            type="button"
            onClick={() => setTab(id)}
            className={cx(
              'relative -mb-px inline-flex items-center gap-1.5 px-3 py-2 text-[12px] font-medium transition',
              tab === id ? 'border-b-2 border-brand-500 text-brand-700' : 'border-b-2 border-transparent text-slate-400 hover:text-slate-600',
            )}
          >
            <Icon className="h-3.5 w-3.5" />
            {label}
          </button>
        ))}
      </div>

      {tab === 'arc' && (
        <div className="grid items-start gap-3 xl:grid-cols-[minmax(0,1fr)_300px]">
          <div className="space-y-2">
            {project.characters.map((c) => {
              const active = c.id === character?.id;
              const scenes = project.scenes.filter((s) => s.characterIds.includes(c.id));
              return (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => selectCharacter(c.id)}
                  className={cx(
                    'flex w-full items-start gap-3 rounded-[12px] border bg-white p-3 text-left shadow-sm transition',
                    active ? 'border-brand-300 ring-2 ring-brand-500/10' : 'border-slate-200/80 hover:border-slate-300',
                  )}
                >
                  <Avatar character={c} size={42} />
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-[13.5px] font-semibold text-slate-700">{c.name}</span>
                      <Badge tone={c.role === 'protagonist' ? 'brand' : c.role === 'antagonist' ? 'danger' : 'neutral'}>
                        {ROLE_LABEL[c.role]}
                      </Badge>
                      <CharacterStatusBadge status={c.status} />
                    </div>
                    <div className="mt-1 text-[11px] text-slate-400">
                      {c.visualTags.join(' · ')} · 出场 {scenes.length} 场
                    </div>
                    <div className="mt-2 flex flex-wrap gap-1">
                      {c.anchors.map((a) => (
                        <span key={a} className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] text-slate-500">
                          {a}
                        </span>
                      ))}
                    </div>
                  </div>
                  <ArrowRight className={cx('mt-1 h-3.5 w-3.5 shrink-0', active ? 'text-brand-400' : 'text-slate-300')} />
                </button>
              );
            })}
            {project.characters.length === 0 && (
              <div className="rounded-[12px] border border-dashed border-slate-200 py-10 text-center text-[12px] text-slate-400">
                拆解完成后，人物会在这里汇总。
              </div>
            )}
          </div>

          {character && (
            <Card title="人物弧光" subtitle={character.name} bodyClassName="px-3.5 py-3">
              <div className="space-y-3">
                <div>
                  <div className="flex items-center gap-1.5 text-[10.5px] font-semibold uppercase tracking-[0.12em] text-slate-400">
                    <Target className="h-3 w-3 text-brand-400" /> 想要
                  </div>
                  <p className="mt-1 text-[12px] leading-relaxed text-slate-600">
                    {charScenes[0]?.goal ?? '查清三年前那场事故的真相，并保住自己的位置。'}
                  </p>
                </div>
                <div>
                  <div className="flex items-center gap-1.5 text-[10.5px] font-semibold uppercase tracking-[0.12em] text-slate-400">
                    <Zap className="h-3 w-3 text-amber-400" /> 阻碍
                  </div>
                  <p className="mt-1 text-[12px] leading-relaxed text-slate-600">
                    {charScenes[0]?.conflict ?? '他越接近真相，越无法确认自己还是不是原来的自己。'}
                  </p>
                </div>
                <div>
                  <div className="flex items-center gap-1.5 text-[10.5px] font-semibold uppercase tracking-[0.12em] text-slate-400">
                    <Sparkles className="h-3 w-3 text-violet-400" /> 转变
                  </div>
                  <p className="mt-1 text-[12px] leading-relaxed text-slate-600">
                    {character.role === 'protagonist'
                      ? '从守住秘密的人，变成主动把秘密摊开的人。'
                      : character.role === 'antagonist'
                        ? '从旁观者变成规则的执行者，最后被自己维护的规则反噬。'
                        : '在信任与自保之间做出一次不可逆的选择。'}
                  </p>
                </div>
                <div className="rounded-[9px] bg-slate-50 px-2.5 py-2">
                  <div className="mb-1 flex items-center justify-between text-[10px] text-slate-400">
                    <span>人物完整度</span>
                    <span>{character.status === 'approved' ? '100%' : '64%'}</span>
                  </div>
                  <ProgressBar value={character.status === 'approved' ? 100 : 64} tone={character.status === 'approved' ? 'success' : 'warn'} />
                </div>
              </div>
            </Card>
          )}
        </div>
      )}

      {tab === 'relations' && (
        <div className="grid items-start gap-3 xl:grid-cols-[minmax(0,1fr)_280px]">
          <RelationshipGraph project={project} />
          <Card title="关系明细" subtitle={`${project.relationships.length} 条`} bodyClassName="px-3 py-2">
            <div className="space-y-2">
              {project.relationships.map((rel) => {
                const a = project.characters.find((c) => c.id === rel.fromId);
                const b = project.characters.find((c) => c.id === rel.toId);
                return (
                  <div key={rel.id} className="rounded-[9px] border border-slate-100 px-2.5 py-2">
                    <div className="flex items-center gap-1.5 text-[11.5px]">
                      <span className="font-medium text-slate-600">{a?.name}</span>
                      <ArrowRight className="h-3 w-3 text-slate-300" />
                      <span className="font-medium text-slate-600">{b?.name}</span>
                      <span className="ml-auto text-[10px] text-slate-400">{rel.type}</span>
                    </div>
                    <ProgressBar className="mt-1.5" value={rel.intensity} tone={rel.intensity > 70 ? 'danger' : 'brand'} />
                    {rel.hidden && <div className="mt-1 text-[10px] text-amber-600/80">隐藏：{rel.hidden}</div>}
                  </div>
                );
              })}
            </div>
          </Card>
        </div>
      )}

      {tab === 'world' && (
        <div className="grid items-start gap-3 lg:grid-cols-2">
          <Card title="世界规则" subtitle="锁定后作为强约束注入后续阶段" bodyClassName="px-3.5 py-3">
            <div className="space-y-2">
              {project.worldFacts.map((f) => (
                <div key={f.id} className="flex items-start gap-2 rounded-[9px] border border-slate-100 px-2.5 py-2">
                  <button
                    type="button"
                    onClick={() => toggleWorldFact(f.id)}
                    className={cx('mt-0.5 rounded p-0.5 transition', f.locked ? 'text-brand-500 hover:bg-brand-50' : 'text-slate-300 hover:text-slate-500')}
                    title={f.locked ? '解锁' : '锁定'}
                  >
                    {f.locked ? <Lock className="h-3.5 w-3.5" /> : <Unlock className="h-3.5 w-3.5" />}
                  </button>
                  <div className="min-w-0 flex-1">
                    <div className="text-[10px] text-slate-400">{f.category}</div>
                    <div className="text-[12px] leading-relaxed text-slate-600">{f.statement}</div>
                  </div>
                  <Badge tone={f.locked ? 'brand' : 'neutral'}>{f.locked ? '已锁定' : '草稿'}</Badge>
                </div>
              ))}
              {project.worldFacts.length === 0 && <p className="py-4 text-center text-[12px] text-slate-400">暂无世界规则。</p>}
            </div>
            <Button
              variant="secondary"
              size="sm"
              className="mt-2 w-full"
              onClick={() => showToast('已请求助手从原文提取规则（演示）', 'info')}
            >
              从原文补充规则
            </Button>
          </Card>

          <Card title="设定提示" bodyClassName="px-3.5 py-3">
            <p className="text-[12px] leading-relaxed text-slate-500">
              世界规则分为「硬约束」与「软设定」。硬约束会进入每个镜头的提示词编译，软设定只影响美术风格与台词口吻。
            </p>
            <div className="mt-3 space-y-2">
              {[
                { label: '硬约束', text: '死亡证明签发人、时间线、地点开放状态', tone: 'brand' as const },
                { label: '软设定', text: '城市气质、机构文化、人物说话方式', tone: 'violet' as const },
              ].map((x) => (
                <div key={x.label} className="rounded-[9px] bg-slate-50 px-2.5 py-2">
                  <Badge tone={x.tone}>{x.label}</Badge>
                  <p className="mt-1 text-[11.5px] leading-relaxed text-slate-500">{x.text}</p>
                </div>
              ))}
            </div>
          </Card>
        </div>
      )}

      {tab === 'episodes' && (
        <div className="grid gap-2 md:grid-cols-2">
          {project.episodes.map((ep) => {
            const scenes = project.scenes.filter((s) => s.episodeId === ep.id);
            return (
              <div key={ep.id} className="rounded-[12px] border border-slate-200/80 bg-white p-3.5 shadow-sm">
                <div className="flex items-center gap-2">
                  <span className="flex h-7 w-7 items-center justify-center rounded-[8px] bg-slate-100 font-mono text-[10px] text-slate-500">
                    E{String(ep.index).padStart(2, '0')}
                  </span>
                  <span className="text-[13.5px] font-semibold text-slate-700">{ep.title}</span>
                  <Badge tone={ep.status === 'approved' ? 'success' : 'warn'}>{ep.status === 'approved' ? '已批准' : '草稿'}</Badge>
                  <span className="ml-auto text-[10.5px] text-slate-400">{ep.targetSec}s</span>
                </div>
                <p className="mt-2 text-[12px] leading-relaxed text-slate-500">{ep.logline}</p>
                <div className="mt-2 rounded-[8px] bg-amber-50/60 px-2.5 py-1.5 text-[11px] text-amber-900/70">
                  <span className="font-semibold">钩子 · </span>
                  {ep.hook}
                </div>
                <div className="mt-2 flex items-center justify-between text-[10.5px] text-slate-400">
                  <span>{scenes.length} 场 · {scenes.reduce((n, s) => n + s.beats.length, 0)} 节拍</span>
                  <Button size="sm" variant="ghost" onClick={() => showToast('分集编辑将在剧本阶段开放', 'info')}>
                    编辑
                  </Button>
                </div>
              </div>
            );
          })}
          {project.episodes.length === 0 && (
            <div className="col-span-full rounded-[12px] border border-dashed border-slate-200 py-10 text-center text-[12px] text-slate-400">
              暂无分集规划。
            </div>
          )}
        </div>
      )}
    </StageFrame>
  );
}
