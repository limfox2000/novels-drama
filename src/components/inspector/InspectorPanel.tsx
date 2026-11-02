/** 右侧检查器：随阶段和选中对象变化。
 *  原则：只展示当前对象、只提供当前可执行的少量操作，避免变成第二个页面。 */
import { useState, type ReactNode } from 'react';
import {
  ArrowRight,
  Ban,
  CheckCircle2,
  Clock,
  Copy,
  Film,
  Image as ImageIcon,
  Link2,
  Lock,
  MapPin,
  Plus,
  Quote,
  RefreshCw,
  Sparkles,
  Target,
  Unlock,
  UserRound,
  Users,
  Volume2,
  Wand2,
  X,
  XCircle,
  Zap,
} from 'lucide-react';
import { Avatar, CharacterStatusBadge, JobStatusBadge, ProgressBar, ShotStatusBadge, timeAgo } from '@/components/common/bits';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Input, Select, Textarea } from '@/components/ui/Field';
import { IconButton } from '@/components/ui/IconButton';
import { cx } from '@/components/ui/utils';
import { useDramaStore } from '@/stores/useDramaStore';
import {
  ASPECT_LABEL,
  ROLE_LABEL,
  SHOT_ANGLES,
  SHOT_ANGLE_LABEL,
  SHOT_MOVES,
  SHOT_MOVE_LABEL,
  SHOT_SIZES,
  SHOT_SIZE_LABEL,
  SHOT_STATUS_LABEL,
  type BeatType,
  type DramaCharacter,
  type DramaProject,
  type Scene,
  type Shot,
  type ShotAngle,
  type ShotMovement,
  type ShotSize,
  type ShotStatus,
  type StageId,
} from '@/types/drama';

function Section({
  title,
  action,
  children,
  className,
}: {
  title: ReactNode;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section className={cx('border-b border-slate-100 px-3.5 py-3 last:border-b-0', className)}>
      <div className="mb-2 flex items-center justify-between gap-2">
        <h3 className="text-[10.5px] font-semibold uppercase tracking-[0.14em] text-slate-400">{title}</h3>
        {action}
      </div>
      {children}
    </section>
  );
}

function InfoRow({ label, value }: { label: ReactNode; value: ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-3 py-1 text-[12px]">
      <span className="shrink-0 text-slate-400">{label}</span>
      <span className="text-right font-medium text-slate-600">{value}</span>
    </div>
  );
}

function Hint({ children }: { children: ReactNode }) {
  return (
    <div className="mx-3 my-3 rounded-[10px] border border-dashed border-slate-200 bg-slate-50/70 px-3 py-4 text-center text-[12px] leading-relaxed text-slate-400">
      {children}
    </div>
  );
}

const BEAT_LABEL: Record<BeatType, string> = {
  action: '动作',
  dialogue: '对白',
  voiceover: '旁白',
  transition: '转场',
};

function SceneInspector({ scene, project, mode }: { scene: Scene; project: DramaProject; mode: 'decompose' | 'screenplay' }) {
  const updateBeat = useDramaStore((s) => s.updateBeat);
  const selectCharacter = useDramaStore((s) => s.selectCharacter);
  const characters = scene.characterIds
    .map((id) => project.characters.find((c) => c.id === id))
    .filter((c): c is DramaCharacter => Boolean(c));
  const dialogues = scene.beats.filter((b) => b.type === 'dialogue' || b.type === 'voiceover');
  const estSec = Math.max(15, scene.beats.length * 7);

  return (
    <div>
      <div className="border-b border-slate-100 px-3.5 py-3">
        <div className="flex items-center gap-1.5">
          <Badge tone="brand">场景 {String(scene.index).padStart(2, '0')}</Badge>
          <Badge tone="neutral">{scene.indoor ? '内景' : '外景'}</Badge>
          <Badge tone="neutral">{scene.timeOfDay}</Badge>
        </div>
        <h2 className="mt-2 text-[15px] font-semibold leading-snug text-slate-800">{scene.title}</h2>
        <p className="mt-1 flex items-center gap-1 text-[11.5px] text-slate-400">
          <MapPin className="h-3 w-3" />
          {scene.location}
        </p>
        <div className="mt-2.5 flex -space-x-1.5">
          {characters.map((c) => (
            <button key={c.id} type="button" onClick={() => selectCharacter(c.id)} title={c.name} className="rounded-full">
              <Avatar character={c} size={22} className="hover:ring-brand-300" />
            </button>
          ))}
          {characters.length === 0 && <span className="text-[11px] text-slate-400">无出场人物</span>}
        </div>
      </div>

      <Section title="场景功能">
        <div className="space-y-2">
          <div className="flex gap-2 text-[12px] leading-relaxed">
            <Target className="mt-0.5 h-3.5 w-3.5 shrink-0 text-brand-400" />
            <span className="text-slate-600">{scene.goal}</span>
          </div>
          <div className="flex gap-2 text-[12px] leading-relaxed">
            <Zap className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-400" />
            <span className="text-slate-600">{scene.conflict}</span>
          </div>
          <div className="flex gap-2 text-[12px] leading-relaxed">
            <ArrowRight className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-400" />
            <span className="text-slate-600">{scene.outcome}</span>
          </div>
        </div>
      </Section>

      <Section
        title={mode === 'decompose' ? '原文引用' : '剧本依据'}
        action={<span className="font-mono text-[10px] text-emerald-600">引用已校验</span>}
      >
        <div className="rounded-[10px] border border-amber-100 bg-amber-50/60 px-2.5 py-2">
          <Quote className="mb-1 h-3 w-3 text-amber-400" />
          <p className="text-[12px] leading-relaxed text-amber-900/80">{scene.sourceQuote}</p>
        </div>
        <div className="mt-2 flex items-center justify-between text-[11px]">
          <span className="text-slate-400">拆解置信度</span>
          <span className={cx('font-medium', scene.confidence >= 0.9 ? 'text-emerald-600' : scene.confidence >= 0.8 ? 'text-brand-600' : 'text-amber-600')}>
            {Math.round(scene.confidence * 100)}%
          </span>
        </div>
        <ProgressBar
          className="mt-1"
          value={scene.confidence * 100}
          tone={scene.confidence >= 0.9 ? 'success' : scene.confidence >= 0.8 ? 'brand' : 'warn'}
        />
      </Section>

      <Section
        title={`本场节拍 · ${scene.beats.length}`}
        action={<span className="text-[10.5px] text-slate-400">可直接编辑</span>}
      >
        <div className="space-y-1.5">
          {scene.beats.map((beat) => {
            const speaker = beat.characterId ? project.characters.find((c) => c.id === beat.characterId) : null;
            return (
              <div key={beat.id} className="group rounded-[8px] px-1 py-0.5 hover:bg-slate-50">
                <div className="flex items-center gap-1.5">
                  <span
                    className={cx(
                      'rounded px-1 py-px text-[9.5px] font-medium',
                      beat.type === 'dialogue'
                        ? 'bg-brand-50 text-brand-600'
                        : beat.type === 'action'
                          ? 'bg-slate-100 text-slate-500'
                          : 'bg-violet-50 text-violet-600',
                    )}
                  >
                    {BEAT_LABEL[beat.type]}
                  </span>
                  {speaker && <span className="text-[10.5px] font-semibold text-slate-500">{speaker.name}</span>}
                </div>
                <div
                  className="editable mt-0.5 min-h-[20px] px-0.5 py-0.5 text-[12px] leading-relaxed text-slate-600"
                  contentEditable
                  suppressContentEditableWarning
                  role="textbox"
                  aria-label="节拍文本"
                  onBlur={(e) => {
                    const next = e.currentTarget.textContent?.trim() ?? '';
                    if (next && next !== beat.text) updateBeat(scene.id, beat.id, { text: next });
                  }}
                >
                  {beat.text}
                </div>
              </div>
            );
          })}
        </div>
      </Section>

      <Section title="本场统计">
        <InfoRow label="对白 / 旁白" value={`${dialogues.length} 条`} />
        <InfoRow label="预计时长" value={`约 ${estSec}s`} />
        <InfoRow label="出场人物" value={characters.map((c) => c.name).join('、') || '—'} />
        {mode === 'screenplay' && (
          <Button
            variant="soft"
            size="sm"
            className="mt-2 w-full"
            icon={<Sparkles />}
            onClick={() => useDramaStore.getState().showToast('已请求助手扩写本场对白（演示）', 'info')}
          >
            让助手扩写本场
          </Button>
        )}
      </Section>
    </div>
  );
}

function DesignInspector({ character, project }: { character: DramaCharacter; project: DramaProject }) {
  const updateCharacter = useDramaStore((s) => s.updateCharacter);
  const showToast = useDramaStore((s) => s.showToast);
  const [anchorDraft, setAnchorDraft] = useState('');
  const state = character.states.find((s) => s.id === character.activeStateId) ?? character.states[0];

  const updateState = (patch: Partial<typeof state>) => {
    if (!state) return;
    updateCharacter(character.id, {
      states: character.states.map((s) => (s.id === state.id ? { ...s, ...patch } : s)),
    });
  };

  const addAnchor = () => {
    const value = anchorDraft.trim();
    if (!value || character.anchors.includes(value)) return;
    updateCharacter(character.id, { anchors: [...character.anchors, value] });
    setAnchorDraft('');
  };

  const referenceSlots = ['图1 · 身份锚点', '图2 · 当前状态', '图3 · 场景参考', '图4 · 上一关键帧'];

  return (
    <div>
      <div className="border-b border-slate-100 px-3.5 py-3">
        <div className="flex items-center gap-2.5">
          <Avatar character={character} size={44} />
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1.5">
              <h2 className="truncate text-[15px] font-semibold text-slate-800">{character.name}</h2>
              <CharacterStatusBadge status={character.status} />
            </div>
            <div className="mt-0.5 text-[11px] text-slate-400">
              {ROLE_LABEL[character.role]} · {character.gender === 'female' ? '女' : character.gender === 'male' ? '男' : '未知'} · {character.age} 岁
            </div>
          </div>
        </div>
        <div className="mt-2.5 flex gap-1.5">
          <Button
            size="sm"
            variant={character.status === 'approved' ? 'secondary' : 'soft'}
            icon={character.status === 'approved' ? <Unlock /> : <Lock />}
            onClick={() => {
              const next = character.status === 'approved' ? 'draft' : 'approved';
              updateCharacter(character.id, { status: next });
              showToast(next === 'approved' ? `已锁定「${character.name}」` : `已解锁「${character.name}」`, next === 'approved' ? 'ok' : 'info');
            }}
          >
            {character.status === 'approved' ? '解锁修改' : '锁定人物'}
          </Button>
          <Button size="sm" variant="primary" icon={<Wand2 />} onClick={() => showToast('已提交定妆照生成任务（演示）', 'info')}>
            生成定妆照
          </Button>
        </div>
      </div>

      <Section title="基础档案">
        <label className="block text-[11px] text-slate-400">姓名</label>
        <Input
          key={`name-${character.id}`}
          defaultValue={character.name}
          className="mt-1 h-8 text-[12.5px]"
          onBlur={(e) => {
            const value = e.target.value.trim();
            if (value && value !== character.name) updateCharacter(character.id, { name: value });
          }}
        />
        <label className="mt-2 block text-[11px] text-slate-400">声音</label>
        <Input
          key={`voice-${character.id}`}
          defaultValue={character.voice}
          className="mt-1 h-8 text-[12.5px]"
          onBlur={(e) => {
            const value = e.target.value.trim();
            if (value && value !== character.voice) updateCharacter(character.id, { voice: value });
          }}
        />
      </Section>

      <Section title={`人物状态 · ${character.states.length}`}>
        <div className="mb-2 flex flex-wrap gap-1.5">
          {character.states.map((s) => (
            <button
              key={s.id}
              type="button"
              onClick={() => updateCharacter(character.id, { activeStateId: s.id })}
              className={cx(
                'rounded-full border px-2 py-1 text-[11px] transition',
                s.id === state?.id
                  ? 'border-brand-200 bg-brand-50 text-brand-700'
                  : 'border-slate-200 bg-white text-slate-500 hover:border-slate-300',
              )}
            >
              {s.label}
            </button>
          ))}
          <button
            type="button"
            className="inline-flex items-center gap-1 rounded-full border border-dashed border-slate-300 px-2 py-1 text-[11px] text-slate-400 hover:border-brand-300 hover:text-brand-600"
            onClick={() => showToast('状态模板将在人物设计阶段接入生成器', 'info')}
          >
            <Plus className="h-3 w-3" /> 状态
          </button>
        </div>
        {state && (
          <div className="space-y-2">
            <div>
              <label className="block text-[11px] text-slate-400">外貌</label>
              <Textarea
                key={`app-${state.id}`}
                defaultValue={state.appearance}
                rows={3}
                className="mt-1 text-[12px]"
                onBlur={(e) => {
                  if (e.target.value.trim() !== state.appearance) updateState({ appearance: e.target.value.trim() });
                }}
              />
            </div>
            <div>
              <label className="block text-[11px] text-slate-400">服装</label>
              <Textarea
                key={`ward-${state.id}`}
                defaultValue={state.wardrobe}
                rows={2}
                className="mt-1 text-[12px]"
                onBlur={(e) => {
                  if (e.target.value.trim() !== state.wardrobe) updateState({ wardrobe: e.target.value.trim() });
                }}
              />
            </div>
          </div>
        )}
      </Section>

      <Section title={`一致性锚点 · ${character.anchors.length}`} action={<span className="text-[10px] text-emerald-600">建议 3–6 个</span>}>
        <div className="flex flex-wrap gap-1.5">
          {character.anchors.map((a) => (
            <span key={a} className="inline-flex items-center gap-1 rounded-md bg-slate-100 px-1.5 py-1 text-[11px] text-slate-600">
              {a}
              <button
                type="button"
                aria-label={`移除 ${a}`}
                className="text-slate-400 hover:text-rose-500"
                onClick={() => updateCharacter(character.id, { anchors: character.anchors.filter((x) => x !== a) })}
              >
                <X className="h-2.5 w-2.5" />
              </button>
            </span>
          ))}
        </div>
        <div className="mt-2 flex gap-1.5">
          <Input
            value={anchorDraft}
            onChange={(e) => setAnchorDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') addAnchor();
            }}
            placeholder="添加锚点"
            className="h-7 text-[11.5px]"
          />
          <Button size="sm" variant="secondary" onClick={addAnchor} disabled={!anchorDraft.trim()}>
            添加
          </Button>
        </div>
        <p className="mt-2 text-[10.5px] leading-relaxed text-slate-400">
          每次生成都会逐条注入提示词，并在视觉质检里比对，避免跨镜头漂移。
        </p>
      </Section>

      <Section title="参考图槽位" action={<span className="text-[10px] text-slate-400">2 张待生成</span>}>
        <div className="grid grid-cols-2 gap-1.5">
          {referenceSlots.map((label, i) => (
            <div key={label}>
              <div
                className="relative flex aspect-[4/3] items-center justify-center overflow-hidden rounded-[8px] border border-slate-200"
                style={{
                  background:
                    i === 0 || i === 1
                      ? `linear-gradient(145deg, ${character.color[0]}, ${character.color[1]})`
                      : 'linear-gradient(145deg,#f1f5f9,#e2e8f0)',
                }}
              >
                {i < 2 ? (
                  <span className="text-[18px] font-semibold text-white/80">{character.initials}</span>
                ) : (
                  <ImageIcon className="h-4 w-4 text-slate-300" />
                )}
                {i >= 2 && <span className="absolute bottom-1 right-1 rounded bg-white/80 px-1 text-[8.5px] text-slate-400">待生成</span>}
              </div>
              <div className="mt-0.5 truncate text-[9.5px] text-slate-400">{label}</div>
            </div>
          ))}
        </div>
      </Section>

      <Section title="出场分布">
        <InfoRow label="拆解场景" value={`${project.scenes.filter((s) => s.characterIds.includes(character.id)).length} 场`} />
        <InfoRow label="故事板镜头" value={`${project.shots.filter((s) => s.characterIds.includes(character.id)).length} 镜`} />
        <InfoRow label="关系" value={`${project.relationships.filter((r) => r.fromId === character.id || r.toId === character.id).length} 条`} />
      </Section>
    </div>
  );
}

function ShotReferenceStrip({ shot, character }: { shot: Shot; character: DramaCharacter | undefined }) {
  const slots = ['图1 身份', '图2 状态', '图3 场景', '图4 上一帧'];
  return (
    <div className="grid grid-cols-4 gap-1">
      {slots.map((label, i) => (
        <div key={label}>
          <div
            className={cx(
              'flex aspect-[3/4] items-center justify-center rounded-[6px] border',
              i < 2 ? 'border-transparent' : 'border-dashed border-slate-200 bg-slate-50',
            )}
            style={i < 2 ? { background: `linear-gradient(150deg, ${character?.color[0] ?? '#0f172a'}, ${character?.color[1] ?? '#334155'})` } : undefined}
          >
            {i < 2 ? (
              <span className="text-[10px] font-semibold text-white/70">{character?.initials ?? '—'}</span>
            ) : (
              <ImageIcon className="h-3 w-3 text-slate-300" />
            )}
          </div>
          <div className="mt-0.5 text-center text-[8.5px] text-slate-400">{label}</div>
        </div>
      ))}
    </div>
  );
}

function ShotInspector({ shot, project }: { shot: Shot; project: DramaProject }) {
  const updateShot = useDramaStore((s) => s.updateShot);
  const showToast = useDramaStore((s) => s.showToast);
  const scene = project.scenes.find((s) => s.id === shot.sceneId);
  const character = project.characters.find((c) => c.id === shot.characterIds[0]);

  const copyPrompt = async () => {
    try {
      await navigator.clipboard.writeText(shot.prompt);
      showToast('提示词已复制', 'ok');
    } catch {
      showToast('浏览器未授权剪贴板', 'warn');
    }
  };

  return (
    <div>
      <div className="border-b border-slate-100 px-3.5 py-3">
        <div className="flex items-center gap-2">
          <Badge tone="brand">{shot.number}</Badge>
          <ShotStatusBadge status={shot.status} />
        </div>
        <h2 className="mt-2 text-[14px] font-semibold leading-snug text-slate-800">{shot.action}</h2>
        <p className="mt-1 flex items-center gap-1 text-[11px] text-slate-400">
          <MapPin className="h-3 w-3" />
          {shot.location}
          {scene && (
            <>
              <span className="text-slate-300">·</span>
              <span>场景 {scene.title}</span>
            </>
          )}
        </p>
      </div>

      <Section title="镜头参数">
        <div className="grid grid-cols-2 gap-2">
          <label className="block text-[10.5px] text-slate-400">
            景别
            <Select
              className="mt-1 h-8 text-[12px]"
              value={shot.shotSize}
              onChange={(e) => updateShot(shot.id, { shotSize: e.target.value as ShotSize })}
            >
              {SHOT_SIZES.map((s) => (
                <option key={s} value={s}>
                  {s} · {SHOT_SIZE_LABEL[s]}
                </option>
              ))}
            </Select>
          </label>
          <label className="block text-[10.5px] text-slate-400">
            机位
            <Select
              className="mt-1 h-8 text-[12px]"
              value={shot.angle}
              onChange={(e) => updateShot(shot.id, { angle: e.target.value as ShotAngle })}
            >
              {SHOT_ANGLES.map((a) => (
                <option key={a} value={a}>
                  {SHOT_ANGLE_LABEL[a]}
                </option>
              ))}
            </Select>
          </label>
          <label className="block text-[10.5px] text-slate-400">
            运镜
            <Select
              className="mt-1 h-8 text-[12px]"
              value={shot.movement}
              onChange={(e) => updateShot(shot.id, { movement: e.target.value as ShotMovement })}
            >
              {SHOT_MOVES.map((m) => (
                <option key={m} value={m}>
                  {SHOT_MOVE_LABEL[m]}
                </option>
              ))}
            </Select>
          </label>
          <label className="block text-[10.5px] text-slate-400">
            时长（秒）
            <Input
              type="number"
              min={1}
              max={20}
              className="mt-1 h-8 text-[12px]"
              value={shot.durationSec}
              onChange={(e) => updateShot(shot.id, { durationSec: Math.max(1, Math.min(20, Number(e.target.value) || 1)) })}
            />
          </label>
        </div>
        <label className="mt-2 block text-[10.5px] text-slate-400">
          状态
          <Select
            className="mt-1 h-8 text-[12px]"
            value={shot.status}
            onChange={(e) => updateShot(shot.id, { status: e.target.value as ShotStatus })}
          >
            {(Object.keys(SHOT_STATUS_LABEL) as ShotStatus[]).map((s) => (
              <option key={s} value={s}>
                {SHOT_STATUS_LABEL[s]}
              </option>
            ))}
          </Select>
        </label>
      </Section>

      <Section title="画面动作">
        <Textarea
          key={`action-${shot.id}`}
          defaultValue={shot.action}
          rows={2}
          className="text-[12px]"
          onBlur={(e) => {
            const value = e.target.value.trim();
            if (value && value !== shot.action) updateShot(shot.id, { action: value });
          }}
        />
      </Section>

      <Section title="提示词" action={<IconButton icon={<Copy />} title="复制提示词" onClick={copyPrompt} />}>
        <Textarea
          key={`prompt-${shot.id}`}
          defaultValue={shot.prompt}
          rows={4}
          className="font-mono text-[11px] leading-relaxed"
          onBlur={(e) => {
            const value = e.target.value.trim();
            if (value && value !== shot.prompt) updateShot(shot.id, { prompt: value });
          }}
        />
        <p className="mt-1.5 text-[10px] leading-relaxed text-slate-400">提示词由人物锚点 + 场景 + 动作 + 风格自动编译，也可手动覆写。</p>
      </Section>

      <Section title="一致性锚点">
        <div className="flex flex-wrap gap-1">
          {shot.anchors.map((a) => (
            <span key={a} className="rounded bg-slate-100 px-1.5 py-0.5 text-[10.5px] text-slate-500">
              {a}
            </span>
          ))}
        </div>
      </Section>

      <Section title="参考图">
        <ShotReferenceStrip shot={shot} character={character} />
      </Section>

      {shot.dialogue.length > 0 && (
        <Section title="对白">
          {shot.dialogue.map((line) => {
            const speaker = project.characters.find((c) => c.id === line.characterId);
            return (
              <div key={line.id} className="flex gap-1.5 py-0.5 text-[12px]">
                <span className="shrink-0 font-medium text-slate-500">{speaker?.name ?? '旁白'}</span>
                <span className="text-slate-600">{line.text}</span>
              </div>
            );
          })}
        </Section>
      )}

      <Section title="生成记录">
        <InfoRow label="首帧" value={shot.status === 'draft' || shot.status === 'ready' ? '待生成' : '已生成'} />
        <InfoRow label="视频" value={shot.status === 'video_done' || shot.status === 'approved' ? '已出片' : '待生成'} />
        <InfoRow label="最近修改" value={timeAgo(project.updatedAt)} />
      </Section>
    </div>
  );
}

function IngestInspector({ project }: { project: DramaProject }) {
  const selectedChapterId = useDramaStore((s) => s.selectedChapterId);
  const chapter = project.chapters.find((c) => c.id === selectedChapterId) ?? project.chapters[0];
  if (!chapter) return <Hint>还没有章节。先导入小说原文。</Hint>;
  const scenes = project.scenes.filter((s) => s.chapterId === chapter.id);

  return (
    <div>
      <div className="border-b border-slate-100 px-3.5 py-3">
        <Badge tone="violet">CANON · 只读</Badge>
        <h2 className="mt-2 text-[15px] font-semibold text-slate-800">{chapter.title}</h2>
        <p className="mt-1 text-[11px] text-slate-400">第 {chapter.index} 章 · {chapter.charCount.toLocaleString()} 字</p>
      </div>
      <Section title="本章拆出">
        <InfoRow label="场景" value={`${scenes.length} 场`} />
        <InfoRow label="参与人物" value={`${new Set(scenes.flatMap((s) => s.characterIds)).size} 人`} />
        <InfoRow label="原文指纹" value={<span className="font-mono text-[10.5px] text-slate-400">sha1: 4f2a…c91</span>} />
      </Section>
      <Section title="章节场景">
        {scenes.length ? (
          <div className="space-y-1">
            {scenes.map((s) => {
              const selectScene = useDramaStore.getState().selectScene;
              const setStage = useDramaStore.getState().setStage;
              return (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => {
                    selectScene(s.id);
                    setStage('decompose');
                  }}
                  className="flex w-full items-center gap-2 rounded-[8px] px-2 py-1.5 text-left text-[11.5px] text-slate-600 hover:bg-slate-50"
                >
                  <span className="font-mono text-[10px] text-slate-300">{String(s.index).padStart(2, '0')}</span>
                  <span className="min-w-0 flex-1 truncate">{s.title}</span>
                  <ArrowRight className="h-3 w-3 text-slate-300" />
                </button>
              );
            })}
          </div>
        ) : (
          <p className="text-[11.5px] text-slate-400">本章尚未拆解。</p>
        )}
      </Section>
      <Section title="原文保护">
        <div className="flex items-start gap-2 rounded-[10px] bg-slate-50 px-2.5 py-2 text-[11px] leading-relaxed text-slate-500">
          <Lock className="mt-0.5 h-3 w-3 shrink-0 text-slate-400" />
          Canon 层永不修改。所有场景、节拍和镜头都保存字符区间，可随时回到原文核对。
        </div>
      </Section>
      <Section title="导入信息">
        <InfoRow label="章节数" value={project.chapters.length} />
        <InfoRow label="总字数" value={project.chapters.reduce((n, c) => n + c.charCount, 0).toLocaleString()} />
        <InfoRow label="最近导入" value={timeAgo(project.createdAt)} />
      </Section>
    </div>
  );
}

function AnalyzeInspector({ project }: { project: DramaProject }) {
  const selectedCharacterId = useDramaStore((s) => s.selectedCharacterId);
  const toggleWorldFact = useDramaStore((s) => s.toggleWorldFact);
  const character = project.characters.find((c) => c.id === selectedCharacterId);
  const rels = character
    ? project.relationships.filter((r) => r.fromId === character.id || r.toId === character.id)
    : [];

  return (
    <div>
      {character ? (
        <>
          <div className="border-b border-slate-100 px-3.5 py-3">
            <div className="flex items-center gap-2.5">
              <Avatar character={character} size={38} />
              <div>
                <h2 className="text-[15px] font-semibold text-slate-800">{character.name}</h2>
                <div className="text-[11px] text-slate-400">
                  {ROLE_LABEL[character.role]} · {character.visualTags.join(' / ')}
                </div>
              </div>
            </div>
          </div>
          <Section title="人物弧光">
            <p className="text-[12px] leading-relaxed text-slate-600">
              {character.name}的欲望是「{project.scenes.find((s) => s.characterIds.includes(character.id))?.goal ?? '查明真相'}」，但
              {character.role === 'protagonist' ? '每一次逼近真相都会让他失去一个可以信任的人。' : '他掌握的信息正是主角最缺的那一块。'}
            </p>
          </Section>
          <Section title={`关系网络 · ${rels.length}`}>
            <div className="space-y-2">
              {rels.map((r) => {
                const other = project.characters.find((c) => c.id === (r.fromId === character.id ? r.toId : r.fromId));
                return (
                  <div key={r.id}>
                    <div className="flex items-center justify-between text-[11.5px]">
                      <span className="text-slate-600">{other?.name ?? '未知'}</span>
                      <span className="text-slate-400">{r.type}</span>
                    </div>
                    <ProgressBar className="mt-1" value={r.intensity} tone={r.intensity > 70 ? 'danger' : 'brand'} />
                    {r.hidden && (
                      <p className="mt-0.5 text-[10px] text-amber-600/80">隐藏：{r.hidden}</p>
                    )}
                  </div>
                );
              })}
              {rels.length === 0 && <p className="text-[11.5px] text-slate-400">暂无关系记录。</p>}
            </div>
          </Section>
          <Section title="视觉标签">
            <div className="flex flex-wrap gap-1">
              {character.visualTags.map((t) => (
                <span key={t} className="rounded bg-violet-50 px-1.5 py-0.5 text-[10.5px] text-violet-600">
                  {t}
                </span>
              ))}
            </div>
          </Section>
        </>
      ) : (
        <Hint>在左侧人物卡片上选择一个人物，查看弧光与关系。</Hint>
      )}

      <Section title={`世界规则 · ${project.worldFacts.length}`} action={<span className="text-[10px] text-slate-400">锁定后不可改写</span>}>
        <div className="space-y-1.5">
          {project.worldFacts.map((f) => (
            <div key={f.id} className="rounded-[8px] border border-slate-100 px-2 py-1.5">
              <div className="flex items-start gap-1.5">
                <button
                  type="button"
                  onClick={() => toggleWorldFact(f.id)}
                  title={f.locked ? '点击解锁' : '点击锁定'}
                  className={cx('mt-0.5 rounded p-0.5', f.locked ? 'text-brand-500' : 'text-slate-300 hover:text-slate-500')}
                >
                  {f.locked ? <Lock className="h-3 w-3" /> : <Unlock className="h-3 w-3" />}
                </button>
                <div className="min-w-0 flex-1">
                  <div className="text-[10px] text-slate-400">{f.category}</div>
                  <div className="text-[11.5px] leading-relaxed text-slate-600">{f.statement}</div>
                </div>
              </div>
            </div>
          ))}
        </div>
      </Section>

      <Section title={`分集规划 · ${project.episodes.length}`}>
        {project.episodes.map((ep) => (
          <div key={ep.id} className="flex items-start gap-2 py-1">
            <span className="mt-0.5 font-mono text-[10px] text-slate-300">E{String(ep.index).padStart(2, '0')}</span>
            <div className="min-w-0 flex-1">
              <div className="text-[11.5px] font-medium text-slate-600">{ep.title}</div>
              <div className="truncate text-[10.5px] text-slate-400">{ep.hook}</div>
            </div>
            <span className="text-[10px] text-slate-400">{ep.targetSec}s</span>
          </div>
        ))}
      </Section>
    </div>
  );
}

function RenderInspector({ project }: { project: DramaProject }) {
  const retryJob = useDramaStore((s) => s.retryJob);
  const cancelJob = useDramaStore((s) => s.cancelJob);
  const totalCost = project.jobs.reduce((n, j) => n + j.cost, 0);
  const failed = project.jobs.filter((j) => j.status === 'failed').length;

  return (
    <div>
      <div className="border-b border-slate-100 px-3.5 py-3">
        <div className="flex items-center gap-2">
          <Badge tone="brand">队列</Badge>
          <span className="text-[11px] text-slate-400">{project.jobs.length} 个任务</span>
        </div>
        <div className="mt-2 grid grid-cols-2 gap-2">
          <div className="rounded-[10px] bg-slate-50 px-2.5 py-2">
            <div className="text-[10px] text-slate-400">累计花费</div>
            <div className="text-[16px] font-semibold text-slate-700">¥{totalCost.toFixed(2)}</div>
          </div>
          <div className="rounded-[10px] bg-slate-50 px-2.5 py-2">
            <div className="text-[10px] text-slate-400">失败</div>
            <div className={cx('text-[16px] font-semibold', failed ? 'text-rose-500' : 'text-slate-700')}>{failed}</div>
          </div>
        </div>
      </div>

      <Section title="任务">
        <div className="space-y-2">
          {project.jobs.map((job) => (
            <div key={job.id} className="rounded-[10px] border border-slate-100 p-2">
              <div className="flex items-center gap-1.5">
                <span className="min-w-0 flex-1 truncate text-[11.5px] font-medium text-slate-600">{job.label}</span>
                <JobStatusBadge status={job.status} />
              </div>
              <div className="mt-1 flex items-center gap-2">
                <ProgressBar
                  value={job.progress}
                  tone={job.status === 'failed' ? 'danger' : job.status === 'succeeded' ? 'success' : 'brand'}
                  className="h-1"
                />
                <span className="w-8 text-right font-mono text-[9.5px] text-slate-400">{Math.round(job.progress)}%</span>
              </div>
              <div className="mt-1 flex items-center justify-between">
                <span className="truncate text-[10px] text-slate-400">{job.stage}</span>
                <div className="flex gap-0.5">
                  {job.status === 'failed' && (
                    <IconButton icon={<RefreshCw />} title="重试任务" onClick={() => retryJob(job.id)} />
                  )}
                  {(job.status === 'running' || job.status === 'queued') && (
                    <IconButton icon={<Ban />} title="取消任务" onClick={() => cancelJob(job.id)} />
                  )}
                </div>
              </div>
            </div>
          ))}
          {project.jobs.length === 0 && <p className="text-[11.5px] text-slate-400">暂无渲染任务。</p>}
        </div>
      </Section>

      <Section title="渲染设置">
        <InfoRow label="画幅" value={project.aspectRatio} />
        <InfoRow label="分辨率" value={project.aspectRatio === '9:16' ? '1080 × 1920' : project.aspectRatio === '16:9' ? '1920 × 1080' : '1080 × 1080'} />
        <InfoRow label="关键帧模型" value={<span className="font-mono text-[10.5px]">服务端配置</span>} />
        <InfoRow label="种子策略" value="角色固定种子" />
        <InfoRow label="首尾帧衔接" value="启用" />
      </Section>

      <Section title="说明">
        <p className="text-[10.5px] leading-relaxed text-slate-400">
          模型密钥与工作流只保存在服务端 config JSON。前端只提交镜头意图与参考图引用，不接触任何凭证。
        </p>
      </Section>
    </div>
  );
}

function AssembleInspector({ project }: { project: DramaProject }) {
  const showToast = useDramaStore((s) => s.showToast);
  const shotsReady = project.shots.filter((s) => s.status === 'video_done' || s.status === 'approved').length;
  const total = project.shots.length;
  const checks = [
    { label: `镜头出片 ${shotsReady}/${total}`, ok: total > 0 && shotsReady === total },
    { label: '对白配音', ok: project.jobs.some((j) => j.kind === 'tts' && j.status === 'succeeded') },
    { label: '字幕轨', ok: false },
    { label: '音乐与混音', ok: false },
  ];

  return (
    <div>
      <div className="border-b border-slate-100 px-3.5 py-3">
        <Badge tone="brand">输出</Badge>
        <h2 className="mt-2 text-[15px] font-semibold text-slate-800">导出设置</h2>
        <p className="mt-1 text-[11px] leading-relaxed text-slate-400">
          {ASPECT_LABEL[project.output.aspectRatio]} · {project.output.fps} fps · 当前 {project.episodes.length} 集已拆剧本
        </p>
      </div>

      <Section title="合成检查">
        <div className="space-y-1.5">
          {checks.map((c) => (
            <div key={c.label} className="flex items-center gap-2 text-[11.5px]">
              {c.ok ? <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500" /> : <XCircle className="h-3.5 w-3.5 text-slate-300" />}
              <span className={c.ok ? 'text-slate-600' : 'text-slate-400'}>{c.label}</span>
            </div>
          ))}
        </div>
      </Section>

      <Section title="输出摘要" action={<span className="text-[10px] text-slate-400">只读</span>}>
        <InfoRow label="画幅" value={`${ASPECT_LABEL[project.output.aspectRatio]} · ${project.output.fps} fps`} />
        <InfoRow
          label="字幕"
          value={
            project.output.subtitles
              ? project.output.subtitleStyle === 'clean'
                ? '净版无字幕'
                : '短剧描边字幕'
              : '已关闭'
          }
        />
        <InfoRow label="音轨" value={`对白 / 环境${project.output.music ? ' / 音乐' : ''}`} />
        <InfoRow label="片尾水印" value={project.output.watermark ? '开启' : '关闭'} />
        <InfoRow label="封装" value="MP4 · H.264" />
        <InfoRow label="输出目录" value={<span className="font-mono text-[10px]">drama-data/…/exports</span>} />
      </Section>

      <Section title="分集合成">
        <div className="space-y-1.5">
          {project.episodes.map((ep) => {
            const epShots = project.shots.filter((s) => s.episodeId === ep.id);
            const ready = epShots.filter((s) => s.status === 'video_done' || s.status === 'approved').length;
            return (
              <div key={ep.id} className="flex items-center gap-2 rounded-[8px] border border-slate-100 px-2 py-1.5">
                <span className="font-mono text-[10px] text-slate-300">E{String(ep.index).padStart(2, '0')}</span>
                <div className="min-w-0 flex-1">
                  <div className="truncate text-[11.5px] text-slate-600">{ep.title}</div>
                  <div className="text-[10px] text-slate-400">
                    {ready}/{epShots.length} 镜 · {ep.targetSec}s
                  </div>
                </div>
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() =>
                    showToast(ready < epShots.length ? `E${String(ep.index).padStart(2, '0')} 还有 ${epShots.length - ready} 个镜头未出片` : '已创建合成任务（演示）', ready < epShots.length ? 'warn' : 'info')
                  }
                >
                  合成
                </Button>
              </div>
            );
          })}
          {project.episodes.length === 0 && <p className="text-[11.5px] text-slate-400">还没有分集。</p>}
        </div>
      </Section>

    </div>
  );
}

export function InspectorPanel({ project, stage }: { project: DramaProject; stage: StageId }) {
  const selectedSceneId = useDramaStore((s) => s.selectedSceneId);
  const selectedCharacterId = useDramaStore((s) => s.selectedCharacterId);
  const selectedShotId = useDramaStore((s) => s.selectedShotId);

  if (project.stages[stage].status === 'locked') {
    return <Hint>阶段未解锁。批准上一阶段后，这里会显示对应的检查项。</Hint>;
  }

  if (stage === 'ingest') return <IngestInspector project={project} />;

  if (stage === 'decompose' || stage === 'screenplay') {
    const scene = project.scenes.find((s) => s.id === selectedSceneId) ?? project.scenes[0];
    return scene ? <SceneInspector scene={scene} project={project} mode={stage} /> : <Hint>还没有场景。先完成结构拆解。</Hint>;
  }

  if (stage === 'analyze') return <AnalyzeInspector project={project} />;

  if (stage === 'design') {
    const character = project.characters.find((c) => c.id === selectedCharacterId) ?? project.characters[0];
    return character ? <DesignInspector character={character} project={project} /> : <Hint>还没有人物档案。</Hint>;
  }

  if (stage === 'storyboard' || stage === 'render') {
    if (stage === 'render') return <RenderInspector project={project} />;
    const shot = project.shots.find((s) => s.id === selectedShotId) ?? project.shots[0];
    return shot ? <ShotInspector shot={shot} project={project} /> : <Hint>还没有镜头。先在剧本页生成分镜。</Hint>;
  }

  if (stage === 'assemble') return <AssembleInspector project={project} />;

  return <Hint>这个阶段暂时没有检查项。</Hint>;
}
