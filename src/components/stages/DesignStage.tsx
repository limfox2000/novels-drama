import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Image as ImageIcon,
  Lock,
  Sparkles,
  Unlock,
  UserRound,
  Users,
  Wand2,
} from 'lucide-react';
import { StageFrame } from '@/components/shell/StageFrame';
import { Card, StatCard } from './shared';
import { Avatar, CharacterStatusBadge, EmptyState, ProgressBar } from '@/components/common/bits';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { cx } from '@/components/ui/utils';
import { useDramaStore } from '@/stores/useDramaStore';
import { ROLE_LABEL, type DramaCharacter, type DramaProject } from '@/types/drama';

const REFERENCE_SLOTS = ['图1 · 身份锚点', '图2 · 当前状态', '图3 · 场景参考', '图4 · 上一关键帧'];

function CharacterCard({ character, active, onClick }: { character: DramaCharacter; active: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cx(
        'group overflow-hidden rounded-[13px] border bg-white text-left shadow-sm transition',
        active ? 'border-brand-300 ring-2 ring-brand-500/10' : 'border-slate-200/80 hover:border-slate-300',
      )}
    >
      <div
        className="relative flex h-[92px] items-center justify-center overflow-hidden"
        style={{ background: `linear-gradient(135deg, ${character.color[0]}, ${character.color[1]})` }}
      >
        <div
          aria-hidden
          className="absolute inset-0 opacity-20"
          style={{ backgroundImage: 'repeating-linear-gradient(120deg, rgba(255,255,255,.4) 0 1px, transparent 1px 12px)' }}
        />
        <span className="relative text-[30px] font-semibold text-white/85">{character.initials}</span>
        <div className="absolute left-2 top-2">
          <Badge tone={character.role === 'protagonist' ? 'brand' : character.role === 'antagonist' ? 'danger' : 'neutral'} className="bg-white/90">
            {ROLE_LABEL[character.role]}
          </Badge>
        </div>
        <div className="absolute right-2 top-2">
          <span className="inline-flex items-center gap-1 rounded-full bg-black/25 px-1.5 py-0.5 text-[9.5px] text-white/90 backdrop-blur-sm">
            {character.status === 'approved' ? <Lock className="h-2.5 w-2.5" /> : <Unlock className="h-2.5 w-2.5" />}
            {character.status === 'approved' ? '已锁定' : '草稿'}
          </span>
        </div>
      </div>
      <div className="px-3 py-2.5">
        <div className="flex items-center gap-1.5">
          <span className="text-[13px] font-semibold text-slate-700">{character.name}</span>
          <span className="text-[10px] text-slate-400">{character.age} 岁</span>
          <span className="ml-auto text-[10px] text-slate-400">{character.states.length} 状态</span>
        </div>
        <div className="mt-1 flex flex-wrap gap-1">
          {character.anchors.slice(0, 3).map((a) => (
            <span key={a} className="rounded bg-slate-100 px-1.5 py-0.5 text-[9.5px] text-slate-500">
              {a}
            </span>
          ))}
          {character.anchors.length > 3 && <span className="text-[9.5px] text-slate-400">+{character.anchors.length - 3}</span>}
        </div>
      </div>
    </button>
  );
}

export function DesignStage({ project }: { project: DramaProject }) {
  const selectedCharacterId = useDramaStore((s) => s.selectedCharacterId);
  const selectCharacter = useDramaStore((s) => s.selectCharacter);
  const selectScene = useDramaStore((s) => s.selectScene);
  const setStage = useDramaStore((s) => s.setStage);
  const updateCharacter = useDramaStore((s) => s.updateCharacter);
  const showToast = useDramaStore((s) => s.showToast);

  const character = project.characters.find((c) => c.id === selectedCharacterId) ?? project.characters[0];
  const state = character?.states.find((s) => s.id === character.activeStateId) ?? character?.states[0];
  const scenes = character ? project.scenes.filter((s) => s.characterIds.includes(character.id)) : [];
  const locked = project.characters.filter((c) => c.status === 'approved').length;
  const anchorTotal = project.characters.reduce((n, c) => n + c.anchors.length, 0);

  if (!character) {
    return (
      <StageFrame stage="design" project={project}>
        <EmptyState
          icon={<UserRound />}
          title="还没有人物档案"
          description="完成故事分析后，主要人物会出现在这里。也可以直接从原文手动登记。"
        />
      </StageFrame>
    );
  }

  const checks = [
    { label: '至少 3 个一致性锚点', ok: character.anchors.length >= 3 },
    { label: '至少 1 个人物状态', ok: character.states.length >= 1 },
    { label: '声音描述已填写', ok: Boolean(character.voice.trim()) },
    { label: '人物已锁定', ok: character.status === 'approved' },
  ];
  const passed = checks.filter((c) => c.ok).length;

  const lockToggle = () => {
    const next = character.status === 'approved' ? 'draft' : 'approved';
    updateCharacter(character.id, { status: next });
    showToast(next === 'approved' ? `已锁定「${character.name}」的设计` : `已解锁「${character.name}」`, next === 'approved' ? 'ok' : 'info');
  };

  return (
    <StageFrame
      stage="design"
      project={project}
      actions={
        <Button
          variant="secondary"
          size="sm"
          icon={<Wand2 />}
          onClick={() => showToast('已提交全部人物的定妆照批次（演示）', 'info')}
        >
          批量定妆照
        </Button>
      }
    >
      <div className="mb-3 grid grid-cols-2 gap-2 lg:grid-cols-4">
        <StatCard label="人物" value={project.characters.length} sub={`${scenes.length > 0 ? '主要人物已建档' : '待补充'}`} icon={<Users />} />
        <StatCard label="已锁定" value={`${locked}/${project.characters.length}`} sub="锁定后才能进入剧本" icon={<Lock />} tone={locked === project.characters.length ? 'success' : 'warn'} />
        <StatCard label="一致性锚点" value={anchorTotal} sub="建议每人 3–6 个" icon={<Sparkles />} tone="brand" />
        <StatCard label="人物状态" value={project.characters.reduce((n, c) => n + c.states.length, 0)} sub="跨场景造型" icon={<ImageIcon />} />
      </div>

      <div className="grid items-start gap-3 xl:grid-cols-[minmax(0,1fr)_380px]">
        <div className="space-y-3">
          <div className="grid gap-2 sm:grid-cols-2 2xl:grid-cols-3">
            {project.characters.map((c) => (
              <CharacterCard key={c.id} character={c} active={c.id === character.id} onClick={() => selectCharacter(c.id)} />
            ))}
          </div>

          <Card title="出场分布" subtitle="点击场景跳到剧本" bodyClassName="p-2">
            <div className="grid gap-1 sm:grid-cols-2">
              {scenes.map((s) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => {
                    selectScene(s.id);
                    setStage('screenplay');
                  }}
                  className="flex items-center gap-2 rounded-[8px] px-2 py-1.5 text-left transition hover:bg-slate-50"
                >
                  <span className="font-mono text-[9.5px] text-slate-300">{String(s.index).padStart(2, '0')}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[11.5px] font-medium text-slate-600">{s.title}</span>
                    <span className="block truncate text-[9.5px] text-slate-400">{s.location}</span>
                  </span>
                  <ArrowRight className="h-3 w-3 shrink-0 text-slate-300" />
                </button>
              ))}
              {scenes.length === 0 && (
                <div className="col-span-full py-5 text-center text-[11.5px] text-slate-400">该人物还没有出场场景。</div>
              )}
            </div>
          </Card>
        </div>

        <div className="space-y-3">
          <Card>
            <div
              className="relative flex items-center gap-3 px-3.5 py-3"
              style={{ background: `linear-gradient(120deg, ${character.color[0]}12, transparent)` }}
            >
              <Avatar character={character} size={48} />
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5">
                  <h2 className="text-[15px] font-semibold text-slate-800">{character.name}</h2>
                  <CharacterStatusBadge status={character.status} />
                </div>
                <div className="mt-0.5 text-[11px] text-slate-400">
                  {ROLE_LABEL[character.role]} · {character.visualTags.join(' / ')}
                </div>
              </div>
            </div>
            <div className="flex gap-1.5 border-t border-slate-100 px-3.5 py-2">
              <Button size="sm" variant={character.status === 'approved' ? 'secondary' : 'soft'} icon={character.status === 'approved' ? <Unlock /> : <Lock />} onClick={lockToggle}>
                {character.status === 'approved' ? '解锁修改' : '锁定人物'}
              </Button>
              <Button size="sm" variant="primary" icon={<Wand2 />} onClick={() => showToast(`已提交「${character.name}」定妆照任务（演示）`, 'info')}>
                生成定妆照
              </Button>
            </div>
          </Card>

          <Card title={`人物状态 · ${character.states.length}`} subtitle="每个状态对应一组造型参考" bodyClassName="px-3.5 py-3">
            <div className="mb-2 flex flex-wrap gap-1">
              {character.states.map((s) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => updateCharacter(character.id, { activeStateId: s.id })}
                  className={cx(
                    'rounded-full border px-2 py-1 text-[10.5px] transition',
                    s.id === state?.id ? 'border-brand-200 bg-brand-50 text-brand-700' : 'border-slate-200 text-slate-500 hover:border-slate-300',
                  )}
                >
                  {s.label}
                </button>
              ))}
            </div>
            {state && (
              <div className="space-y-2">
                <div>
                  <div className="mb-0.5 text-[10px] text-slate-400">外貌</div>
                  <p className="text-[11.5px] leading-relaxed text-slate-600">{state.appearance}</p>
                </div>
                <div>
                  <div className="mb-0.5 text-[10px] text-slate-400">服装</div>
                  <p className="text-[11.5px] leading-relaxed text-slate-600">{state.wardrobe}</p>
                </div>
              </div>
            )}
            <div className="mt-2 rounded-[8px] bg-slate-50 px-2.5 py-2 text-[10.5px] leading-relaxed text-slate-500">
              <span className="font-medium text-slate-600">声音 · </span>
              {character.voice}
            </div>
          </Card>

          <Card title="参考图槽位" subtitle="2 / 4 已生成" bodyClassName="px-3.5 py-3">
            <div className="grid grid-cols-4 gap-1.5">
              {REFERENCE_SLOTS.map((label, i) => (
                <div key={label}>
                  <div
                    className={cx('flex aspect-[3/4] items-center justify-center rounded-[7px] border', i < 2 ? 'border-transparent' : 'border-dashed border-slate-200 bg-slate-50')}
                    style={i < 2 ? { background: `linear-gradient(150deg, ${character.color[0]}, ${character.color[1]})` } : undefined}
                  >
                    {i < 2 ? <span className="text-[14px] font-semibold text-white/75">{character.initials}</span> : <ImageIcon className="h-3.5 w-3.5 text-slate-300" />}
                  </div>
                  <div className="mt-0.5 truncate text-center text-[8.5px] text-slate-400">{label.split(' · ')[0]}</div>
                </div>
              ))}
            </div>
          </Card>

          <Card title="一致性自检" subtitle={`${passed}/${checks.length} 项通过`} bodyClassName="px-3.5 py-3">
            <div className="space-y-1.5">
              {checks.map((c) => (
                <div key={c.label} className="flex items-center gap-1.5 text-[11.5px]">
                  {c.ok ? <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500" /> : <AlertTriangle className="h-3.5 w-3.5 text-amber-400" />}
                  <span className={c.ok ? 'text-slate-600' : 'text-slate-400'}>{c.label}</span>
                </div>
              ))}
            </div>
            <ProgressBar className="mt-2" value={(passed / checks.length) * 100} tone={passed === checks.length ? 'success' : 'warn'} />
          </Card>
        </div>
      </div>
    </StageFrame>
  );
}
